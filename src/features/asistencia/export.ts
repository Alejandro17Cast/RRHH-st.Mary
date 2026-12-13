// src/features/asistencia/export.ts
import ExcelJS from "exceljs";
import type { ReporteDelDia } from "./api";
import { construirTarde, construirObservaciones, construirParrafo } from "./reporteTexto";

const AZUL_STM = "FF123B6D";
const GRIS_ZEBRA = "FFF7F8FA";
const GRIS_BORDE = "FFE4E7EC";
const BLANCO = "FFFFFFFF";

const BORDE_DELGADO: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: GRIS_BORDE } },
  left: { style: "thin", color: { argb: GRIS_BORDE } },
  bottom: { style: "thin", color: { argb: GRIS_BORDE } },
  right: { style: "thin", color: { argb: GRIS_BORDE } },
};

function encabezado(hoja: ExcelJS.Worksheet, columnas: number, titulo: string) {
  hoja.mergeCells(1, 1, 1, columnas);
  const celda = hoja.getCell(1, 1);
  celda.value = titulo;
  celda.font = { bold: true, size: 13, color: { argb: BLANCO } };
  celda.alignment = { vertical: "middle" };
  celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_STM } };
  hoja.getRow(1).height = 26;
}

function filaEncabezadoTabla(hoja: ExcelJS.Worksheet, fila: number, textos: string[]) {
  textos.forEach((texto, i) => {
    const celda = hoja.getCell(fila, i + 1);
    celda.value = texto;
    celda.font = { bold: true, size: 10, color: { argb: BLANCO } };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_STM } };
    celda.border = BORDE_DELGADO;
  });
}

function estilizarFila(hoja: ExcelJS.Worksheet, fila: number, columnas: number, indice: number) {
  for (let col = 1; col <= columnas; col++) {
    const celda = hoja.getCell(fila, col);
    celda.border = BORDE_DELGADO;
    celda.font = { size: 10 };
    if (indice % 2 === 0) celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIS_ZEBRA } };
  }
}

export async function exportarReporteAsistenciaAExcel(reporte: ReporteDelDia) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "St. Mary School";
  workbook.created = new Date();

  const hoja = workbook.addWorksheet("Asistencia");
  hoja.columns = [{ width: 24 }, { width: 20 }, { width: 14 }, { width: 14 }, { width: 14 }, { width: 14 }];

  encabezado(hoja, 6, `Reporte diario de asistencia — ${reporte.fecha}`);

  let fila = 3;
  filaEncabezadoTabla(hoja, fila, ["Grupo", "# colaboradores", "Presentes/justificados", "Tarde", "% puntualidad"]);
  fila += 1;
  reporte.grupos.forEach((g, i) => {
    const pct = g.totalColaboradores > 0 ? g.presentesOJustificados / g.totalColaboradores : 0;
    hoja.getCell(fila, 1).value = g.etiqueta;
    hoja.getCell(fila, 2).value = g.totalColaboradores;
    hoja.getCell(fila, 3).value = g.presentesOJustificados;
    hoja.getCell(fila, 4).value = g.tarde;
    hoja.getCell(fila, 5).value = pct;
    hoja.getCell(fila, 5).numFmt = "0.0%";
    estilizarFila(hoja, fila, 5, i);
    fila += 1;
  });
  hoja.getCell(fila, 1).value = "Totales";
  hoja.getCell(fila, 1).font = { bold: true, size: 10 };
  hoja.getCell(fila, 2).value = reporte.totales.colaboradores;
  hoja.getCell(fila, 3).value = reporte.totales.presentesOJustificados;
  hoja.getCell(fila, 4).value = reporte.totales.tarde;
  estilizarFila(hoja, fila, 5, 99);
  fila += 2;

  hoja.mergeCells(fila, 1, fila, 6);
  hoja.getCell(fila, 1).value = "Resumen";
  hoja.getCell(fila, 1).font = { bold: true, size: 11 };
  fila += 1;
  hoja.mergeCells(fila, 1, fila, 6);
  hoja.getCell(fila, 1).value = construirParrafo(reporte);
  hoja.getCell(fila, 1).alignment = { wrapText: true, vertical: "top" };
  hoja.getRow(fila).height = 90;
  fila += 2;

  const { detalle, total } = construirTarde(reporte);
  hoja.mergeCells(fila, 1, fila, 6);
  hoja.getCell(fila, 1).value = `Tarde por área (total: ${total})`;
  hoja.getCell(fila, 1).font = { bold: true, size: 11 };
  fila += 1;
  filaEncabezadoTabla(hoja, fila, ["Colaborador", "Grupo", "Hora"]);
  fila += 1;
  detalle.forEach((d, i) => {
    hoja.getCell(fila, 1).value = d.colaborador;
    hoja.getCell(fila, 2).value = d.grupo;
    hoja.getCell(fila, 3).value = d.hora;
    estilizarFila(hoja, fila, 3, i);
    fila += 1;
  });
  fila += 1;

  const observaciones = construirObservaciones(reporte);
  hoja.mergeCells(fila, 1, fila, 6);
  hoja.getCell(fila, 1).value = "Observaciones";
  hoja.getCell(fila, 1).font = { bold: true, size: 11 };
  fila += 1;
  observaciones.forEach((o) => {
    hoja.mergeCells(fila, 1, fila, 6);
    const celda = hoja.getCell(fila, 1);
    celda.value = { richText: [{ font: { bold: true }, text: `${o.colaborador} ` }, { text: `(${o.grupo}): ${o.texto}` }] };
    fila += 1;
  });

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = `asistencia-${reporte.fecha}.xlsx`;
  enlace.click();
  URL.revokeObjectURL(url);
}
