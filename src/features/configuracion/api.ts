import { supabase } from "../../lib/supabase";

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