import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";

export type TipoPersonal = {
  id: string;
  nombre: string;
  diasPorAnio: number;
  prefijoCodigo: string | null;
  activo: boolean;
};

export async function obtenerTiposPersonal(): Promise<TipoPersonal[]> {
  const { data, error } = await supabase
    .from("tipos_personal")
    .select("id, nombre, dias_por_anio, prefijo_codigo, activo")
    .order("nombre");
  if (error) throw error;
  return (data ?? []).map((t) => ({
    id: t.id,
    nombre: t.nombre,
    diasPorAnio: t.dias_por_anio,
    prefijoCodigo: t.prefijo_codigo,
    activo: t.activo,
  }));
}

export async function actualizarTipoPersonal(
  id: string,
  cambios: { nombre: string; diasPorAnio: number; prefijoCodigo: string; activo: boolean }
) {
  const prefijo = cambios.prefijoCodigo.trim().toUpperCase();
  const { error } = await supabase
    .from("tipos_personal")
    .update({
      nombre: cambios.nombre,
      dias_por_anio: cambios.diasPorAnio,
      prefijo_codigo: prefijo || null,
      activo: cambios.activo,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function crearTipoPersonal(input: { nombre: string; diasPorAnio: number; prefijoCodigo: string }) {
  const prefijo = input.prefijoCodigo.trim().toUpperCase();
  const { error } = await supabase.from("tipos_personal").insert({
    nombre: input.nombre,
    dias_por_anio: input.diasPorAnio,
    prefijo_codigo: prefijo || null,
  });
  if (error) throw error;
}

export type Area = {
  id: string;
  nombre: string;
  minimoPersonal: number | null;
  activo: boolean;
};

export async function obtenerAreas(): Promise<Area[]> {
  const { data, error } = await supabase
    .from("areas")
    .select("id, nombre, minimo_personal, activo")
    .order("nombre");
  if (error) throw error;
  return (data ?? []).map((a) => ({
    id: a.id,
    nombre: a.nombre,
    minimoPersonal: a.minimo_personal,
    activo: a.activo,
  }));
}

export async function actualizarArea(
  id: string,
  cambios: { nombre: string; minimoPersonal: number | null; activo: boolean }
) {
  const { error } = await supabase
    .from("areas")
    .update({ nombre: cambios.nombre, minimo_personal: cambios.minimoPersonal, activo: cambios.activo })
    .eq("id", id);
  if (error) throw error;
}

export async function crearArea(nombre: string) {
  const { error } = await supabase.from("areas").insert({ nombre });
  if (error) throw error;
}

export type CategoriaEvaluacion = {
  id: string;
  nombre: string;
  activo: boolean;
};

export async function obtenerCategoriasEvaluacion(): Promise<CategoriaEvaluacion[]> {
  const { data, error } = await supabase.from("categorias_evaluacion").select("id, nombre, activo").order("nombre");
  if (error) throw error;
  return data ?? [];
}

export async function actualizarCategoriaEvaluacion(id: string, cambios: { nombre: string; activo: boolean }) {
  const { error } = await supabase.from("categorias_evaluacion").update(cambios).eq("id", id);
  if (error) throw error;
}

export async function crearCategoriaEvaluacion(nombre: string) {
  const { error } = await supabase.from("categorias_evaluacion").insert({ nombre });
  if (error) throw error;
}

export type PeriodoEvaluacion = {
  id: string;
  nombre: string;
  fechaInicio: string;
  fechaFin: string;
  activo: boolean;
};

export async function obtenerPeriodosEvaluacion(): Promise<PeriodoEvaluacion[]> {
  const { data, error } = await supabase
    .from("periodos_evaluacion")
    .select("id, nombre, fecha_inicio, fecha_fin, activo")
    .order("fecha_inicio", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((p) => ({
    id: p.id,
    nombre: p.nombre,
    fechaInicio: p.fecha_inicio,
    fechaFin: p.fecha_fin,
    activo: p.activo,
  }));
}

export async function actualizarPeriodoEvaluacion(id: string, cambios: { activo: boolean }) {
  const { error } = await supabase.from("periodos_evaluacion").update(cambios).eq("id", id);
  if (error) throw error;
}

export async function crearPeriodoEvaluacion(input: { nombre: string; fechaInicio: string; fechaFin: string }) {
  const { error } = await supabase
    .from("periodos_evaluacion")
    .insert({ nombre: input.nombre, fecha_inicio: input.fechaInicio, fecha_fin: input.fechaFin });
  if (error) throw error;
}

export type Feriado = {
  id: string;
  fecha: string;
  nombre: string;
};

export async function obtenerFeriados(): Promise<Feriado[]> {
  const { data, error } = await supabase.from("feriados").select("id, fecha, nombre").order("fecha");
  if (error) throw error;
  return data ?? [];
}

export async function crearFeriado(fecha: string, nombre: string) {
  const { error } = await supabase.from("feriados").insert({ fecha, nombre });
  if (error) throw error;
}

export async function eliminarFeriado(id: string) {
  const { error } = await supabase.from("feriados").delete().eq("id", id);
  if (error) throw error;
}
import { obtenerConfiguracionGeneral } from "../../lib/configuracion";
export { obtenerConfiguracionGeneral };

export async function actualizarConfiguracionGeneral(cambios: {
  limiteAcumulacionDias: number | null;
  diasEscalamiento: number | null;
}) {
  const { error } = await supabase
    .from("configuracion_general")
    .update({
      limite_acumulacion_dias: cambios.limiteAcumulacionDias,
      dias_escalamiento: cambios.diasEscalamiento,
    })
    .eq("id", true);
  if (error) throw error;
}

function diaAnterior(fecha: string): string {
  const d = new Date(`${fecha}T00:00:00`);
  d.setDate(d.getDate() - 1);
  return d.toISOString().slice(0, 10);
}

export type HorarioArea = {
  areaId: string;
  areaNombre: string;
  horaEntrada: string | null;
  horaSalida: string | null;
  vigenciaDesde: string | null;
};

export async function obtenerHorariosArea(): Promise<HorarioArea[]> {
  const [areasRes, horariosRes] = await Promise.all([
    supabase.from("areas").select("id, nombre").eq("activo", true).order("nombre"),
    supabase
      .from("horarios_area")
      .select("area_id, hora_entrada, hora_salida, vigencia_desde")
      .is("vigencia_hasta", null),
  ]);

  if (areasRes.error) throw areasRes.error;
  if (horariosRes.error) throw horariosRes.error;

  const horarioPorArea = new Map((horariosRes.data ?? []).map((h) => [h.area_id, h]));

  return (areasRes.data ?? []).map((a) => {
    const horario = horarioPorArea.get(a.id);
    return {
      areaId: a.id,
      areaNombre: a.nombre,
      horaEntrada: horario?.hora_entrada ?? null,
      horaSalida: horario?.hora_salida ?? null,
      vigenciaDesde: horario?.vigencia_desde ?? null,
    };
  });
}

export async function cambiarHorarioArea(
  areaId: string,
  cambios: { horaEntrada: string; horaSalida: string; vigenciaDesde: string }
) {
  const { data: vigente, error: errorVigente } = await supabase
    .from("horarios_area")
    .select("id, vigencia_desde")
    .eq("area_id", areaId)
    .is("vigencia_hasta", null)
    .maybeSingle();
  if (errorVigente) throw errorVigente;

  if (vigente) {
    if (vigente.vigencia_desde >= cambios.vigenciaDesde) {
      throw new Error("La nueva vigencia debe ser posterior a la del horario actual.");
    }
    const { error: errorCierre } = await supabase
      .from("horarios_area")
      .update({ vigencia_hasta: diaAnterior(cambios.vigenciaDesde) })
      .eq("id", vigente.id);
    if (errorCierre) throw errorCierre;
  }

  const { error: errorNuevo } = await supabase.from("horarios_area").insert({
    area_id: areaId,
    hora_entrada: cambios.horaEntrada,
    hora_salida: cambios.horaSalida,
    vigencia_desde: cambios.vigenciaDesde,
  });
  if (errorNuevo) throw errorNuevo;
}

export type HistorialHorarioArea = {
  id: string;
  horaEntrada: string;
  horaSalida: string;
  vigenciaDesde: string;
  vigenciaHasta: string | null;
};

export async function obtenerHistorialHorarioArea(areaId: string): Promise<HistorialHorarioArea[]> {
  const { data, error } = await supabase
    .from("horarios_area")
    .select("id, hora_entrada, hora_salida, vigencia_desde, vigencia_hasta")
    .eq("area_id", areaId)
    .order("vigencia_desde", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((h) => ({
    id: h.id,
    horaEntrada: h.hora_entrada,
    horaSalida: h.hora_salida,
    vigenciaDesde: h.vigencia_desde,
    vigenciaHasta: h.vigencia_hasta,
  }));
}

export type CierreArea = {
  id: string;
  areaId: string;
  areaNombre: string;
  fechaInicio: string;
  fechaFin: string;
  motivo: string | null;
};

export async function obtenerCierresArea(): Promise<CierreArea[]> {
  const { data, error } = await supabase
    .from("cierres_area")
    .select("id, area_id, fecha_inicio, fecha_fin, motivo, areas(nombre)")
    .order("fecha_inicio", { ascending: false });
  if (error) throw error;

  return (data ?? []).map((c) => ({
    id: c.id,
    areaId: c.area_id,
    areaNombre: unoDeRelacion(c.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    fechaInicio: c.fecha_inicio,
    fechaFin: c.fecha_fin,
    motivo: c.motivo,
  }));
}

export async function crearCierreArea(input: {
  areaId: string;
  fechaInicio: string;
  fechaFin: string;
  motivo: string;
}) {
  const { error } = await supabase.from("cierres_area").insert({
    area_id: input.areaId,
    fecha_inicio: input.fechaInicio,
    fecha_fin: input.fechaFin,
    motivo: input.motivo || null,
  });
  if (error) throw error;
}

export async function eliminarCierreArea(id: string) {
  const { error } = await supabase.from("cierres_area").delete().eq("id", id);
  if (error) throw error;
}