// src/features/asistencia/reglas.ts
//
// Motor de clasificación del reporte diario de asistencia — reglas tomadas del
// instructivo "Reporte diario de asistencia STM" (secciones 3 a 6). Es lógica
// pura, sin acceso a datos, para poder probarla con casos sueltos.

export type GrupoReporte =
  | "DIRECCION"
  | "EDUCACION_INICIAL"
  | "PRIMARIA"
  | "SECUNDARIA"
  | "ADMINISTRACION"
  | "TRANSPORTE"
  | "CONSERJERIA"
  | "MANTENIMIENTO"
  | "SEGURIDAD_24H"
  | "SEGURIDAD_12H";

// Orden obligatorio del instructivo (sección 5): todo listado va en este
// orden, aunque un grupo quede en cero.
export const ORDEN_GRUPOS: GrupoReporte[] = [
  "DIRECCION",
  "EDUCACION_INICIAL",
  "PRIMARIA",
  "SECUNDARIA",
  "ADMINISTRACION",
  "TRANSPORTE",
  "CONSERJERIA",
  "MANTENIMIENTO",
  "SEGURIDAD_24H",
  "SEGURIDAD_12H",
];

export const GRUPO_LABEL: Record<GrupoReporte, string> = {
  DIRECCION: "Dirección",
  EDUCACION_INICIAL: "Educación Inicial",
  PRIMARIA: "Primaria",
  SECUNDARIA: "Secundaria",
  ADMINISTRACION: "Administración",
  TRANSPORTE: "Transporte",
  CONSERJERIA: "Conserjería",
  MANTENIMIENTO: "Mantenimiento",
  SEGURIDAD_24H: "Seguridad 24H",
  SEGURIDAD_12H: "Seguridad 12H",
};

export type TipoMarcacion = "ENTRADA" | "SALIDA";

export type Marcacion = {
  tipo: TipoMarcacion;
  hora: string; // "HH:MM:SS"
};

export type ConfigColaborador = {
  colaboradorId: string;
  grupoReporte: GrupoReporte;
  horaEntradaAutorizada: string | null;
  excluidoDeReporte: boolean;
  soloSalidaValida: boolean;
  marcajeInvertido: boolean;
};

export type TipoSolicitudVigente = "VACACIONES" | "PERMISO" | "SUBSIDIO";
export type JustificacionManual = { codigo: "AJ" | "J"; nota: string | null };

export type Codigo = "PUNTUAL" | "T" | "TJ" | "VAC" | "AJ" | "J" | "SUB" | "EXC";

// Códigos que, según la sección 4 del instructivo, suman al total de tardanzas.
export const CODIGOS_QUE_SUMAN: Codigo[] = ["T"];

export type ResultadoDia = {
  colaboradorId: string;
  codigo: Codigo;
  sumaAlTotal: boolean;
  horaMostrada: string | null;
  observacion: string | null;
};

const LIMITE_ESTANDAR = "06:50:00";
const LIMITE_TRANSPORTE_SEGURIDAD = "06:05:00";
const LIMITE_CONSERJERIA_MTTO_LUNES = "05:35:00";
const LIMITE_CONSERJERIA_MTTO_RESTO = "06:05:00";
const LIMITE_FIN_TURNO_NOCTURNO = "08:00:00";

/** Hora máxima de entrada para ser puntual (instructivo, sección 3). */
export function horaLimite(
  grupo: GrupoReporte,
  fechaISO: string,
  horaAutorizada: string | null
): string {
  if (horaAutorizada) return horaAutorizada;

  if (grupo === "CONSERJERIA" || grupo === "MANTENIMIENTO") {
    const esLunes = new Date(`${fechaISO}T00:00:00`).getDay() === 1;
    return esLunes ? LIMITE_CONSERJERIA_MTTO_LUNES : LIMITE_CONSERJERIA_MTTO_RESTO;
  }

  if (grupo === "TRANSPORTE" || grupo === "SEGURIDAD_24H" || grupo === "SEGURIDAD_12H") {
    return LIMITE_TRANSPORTE_SEGURIDAD;
  }

  return LIMITE_ESTANDAR;
}

/**
 * Clasifica el día de un colaborador. Orden de evaluación (instructivo,
 * secciones 4 y 5): excluido del reporte > justificación manual (AJ/J) >
 * solicitud aprobada vigente (VAC/TJ/SUB) > marcaciones reales.
 */
export function clasificarDia(params: {
  config: ConfigColaborador;
  fechaISO: string;
  marcaciones: Marcacion[];
  solicitudVigente: TipoSolicitudVigente | null;
  justificacionManual: JustificacionManual | null;
}): ResultadoDia {
  const { config, fechaISO, marcaciones, solicitudVigente, justificacionManual } = params;
  const base = { colaboradorId: config.colaboradorId };

  if (config.excluidoDeReporte) {
    return { ...base, codigo: "EXC", sumaAlTotal: false, horaMostrada: null, observacion: null };
  }

  if (justificacionManual) {
    return {
      ...base,
      codigo: justificacionManual.codigo,
      sumaAlTotal: false,
      horaMostrada: null,
      observacion: justificacionManual.nota,
    };
  }

  if (solicitudVigente) {
    const codigo: Codigo = solicitudVigente === "VACACIONES" ? "VAC" : solicitudVigente === "SUBSIDIO" ? "SUB" : "TJ";
    return { ...base, codigo, sumaAlTotal: false, horaMostrada: null, observacion: null };
  }

  const ordenadas = [...marcaciones].sort((a, b) => a.hora.localeCompare(b.hora));

  // Trampa #4 del instructivo: con dos marcajes a pocos segundos, se toma el
  // más temprano — al estar ordenadas, basta con tomar la primera que cumpla.
  let entrada = ordenadas.find((m) => m.tipo === "ENTRADA") ?? null;

  // Trampa #3: marcaje invertido (p. ej. Walter Welch) — si no hay ENTRADA
  // pero sí una SALIDA temprana, esa salida es en realidad su entrada.
  if (!entrada && config.marcajeInvertido) {
    entrada = ordenadas[0] ?? null;
  }

  if (!entrada) {
    // Trampa #1: guardia de turno nocturno con solo salida en la madrugada —
    // es el fin de su turno, no una ausencia. Se evalúa para Seguridad 24H
    // (patrón normal del grupo) o para cualquiera marcado a mano como tal.
    const esFinDeTurnoNocturno =
      (config.grupoReporte === "SEGURIDAD_24H" || config.soloSalidaValida) &&
      ordenadas.some((m) => m.tipo === "SALIDA" && m.hora < LIMITE_FIN_TURNO_NOCTURNO);

    if (esFinDeTurnoNocturno) {
      return {
        ...base,
        codigo: "PUNTUAL",
        sumaAlTotal: false,
        horaMostrada: null,
        observacion: "Salida de turno nocturno, no tuvo entrada ese día.",
      };
    }

    return { ...base, codigo: "T", sumaAlTotal: true, horaMostrada: null, observacion: "No marcó." };
  }

  const limite = horaLimite(config.grupoReporte, fechaISO, config.horaEntradaAutorizada);
  const puntual = entrada.hora <= limite;

  return {
    ...base,
    codigo: puntual ? "PUNTUAL" : "T",
    sumaAlTotal: !puntual,
    horaMostrada: entrada.hora,
    observacion: null,
  };
}
