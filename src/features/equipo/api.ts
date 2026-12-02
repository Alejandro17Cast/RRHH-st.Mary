import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";

export type MiembroEquipo = {
  id: string;
  nombre: string;
  codigo: string;
  tipoPersonalNombre: string;
  saldo: number;
};

export async function obtenerMiEquipo(miId: string): Promise<MiembroEquipo[]> {
  const { data: colaboradores, error } = await supabase
    .from("colaboradores")
    .select("id, nombre, codigo, tipos_personal(nombre)")
    .neq("id", miId);

  if (error) throw error;
  if (!colaboradores || colaboradores.length === 0) return [];

  const ids = colaboradores.map((c) => c.id);

  const { data: saldos, error: errorSaldos } = await supabase
    .from("saldo_vacaciones")
    .select("colaborador_id, saldo_actual")
    .in("colaborador_id", ids);

  if (errorSaldos) throw errorSaldos;

  const saldoPorId = new Map((saldos ?? []).map((s) => [s.colaborador_id, s.saldo_actual]));

  return colaboradores.map((c) => ({
    id: c.id,
    nombre: c.nombre,
    codigo: c.codigo,
    tipoPersonalNombre:
      unoDeRelacion(c.tipos_personal as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    saldo: saldoPorId.get(c.id) ?? 0,
  }));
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
  motivoPermiso: string | null;
  observaciones: string | null;
  creadoEn: string;
};

export async function obtenerSolicitudesPendientesEquipo(): Promise<SolicitudPendienteEquipo[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "id, colaborador_id, tipo, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, duracion, motivo_permiso, observaciones, creado_en, colaboradores!solicitudes_colaborador_id_fkey(nombre)"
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
    motivoPermiso: s.motivo_permiso,
    observaciones: s.observaciones,
    creadoEn: s.creado_en,
  }));
}

export async function aprobarSolicitudArea(solicitudId: string) {
  const { error } = await supabase
    .from("solicitudes")
    .update({ estado: "APROBADA_AREA" })
    .eq("id", solicitudId);
  if (error) throw error;
}

export async function rechazarSolicitudArea(solicitudId: string, motivo: string) {
  const { error } = await supabase
    .from("solicitudes")
    .update({ estado: "RECHAZADA", motivo_rechazo: motivo })
    .eq("id", solicitudId);
  if (error) throw error;
}

export type AusenciaEquipo = {
  colaboradorNombre: string;
  fechaInicio: string;
  fechaFin: string;
};

export async function obtenerVacacionesAprobadasEquipo(): Promise<AusenciaEquipo[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select("fecha_inicio, fecha_fin, colaboradores!solicitudes_colaborador_id_fkey(nombre)")
    .eq("tipo", "VACACIONES")
    .in("estado", ["APROBADA_AREA", "APROBADA"]);

  if (error) throw error;

  return (data ?? []).map((s) => ({
    colaboradorNombre:
      unoDeRelacion(s.colaboradores as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    fechaInicio: s.fecha_inicio!,
    fechaFin: s.fecha_fin!,
  }));
}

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
  const { error } = await supabase.from("delegaciones_aprobacion").insert({
    encargado_id: input.encargadoId,
    area_id: input.areaId,
    delegado_id: input.delegadoId,
    fecha_inicio: input.fechaInicio,
    fecha_fin: input.fechaFin,
  });
  if (error) throw error;
}

export async function eliminarDelegacion(id: string) {
  const { error } = await supabase.from("delegaciones_aprobacion").delete().eq("id", id);
  if (error) throw error;
}