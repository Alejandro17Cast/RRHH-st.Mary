import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";

export type ColaboradorDirectorio = {
  id: string;
  nombre: string;
  areaNombre: string;
};

export async function obtenerDirectorio(): Promise<ColaboradorDirectorio[]> {
  const { data, error } = await supabase
    .from("colaboradores")
    .select("id, nombre, areas(nombre)")
    .eq("activo", true)
    .order("nombre");
  if (error) throw error;
  return (data ?? []).map((c) => ({
    id: c.id,
    nombre: c.nombre,
    areaNombre: unoDeRelacion(c.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
  }));
}

export type EstadoReconocimiento = "PENDIENTE" | "APROBADO" | "RECHAZADO";

export type Reconocimiento = {
  id: string;
  autorNombre: string;
  destinatarioNombre: string;
  mensaje: string;
  color: string;
  icono: string;
  estado: EstadoReconocimiento;
  motivoRechazo: string | null;
  creadoEn: string;
};

type FilaReconocimiento = {
  id: string;
  mensaje: string;
  color: string;
  icono: string;
  estado: EstadoReconocimiento;
  motivo_rechazo: string | null;
  creado_en: string;
  autor: { nombre: string } | { nombre: string }[] | null;
  destinatario: { nombre: string } | { nombre: string }[] | null;
};

function mapearReconocimiento(r: FilaReconocimiento): Reconocimiento {
  return {
    id: r.id,
    autorNombre: unoDeRelacion(r.autor)?.nombre ?? "—",
    destinatarioNombre: unoDeRelacion(r.destinatario)?.nombre ?? "—",
    mensaje: r.mensaje,
    color: r.color,
    icono: r.icono,
    estado: r.estado,
    motivoRechazo: r.motivo_rechazo,
    creadoEn: r.creado_en,
  };
}

const SELECT_BASE =
  "id, mensaje, color, icono, estado, motivo_rechazo, creado_en, autor:autor_id(nombre), destinatario:destinatario_id(nombre)";

export async function obtenerMuroAprobados(): Promise<Reconocimiento[]> {
  const { data, error } = await supabase
    .from("reconocimientos")
    .select(SELECT_BASE)
    .eq("estado", "APROBADO")
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapearReconocimiento);
}

export async function obtenerMisReconocimientos(miId: string): Promise<Reconocimiento[]> {
  const { data, error } = await supabase
    .from("reconocimientos")
    .select(SELECT_BASE)
    .or(`autor_id.eq.${miId},destinatario_id.eq.${miId}`)
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return (data ?? []).map(mapearReconocimiento);
}

export async function crearReconocimiento(
  autorId: string,
  destinatarioId: string,
  mensaje: string,
  color: string,
  icono: string
) {
  const { error } = await supabase.from("reconocimientos").insert({
    autor_id: autorId,
    destinatario_id: destinatarioId,
    mensaje,
    color,
    icono,
  });
  if (error) throw error;
}

export async function obtenerPendientesAprobacion(): Promise<Reconocimiento[]> {
  const { data, error } = await supabase
    .from("reconocimientos")
    .select(SELECT_BASE)
    .eq("estado", "PENDIENTE")
    .order("creado_en", { ascending: true });
  if (error) throw error;
  return (data ?? []).map(mapearReconocimiento);
}

export async function aprobarReconocimiento(id: string) {
  const { error } = await supabase.from("reconocimientos").update({ estado: "APROBADO" }).eq("id", id);
  if (error) throw error;
}

export async function rechazarReconocimiento(id: string, motivo: string) {
  const { error } = await supabase
    .from("reconocimientos")
    .update({ estado: "RECHAZADO", motivo_rechazo: motivo })
    .eq("id", id);
  if (error) throw error;
}