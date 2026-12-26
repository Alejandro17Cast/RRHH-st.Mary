// Fase 3 de la auditoría de QA: simula uso real del sistema día a día sobre
// un reloj simulado (ver _reloj_simulado / hoy() / ahora() en la base de QA),
// generando actividad reproducible (semilla fija) y ejecutando el equivalente
// de las tareas programadas (que en producción corren por pg_cron en hora
// real, no en el reloj simulado) en el momento correcto del calendario
// simulado.
//
// Seguridad: se niega a correr si SUPABASE_URL no es el proyecto de QA.
// Uso: npx tsx scripts/qa-fase3-simulacion.ts --hasta=2027-01-31
//
// El plan de actividad para el año completo se genera una sola vez (semilla
// fija) y se guarda en un archivo de estado FUERA del repo (scratchpad), para
// que correr este script varias veces con --hasta cada vez más lejano
// continúe desde donde quedó el reloj, sin repetir ni perder eventos.
import { config } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as fs from "node:fs";
import * as path from "node:path";

config({ path: ".env.qa.local" });

const REF_QA = "juvvzbhektrcfsmvwujo";
const SUPABASE_URL = process.env.VITE_SUPABASE_URL!;
const ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!SUPABASE_URL?.includes(REF_QA)) {
  throw new Error(`SUPABASE_URL no apunta al proyecto de QA (${REF_QA}). Abortando.`);
}

const PASSWORD_FICTICIO = "QaFicticio-2027!";
const SEED_PLAN = 20270301;
const INICIO_SIMULACION = "2027-01-01";

const STATE_DIR = process.env.QA_FASE3_STATE_DIR || "/tmp/qa-fase3-state";
const PLAN_PATH = path.join(STATE_DIR, "plan.json");
const LOG_PATH = path.join(STATE_DIR, "eventos.jsonl");

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function sumarDias(fechaISO: string, dias: number): string {
  const d = new Date(fechaISO + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

function* rangoFechas(desdeISO: string, hastaISO: string) {
  let actual = desdeISO;
  while (actual <= hastaISO) {
    yield actual;
    actual = sumarDias(actual, 1);
  }
}

type Colaborador = {
  id: string;
  codigo: string;
  nombre: string;
  correo: string;
  rol: "RRHH" | "ENCARGADO_AREA" | "PERSONAL";
  es_director: boolean;
  activo: boolean;
  area_id: string;
  area_nombre: string;
  incluye_sabado: boolean;
  tipo_personal_id: string;
  tipo_nombre: "Académico" | "Administrativo";
  dias_por_anio: number;
  jefe_inmediato_id: string | null;
  fecha_ingreso: string | null;
};

type TipoEvento =
  | "crear_vacaciones"
  | "crear_permiso"
  | "crear_subsidio"
  | "decidir_area"
  | "decidir_final"
  | "cancelar";

type EventoPlan = {
  id: string; // id estable del evento dentro del plan (no el id de la solicitud)
  fecha: string; // fecha simulada en la que debe ejecutarse
  tipo: TipoEvento;
  colaboradorId: string; // quien actúa (crea) o, para decidir/cancelar, el solicitante (se resuelve el actor en ejecución)
  // datos específicos según tipo:
  fechaInicio?: string;
  fechaFin?: string;
  motivoPermiso?: string;
  rechazar?: boolean;
  motivoRechazo?: string;
  solicitudRef?: string; // referencia al id del evento "crear_*" correspondiente, para encadenar decisiones
  ejecutado?: boolean;
  solicitudId?: string; // una vez creada, el id real en la base
};

type EstadoPlan = {
  semilla: number;
  eventos: EventoPlan[];
};

function log(msg: string) {
  const linea = `[${new Date().toISOString()}] ${msg}`;
  console.log(linea);
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.appendFileSync(LOG_PATH, linea + "\n");
}

function cargarOGenerarPlan(colaboradores: Colaborador[]): EstadoPlan {
  if (fs.existsSync(PLAN_PATH)) {
    const data = JSON.parse(fs.readFileSync(PLAN_PATH, "utf-8")) as EstadoPlan;
    if (data.semilla === SEED_PLAN) return data;
    log(`Aviso: el plan guardado usa otra semilla (${data.semilla} != ${SEED_PLAN}); se regenera.`);
  }

  const rng = mulberry32(SEED_PLAN);
  const eventos: EventoPlan[] = [];
  let contador = 0;

  const MOTIVOS_PERMISO = [
    "CITA_MEDICA",
    "TRAMITE_PERSONAL",
    "EMERGENCIA_FAMILIAR",
    "ESTUDIOS_O_EXAMEN",
    "CITACION_JUDICIAL_O_INSS",
  ];

  const activos = colaboradores.filter((c) => c.activo && c.rol !== "RRHH");

  // es_mi_equipo() excluye explícitamente al propio encargado ("miembro.id !=
  // yo.id"), y las dos rutas de Dirección para primera instancia
  // (es_docente_academico / es_encargado_de_area) solo aplican a tipo =
  // VACACIONES (ver comentario junto a determinarQuienDecideArea en
  // equipo/api.ts). Para un encargado de área (o Dirección, que tampoco
  // tiene jefe_inmediato_id) pidiendo un PERMISO o SUBSIDIO para sí mismo,
  // ninguna política de "primera instancia" aplica -- la solicitud se queda
  // en PENDIENTE y, como el panel de "Aprobación final" de RRHH ya incluye
  // PENDIENTE además de APROBADA_AREA, RRHH puede decidirla directo. Esto
  // parece ser el comportamiento real (no se puede simular un paso que no
  // existe), así que el plan no genera un evento "decidir_area" en ese caso.
  // Confirmar con el dueño del sistema si esto es lo esperado o si falta
  // una ruta de aprobación específica para estos casos, igual que se hizo
  // para VACACIONES.
  function necesitaAprobacionArea(colaborador: Colaborador, esVacaciones: boolean): boolean {
    if (colaborador.es_director) return false; // nadie por encima de Dirección
    if (colaborador.jefe_inmediato_id) return true;
    // Sin jefe_inmediato_id: solo hay ruta a Dirección para VACACIONES de un
    // docente académico o de un encargado de área (las dos excepciones
    // reales en el código). Un PERSONAL normal sin jefe (áreas sin
    // encargado: Admisión, Comunicaciones, Mantenimiento, Mantenimiento y
    // Conserjería, Transporte -- réplica real de producción) no tiene a
    // nadie que decida en primera instancia, para ningún tipo.
    const esDocenteAcademico = colaborador.rol === "PERSONAL" && colaborador.tipo_nombre === "Académico";
    const esEncargadoDeArea = colaborador.rol === "ENCARGADO_AREA";
    if (esVacaciones && (esDocenteAcademico || esEncargadoDeArea)) return true;
    return false;
  }

  for (const c of activos) {
    const fechaMinima = c.fecha_ingreso && c.fecha_ingreso > INICIO_SIMULACION ? c.fecha_ingreso : INICIO_SIMULACION;

    // 1-2 períodos de vacaciones en el año, repartidos para no juntar a todo
    // el colegio en las mismas semanas.
    const numVacaciones = rng() < 0.75 ? (rng() < 0.4 ? 2 : 1) : 0;
    for (let i = 0; i < numVacaciones; i++) {
      const mes = 2 + Math.floor(rng() * 10); // evita enero (ya hay bastante actividad de altas)
      const dia = 1 + Math.floor(rng() * 25);
      let fechaInicio = `2027-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      if (fechaInicio < fechaMinima) fechaInicio = fechaMinima;
      const duracion = 3 + Math.floor(rng() * 7); // 3 a 9 días naturales
      const fechaFin = sumarDias(fechaInicio, duracion - 1);
      const anticipacion = 5 + Math.floor(rng() * 20); // se pide 5-24 días antes
      let fechaCreacion = sumarDias(fechaInicio, -anticipacion);
      if (fechaCreacion < fechaMinima) fechaCreacion = fechaMinima;

      const idCrear = `ev${contador++}`;
      eventos.push({
        id: idCrear,
        fecha: fechaCreacion,
        tipo: "crear_vacaciones",
        colaboradorId: c.id,
        fechaInicio,
        fechaFin,
      });

      const hayAprobacionArea = necesitaAprobacionArea(c, true);
      let esperaArea = 0;
      let rechazarEsta = false;
      if (hayAprobacionArea) {
        esperaArea = 1 + Math.floor(rng() * 4);
        rechazarEsta = rng() < 0.08;
        eventos.push({
          id: `ev${contador++}`,
          fecha: sumarDias(fechaCreacion, esperaArea),
          tipo: "decidir_area",
          colaboradorId: c.id,
          rechazar: rechazarEsta,
          motivoRechazo: rechazarEsta ? "No hay cobertura suficiente en el área para esas fechas." : undefined,
          solicitudRef: idCrear,
        });
      }

      if (!rechazarEsta) {
        const esperaFinal = 1 + Math.floor(rng() * 3);
        eventos.push({
          id: `ev${contador++}`,
          fecha: sumarDias(fechaCreacion, esperaArea + esperaFinal),
          tipo: "decidir_final",
          colaboradorId: c.id,
          rechazar: false,
          solicitudRef: idCrear,
        });

        // 5% de las vacaciones aprobadas se cancelan después (prueba de
        // reversión de saldo).
        if (rng() < 0.05 && fechaInicio > sumarDias(fechaCreacion, esperaArea + esperaFinal + 2)) {
          eventos.push({
            id: `ev${contador++}`,
            fecha: sumarDias(fechaCreacion, esperaArea + esperaFinal + 2),
            tipo: "cancelar",
            colaboradorId: c.id,
            solicitudRef: idCrear,
          });
        }
      }
    }

    // 0-3 permisos cortos en el año.
    const numPermisos = Math.floor(rng() * 4);
    for (let i = 0; i < numPermisos; i++) {
      const mes = 1 + Math.floor(rng() * 12);
      const dia = 1 + Math.floor(rng() * 25);
      let fecha = `2027-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
      if (fecha < fechaMinima) fecha = fechaMinima;
      const motivo = MOTIVOS_PERMISO[Math.floor(rng() * MOTIVOS_PERMISO.length)];
      const anticipacion = Math.floor(rng() * 2); // mismo día o un día antes
      const fechaCreacion = sumarDias(fecha, -anticipacion) < fechaMinima ? fechaMinima : sumarDias(fecha, -anticipacion);

      const idCrear = `ev${contador++}`;
      eventos.push({
        id: idCrear,
        fecha: fechaCreacion,
        tipo: "crear_permiso",
        colaboradorId: c.id,
        fechaInicio: fecha,
        motivoPermiso: motivo,
      });

      const hayAprobacionArea = necesitaAprobacionArea(c, false);
      let rechazarEsta = false;
      let esperaBase = 0;
      if (hayAprobacionArea) {
        rechazarEsta = rng() < 0.05;
        esperaBase = 1 + Math.floor(rng() * 2);
        eventos.push({
          id: `ev${contador++}`,
          fecha: sumarDias(fechaCreacion, esperaBase),
          tipo: "decidir_area",
          colaboradorId: c.id,
          rechazar: rechazarEsta,
          motivoRechazo: rechazarEsta ? "Coincide con una fecha de alta demanda operativa." : undefined,
          solicitudRef: idCrear,
        });
      }
      if (!rechazarEsta) {
        eventos.push({
          id: `ev${contador++}`,
          fecha: sumarDias(fechaCreacion, esperaBase + 1 + Math.floor(rng() * 2)),
          tipo: "decidir_final",
          colaboradorId: c.id,
          rechazar: false,
          solicitudRef: idCrear,
        });
      }
    }
  }

  // Subsidios (reposo médico INSS): un grupo pequeño y disperso en el año,
  // elegido con la misma semilla para que sea repetible.
  const candidatosSubsidio = activos.filter(() => rng() < 0.18);
  for (const c of candidatosSubsidio) {
    const mes = 1 + Math.floor(rng() * 12);
    const dia = 1 + Math.floor(rng() * 25);
    let fechaInicio = `2027-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
    const fechaMinima = c.fecha_ingreso && c.fecha_ingreso > INICIO_SIMULACION ? c.fecha_ingreso : INICIO_SIMULACION;
    if (fechaInicio < fechaMinima) fechaInicio = fechaMinima;
    const duracion = 3 + Math.floor(rng() * 8);
    const fechaFin = sumarDias(fechaInicio, duracion - 1);

    const idCrear = `ev${contador++}`;
    eventos.push({
      id: idCrear,
      fecha: fechaInicio,
      tipo: "crear_subsidio",
      colaboradorId: c.id,
      fechaInicio,
      fechaFin,
    });
    eventos.push({
      id: `ev${contador++}`,
      fecha: sumarDias(fechaInicio, 2 + Math.floor(rng() * 3)),
      tipo: "decidir_final",
      colaboradorId: c.id,
      rechazar: false,
      solicitudRef: idCrear,
    });
  }

  eventos.sort((a, b) => (a.fecha < b.fecha ? -1 : a.fecha > b.fecha ? 1 : 0));

  const plan: EstadoPlan = { semilla: SEED_PLAN, eventos };
  fs.mkdirSync(STATE_DIR, { recursive: true });
  fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2));
  log(`Plan generado: ${eventos.length} eventos para ${activos.length} colaboradores activos (semilla ${SEED_PLAN}).`);
  return plan;
}

function guardarPlan(plan: EstadoPlan) {
  fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2));
}

async function main() {
  const argHasta = process.argv.find((a) => a.startsWith("--hasta="))?.split("=")[1];
  if (!argHasta) throw new Error("Falta --hasta=YYYY-MM-DD");

  const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

  const { data: colaboradoresRaw, error: errColabs } = await admin
    .from("colaboradores")
    .select(
      "id, codigo, nombre, correo, rol, es_director, activo, area_id, areas(nombre, incluye_sabado), tipo_personal_id, tipos_personal(nombre, dias_por_anio), jefe_inmediato_id, fecha_ingreso"
    );
  if (errColabs) throw errColabs;

  const colaboradores: Colaborador[] = (colaboradoresRaw ?? []).map((c: any) => ({
    id: c.id,
    codigo: c.codigo,
    nombre: c.nombre,
    correo: c.correo,
    rol: c.rol,
    es_director: c.es_director,
    activo: c.activo,
    area_id: c.area_id,
    area_nombre: c.areas?.nombre,
    incluye_sabado: c.areas?.incluye_sabado,
    tipo_personal_id: c.tipo_personal_id,
    tipo_nombre: c.tipos_personal?.nombre,
    dias_por_anio: c.tipos_personal?.dias_por_anio,
    jefe_inmediato_id: c.jefe_inmediato_id,
    fecha_ingreso: c.fecha_ingreso,
  }));

  const porId = new Map(colaboradores.map((c) => [c.id, c]));

  const plan = cargarOGenerarPlan(colaboradores);

  const clientes = new Map<string, SupabaseClient>();
  async function clienteDe(colaboradorId: string): Promise<SupabaseClient> {
    const existente = clientes.get(colaboradorId);
    if (existente) return existente;
    const c = porId.get(colaboradorId);
    if (!c) throw new Error(`Colaborador desconocido: ${colaboradorId}`);
    const cliente = createClient(SUPABASE_URL, ANON_KEY);
    const { error } = await cliente.auth.signInWithPassword({ email: c.correo, password: PASSWORD_FICTICIO });
    if (error) throw new Error(`No se pudo iniciar sesión como ${c.correo}: ${error.message}`);
    clientes.set(colaboradorId, cliente);
    return cliente;
  }

  function determinarAprobadorArea(colaborador: Colaborador, tipo: TipoEvento): string {
    // Replica determinarQuienDecideArea: Dirección decide vacaciones de
    // docentes académicos y de encargados de área; el resto lo decide el
    // encargado del área (o el propio Director si el área es Dirección).
    const esDocenteAcademico = colaborador.rol === "PERSONAL" && colaborador.tipo_nombre === "Académico";
    const esEncargadoDeArea = colaborador.rol === "ENCARGADO_AREA";
    const loDecideDireccion = tipo === "crear_vacaciones" && (esDocenteAcademico || esEncargadoDeArea);
    if (loDecideDireccion) {
      const director = colaboradores.find((c) => c.es_director && c.activo);
      if (!director) throw new Error("No hay Director activo configurado.");
      return director.id;
    }
    const jefe = colaborador.jefe_inmediato_id;
    if (!jefe) throw new Error(`${colaborador.codigo} no tiene jefe inmediato asignado; no se puede decidir en área.`);
    return jefe;
  }

  const rrhh = colaboradores.find((c) => c.rol === "RRHH" && c.activo);
  if (!rrhh) throw new Error("No hay colaborador RRHH activo.");

  async function ejecutarEvento(ev: EventoPlan) {
    const colaborador = porId.get(ev.colaboradorId)!;

    if (ev.tipo === "crear_vacaciones" || ev.tipo === "crear_permiso" || ev.tipo === "crear_subsidio") {
      const cliente = await clienteDe(ev.colaboradorId);
      let insert: Record<string, unknown>;
      if (ev.tipo === "crear_vacaciones") {
        insert = { colaborador_id: ev.colaboradorId, tipo: "VACACIONES", fecha_inicio: ev.fechaInicio, fecha_fin: ev.fechaFin };
      } else if (ev.tipo === "crear_subsidio") {
        insert = { colaborador_id: ev.colaboradorId, tipo: "SUBSIDIO", fecha_inicio: ev.fechaInicio, fecha_fin: ev.fechaFin };
      } else {
        insert = {
          colaborador_id: ev.colaboradorId,
          tipo: "PERMISO",
          fecha_permiso: ev.fechaInicio,
          duracion: "DIA_COMPLETO",
          motivo_permiso: ev.motivoPermiso,
        };
      }
      const { data, error } = await cliente.from("solicitudes").insert(insert).select("id").single();
      if (error) {
        log(`ERROR creando ${ev.tipo} para ${colaborador.codigo} (${ev.fecha}): ${error.message}`);
        return;
      }
      ev.solicitudId = data!.id as string;
      log(`${colaborador.codigo}: creó ${ev.tipo} (${ev.fechaInicio ?? ""}${ev.fechaFin ? " a " + ev.fechaFin : ""}) -> ${ev.solicitudId}`);
      return;
    }

    const evCrear = plan.eventos.find((e) => e.id === ev.solicitudRef);
    if (!evCrear?.solicitudId) {
      log(`Aviso: ${ev.tipo} para ${colaborador.codigo} no tiene solicitud creada todavía (${ev.solicitudRef}); se omite.`);
      return;
    }

    if (ev.tipo === "decidir_area") {
      const aprobadorId = determinarAprobadorArea(colaborador, evCrear.tipo);
      const cliente = await clienteDe(aprobadorId);
      if (ev.rechazar) {
        const { error } = await cliente
          .from("solicitudes")
          .update({ estado: "RECHAZADA", motivo_rechazo: ev.motivoRechazo })
          .eq("id", evCrear.solicitudId);
        if (error) log(`ERROR rechazo-área ${evCrear.solicitudId}: ${error.message}`);
        else log(`${porId.get(aprobadorId)!.codigo}: rechazó (1ª instancia) la solicitud de ${colaborador.codigo}`);
      } else {
        const { error } = await cliente.from("solicitudes").update({ estado: "APROBADA_AREA" }).eq("id", evCrear.solicitudId);
        if (error) log(`ERROR aprobación-área ${evCrear.solicitudId}: ${error.message}`);
        else log(`${porId.get(aprobadorId)!.codigo}: aprobó en 1ª instancia la solicitud de ${colaborador.codigo}`);
      }
      return;
    }

    if (ev.tipo === "decidir_final") {
      const cliente = await clienteDe(rrhh.id);
      const { error } = await cliente.from("solicitudes").update({ estado: "APROBADA" }).eq("id", evCrear.solicitudId);
      if (error) {
        log(`ERROR aprobación-final ${evCrear.solicitudId}: ${error.message}`);
        return;
      }
      log(`RRHH: aprobación final de la solicitud de ${colaborador.codigo}`);

      // Para PERMISO con duración de día(s), la app no descuenta el saldo
      // automáticamente al aprobar -- RRHH debe pulsar "Deducir" aparte. Se
      // replica ese paso manual (como lo haría RRHH en la gran mayoría de
      // los casos reales) para que el saldo resultante sea comparable.
      if (evCrear.tipo === "crear_permiso") {
        const { error: errDeducir } = await cliente.rpc("deducir_permiso", { p_solicitud_id: evCrear.solicitudId });
        if (errDeducir) log(`ERROR deducir_permiso ${evCrear.solicitudId}: ${errDeducir.message}`);
        else log(`RRHH: dedujo del saldo el permiso de ${colaborador.codigo}`);
      }
      return;
    }

    if (ev.tipo === "cancelar") {
      const cliente = await clienteDe(ev.colaboradorId);
      const { error } = await cliente.from("solicitudes").update({ estado: "CANCELADA" }).eq("id", evCrear.solicitudId);
      if (error) log(`ERROR cancelación ${evCrear.solicitudId}: ${error.message}`);
      else log(`${colaborador.codigo}: canceló su propia solicitud aprobada`);
      return;
    }
  }

  // --- Reloj: desde dónde seguimos ---
  const { data: relojActual } = await admin.from("_reloj_simulado").select("fecha").maybeSingle();
  const desde = relojActual?.fecha ? sumarDias(relojActual.fecha as string, 1) : INICIO_SIMULACION;

  if (desde > argHasta) {
    log(`El reloj ya está en ${relojActual?.fecha}; no hay nada nuevo que avanzar hasta ${argHasta}.`);
    return;
  }

  log(`Avanzando el reloj simulado de QA: ${desde} -> ${argHasta}`);

  for (const fecha of rangoFechas(desde, argHasta)) {
    const { error: errReloj } = await admin.rpc("avanzar_reloj_simulado", { p_fecha: fecha });
    if (errReloj) throw new Error(`avanzar_reloj_simulado(${fecha}): ${errReloj.message}`);

    const dia = Number(fecha.slice(8, 10));
    if (dia === 1) {
      const { error } = await admin.rpc("generar_devengo_mensual");
      if (error) log(`ERROR generar_devengo_mensual en ${fecha}: ${error.message}`);
      else log(`[cron] generar_devengo_mensual() ejecutado (${fecha})`);
    }
    {
      const { error } = await admin.rpc("generar_descanso_vacaciones");
      if (error) log(`ERROR generar_descanso_vacaciones en ${fecha}: ${error.message}`);
    }

    const eventosDelDia = plan.eventos.filter((e) => e.fecha === fecha && !e.ejecutado);
    for (const ev of eventosDelDia) {
      try {
        await ejecutarEvento(ev);
      } catch (err) {
        // Un colaborador del plan puede haber sido dado de baja (renuncia
        // inyectada manualmente) entre la generación del plan y la fecha de
        // este evento -- en ese caso ya no puede actuar (cuenta baneada), lo
        // cual es exactamente el comportamiento correcto a nivel de
        // producto. Se registra y se sigue, en vez de tumbar toda la
        // simulación por una acción que de verdad ya no podía ocurrir.
        log(`Evento omitido (${ev.tipo}, ${porId.get(ev.colaboradorId)?.codigo ?? ev.colaboradorId}, ${ev.fecha}): ${(err as Error).message}`);
      }
      ev.ejecutado = true;
    }
    guardarPlan(plan);
  }

  log(`Listo. Reloj simulado quedó en ${argHasta}.`);
}

main().catch((e) => {
  console.error("Error general:", e);
  process.exit(1);
});
