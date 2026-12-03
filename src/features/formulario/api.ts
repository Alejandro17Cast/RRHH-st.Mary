import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";

export type TipoSolicitud = "VACACIONES" | "PERMISO";

export type EstadoSolicitud =
  | "PENDIENTE"
  | "APROBADA_AREA"
  | "APROBADA"
  | "RECHAZADA"
  | "CANCELADA"
  | "DISFRUTADA";

export type DuracionPermiso = "HORAS" | "MEDIO_DIA" | "DIA_COMPLETO" | "VARIOS_DIAS";

export type MotivoPermiso =
  | "CITA_MEDICA"
  | "CITA_MEDICA_HIJOS"
  | "TRAMITE_PERSONAL"
  | "EMERGENCIA_FAMILIAR"
  | "DUELO"
  | "ESTUDIOS_O_EXAMEN"
  | "CITACION_JUDICIAL_O_INSS"
  | "OTRO";

export type Solicitud = {
  id: string;
  tipo: TipoSolicitud;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  dias_solicitados: number | null;
  fecha_permiso: string | null;
  hora_inicio: string | null;
  hora_fin: string | null;
  duracion: DuracionPermiso | null;
  fecha_regreso: string | null;
  motivo_permiso: MotivoPermiso | null;
  motivo_otro: string | null;
  observaciones: string | null;
  estado: EstadoSolicitud;
  creado_en: string;
};

export type PerfilSolicitud = {
  nombre: string;
  cargo: string | null;
  area_nombre: string | null;
  jefe_nombre: string | null;
};

export async function obtenerMiPerfilSolicitud(colaboradorId: string) {
  const { data, error } = await supabase
    .from("colaboradores")
    .select("nombre, cargo, areas(nombre), jefe:jefe_inmediato_id(nombre)")
    .eq("id", colaboradorId)
    .single();

  if (error) throw error;

  const area = unoDeRelacion(data.areas as { nombre: string } | { nombre: string }[] | null);
  const jefe = unoDeRelacion(data.jefe as { nombre: string } | { nombre: string }[] | null);

  return {
    nombre: data.nombre,
    cargo: data.cargo,
    area_nombre: area?.nombre ?? null,
    jefe_nombre: jefe?.nombre ?? null,
  } satisfies PerfilSolicitud;
}

export async function obtenerMisSolicitudes(colaboradorId: string) {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "id, tipo, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, hora_inicio, hora_fin, duracion, fecha_regreso, motivo_permiso, motivo_otro, observaciones, estado, creado_en"
    )
    .eq("colaborador_id", colaboradorId)
    .order("creado_en", { ascending: false });

  if (error) throw error;
  return data as Solicitud[];
}

export async function crearSolicitudVacaciones(input: {
  colaboradorId: string;
  fechaInicio: string;
  fechaFin: string;
  fechaRegreso: string;
  observaciones: string;
}) {
  const { error } = await supabase.from("solicitudes").insert({
    colaborador_id: input.colaboradorId,
    tipo: "VACACIONES",
    fecha_inicio: input.fechaInicio,
    fecha_fin: input.fechaFin,
    fecha_regreso: input.fechaRegreso || null,
    observaciones: input.observaciones || null,
  });

  if (error) throw error;
}

export async function crearSolicitudPermiso(input: {
  colaboradorId: string;
  fechaPermiso: string;
  horaInicio: string;
  horaFin: string;
  duracion: DuracionPermiso;
  fechaRegreso: string;
  motivoPermiso: MotivoPermiso;
  motivoOtro: string;
  observaciones: string;
}) {
  const { error } = await supabase.from("solicitudes").insert({
    colaborador_id: input.colaboradorId,
    tipo: "PERMISO",
    fecha_permiso: input.fechaPermiso,
    hora_inicio: input.horaInicio || null,
    hora_fin: input.horaFin || null,
    duracion: input.duracion,
    fecha_regreso: input.fechaRegreso || null,
    motivo_permiso: input.motivoPermiso,
    motivo_otro: input.motivoPermiso === "OTRO" ? input.motivoOtro || null : null,
    observaciones: input.observaciones || null,
  });

  if (error) throw error;
}
export async function cancelarSolicitud(id: string) {
  const { error } = await supabase.from("solicitudes").update({ estado: "CANCELADA" }).eq("id", id);
  if (error) throw error;
}