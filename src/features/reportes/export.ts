// src/features/reportes/export.ts
import ExcelJS from "exceljs";
import type {
  FilaReporteSolicitud,
  FilaReporteAusentismo,
  FilaReporteAjuste,
  DesgloceSaldoColaborador,
} from "./api";
import { obtenerDesgloceSaldo } from "./api";
import type { ColaboradorConSaldo } from "../colaboradores/api";
import { diasSubsidio } from "../rrhh/api";
import { aFechaISO } from "../../utils/format";

// -----------------------------------------------------------------------
// Estilo compartido — encabezado de marca (logo + título) y tabla
// con colores navy/verde del colegio, zebra striping y bordes finos.
// -----------------------------------------------------------------------

const AZUL_STM = "FF123B6D";
const VERDE_STM = "FF1F8A4C";
const GRIS_TEXTO = "FF374151";
const GRIS_SUAVE = "FF868C98";
const GRIS_ZEBRA = "FFF7F8FA";
const GRIS_BORDE = "FFE4E7EC";
const FONDO_MARCA = "FFF4F6FA";
const BLANCO = "FFFFFFFF";
const ROSA_INK = "FFA1322A";

const FILA_ENCABEZADOS = 5;

const MESES = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const BORDE_DELGADO: Partial<ExcelJS.Borders> = {
  top: { style: "thin", color: { argb: GRIS_BORDE } },
  left: { style: "thin", color: { argb: GRIS_BORDE } },
  bottom: { style: "thin", color: { argb: GRIS_BORDE } },
  right: { style: "thin", color: { argb: GRIS_BORDE } },
};

function slug(texto: string) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

function formatearFechaLarga(fechaISO: string): string {
  const fecha = new Date(`${fechaISO}T00:00:00`);
  if (Number.isNaN(fecha.getTime())) return fechaISO;
  return fecha.toLocaleDateString("es-NI", { day: "numeric", month: "short", year: "numeric" });
}

function arrayBufferABase64(buffer: ArrayBuffer): string {
  let binario = "";
  const bytes = new Uint8Array(buffer);
  for (let i = 0; i < bytes.byteLength; i++) {
    binario += String.fromCharCode(bytes[i]);
  }
  return btoa(binario);
}

async function cargarLogo(workbook: ExcelJS.Workbook): Promise<number | null> {
  try {
    const respuesta = await fetch("/logo-stmary.png");
    const buffer = await respuesta.arrayBuffer();
    return workbook.addImage({
      base64: `data:image/png;base64,${arrayBufferABase64(buffer)}`,
      extension: "png",
    });
  } catch {
    // Sin logo, el reporte sigue siendo válido.
    return null;
  }
}

function nombreHojaUnico(base: string, usados: Set<string>): string {
  const limpio = base.replace(/[\\/?*[\]:]/g, " ").trim();
  let candidato = limpio.slice(0, 31);
  let contador = 2;
  while (usados.has(candidato)) {
    const sufijo = ` (${contador})`;
    candidato = `${limpio.slice(0, 31 - sufijo.length)}${sufijo}`;
    contador += 1;
  }
  usados.add(candidato);
  return candidato;
}

// Encabezado de marca compartido por TODAS las hojas (reportes tabulares y
// hojas por colaborador): logo + título + subtítulo sobre un fondo suave,
// con una franja de color que separa el encabezado del contenido. El logo
// siempre queda dentro de la columna A — nunca se posiciona más ancho que
// ella, para que no tape el texto de la columna B.
function pintarEncabezadoMarca(
  hoja: ExcelJS.Worksheet,
  opts: { ultimaColumna: number; titulo: string; subtitulo: string; logoId: number | null }
) {
  if (opts.logoId !== null) {
    hoja.addImage(opts.logoId, { tl: { col: 0.2, row: 0.12 }, ext: { width: 36, height: 36 } });
  }

  hoja.mergeCells(1, 2, 1, opts.ultimaColumna);
  const celdaTitulo = hoja.getCell(1, 2);
  celdaTitulo.value = "St. Mary School";
  celdaTitulo.font = { bold: true, size: 14, color: { argb: AZUL_STM } };
  celdaTitulo.alignment = { vertical: "middle" };

  hoja.mergeCells(2, 2, 2, opts.ultimaColumna);
  const celdaSubtitulo = hoja.getCell(2, 2);
  celdaSubtitulo.value = opts.titulo;
  celdaSubtitulo.font = { bold: true, size: 11, color: { argb: GRIS_TEXTO } };
  celdaSubtitulo.alignment = { vertical: "middle" };

  hoja.mergeCells(3, 2, 3, opts.ultimaColumna);
  const celdaDetalle = hoja.getCell(3, 2);
  celdaDetalle.value = opts.subtitulo;
  celdaDetalle.font = { italic: true, size: 9, color: { argb: GRIS_SUAVE } };
  celdaDetalle.alignment = { vertical: "middle" };

  for (let fila = 1; fila <= 3; fila++) {
    for (let col = 1; col <= opts.ultimaColumna; col++) {
      hoja.getCell(fila, col).fill = { type: "pattern", pattern: "solid", fgColor: { argb: FONDO_MARCA } };
    }
  }
  for (let col = 1; col <= opts.ultimaColumna; col++) {
    hoja.getCell(4, col).fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_STM } };
  }

  hoja.getRow(1).height = 24;
  hoja.getRow(2).height = 20;
  hoja.getRow(3).height = 18;
  hoja.getRow(4).height = 4;
}

type ColumnaReporte = {
  header: string;
  key: string;
  width: number;
  numerica?: boolean;
  numFmt?: string;
};

async function crearLibroConEncabezado(opts: {
  nombreHoja: string;
  titulo: string;
  subtitulo: string;
  columnas: ColumnaReporte[];
}) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "St. Mary School";
  workbook.created = new Date();
  workbook.calcProperties = { fullCalcOnLoad: true };

  const hoja = workbook.addWorksheet(opts.nombreHoja, {
    views: [{ state: "frozen", ySplit: FILA_ENCABEZADOS }],
  });

  hoja.columns = opts.columnas.map((c) => ({ key: c.key, width: c.width }));

  const logoId = await cargarLogo(workbook);
  const ultimaColumna = opts.columnas.length;

  pintarEncabezadoMarca(hoja, { ultimaColumna, titulo: opts.titulo, subtitulo: opts.subtitulo, logoId });

  const filaHeaders = hoja.getRow(FILA_ENCABEZADOS);
  opts.columnas.forEach((c, i) => {
    const celda = filaHeaders.getCell(i + 1);
    celda.value = c.header;
    celda.font = { bold: true, size: 10, color: { argb: BLANCO } };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_STM } };
    celda.alignment = { vertical: "middle", horizontal: "left" };
    celda.border = BORDE_DELGADO;
  });
  filaHeaders.height = 22;

  hoja.autoFilter = {
    from: { row: FILA_ENCABEZADOS, column: 1 },
    to: { row: FILA_ENCABEZADOS, column: ultimaColumna },
  };

  return { workbook, hoja, logoId };
}

function estilizarFilaDatos(fila: ExcelJS.Row, columnas: ColumnaReporte[], indiceFila: number) {
  const esPar = indiceFila % 2 === 0;
  fila.eachCell((celda, numeroColumna) => {
    const columna = columnas[numeroColumna - 1];
    celda.border = BORDE_DELGADO;
    celda.font = { size: 10, color: { argb: "FF14181F" } };
    celda.alignment = { vertical: "middle", horizontal: columna?.numerica ? "right" : "left" };
    if (columna?.numFmt) celda.numFmt = columna.numFmt;
    if (esPar) {
      celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIS_ZEBRA } };
    }
  });
}

// -----------------------------------------------------------------------
// Hoja individual por colaborador — desglose mensual de devengo/descanso/
// ajuste, totales del año y la lista de vacaciones aprobadas. Reemplaza las
// observaciones escritas a mano del formato antiguo con datos reales de la BD.
// "Saldo acumulado" y la fila de totales quedan como fórmulas de Excel: si
// se corrige un mes a mano, el resto se recalcula solo al abrir el archivo.
// -----------------------------------------------------------------------

const FILA_SALDO_INICIAL = 6;
const FILA_ENCABEZADO_TABLA = 8;
const FILA_TOTAL = FILA_ENCABEZADO_TABLA + 13; // 12 meses + 1
const FILA_TITULO_VACACIONES = FILA_TOTAL + 2;

function agregarHojaColaborador(
  workbook: ExcelJS.Workbook,
  nombresUsados: Set<string>,
  persona: DesgloceSaldoColaborador,
  anio: number,
  logoId: number | null
) {
  const nombreHoja = nombreHojaUnico(`${persona.codigo} ${persona.nombre}`, nombresUsados);
  const hoja = workbook.addWorksheet(nombreHoja);

  // Columna A ancha de sobra para el logo (36px) sin invadir la columna B.
  hoja.columns = [
    { width: 7 },
    { width: 20 },
    { width: 13 },
    { width: 13 },
    { width: 13 },
    { width: 11 },
    { width: 16 },
  ];

  pintarEncabezadoMarca(hoja, {
    ultimaColumna: 7,
    titulo: `Reporte de vacaciones ${anio}`,
    subtitulo: `${persona.nombre} · ${persona.codigo} · ${persona.areaNombre}`,
    logoId,
  });

  hoja.mergeCells(FILA_SALDO_INICIAL, 2, FILA_SALDO_INICIAL, 6);
  const celdaEtiquetaSaldo = hoja.getCell(FILA_SALDO_INICIAL, 2);
  celdaEtiquetaSaldo.value = `Saldo inicial al 1 de enero de ${anio}`;
  celdaEtiquetaSaldo.font = { bold: true, size: 10, color: { argb: GRIS_TEXTO } };
  celdaEtiquetaSaldo.alignment = { vertical: "middle" };

  const celdaValorSaldo = hoja.getCell(FILA_SALDO_INICIAL, 7);
  celdaValorSaldo.value = persona.saldoInicial;
  celdaValorSaldo.numFmt = "0.0";
  celdaValorSaldo.font = {
    bold: true,
    size: 11,
    color: { argb: persona.saldoInicial < 0 ? ROSA_INK : VERDE_STM },
  };
  celdaValorSaldo.alignment = { vertical: "middle", horizontal: "right" };
  hoja.getRow(FILA_SALDO_INICIAL).height = 20;

  const encabezadosMes = ["Mes", "Devengado", "Descansado", "Permiso", "Ajuste", "Saldo acumulado"];
  encabezadosMes.forEach((texto, i) => {
    const celda = hoja.getCell(FILA_ENCABEZADO_TABLA, i + 2);
    celda.value = texto;
    celda.font = { bold: true, size: 9, color: { argb: BLANCO } };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_STM } };
    celda.border = BORDE_DELGADO;
    celda.alignment = { vertical: "middle", horizontal: i === 0 ? "left" : "right" };
  });
  hoja.getRow(FILA_ENCABEZADO_TABLA).height = 20;

  persona.meses.forEach((fila, indice) => {
    const numeroFila = FILA_ENCABEZADO_TABLA + 1 + indice;
    const filaExcel = hoja.getRow(numeroFila);
    const filaAnterior = indice === 0 ? FILA_SALDO_INICIAL : numeroFila - 1;

    const celdaMes = filaExcel.getCell(2);
    celdaMes.value = MESES[fila.mes - 1];

    const celdaDevengado = filaExcel.getCell(3);
    celdaDevengado.value = fila.devengado;

    const celdaDescansado = filaExcel.getCell(4);
    celdaDescansado.value = fila.descansado;

    const celdaPermiso = filaExcel.getCell(5);
    celdaPermiso.value = fila.permiso;

    const celdaAjuste = filaExcel.getCell(6);
    celdaAjuste.value = fila.ajuste;

    const celdaSaldo = filaExcel.getCell(7);
    celdaSaldo.value = {
      formula: `G${filaAnterior}+C${numeroFila}+D${numeroFila}+E${numeroFila}+F${numeroFila}`,
      result: fila.saldoAcumulado,
    };

    [celdaMes, celdaDevengado, celdaDescansado, celdaPermiso, celdaAjuste, celdaSaldo].forEach((celda, i) => {
      celda.border = BORDE_DELGADO;
      celda.font = { size: 9 };
      celda.alignment = { horizontal: i === 0 ? "left" : "right" };
      if (i > 0) celda.numFmt = "0.0";
      if (indice % 2 === 0) celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: GRIS_ZEBRA } };
    });
  });

  const filaTotal = hoja.getRow(FILA_TOTAL);
  const primeraFilaMes = FILA_ENCABEZADO_TABLA + 1;
  const ultimaFilaMes = FILA_TOTAL - 1;

  const celdaEtiquetaTotal = filaTotal.getCell(2);
  celdaEtiquetaTotal.value = `Total ${anio}`;

  const celdaTotalDevengado = filaTotal.getCell(3);
  celdaTotalDevengado.value = {
    formula: `SUM(C${primeraFilaMes}:C${ultimaFilaMes})`,
    result: persona.totalDevengado,
  };

  const celdaTotalDescansado = filaTotal.getCell(4);
  celdaTotalDescansado.value = {
    formula: `SUM(D${primeraFilaMes}:D${ultimaFilaMes})`,
    result: persona.totalDescansado,
  };

  const celdaTotalPermiso = filaTotal.getCell(5);
  celdaTotalPermiso.value = {
    formula: `SUM(E${primeraFilaMes}:E${ultimaFilaMes})`,
    result: persona.totalPermiso,
  };

  const celdaTotalAjuste = filaTotal.getCell(6);
  celdaTotalAjuste.value = {
    formula: `SUM(F${primeraFilaMes}:F${ultimaFilaMes})`,
    result: persona.totalAjuste,
  };

  const celdaTotalSaldo = filaTotal.getCell(7);
  celdaTotalSaldo.value = { formula: `G${ultimaFilaMes}`, result: persona.saldoFinal };

  [
    celdaEtiquetaTotal,
    celdaTotalDevengado,
    celdaTotalDescansado,
    celdaTotalPermiso,
    celdaTotalAjuste,
    celdaTotalSaldo,
  ].forEach((celda, i) => {
    celda.font = { bold: true, size: 9 };
    celda.border = BORDE_DELGADO;
    celda.alignment = { horizontal: i === 0 ? "left" : "right" };
    if (i > 0) celda.numFmt = "0.0";
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEEF2" } };
  });

  let filaActual = FILA_TITULO_VACACIONES;
  const celdaTituloVac = hoja.getCell(filaActual, 2);
  celdaTituloVac.value = `Vacaciones aprobadas en ${anio}`;
  celdaTituloVac.font = { bold: true, size: 10, color: { argb: GRIS_TEXTO } };
  filaActual += 1;

  if (persona.vacacionesDelRango.length === 0) {
    const celda = hoja.getCell(filaActual, 2);
    celda.value = "Sin vacaciones registradas en el año.";
    celda.font = { italic: true, size: 9, color: { argb: GRIS_SUAVE } };
  } else {
    for (const v of persona.vacacionesDelRango) {
      const celda = hoja.getCell(filaActual, 2);
      celda.value = `${formatearFechaLarga(v.fechaInicio)} — ${formatearFechaLarga(v.fechaFin)} (${v.dias} días)`;
      celda.font = { size: 9 };
      filaActual += 1;
    }
  }
}

async function descargarWorkbook(workbook: ExcelJS.Workbook, nombreArchivo: string) {
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const enlace = document.createElement("a");
  enlace.href = url;
  enlace.download = nombreArchivo;
  enlace.click();
  URL.revokeObjectURL(url);
}

const TIPO_LABEL: Record<string, string> = { VACACIONES: "Vacaciones", PERMISO: "Permiso", SUBSIDIO: "Subsidio" };

const ESTADO_LABEL: Record<string, string> = {
  PENDIENTE: "Pendiente",
  APROBADA_AREA: "Aprobada por área",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
  DISFRUTADA: "Disfrutada",
};

// -----------------------------------------------------------------------
// Exportaciones
// -----------------------------------------------------------------------

export async function exportarReporteSolicitudesAExcel(
  filas: FilaReporteSolicitud[],
  desde: string,
  hasta: string
) {
  const columnas: ColumnaReporte[] = [
    { header: "Colaborador", key: "colaborador", width: 28 },
    { header: "Área", key: "area", width: 20 },
    { header: "Tipo", key: "tipo", width: 14 },
    { header: "Desde", key: "desdeF", width: 14 },
    { header: "Hasta", key: "hastaF", width: 14 },
    { header: "Días", key: "dias", width: 10, numerica: true, numFmt: "0.0" },
    { header: "Estado", key: "estado", width: 18 },
    { header: "Creado", key: "creado", width: 14 },
  ];

  const { workbook, hoja } = await crearLibroConEncabezado({
    nombreHoja: "Solicitudes",
    titulo: "Reporte de solicitudes",
    subtitulo: `Periodo ${formatearFechaLarga(desde)} — ${formatearFechaLarga(hasta)} · Generado el ${formatearFechaLarga(
      aFechaISO()
    )}`,
    columnas,
  });

  filas.forEach((f, indice) => {
    const fila = hoja.addRow({
      colaborador: f.colaboradorNombre,
      area: f.areaNombre,
      tipo: TIPO_LABEL[f.tipo] ?? f.tipo,
      desdeF: f.tipo === "VACACIONES" || f.tipo === "SUBSIDIO" ? f.fechaInicio ?? "" : f.fechaPermiso ?? "",
      hastaF: f.tipo === "VACACIONES" || f.tipo === "SUBSIDIO" ? f.fechaFin ?? "" : f.fechaPermiso ?? "",
      dias: f.tipo === "SUBSIDIO" ? diasSubsidio(f.fechaInicio, f.fechaFin) : f.diasSolicitados ?? "",
      estado: ESTADO_LABEL[f.estado] ?? f.estado,
      creado: aFechaISO(new Date(f.creadoEn)),
    });
    estilizarFilaDatos(fila, columnas, indice);
  });

  await descargarWorkbook(workbook, `reporte-solicitudes-${desde}-a-${hasta}.xlsx`);
}

export async function exportarReporteSaldosAExcel(filas: ColaboradorConSaldo[], filtroLabel: string) {
  const columnas: ColumnaReporte[] = [
    { header: "Código", key: "codigo", width: 12 },
    { header: "Nombre", key: "nombre", width: 28 },
    { header: "Cargo", key: "cargo", width: 24 },
    { header: "Área", key: "area", width: 20 },
    { header: "Tipo de personal", key: "tipo", width: 18 },
    { header: "Activo", key: "activo", width: 10 },
    { header: "Saldo (días)", key: "saldo", width: 14, numerica: true, numFmt: "0.0" },
  ];

  const { workbook, hoja, logoId } = await crearLibroConEncabezado({
    nombreHoja: "Resumen",
    titulo: "Reporte de saldos de vacaciones",
    subtitulo: `Filtro: ${filtroLabel} · Generado el ${formatearFechaLarga(aFechaISO())}`,
    columnas,
  });

  filas.forEach((c, indice) => {
    const fila = hoja.addRow({
      codigo: c.codigo,
      nombre: c.nombre,
      cargo: c.cargo ?? "",
      area: c.areaNombre,
      tipo: c.tipoPersonalNombre,
      activo: c.activo ? "Sí" : "No",
      saldo: c.saldo,
    });
    estilizarFilaDatos(fila, columnas, indice);
  });

  // Una hoja por colaborador de la lista filtrada, con el desglose mensual
  // de devengo/descanso del año — igual que el resumen, respeta el filtro.
  if (filas.length > 0) {
    const anio = new Date().getFullYear();
    const desglose = await obtenerDesgloceSaldo(
      filas.map((f) => f.id),
      `${anio}-01-01`,
      `${anio}-12-31`
    );
    const nombresUsados = new Set<string>(["Resumen"]);
    for (const persona of desglose) {
      agregarHojaColaborador(workbook, nombresUsados, persona, anio, logoId);
    }
  }

  const fecha = aFechaISO();
  await descargarWorkbook(workbook, `reporte-saldos-${slug(filtroLabel)}-${fecha}.xlsx`);
}

export async function exportarReporteAusentismoAExcel(
  filas: FilaReporteAusentismo[],
  desde: string,
  hasta: string
) {
  const columnas: ColumnaReporte[] = [
    { header: "Colaborador", key: "colaborador", width: 28 },
    { header: "Área", key: "area", width: 20 },
    { header: "Días de vacaciones", key: "diasVac", width: 16, numerica: true, numFmt: "0.0" },
    { header: "Permisos (cant.)", key: "permisos", width: 14, numerica: true, numFmt: "0" },
    { header: "Días de permiso (equiv.)", key: "diasPermiso", width: 18, numerica: true, numFmt: "0.0" },
    { header: "Días de subsidio", key: "diasSubsidio", width: 16, numerica: true, numFmt: "0.0" },
    { header: "Total días de ausencia", key: "total", width: 18, numerica: true, numFmt: "0.0" },
  ];

  const { workbook, hoja } = await crearLibroConEncabezado({
    nombreHoja: "Ausentismo",
    titulo: "Reporte de ausentismo",
    subtitulo: `Periodo ${formatearFechaLarga(desde)} — ${formatearFechaLarga(hasta)} · Generado el ${formatearFechaLarga(
      aFechaISO()
    )}`,
    columnas,
  });

  filas.forEach((f, indice) => {
    const fila = hoja.addRow({
      colaborador: f.colaboradorNombre,
      area: f.areaNombre,
      diasVac: f.diasVacaciones,
      permisos: f.cantidadPermisos,
      diasPermiso: f.diasPermisoEquivalentes,
      diasSubsidio: f.diasSubsidio,
      total: f.totalDiasAusencia,
    });
    estilizarFilaDatos(fila, columnas, indice);
    fila.getCell("total").font = { bold: true, size: 10, color: { argb: "FF14181F" } };
  });

  await descargarWorkbook(workbook, `reporte-ausentismo-${desde}-a-${hasta}.xlsx`);
}

const COLUMNAS_ESTADO_CUENTA: ColumnaReporte[] = [
  { header: "Mes", key: "mes", width: 18 },
  { header: "Saldo del mes anterior", key: "saldoAnterior", width: 20, numerica: true, numFmt: "0.0" },
  { header: "Devengo del mes", key: "devengo", width: 16, numerica: true, numFmt: "0.0" },
  { header: "Descanso", key: "descanso", width: 14, numerica: true, numFmt: "0.0" },
  { header: "Permiso", key: "permiso", width: 14, numerica: true, numFmt: "0.0" },
  { header: "Ajuste", key: "ajuste", width: 14, numerica: true, numFmt: "0.0" },
  { header: "Saldo de ese mes", key: "saldoFinal", width: 18, numerica: true, numFmt: "0.0" },
];

// Una hoja por colaborador (mismo patrón que agregarHojaColaborador para el
// export de Saldos): permite generar el estado de cuenta de un solo
// colaborador o de varios a la vez (por área o tipo de personal) en un único
// libro, sin recargar el logo por persona.
function agregarHojaEstadoCuenta(
  workbook: ExcelJS.Workbook,
  nombresUsados: Set<string>,
  persona: DesgloceSaldoColaborador,
  desde: string,
  hasta: string,
  logoId: number | null
) {
  const nombreHoja = nombreHojaUnico(`${persona.codigo} ${persona.nombre}`, nombresUsados);
  const hoja = workbook.addWorksheet(nombreHoja, { views: [{ state: "frozen", ySplit: FILA_ENCABEZADOS }] });

  hoja.columns = COLUMNAS_ESTADO_CUENTA.map((c) => ({ key: c.key, width: c.width }));

  pintarEncabezadoMarca(hoja, {
    ultimaColumna: COLUMNAS_ESTADO_CUENTA.length,
    titulo: `Estado de cuenta de vacaciones — ${persona.nombre}`,
    subtitulo: `${persona.codigo} · ${persona.areaNombre} · Periodo ${formatearFechaLarga(
      desde
    )} — ${formatearFechaLarga(hasta)} · Generado el ${formatearFechaLarga(aFechaISO())}`,
    logoId,
  });

  const filaHeaders = hoja.getRow(FILA_ENCABEZADOS);
  COLUMNAS_ESTADO_CUENTA.forEach((c, i) => {
    const celda = filaHeaders.getCell(i + 1);
    celda.value = c.header;
    celda.font = { bold: true, size: 10, color: { argb: BLANCO } };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: AZUL_STM } };
    celda.alignment = { vertical: "middle", horizontal: "left" };
    celda.border = BORDE_DELGADO;
  });
  filaHeaders.height = 22;

  hoja.autoFilter = {
    from: { row: FILA_ENCABEZADOS, column: 1 },
    to: { row: FILA_ENCABEZADOS, column: COLUMNAS_ESTADO_CUENTA.length },
  };

  persona.meses.forEach((fila, indice) => {
    const filaExcel = hoja.addRow({
      mes: `${MESES[fila.mes - 1]} ${fila.anio}`,
      saldoAnterior: fila.saldoInicial,
      devengo: fila.devengado,
      descanso: fila.descansado,
      permiso: fila.permiso,
      ajuste: fila.ajuste,
      saldoFinal: fila.saldoAcumulado,
    });
    estilizarFilaDatos(filaExcel, COLUMNAS_ESTADO_CUENTA, indice);
    if (fila.saldoInicial < 0) {
      filaExcel.getCell("saldoAnterior").font = { bold: true, size: 9, color: { argb: ROSA_INK } };
    }
    if (fila.saldoAcumulado < 0) {
      filaExcel.getCell("saldoFinal").font = { bold: true, size: 9, color: { argb: ROSA_INK } };
    }
  });

  const filaTotal = hoja.addRow({
    mes: "Total del período",
    saldoAnterior: persona.saldoInicial,
    devengo: persona.totalDevengado,
    descanso: persona.totalDescansado,
    permiso: persona.totalPermiso,
    ajuste: persona.totalAjuste,
    saldoFinal: persona.saldoFinal,
  });
  estilizarFilaDatos(filaTotal, COLUMNAS_ESTADO_CUENTA, persona.meses.length);
  filaTotal.eachCell((celda) => {
    celda.font = { bold: true, size: 9, color: { argb: "FF14181F" } };
    celda.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFEDEEF2" } };
  });
}

/** Exporta el estado de cuenta de uno o varios colaboradores (por ejemplo,
 * todos los de un área o un tipo de personal) en un solo libro: una hoja
 * "Resumen" con los totales del período de cada colaborador, seguida de una
 * hoja por persona con el detalle mes a mes. */
export async function exportarEstadoCuentaAExcel(
  personas: DesgloceSaldoColaborador[],
  desde: string,
  hasta: string
) {
  if (personas.length === 0) return;

  const columnasResumen: ColumnaReporte[] = [
    { header: "Código", key: "codigo", width: 12 },
    { header: "Nombre", key: "nombre", width: 28 },
    { header: "Área", key: "area", width: 20 },
    { header: "Saldo inicial", key: "saldoInicial", width: 14, numerica: true, numFmt: "0.0" },
    { header: "Devengo", key: "devengo", width: 12, numerica: true, numFmt: "0.0" },
    { header: "Descanso", key: "descanso", width: 12, numerica: true, numFmt: "0.0" },
    { header: "Permiso", key: "permiso", width: 12, numerica: true, numFmt: "0.0" },
    { header: "Ajuste", key: "ajuste", width: 12, numerica: true, numFmt: "0.0" },
    { header: "Saldo final", key: "saldoFinal", width: 14, numerica: true, numFmt: "0.0" },
  ];

  const { workbook, hoja, logoId } = await crearLibroConEncabezado({
    nombreHoja: "Resumen",
    titulo: "Estado de cuenta de vacaciones",
    subtitulo: `Periodo ${formatearFechaLarga(desde)} — ${formatearFechaLarga(
      hasta
    )} · Generado el ${formatearFechaLarga(aFechaISO())}`,
    columnas: columnasResumen,
  });

  personas.forEach((p, indice) => {
    const fila = hoja.addRow({
      codigo: p.codigo,
      nombre: p.nombre,
      area: p.areaNombre,
      saldoInicial: p.saldoInicial,
      devengo: p.totalDevengado,
      descanso: p.totalDescansado,
      permiso: p.totalPermiso,
      ajuste: p.totalAjuste,
      saldoFinal: p.saldoFinal,
    });
    estilizarFilaDatos(fila, columnasResumen, indice);
    if (p.saldoInicial < 0) fila.getCell("saldoInicial").font = { bold: true, size: 9, color: { argb: ROSA_INK } };
    if (p.saldoFinal < 0) fila.getCell("saldoFinal").font = { bold: true, size: 9, color: { argb: ROSA_INK } };
  });

  const nombresUsados = new Set<string>(["Resumen"]);
  for (const persona of personas) {
    agregarHojaEstadoCuenta(workbook, nombresUsados, persona, desde, hasta, logoId);
  }

  const nombreArchivo =
    personas.length === 1
      ? `estado-cuenta-${slug(personas[0].codigo)}-${desde}-a-${hasta}.xlsx`
      : `estado-cuenta-${personas.length}-colaboradores-${desde}-a-${hasta}.xlsx`;

  await descargarWorkbook(workbook, nombreArchivo);
}

export async function exportarReporteAjustesAExcel(filas: FilaReporteAjuste[], desde: string, hasta: string) {
  const columnas: ColumnaReporte[] = [
    { header: "Colaborador", key: "colaborador", width: 28 },
    { header: "Área", key: "area", width: 20 },
    { header: "Fecha", key: "fecha", width: 14 },
    { header: "Cantidad (días)", key: "cantidad", width: 16, numerica: true, numFmt: "0.0" },
    { header: "Motivo", key: "motivo", width: 40 },
  ];

  const { workbook, hoja } = await crearLibroConEncabezado({
    nombreHoja: "Ajustes",
    titulo: "Auditoría de ajustes manuales",
    subtitulo: `Periodo ${formatearFechaLarga(desde)} — ${formatearFechaLarga(hasta)} · Generado el ${formatearFechaLarga(
      aFechaISO()
    )}`,
    columnas,
  });

  filas.forEach((f, indice) => {
    const fila = hoja.addRow({
      colaborador: f.colaboradorNombre,
      area: f.areaNombre,
      fecha: f.fecha,
      cantidad: f.cantidad,
      motivo: f.descripcion ?? "",
    });
    estilizarFilaDatos(fila, columnas, indice);
    fila.getCell("cantidad").font = {
      bold: true,
      size: 10,
      color: { argb: f.cantidad < 0 ? ROSA_INK : VERDE_STM },
    };
  });

  await descargarWorkbook(workbook, `reporte-ajustes-${desde}-a-${hasta}.xlsx`);
}