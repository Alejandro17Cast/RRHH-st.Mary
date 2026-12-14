import type { Solicitud } from "../formulario/api";
import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";
import type { RolColaborador } from "../colaboradores/api";
import { notificarDecisionSolicitud } from "../../lib/notificaciones";
export type PanelGeneral = {
  totalDiasAcumulados: number;
  personasFueraHoy: number;
  solicitudesPendientes: number;
  porTipoPersonal: { nombre: string; total: number }[];
  porArea: { nombre: string; total: number }[];
};

export async function obtenerPanelGeneral(): Promise<PanelGeneral> {
  const hoy = new Date().toISOString().slice(0, 10);

  const [colaboradoresRes, saldosRes, fueraHoyRes, pendientesRes] = await Promise.all([
    supabase.from("colaboradores").select("id, tipos_personal(nombre), areas(nombre)").eq("activo", true),
    supabase.from("saldo_vacaciones").select("colaborador_id, saldo_actual"),
    supabase
      .from("solicitudes")
      .select("id", { count: "exact", head: true })
      .eq("tipo", "VACACIONES")
      .eq("estado", "APROBADA")
      .lte("fecha_inicio", hoy)
      .gte("fecha_fin", hoy),
    supabase
      .from("solicitudes")
      .select("id", { count: "exact", head: true })
      .in("estado", ["PENDIENTE", "APROBADA_AREA"]),
  ]);

  if (colaboradoresRes.error) throw colaboradoresRes.error;
  if (saldosRes.error) throw saldosRes.error;
  if (fueraHoyRes.error) throw fueraHoyRes.error;
  if (pendientesRes.error) throw pendientesRes.error;

  const saldoPorId = new Map((saldosRes.data ?? []).map((s) => [s.colaborador_id, s.saldo_actual]));

  const porTipoMap = new Map<string, number>();
  const porAreaMap = new Map<string, number>();
  let totalDiasAcumulados = 0;

  for (const c of colaboradoresRes.data ?? []) {
    const saldo = saldoPorId.get(c.id) ?? 0;
    totalDiasAcumulados += saldo;

    const tipoNombre =
      unoDeRelacion(c.tipos_personal as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "Sin tipo";
    porTipoMap.set(tipoNombre, (porTipoMap.get(tipoNombre) ?? 0) + saldo);

    const areaNombre =
      unoDeRelacion(c.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "Sin área";
    porAreaMap.set(areaNombre, (porAreaMap.get(areaNombre) ?? 0) + saldo);
  }

  return {
    totalDiasAcumulados: Math.round(totalDiasAcumulados * 100) / 100,
    personasFueraHoy: fueraHoyRes.count ?? 0,
    solicitudesPendientes: pendientesRes.count ?? 0,
    porTipoPersonal: Array.from(porTipoMap.entries()).map(([nombre, total]) => ({
      nombre,
      total: Math.round(total * 100) / 100,
    })),
    porArea: Array.from(porAreaMap.entries()).map(([nombre, total]) => ({
      nombre,
      total: Math.round(total * 100) / 100,
    })),
  };
}

export type SolicitudParaRRHH = {
  id: string;
  colaboradorId: string;
  colaboradorNombre: string;
  areaNombre: string;
  tipo: "VACACIONES" | "PERMISO";
  estado: "PENDIENTE" | "APROBADA_AREA";
  fechaInicio: string | null;
  fechaFin: string | null;
  diasSolicitados: number | null;
  fechaPermiso: string | null;
  duracion: string | null;
  motivoPermiso: string | null;
  observaciones: string | null;
  creadoEn: string;
};

export async function obtenerSolicitudesParaRRHH(): Promise<SolicitudParaRRHH[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "id, colaborador_id, tipo, estado, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, duracion, motivo_permiso, observaciones, creado_en, colaboradores!solicitudes_colaborador_id_fkey(nombre, areas(nombre))"
    )
    .in("estado", ["PENDIENTE", "APROBADA_AREA"])
    .order("creado_en", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((s) => {
    const colaborador = unoDeRelacion(
      s.colaboradores as
        | { nombre: string; areas: { nombre: string } | { nombre: string }[] | null }
        | { nombre: string; areas: { nombre: string } | { nombre: string }[] | null }[]
        | null
    );
    const area = colaborador ? unoDeRelacion(colaborador.areas) : null;

    return {
      id: s.id,
      colaboradorId: s.colaborador_id,
      colaboradorNombre: colaborador?.nombre ?? "—",
      areaNombre: area?.nombre ?? "—",
      tipo: s.tipo,
      estado: s.estado,
      fechaInicio: s.fecha_inicio,
      fechaFin: s.fecha_fin,
      diasSolicitados: s.dias_solicitados,
      fechaPermiso: s.fecha_permiso,
      duracion: s.duracion,
      motivoPermiso: s.motivo_permiso,
      observaciones: s.observaciones,
      creadoEn: s.creado_en,
    };
  });
}

export async function aprobarSolicitudFinal(id: string) {
  const { error } = await supabase.from("solicitudes").update({ estado: "APROBADA" }).eq("id", id);
  if (error) throw error;
  void notificarDecisionSolicitud(id, { aprobada: true, quienDecide: "RRHH" });
}

export async function rechazarSolicitudFinal(id: string, motivo: string) {
  const { error } = await supabase
    .from("solicitudes")
    .update({ estado: "RECHAZADA", motivo_rechazo: motivo })
    .eq("id", id);
  if (error) throw error;
  void notificarDecisionSolicitud(id, { aprobada: false, quienDecide: "RRHH", motivoRechazo: motivo });
}

export async function registrarAjusteSaldo(colaboradorId: string, cantidad: number, motivo: string) {
  const { error } = await supabase.from("movimientos_vacaciones").insert({
    colaborador_id: colaboradorId,
    tipo: "AJUSTE",
    cantidad,
    fecha: new Date().toISOString().slice(0, 10),
    descripcion: motivo,
  });
  if (error) throw error;
}

function esFechaValida(fecha: string) {
  return !Number.isNaN(new Date(fecha).getTime());
}

// Un subsidio (reposo médico INSS) lo registra RRHH a partir del soporte que
// el colaborador entrega — no pasa por aprobación de área, así que entra
// directo como APROBADA. "Vigente" / "Culminado" no se guarda: se calcula
// comparando fecha_fin con hoy donde se necesite mostrar.
export async function crearSolicitudSubsidio(input: {
  colaboradorId: string;
  fechaInicio: string;
  fechaFin: string;
  constanciaRecibida: boolean;
  observaciones: string;
}) {
  const { colaboradorId, fechaInicio, fechaFin, constanciaRecibida } = input;
  const observaciones = input.observaciones.trim();

  if (!colaboradorId) {
    throw new Error("Selecciona el colaborador.");
  }
  if (!fechaInicio || !fechaFin) {
    throw new Error("Completa el período del subsidio.");
  }
  if (!esFechaValida(fechaInicio) || !esFechaValida(fechaFin)) {
    throw new Error("Las fechas del subsidio no son válidas.");
  }
  if (fechaFin < fechaInicio) {
    throw new Error("La fecha de fin no puede ser anterior a la fecha de inicio.");
  }

  const { error } = await supabase.from("solicitudes").insert({
    colaborador_id: colaboradorId,
    tipo: "SUBSIDIO",
    estado: "APROBADA",
    fecha_inicio: fechaInicio,
    fecha_fin: fechaFin,
    constancia_recibida: constanciaRecibida,
    observaciones: observaciones || null,
  });

  if (error) throw error;
}

/** Días calendario inclusivos del período — un subsidio INSS no excluye fines de semana ni feriados. */
export function diasSubsidio(fechaInicio: string | null, fechaFin: string | null): number {
  if (!fechaInicio || !fechaFin) return 0;
  const ms = new Date(fechaFin).getTime() - new Date(fechaInicio).getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24)) + 1;
}

export function estaVigenteSubsidio(fechaFin: string | null): boolean {
  if (!fechaFin) return false;
  const hoy = new Date().toISOString().slice(0, 10);
  return fechaFin >= hoy;
}

export type AusenciaColegio = {
  colaboradorNombre: string;
  areaNombre: string;
  tipoPersonalNombre: string;
  fechaInicio: string;
  fechaFin: string;
};

export async function obtenerVacacionesAprobadasColegio(): Promise<AusenciaColegio[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "fecha_inicio, fecha_fin, colaboradores!solicitudes_colaborador_id_fkey(nombre, tipos_personal(nombre), areas(nombre))"
    )
    .eq("tipo", "VACACIONES")
    .in("estado", ["APROBADA_AREA", "APROBADA"]);

  if (error) throw error;

  return (data ?? []).map((s) => {
    const colaborador = unoDeRelacion(
      s.colaboradores as
        | {
            nombre: string;
            tipos_personal: { nombre: string } | { nombre: string }[] | null;
            areas: { nombre: string } | { nombre: string }[] | null;
          }
        | {
            nombre: string;
            tipos_personal: { nombre: string } | { nombre: string }[] | null;
            areas: { nombre: string } | { nombre: string }[] | null;
          }[]
        | null
    );
    const area = colaborador ? unoDeRelacion(colaborador.areas) : null;
    const tipo = colaborador ? unoDeRelacion(colaborador.tipos_personal) : null;

    return {
      colaboradorNombre: colaborador?.nombre ?? "—",
      areaNombre: area?.nombre ?? "—",
      tipoPersonalNombre: tipo?.nombre ?? "—",
      fechaInicio: s.fecha_inicio!,
      fechaFin: s.fecha_fin!,
    };
  });
}

export type DetalleColaborador = {
  id: string;
  codigo: string;
  nombre: string;
  cargo: string | null;
  correo: string;
  rol: RolColaborador;
  activo: boolean;
  tipoPersonalNombre: string;
  areaNombre: string;
  jefeNombre: string | null;
  saldo: number;
};

export async function obtenerDetalleColaborador(id: string): Promise<DetalleColaborador> {
  const { data, error } = await supabase
    .from("colaboradores")
    .select(
      "id, codigo, nombre, cargo, correo, rol, activo, tipos_personal(nombre), areas(nombre), jefe:jefe_inmediato_id(nombre)"
    )
    .eq("id", id)
    .single();
  if (error) throw error;

  const { data: saldoData, error: errorSaldo } = await supabase
    .from("saldo_vacaciones")
    .select("saldo_actual")
    .eq("colaborador_id", id)
    .maybeSingle();
  if (errorSaldo) throw errorSaldo;

  return {
    id: data.id,
    codigo: data.codigo,
    nombre: data.nombre,
    cargo: data.cargo,
    correo: data.correo,
    rol: data.rol,
    activo: data.activo,
    tipoPersonalNombre:
      unoDeRelacion(data.tipos_personal as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    areaNombre: unoDeRelacion(data.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    jefeNombre: unoDeRelacion(data.jefe as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
    saldo: saldoData?.saldo_actual ?? 0,
  };
}

export type MovimientoHistorial = {
  id: string;
  tipo: string;
  cantidad: number;
  fecha: string;
  descripcion: string | null;
};

export async function obtenerHistorialMovimientos(id: string): Promise<MovimientoHistorial[]> {
  const { data, error } = await supabase
    .from("movimientos_vacaciones")
    .select("id, tipo, cantidad, fecha, descripcion")
    .eq("colaborador_id", id)
    .order("fecha", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type SolicitudHistorial = {
  id: string;
  tipo: string;
  estado: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  diasSolicitados: number | null;
  fechaPermiso: string | null;
  motivoRechazo: string | null;
  creadoEn: string;
};

export async function obtenerHistorialSolicitudes(id: string): Promise<SolicitudHistorial[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select("id, tipo, estado, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, motivo_rechazo, creado_en")
    .eq("colaborador_id", id)
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.id,
    tipo: s.tipo,
    estado: s.estado,
    fechaInicio: s.fecha_inicio,
    fechaFin: s.fecha_fin,
    diasSolicitados: s.dias_solicitados,
    fechaPermiso: s.fecha_permiso,
    motivoRechazo: s.motivo_rechazo,
    creadoEn: s.creado_en,
  }));
}

export type CambioHistorial = {
  id: string;
  campo: "AREA" | "ROL";
  valorAnterior: string;
  valorNuevo: string;
  cambiadoEn: string;
};

export async function obtenerHistorialCambios(id: string): Promise<CambioHistorial[]> {
  const { data, error } = await supabase
    .from("historial_colaborador")
    .select("id, campo, valor_anterior, valor_nuevo, cambiado_en")
    .eq("colaborador_id", id)
    .order("cambiado_en", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((h) => ({
    id: h.id,
    campo: h.campo,
    valorAnterior: h.valor_anterior,
    valorNuevo: h.valor_nuevo,
    cambiadoEn: h.cambiado_en,
  }));
}

export type NotaInterna = {
  id: string;
  nota: string;
  creadoEn: string;
};

export async function obtenerNotasInternas(id: string): Promise<NotaInterna[]> {
  const { data, error } = await supabase
    .from("notas_internas")
    .select("id, nota, creado_en")
    .eq("colaborador_id", id)
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((n) => ({ id: n.id, nota: n.nota, creadoEn: n.creado_en }));
}

export async function crearNotaInterna(colaboradorId: string, nota: string) {
  const { error } = await supabase.from("notas_internas").insert({ colaborador_id: colaboradorId, nota });
  if (error) throw error;
}

export async function eliminarNotaInterna(id: string) {
  const { error } = await supabase.from("notas_internas").delete().eq("id", id);
  if (error) throw error;
}

// Reutiliza el tipo `Solicitud` tal cual (snake_case) para poder pasar el
// objeto directo a `imprimirSolicitud` sin adaptador; solo se le agregan los
// datos de despliegue (nombre, área, cargo, jefe) que viven en `colaboradores`.
export type SolicitudCompleta = Solicitud & {
  colaboradorNombre: string;
  areaNombre: string;
  cargo: string | null;
  jefeNombre: string | null;
};

export async function obtenerTodasLasSolicitudes(): Promise<SolicitudCompleta[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "id, colaborador_id, tipo, estado, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, hora_inicio, hora_fin, duracion, fecha_regreso, motivo_permiso, motivo_otro, observaciones, constancia_recibida, creado_en, colaboradores!solicitudes_colaborador_id_fkey(nombre, cargo, areas(nombre), jefe:jefe_inmediato_id(nombre))"
    )
    .order("creado_en", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((s) => {
    const colaborador = unoDeRelacion(
      s.colaboradores as
        | {
            nombre: string;
            cargo: string | null;
            areas: { nombre: string } | { nombre: string }[] | null;
            jefe: { nombre: string } | { nombre: string }[] | null;
          }
        | {
            nombre: string;
            cargo: string | null;
            areas: { nombre: string } | { nombre: string }[] | null;
            jefe: { nombre: string } | { nombre: string }[] | null;
          }[]
        | null
    );
    const area = colaborador ? unoDeRelacion(colaborador.areas) : null;
    const jefe = colaborador ? unoDeRelacion(colaborador.jefe) : null;

    return {
      id: s.id,
      colaborador_id: s.colaborador_id,
      tipo: s.tipo,
      estado: s.estado,
      fecha_inicio: s.fecha_inicio,
      fecha_fin: s.fecha_fin,
      dias_solicitados: s.dias_solicitados,
      fecha_permiso: s.fecha_permiso,
      hora_inicio: s.hora_inicio,
      hora_fin: s.hora_fin,
      duracion: s.duracion,
      fecha_regreso: s.fecha_regreso,
      motivo_permiso: s.motivo_permiso,
      motivo_otro: s.motivo_otro,
      observaciones: s.observaciones,
      constancia_recibida: s.constancia_recibida,
      creado_en: s.creado_en,
      colaboradorNombre: colaborador?.nombre ?? "—",
      areaNombre: area?.nombre ?? "—",
      cargo: colaborador?.cargo ?? null,
      jefeNombre: jefe?.nombre ?? null,
    };
  });
}

// ---------------------------------------------------------------------------
// Revisión de evaluaciones de desempeño (pestaña "Evaluaciones" del Panel RRHH)
// ---------------------------------------------------------------------------

export type FilaRevisionEvaluacion = {
  colaboradorId: string;
  nombre: string;
  codigo: string;
  areaNombre: string;
  categoriaEvaluacionNombre: string | null;
  autoevaluacionId: string | null;
  evaluacionEncargadoId: string | null;
  evaluacionJefeId: string | null;
};

export async function obtenerRevisionEvaluaciones(
  periodoId: string,
  areaId: string
): Promise<FilaRevisionEvaluacion[]> {
  let consultaColaboradores = supabase
    .from("colaboradores")
    .select("id, nombre, codigo, areas(nombre), categorias_evaluacion(nombre)")
    .eq("activo", true)
    .order("nombre");

  if (areaId) consultaColaboradores = consultaColaboradores.eq("area_id", areaId);

  const { data: colaboradores, error } = await consultaColaboradores;
  if (error) throw error;
  if (!colaboradores || colaboradores.length === 0) return [];

  const ids = colaboradores.map((c) => c.id);
  const { data: respuestas, error: errorRespuestas } = await supabase
    .from("respuestas_evaluacion")
    .select("id, colaborador_evaluado_id, colaborador_evaluador_id, formularios_evaluacion(modo)")
    .eq("periodo_id", periodoId)
    .or(`colaborador_evaluado_id.in.(${ids.join(",")}),colaborador_evaluador_id.in.(${ids.join(",")})`);
  if (errorRespuestas) throw errorRespuestas;

  const autoPorEvaluado = new Map<string, string>();
  const encargadoPorEvaluado = new Map<string, string>();
  const jefePorEvaluador = new Map<string, string>();

  for (const r of respuestas ?? []) {
    const modo = unoDeRelacion(
      r.formularios_evaluacion as { modo: string } | { modo: string }[] | null
    )?.modo;
    if (modo === "AUTOEVALUACION") autoPorEvaluado.set(r.colaborador_evaluado_id, r.id);
    if (modo === "EVALUACION_ENCARGADO") encargadoPorEvaluado.set(r.colaborador_evaluado_id, r.id);
    if (modo === "EVALUACION_JEFE") jefePorEvaluador.set(r.colaborador_evaluador_id, r.id);
  }

  return colaboradores.map((c) => ({
    colaboradorId: c.id,
    nombre: c.nombre,
    codigo: c.codigo,
    areaNombre: unoDeRelacion(c.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    categoriaEvaluacionNombre:
      unoDeRelacion(c.categorias_evaluacion as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
    autoevaluacionId: autoPorEvaluado.get(c.id) ?? null,
    evaluacionEncargadoId: encargadoPorEvaluado.get(c.id) ?? null,
    evaluacionJefeId: jefePorEvaluador.get(c.id) ?? null,
  }));
}