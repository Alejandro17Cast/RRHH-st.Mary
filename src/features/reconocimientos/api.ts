import { supabase } from "../../lib/supabase";

export type ColaboradorDirectorio = {
  id: string;
  nombre: string;
  areaNombre: string;
  fotoUrl: string | null;
};

export async function obtenerDirectorio(): Promise<ColaboradorDirectorio[]> {
  const { data, error } = await supabase
    .from("colaboradores_directorio")
    .select("id, nombre, area_nombre, foto_url")
    .order("nombre");
  if (error) throw error;
  return (data ?? []).map((c) => ({
    id: c.id,
    nombre: c.nombre,
    areaNombre: c.area_nombre ?? "—",
    fotoUrl: c.foto_url,
  }));
}

export type EstadoReconocimiento = "PENDIENTE" | "APROBADO" | "RECHAZADO";

export type Reconocimiento = {
  id: string;
  autorNombre: string;
  autorFotoUrl: string | null;
  destinatarioNombre: string;
  destinatarioFotoUrl: string | null;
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
  autor_id: string;
  destinatario_id: string;
};

// El nombre/foto de autor y destinatario se resuelven contra el directorio
// (colaboradores_directorio) en vez de embeber contra `colaboradores`: esa
// tabla solo deja ver la fila propia o, si eres RRHH, todas — para cualquier
// otro colaborador viendo El Muro, el autor/destinatario ajeno saldría null.
function mapearReconocimiento(
  r: FilaReconocimiento,
  directorioPorId: Map<string, ColaboradorDirectorio>
): Reconocimiento {
  const autor = directorioPorId.get(r.autor_id);
  const destinatario = directorioPorId.get(r.destinatario_id);
  return {
    id: r.id,
    autorNombre: autor?.nombre ?? "—",
    autorFotoUrl: autor?.fotoUrl ?? null,
    destinatarioNombre: destinatario?.nombre ?? "—",
    destinatarioFotoUrl: destinatario?.fotoUrl ?? null,
    mensaje: r.mensaje,
    color: r.color,
    icono: r.icono,
    estado: r.estado,
    motivoRechazo: r.motivo_rechazo,
    creadoEn: r.creado_en,
  };
}

const SELECT_BASE = "id, mensaje, color, icono, estado, motivo_rechazo, creado_en, autor_id, destinatario_id";

async function directorioPorId(): Promise<Map<string, ColaboradorDirectorio>> {
  const directorio = await obtenerDirectorio();
  return new Map(directorio.map((c) => [c.id, c]));
}

export async function obtenerMuroAprobados(): Promise<Reconocimiento[]> {
  const [{ data, error }, directorio] = await Promise.all([
    supabase.from("reconocimientos").select(SELECT_BASE).eq("estado", "APROBADO").order("creado_en", {
      ascending: false,
    }),
    directorioPorId(),
  ]);
  if (error) throw error;
  return (data ?? []).map((r) => mapearReconocimiento(r, directorio));
}

export async function obtenerMisReconocimientos(miId: string): Promise<Reconocimiento[]> {
  const [{ data, error }, directorio] = await Promise.all([
    supabase
      .from("reconocimientos")
      .select(SELECT_BASE)
      .or(`autor_id.eq.${miId},destinatario_id.eq.${miId}`)
      .order("creado_en", { ascending: false }),
    directorioPorId(),
  ]);
  if (error) throw error;
  return (data ?? []).map((r) => mapearReconocimiento(r, directorio));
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
  const [{ data, error }, directorio] = await Promise.all([
    supabase.from("reconocimientos").select(SELECT_BASE).eq("estado", "PENDIENTE").order("creado_en", {
      ascending: true,
    }),
    directorioPorId(),
  ]);
  if (error) throw error;
  return (data ?? []).map((r) => mapearReconocimiento(r, directorio));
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