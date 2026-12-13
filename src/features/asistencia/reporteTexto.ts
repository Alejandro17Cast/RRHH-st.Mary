// src/features/asistencia/reporteTexto.ts
//
// Arma las 3 secciones de entrega del instructivo (sección 8): párrafo
// corrido por grupo, tabla de tarde con horas, y observaciones en viñetas.
import type { ReporteDelDia, FilaAsistencia, Codigo } from "./api";

const SUFIJO_CODIGO: Partial<Record<Codigo, string>> = {
  T: "(T)",
  TJ: "(TJ)",
  VAC: "(VAC)",
  AJ: "(AJ)",
  J: "(J)",
  SUB: "(SUB)",
};

const DESCRIPCION_CODIGO: Partial<Record<Codigo, string>> = {
  TJ: "Tarde justificada con permiso aprobado por RRHH.",
  VAC: "De vacaciones.",
  AJ: "Ausente justificado.",
  J: "Justificado.",
  SUB: "Con subsidio del INSS vigente.",
};

const LINEA_HORARIOS =
  "Horarios considerados: Dirección, Educación Inicial, Primaria, Secundaria y Administración 6:50 a. m. · " +
  "Transporte, Seguridad 24H y Seguridad 12H 6:05 a. m. · Conserjería y Mantenimiento 5:35 a. m. los lunes, " +
  "6:05 a. m. de martes a viernes.";

function tramoDeGrupo(personas: FilaAsistencia[]): string {
  const relevantes = personas.filter((p) => p.codigo !== "PUNTUAL" && p.codigo !== "EXC");
  if (relevantes.length === 0) return "(0)";
  return relevantes.map((p) => `${p.colaboradorNombre} ${SUFIJO_CODIGO[p.codigo] ?? ""}`.trim()).join(", ");
}

/** Sección 1: párrafo corrido con un tramo por grupo, en el orden obligatorio. */
export function construirParrafo(reporte: ReporteDelDia): string {
  const tramos = reporte.grupos.map((g) => `${g.etiqueta}: ${tramoDeGrupo(g.personas)}`);
  return `${tramos.join(". ")}.\n\n${LINEA_HORARIOS}`;
}

export type FilaTardePorArea = { grupo: string; cantidad: number };
export type FilaTardeDetalle = { colaborador: string; grupo: string; hora: string };

/** Sección 2: conteo de (T) por grupo + tabla con horas exactas. */
export function construirTarde(reporte: ReporteDelDia): {
  resumen: FilaTardePorArea[];
  total: number;
  detalle: FilaTardeDetalle[];
} {
  const detalle: FilaTardeDetalle[] = [];
  const resumen = reporte.grupos.map((g) => {
    const tardes = g.personas.filter((p) => p.codigo === "T");
    for (const p of tardes) {
      detalle.push({ colaborador: p.colaboradorNombre, grupo: g.etiqueta, hora: p.horaMostrada ?? "No marcó" });
    }
    return { grupo: g.etiqueta, cantidad: tardes.length };
  });

  return { resumen, total: resumen.reduce((acc, r) => acc + r.cantidad, 0), detalle };
}

export type Observacion = { colaborador: string; grupo: string; texto: string };

/** Sección 3: una viñeta por persona con algo que explicar (no marcó, justificaciones, etc). */
export function construirObservaciones(reporte: ReporteDelDia): Observacion[] {
  const observaciones: Observacion[] = [];
  for (const g of reporte.grupos) {
    for (const p of g.personas) {
      if (p.codigo === "PUNTUAL" || p.codigo === "EXC") continue;
      const texto = p.observacion ?? DESCRIPCION_CODIGO[p.codigo] ?? "";
      if (texto) observaciones.push({ colaborador: p.colaboradorNombre, grupo: g.etiqueta, texto });
    }
  }
  return observaciones;
}

/** Texto plano completo, listo para copiar al portapapeles o pegar en un correo. */
export function construirReporteTexto(reporte: ReporteDelDia): string {
  const { resumen, total, detalle } = construirTarde(reporte);

  const lineasResumen = resumen.map((r) => `  · ${r.grupo}: ${r.cantidad}`).join("\n");
  const lineasDetalle =
    detalle.length === 0
      ? "  (sin tardanzas sin justificar)"
      : detalle.map((d) => `  · ${d.colaborador} (${d.grupo}): ${d.hora}`).join("\n");
  const observaciones = construirObservaciones(reporte);
  const lineasObservaciones =
    observaciones.length === 0
      ? "  (sin observaciones)"
      : observaciones.map((o) => `  • ${o.colaborador} (${o.grupo}): ${o.texto}`).join("\n");

  return [
    `Reporte diario de asistencia — ${reporte.fecha}`,
    "",
    "1. Resumen",
    construirParrafo(reporte),
    "",
    "2. Tarde por área",
    lineasResumen,
    `  Total: ${total}`,
    "",
    "  Detalle de horas:",
    lineasDetalle,
    "",
    "3. Observaciones",
    lineasObservaciones,
  ].join("\n");
}
