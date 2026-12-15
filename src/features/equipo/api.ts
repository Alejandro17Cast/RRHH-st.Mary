import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";
import { notificarDecisionSolicitud } from "../../lib/notificaciones";
import { aFechaISO } from "../../utils/format";

export type MiembroEquipo = {
  id: string;
  nombre: string;
  codigo: string;
  tipoPersonalNombre: string;
  fotoUrl: string | null;
  saldo: number;
};

// La tabla `colaboradores` solo deja ver la fila propia (o todas, si eres
// RRHH) — para el equipo de un encargado de área real se usa
// `colaboradores_directorio` (nombre/código/tipo/foto, sin campos sensibles)
// y la función `saldo_de_mi_equipo()`, que internamente ya filtra por el área
// (o áreas delegadas) de quien llama.
export async function obtenerMiEquipo(miId: string): Promise<MiembroEquipo[]> {
  const { data: yo, error: errorYo } = await supabase
    .from("colaboradores_directorio")
    .select("area_nombre")
    .eq("id", miId)
    .single();

  if (errorYo) throw errorYo;

  const hoy = aFechaISO();
  const { data: delegacionesActivas, error: errorDeleg } = await supabase
    .from("delegaciones_aprobacion")
    .select("areas(nombre)")
    .eq("delegado_id", miId)
    .lte("fecha_inicio", hoy)
    .gte("fecha_fin", hoy);

  if (errorDeleg) throw errorDeleg;

  const areaNombres = new Set(
    [
      yo.area_nombre,
      ...(delegacionesActivas ?? []).map(
        (d) => unoDeRelacion(d.areas as { nombre: string } | { nombre: string }[] | null)?.nombre
      ),
    ].filter((n): n is string => Boolean(n))
  );

  if (areaNombres.size === 0) return [];

  const { data: directorio, error } = await supabase
    .from("colaboradores_directorio")
    .select("id, nombre, codigo, tipo_personal_nombre, foto_url, area_nombre")
    .neq("id", miId);

  if (error) throw error;

  const miEquipo = (directorio ?? []).filter((c) => areaNombres.has(c.area_nombre));
  if (miEquipo.length === 0) return [];

  const { data: saldos, error: errorSaldos } = await supabase.rpc("saldo_de_mi_equipo");
  if (errorSaldos) throw errorSaldos;

  const saldoPorId = new Map(
    ((saldos ?? []) as { colaborador_id: string; saldo_actual: number }[]).map((s) => [
      s.colaborador_id,
      s.saldo_actual,
    ])
  );

  return miEquipo.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    codigo: c.codigo ?? "—",
    tipoPersonalNombre: c.tipo_personal_nombre ?? "—",
    fotoUrl: c.foto_url,
    saldo: saldoPorId.get(c.id) ?? 0,
  }));
}

function calcularRangoAusencia(
  tipo: "VACACIONES" | "PERMISO" | "SUBSIDIO",
  fechaInicio: string | null,
  fechaFin: string | null,
  fechaPermiso: string | null,
  duracion: string | null,
  fechaRegreso: string | null
): { inicio: string; fin: string } {
  // Un subsidio (reposo INSS) reutiliza fecha_inicio/fecha_fin igual que
  // vacaciones — no pasa por fecha_permiso.
  if (tipo === "VACACIONES" || tipo === "SUBSIDIO") {
    if (!fechaInicio || !fechaFin) {
      throw new Error("Solicitud de vacaciones o subsidio sin fecha de inicio o fin.");
    }
    return { inicio: fechaInicio, fin: fechaFin };
  }

  if (!fechaPermiso) {
    throw new Error("Solicitud de permiso sin fecha.");
  }

  if (duracion === "VARIOS_DIAS" && fechaRegreso) {
    const regreso = new Date(fechaRegreso);
    if (Number.isNaN(regreso.getTime())) {
      throw new Error("Fecha de regreso inválida en la solicitud de permiso.");
    }
    regreso.setDate(regreso.getDate() - 1);
    return { inicio: fechaPermiso, fin: regreso.toISOString().slice(0, 10) };
  }

  return { inicio: fechaPermiso, fin: fechaPermiso };
}

export type SolicitudPendienteEquipo = {
  id: string;
  colaboradorId: string;
  colaboradorNombre: string;
  tipo: "VACACIONES" | "PERMISO";
  fechaInicio: string | null;
  fechaFin: string | null;
  diasSolicitados: number | null;
  fechaPermiso: string | null;
  duracion: string | null;
  fechaRegreso: string | null;
  motivoPermiso: string | null;
  observaciones: string | null;
  creadoEn: string;
};

export async function obtenerSolicitudesPendientesEquipo(): Promise<SolicitudPendienteEquipo[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "id, colaborador_id, tipo, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, duracion, fecha_regreso, motivo_permiso, observaciones, creado_en, colaboradores!solicitudes_colaborador_id_fkey(nombre)"
    )
    .eq("estado", "PENDIENTE")
    .order("creado_en", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((s) => ({
    id: s.id,
    colaboradorId: s.colaborador_id,
    colaboradorNombre:
      unoDeRelacion(s.colaboradores as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    tipo: s.tipo,
    fechaInicio: s.fecha_inicio,
    fechaFin: s.fecha_fin,
    diasSolicitados: s.dias_solicitados,
    fechaPermiso: s.fecha_permiso,
    duracion: s.duracion,
    fechaRegreso: s.fecha_regreso,
    motivoPermiso: s.motivo_permiso,
    observaciones: s.observaciones,
    creadoEn: s.creado_en,
  }));
}

export async function aprobarSolicitudArea(solicitudId: string) {
  if (!solicitudId) {
    throw new Error("Falta el identificador de la solicitud.");
  }

  const { error } = await supabase
    .from("solicitudes")
    .update({ estado: "APROBADA_AREA" })
    .eq("id", solicitudId);
  if (error) throw error;
  void notificarDecisionSolicitud(solicitudId, { aprobada: true, quienDecide: "AREA" });
}

export async function rechazarSolicitudArea(solicitudId: string, motivo: string) {
  if (!solicitudId) {
    throw new Error("Falta el identificador de la solicitud.");
  }

  const motivoLimpio = motivo.trim();
  if (!motivoLimpio) {
    throw new Error("El motivo del rechazo no puede estar vacío.");
  }

  const { error } = await supabase
    .from("solicitudes")
    .update({ estado: "RECHAZADA", motivo_rechazo: motivoLimpio })
    .eq("id", solicitudId);
  if (error) throw error;
  void notificarDecisionSolicitud(solicitudId, { aprobada: false, quienDecide: "AREA", motivoRechazo: motivoLimpio });
}

export type AusenciaEquipo = {
  colaboradorNombre: string;
  fechaInicio: string;
  fechaFin: string;
};

export async function obtenerAusenciasAprobadasEquipo(): Promise<AusenciaEquipo[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "tipo, fecha_inicio, fecha_fin, fecha_permiso, duracion, fecha_regreso, colaboradores!solicitudes_colaborador_id_fkey(nombre)"
    )
    .in("estado", ["APROBADA_AREA", "APROBADA"]);

  if (error) throw error;

  return (data ?? []).map((s) => {
    const nombre =
      unoDeRelacion(s.colaboradores as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—";
    const rango = calcularRangoAusencia(
      s.tipo,
      s.fecha_inicio,
      s.fecha_fin,
      s.fecha_permiso,
      s.duracion,
      s.fecha_regreso
    );
    return { colaboradorNombre: nombre, fechaInicio: rango.inicio, fechaFin: rango.fin };
  });
}

export { calcularRangoAusencia };

export function buscarChoques(fechaInicio: string, fechaFin: string, ausencias: AusenciaEquipo[]) {
  return ausencias.filter((a) => !(a.fechaFin < fechaInicio || a.fechaInicio > fechaFin));
}

export type InfoArea = {
  id: string;
  nombre: string;
  minimoPersonal: number | null;
  totalColaboradores: number;
};

export async function obtenerMiArea(miId: string): Promise<InfoArea | null> {
  const { data: miColaborador, error: errorYo } = await supabase
    .from("colaboradores")
    .select("area_id, areas(nombre, minimo_personal)")
    .eq("id", miId)
    .single();

  if (errorYo) throw errorYo;
  if (!miColaborador.area_id) return null;

  const area = unoDeRelacion(
    miColaborador.areas as
      | { nombre: string; minimo_personal: number | null }
      | { nombre: string; minimo_personal: number | null }[]
      | null
  );

  const { count, error: errorCount } = await supabase
    .from("colaboradores")
    .select("id", { count: "exact", head: true })
    .eq("area_id", miColaborador.area_id)
    .eq("activo", true);

  if (errorCount) throw errorCount;

  return {
    id: miColaborador.area_id,
    nombre: area?.nombre ?? "—",
    minimoPersonal: area?.minimo_personal ?? null,
    totalColaboradores: count ?? 0,
  };
}

export type Delegacion = {
  id: string;
  delegadoNombre: string;
  fechaInicio: string;
  fechaFin: string;
};

export async function obtenerMisDelegaciones(miId: string): Promise<Delegacion[]> {
  const { data, error } = await supabase
    .from("delegaciones_aprobacion")
    .select("id, fecha_inicio, fecha_fin, colaboradores!delegaciones_aprobacion_delegado_id_fkey(nombre)")
    .eq("encargado_id", miId)
    .order("fecha_inicio", { ascending: false });

  if (error) throw error;

  return (data ?? []).map((d) => ({
    id: d.id,
    delegadoNombre:
      unoDeRelacion(d.colaboradores as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    fechaInicio: d.fecha_inicio,
    fechaFin: d.fecha_fin,
  }));
}

export async function crearDelegacion(input: {
  encargadoId: string;
  areaId: string;
  delegadoId: string;
  fechaInicio: string;
  fechaFin: string;
}) {
  const { encargadoId, areaId, delegadoId, fechaInicio, fechaFin } = input;

  if (!encargadoId || !areaId || !delegadoId || !fechaInicio || !fechaFin) {
    throw new Error("Faltan datos para crear la delegación.");
  }

  if (delegadoId === encargadoId) {
    throw new Error("No puedes delegar la aprobación en ti mismo.");
  }

  if (Number.isNaN(new Date(fechaInicio).getTime()) || Number.isNaN(new Date(fechaFin).getTime())) {
    throw new Error("Las fechas de la delegación no son válidas.");
  }

  if (fechaFin < fechaInicio) {
    throw new Error("La fecha de fin no puede ser anterior a la fecha de inicio.");
  }

  const { error } = await supabase.from("delegaciones_aprobacion").insert({
    encargado_id: encargadoId,
    area_id: areaId,
    delegado_id: delegadoId,
    fecha_inicio: fechaInicio,
    fecha_fin: fechaFin,
  });
  if (error) throw error;
}

export async function eliminarDelegacion(id: string) {
  if (!id) {
    throw new Error("Falta el identificador de la delegación.");
  }

  const { error } = await supabase.from("delegaciones_aprobacion").delete().eq("id", id);
  if (error) throw error;
}