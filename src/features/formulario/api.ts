import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";
import { notificarNuevaSolicitud } from "../../lib/notificaciones";

export type TipoSolicitud = "VACACIONES" | "PERMISO" | "SUBSIDIO";

export type EstadoSolicitud =
  | "PENDIENTE"
  | "APROBADA_AREA"
  | "APROBADA"
  | "RECHAZADA"
  | "CANCELADA"
  | "DISFRUTADA"
  | "ESPECIAL";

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
  constancia_recibida: boolean;
  constancia_url: string | null;
  bloqueada_cancelacion: boolean;
  estado: EstadoSolicitud;
  creado_en: string;
  director_recibido: boolean;
  director_recibido_en: string | null;
};

export type PerfilSolicitud = {
  nombre: string;
  cargo: string | null;
  area_nombre: string | null;
  jefe_nombre: string | null;
};

export async function obtenerMiPerfilSolicitud(colaboradorId: string) {
  if (!colaboradorId) {
    throw new Error("Falta el identificador del colaborador.");
  }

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
  if (!colaboradorId) {
    throw new Error("Falta el identificador del colaborador.");
  }

  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "id, tipo, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, hora_inicio, hora_fin, duracion, fecha_regreso, motivo_permiso, motivo_otro, observaciones, constancia_recibida, constancia_url, bloqueada_cancelacion, estado, creado_en, director_recibido, director_recibido_en"
    )
    .eq("colaborador_id", colaboradorId)
    .order("creado_en", { ascending: false });

  if (error) throw error;
  return data as Solicitud[];
}

function esFechaValida(fecha: string) {
  return !Number.isNaN(new Date(fecha).getTime());
}

export async function crearSolicitudVacaciones(input: {
  colaboradorId: string;
  fechaInicio: string;
  fechaFin: string;
  fechaRegreso: string;
  observaciones: string;
}) {
  const { colaboradorId, fechaInicio, fechaFin } = input;
  const fechaRegreso = input.fechaRegreso.trim();
  const observaciones = input.observaciones.trim();

  if (!colaboradorId) {
    throw new Error("Falta el identificador del colaborador.");
  }
  if (!fechaInicio || !fechaFin) {
    throw new Error("Completa el período de vacaciones.");
  }
  if (!esFechaValida(fechaInicio) || !esFechaValida(fechaFin)) {
    throw new Error("Las fechas de vacaciones no son válidas.");
  }
  if (fechaFin < fechaInicio) {
    throw new Error("La fecha de fin no puede ser anterior a la fecha de inicio.");
  }
  if (fechaRegreso) {
    if (!esFechaValida(fechaRegreso)) {
      throw new Error("La fecha de regreso no es válida.");
    }
    if (fechaRegreso < fechaFin) {
      throw new Error("La fecha de regreso no puede ser anterior al fin de las vacaciones.");
    }
  }

  const { data, error } = await supabase
    .from("solicitudes")
    .insert({
      colaborador_id: colaboradorId,
      tipo: "VACACIONES",
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      fecha_regreso: fechaRegreso || null,
      observaciones: observaciones || null,
    })
    .select("id")
    .single();

  if (error) throw error;
  if (data) void notificarNuevaSolicitud(data.id);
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
}): Promise<string> {
  const { colaboradorId, fechaPermiso, duracion, motivoPermiso } = input;
  const horaInicio = input.horaInicio.trim();
  const horaFin = input.horaFin.trim();
  const fechaRegreso = input.fechaRegreso.trim();
  const motivoOtro = input.motivoOtro.trim();
  const observaciones = input.observaciones.trim();

  if (!colaboradorId) {
    throw new Error("Falta el identificador del colaborador.");
  }
  if (!fechaPermiso) {
    throw new Error("Falta la fecha del permiso.");
  }
  if (!esFechaValida(fechaPermiso)) {
    throw new Error("La fecha del permiso no es válida.");
  }
  if (duracion === "VARIOS_DIAS") {
    if (!fechaRegreso) {
      throw new Error("Indica la fecha de regreso para un permiso de varios días.");
    }
    if (!esFechaValida(fechaRegreso)) {
      throw new Error("La fecha de regreso no es válida.");
    }
  }
  if (horaInicio && horaFin && horaFin <= horaInicio) {
    throw new Error("La hora de fin debe ser posterior a la hora de inicio.");
  }
  if (motivoPermiso === "OTRO" && !motivoOtro) {
    throw new Error("Especifica el motivo en 'Otro'.");
  }

  const { data, error } = await supabase
    .from("solicitudes")
    .insert({
      colaborador_id: colaboradorId,
      tipo: "PERMISO",
      fecha_permiso: fechaPermiso,
      hora_inicio: horaInicio || null,
      hora_fin: horaFin || null,
      duracion,
      fecha_regreso: fechaRegreso || null,
      motivo_permiso: motivoPermiso,
      motivo_otro: motivoPermiso === "OTRO" ? motivoOtro || null : null,
      observaciones: observaciones || null,
    })
    .select("id")
    .single();

  if (error) throw error;
  if (data) void notificarNuevaSolicitud(data.id);
  return data.id as string;
}

export function esMotivoCitaMedica(motivo: string | null): boolean {
  return motivo === "CITA_MEDICA" || motivo === "CITA_MEDICA_HIJOS";
}

/** Autoregistro de subsidio por el propio colaborador: a diferencia del que
 * carga RRHH (que entra directo APROBADA porque ya revisó el soporte), este
 * entra PENDIENTE y pasa por la misma pantalla de Aprobación final que un
 * permiso, hasta que RRHH revise la constancia adjunta y decida. */
export async function crearSolicitudSubsidio(input: {
  colaboradorId: string;
  fechaInicio: string;
  fechaFin: string;
  observaciones: string;
}): Promise<string> {
  const { colaboradorId, fechaInicio, fechaFin } = input;
  const observaciones = input.observaciones.trim();

  if (!colaboradorId) {
    throw new Error("Falta el identificador del colaborador.");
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

  const { data, error } = await supabase
    .from("solicitudes")
    .insert({
      colaborador_id: colaboradorId,
      tipo: "SUBSIDIO",
      fecha_inicio: fechaInicio,
      fecha_fin: fechaFin,
      observaciones: observaciones || null,
    })
    .select("id")
    .single();

  if (error) throw error;
  return data.id as string;
}

const TIPOS_CONSTANCIA_PERMITIDOS = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const TAMANO_CONSTANCIA_MAXIMO = 8 * 1024 * 1024; // 8 MB

/** Sube una foto/escaneo de constancia médica (de un subsidio o de un
 * permiso por cita médica) a la carpeta de Drive correspondiente, vía Edge
 * Function, y la asocia a la solicitud. La Edge Function decide la carpeta y
 * valida que el tipo/estado de la solicitud admita adjuntarla. */
export async function subirConstancia(solicitudId: string, archivo: File): Promise<string> {
  if (!TIPOS_CONSTANCIA_PERMITIDOS.includes(archivo.type)) {
    throw new Error("La constancia debe ser una foto (JPG, PNG, WEBP) o un PDF.");
  }
  if (archivo.size > TAMANO_CONSTANCIA_MAXIMO) {
    throw new Error("El archivo no puede pesar más de 8 MB.");
  }

  const formData = new FormData();
  formData.append("solicitudId", solicitudId);
  formData.append("archivo", archivo);

  const { data, error } = await supabase.functions.invoke("subir-constancia-drive", { body: formData });
  if (error) throw error;
  return (data as { url: string }).url;
}

export async function cancelarSolicitud(id: string) {
  if (!id) {
    throw new Error("Falta el identificador de la solicitud.");
  }

  const { error } = await supabase.from("solicitudes").update({ estado: "CANCELADA" }).eq("id", id);
  if (error) throw error;
}