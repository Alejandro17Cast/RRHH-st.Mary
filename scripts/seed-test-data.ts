import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.local" });

const supabaseUrl = process.env.SUPABASE_URL;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

console.log("SUPABASE_URL cargada:", Boolean(supabaseUrl));
console.log("SERVICE_ROLE_KEY cargada:", Boolean(serviceRoleKey));
console.log("Primeros caracteres de la clave:", serviceRoleKey?.slice(0, 15));

if (!supabaseUrl || !serviceRoleKey) {
  throw new Error("Define SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY en tu .env.local antes de correr esto.");
}

const supabase = createClient(supabaseUrl, serviceRoleKey);

type NuevoColaborador = {
  email: string;
  password: string;
  nombre: string;
  codigo: string;
  cargo: string;
  tipoPersonalNombre: "Académico" | "Administrativo";
  areaNombre: string;
  rol: "ENCARGADO_AREA" | "PERSONAL";
  jefeCorreo?: string;
};

const COLABORADORES: NuevoColaborador[] = [
  {
    email: "encargada.primaria@stmary.edu.ni",
    password: "stmary2026",
    nombre: "Encargada de Primaria (prueba)",
    codigo: "AC001",
    cargo: "Encargada de Área - Primaria",
    tipoPersonalNombre: "Académico",
    areaNombre: "Primaria",
    rol: "ENCARGADO_AREA",
  },
  {
    email: "maestra1.primaria@stmary.edu.ni",
    password: "stmary2026",
    nombre: "Maestra Uno Primaria (prueba)",
    codigo: "AC002",
    cargo: "Maestra de Primaria",
    tipoPersonalNombre: "Académico",
    areaNombre: "Primaria",
    rol: "PERSONAL",
    jefeCorreo: "encargada.primaria@stmary.edu.ni",
  },
  {
    email: "maestra2.primaria@stmary.edu.ni",
    password: "stmary2026",
    nombre: "Maestra Dos Primaria (prueba)",
    codigo: "AC003",
    cargo: "Maestra de Primaria",
    tipoPersonalNombre: "Académico",
    areaNombre: "Primaria",
    rol: "PERSONAL",
    jefeCorreo: "encargada.primaria@stmary.edu.ni",
  },
  {
    email: "conserje1@stmary.edu.ni",
    password: "stmary2026",
    nombre: "Conserje Uno (prueba)",
    codigo: "AD010",
    cargo: "Conserje",
    tipoPersonalNombre: "Administrativo",
    areaNombre: "Jardinería y Conserjería",
    rol: "PERSONAL",
  },
];

async function sembrarMovimientos(colaboradorId: string, diasPorAnio: number) {
  const mensual = Math.round((diasPorAnio / 12) * 100) / 100;
  const hoy = new Date();

  for (let i = 3; i >= 1; i--) {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth() - i, 1);
    await supabase.from("movimientos_vacaciones").insert({
      colaborador_id: colaboradorId,
      tipo: "DEVENGO",
      cantidad: mensual,
      fecha: fecha.toISOString().slice(0, 10),
      descripcion: `Devengo de prueba (${fecha.toLocaleDateString("es-NI")})`,
      creado_por: colaboradorId,
    });
  }
}

async function sembrarSolicitudAprobada(colaboradorId: string, fechaInicio: string, fechaFin: string) {
  const { data, error } = await supabase
    .from("solicitudes")
    .insert({ colaborador_id: colaboradorId, tipo: "VACACIONES", fecha_inicio: fechaInicio, fecha_fin: fechaFin })
    .select("id")
    .single();

  if (error || !data) {
    console.error("Error creando solicitud de prueba:", error?.message);
    return;
  }

  const { error: errorUpdate } = await supabase.from("solicitudes").update({ estado: "APROBADA" }).eq("id", data.id);
  if (errorUpdate) console.error("Error aprobando solicitud de prueba:", errorUpdate.message);
}

async function sembrarSolicitudPendiente(colaboradorId: string, fechaInicio: string, fechaFin: string) {
  const { error } = await supabase
    .from("solicitudes")
    .insert({ colaborador_id: colaboradorId, tipo: "VACACIONES", fecha_inicio: fechaInicio, fecha_fin: fechaFin });

  if (error) console.error("Error creando solicitud pendiente de prueba:", error.message);
}

async function main() {
  const { data: tipos } = await supabase.from("tipos_personal").select("id, nombre, dias_por_anio");
  const { data: areas } = await supabase.from("areas").select("id, nombre");

  const tipoPorNombre = new Map((tipos ?? []).map((t) => [t.nombre, t]));
  const areaPorNombre = new Map((areas ?? []).map((a) => [a.nombre, a.id]));
  const idPorCorreo = new Map<string, string>();

  for (const c of COLABORADORES) {
    const { data: creado, error: errorAuth } = await supabase.auth.admin.createUser({
      email: c.email,
      password: c.password,
      email_confirm: true,
    });

    if (errorAuth || !creado.user) {
      console.error(`Error creando ${c.email}:`, errorAuth?.message);
      continue;
    }

    idPorCorreo.set(c.email, creado.user.id);

    const tipoPersonal = tipoPorNombre.get(c.tipoPersonalNombre);
    const areaId = areaPorNombre.get(c.areaNombre);

    if (!tipoPersonal || !areaId) {
      console.error(`No se encontró tipo de personal o área para ${c.email}`);
      continue;
    }

    const { error: errorInsert } = await supabase.from("colaboradores").insert({
      id: creado.user.id,
      nombre: c.nombre,
      codigo: c.codigo,
      cargo: c.cargo,
      correo: c.email,
      tipo_personal_id: tipoPersonal.id,
      area_id: areaId,
      rol: c.rol,
      jefe_inmediato_id: c.jefeCorreo ? idPorCorreo.get(c.jefeCorreo) ?? null : null,
      activo: true,
    });

    if (errorInsert) {
      console.error(`Error insertando colaborador ${c.email}:`, errorInsert.message);
      continue;
    }

    await sembrarMovimientos(creado.user.id, tipoPersonal.dias_por_anio);
    console.log(`Creado: ${c.email} (${c.rol})`);
  }

  await supabase.from("areas").update({ minimo_personal: 2 }).eq("nombre", "Primaria");

  const hoy = new Date();
  const base = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 1);
  const dia = (n: number) => new Date(base.getFullYear(), base.getMonth(), n).toISOString().slice(0, 10);

  const maestra1 = idPorCorreo.get("maestra1.primaria@stmary.edu.ni");
  const maestra2 = idPorCorreo.get("maestra2.primaria@stmary.edu.ni");

  if (maestra2) await sembrarSolicitudAprobada(maestra2, dia(10), dia(15));
  if (maestra1) await sembrarSolicitudPendiente(maestra1, dia(12), dia(16));

  console.log("\nListo. Usuarios de prueba:");
  for (const c of COLABORADORES) {
    console.log(`  ${c.email} / ${c.password} — ${c.rol}`);
  }
}

main().catch((err) => {
  console.error("Error general:", err);
  process.exit(1);
});
