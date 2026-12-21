// src/features/reportes/api.ts
import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";
import type { TipoSolicitud, EstadoSolicitud, DuracionPermiso, MotivoPermiso } from "../formulario/api";

type ColaboradorRelacion = {
  nombre: string;
  area_id: string;
  areas: { nombre: string } | { nombre: string }[] | null;
};

// -----------------------------------------------------------------------
// Reporte de solicitudes por periodo
// -----------------------------------------------------------------------

export type FiltrosReporteSolicitudes = {
  desde: string;
  hasta: string;
  areaId: string;
  tipo: TipoSolicitud | "";
  estado: EstadoSolicitud | "";
};

export type FilaReporteSolicitud = {
  id: string;
  colaboradorNombre: string;
  areaId: string;
  areaNombre: string;
  tipo: TipoSolicitud;
  estado: EstadoSolicitud;
  fechaInicio: string | null;
  fechaFin: string | null;
  diasSolicitados: number | null;
  fechaPermiso: string | null;
  duracion: DuracionPermiso | null;
  motivoPermiso: MotivoPermiso | null;
  creadoEn: string;
};

function validarRango(desde: string, hasta: string) {
  if (!desde || !hasta) {
    throw new Error("Selecciona el rango de fechas del reporte.");
  }
  if (hasta < desde) {
    throw new Error("La fecha 'hasta' no puede ser anterior a 'desde'.");
  }
}

export async function obtenerReporteSolicitudes(
  filtros: FiltrosReporteSolicitudes
): Promise<FilaReporteSolicitud[]> {
  validarRango(filtros.desde, filtros.hasta);

  let query = supabase
    .from("solicitudes")
    .select(
      "id, tipo, estado, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, duracion, motivo_permiso, creado_en, colaboradores!solicitudes_colaborador_id_fkey(nombre, area_id, areas(nombre))"
    )
    // Una solicitud "cae" en el periodo si su rango de disfrute (vacaciones,
    // subsidio) o su fecha (permiso) se solapa con [desde, hasta] — se filtra
    // por cuándo ocurrió la ausencia, no por cuándo se creó la solicitud.
    .or(
      `and(tipo.eq.VACACIONES,fecha_inicio.lte.${filtros.hasta},fecha_fin.gte.${filtros.desde}),and(tipo.eq.SUBSIDIO,fecha_inicio.lte.${filtros.hasta},fecha_fin.gte.${filtros.desde}),and(tipo.eq.PERMISO,fecha_permiso.gte.${filtros.desde},fecha_permiso.lte.${filtros.hasta})`
    )
    .order("creado_en", { ascending: false });

  if (filtros.tipo) query = query.eq("tipo", filtros.tipo);
  if (filtros.estado) query = query.eq("estado", filtros.estado);

  const { data, error } = await query;
  if (error) throw error;

  const filas = (data ?? []).map((s) => {
    const colaborador = unoDeRelacion(s.colaboradores as ColaboradorRelacion | ColaboradorRelacion[] | null);
    const area = colaborador ? unoDeRelacion(colaborador.areas) : null;

    return {
      id: s.id,
      colaboradorNombre: colaborador?.nombre ?? "—",
      areaId: colaborador?.area_id ?? "",
      areaNombre: area?.nombre ?? "—",
      tipo: s.tipo,
      estado: s.estado,
      fechaInicio: s.fecha_inicio,
      fechaFin: s.fecha_fin,
      diasSolicitados: s.dias_solicitados,
      fechaPermiso: s.fecha_permiso,
      duracion: s.duracion,
      motivoPermiso: s.motivo_permiso,
      creadoEn: s.creado_en,
    };
  });

  return filtros.areaId ? filas.filter((f) => f.areaId === filtros.areaId) : filas;
}

// -----------------------------------------------------------------------
// Reporte de ausentismo por periodo (agregado por colaborador)
// -----------------------------------------------------------------------

export type FiltrosReporteAusentismo = {
  desde: string;
  hasta: string;
  areaId: string;
};

export type FilaReporteAusentismo = {
  colaboradorId: string;
  colaboradorNombre: string;
  areaNombre: string;
  diasVacaciones: number;
  cantidadPermisos: number;
  diasPermisoEquivalentes: number;
  diasSubsidio: number;
  totalDiasAusencia: number;
};

type AcumuladorAusencia = {
  colaboradorId: string;
  colaboradorNombre: string;
  areaId: string;
  areaNombre: string;
  diasVacaciones: number;
  cantidadPermisos: number;
  diasPermisoEquivalentes: number;
  diasSubsidio: number;
};

const ESTADOS_AUSENCIA_REAL: EstadoSolicitud[] = ["APROBADA_AREA", "APROBADA", "DISFRUTADA"];

function diasCalendario(desde: string, hasta: string): number {
  const ms = new Date(hasta).getTime() - new Date(desde).getTime();
  return Math.max(0, Math.round(ms / (1000 * 60 * 60 * 24)));
}

// El trigger de la base de datos calcula `dias_solicitados` para vacaciones;
// para permisos no siempre viene poblado, así que se estima por duración
// cuando falta. Los permisos por HORAS no suman días porque el sistema no
// tiene configurada una jornada laboral de referencia.
function diasEquivalentesPermiso(s: {
  dias_solicitados: number | null;
  duracion: DuracionPermiso | null;
  fecha_permiso: string | null;
  fecha_regreso: string | null;
}): number {
  if (s.dias_solicitados != null) return s.dias_solicitados;
  switch (s.duracion) {
    case "DIA_COMPLETO":
      return 1;
    case "MEDIO_DIA":
      return 0.5;
    case "VARIOS_DIAS":
      return s.fecha_regreso && s.fecha_permiso ? diasCalendario(s.fecha_permiso, s.fecha_regreso) : 0;
    default:
      return 0;
  }
}

export async function obtenerReporteAusentismo(
  filtros: FiltrosReporteAusentismo
): Promise<FilaReporteAusentismo[]> {
  validarRango(filtros.desde, filtros.hasta);

  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "colaborador_id, tipo, estado, dias_solicitados, duracion, fecha_inicio, fecha_fin, fecha_permiso, fecha_regreso, colaboradores!solicitudes_colaborador_id_fkey(nombre, area_id, areas(nombre))"
    )
    .or(
      `and(tipo.eq.VACACIONES,fecha_inicio.lte.${filtros.hasta},fecha_fin.gte.${filtros.desde}),and(tipo.eq.SUBSIDIO,fecha_inicio.lte.${filtros.hasta},fecha_fin.gte.${filtros.desde}),and(tipo.eq.PERMISO,fecha_permiso.gte.${filtros.desde},fecha_permiso.lte.${filtros.hasta})`
    )
    .in("estado", ESTADOS_AUSENCIA_REAL);

  if (error) throw error;

  const porColaborador = new Map<string, AcumuladorAusencia>();

  for (const s of data ?? []) {
    const colaborador = unoDeRelacion(s.colaboradores as ColaboradorRelacion | ColaboradorRelacion[] | null);
    const areaId = colaborador?.area_id ?? "";
    if (filtros.areaId && areaId !== filtros.areaId) continue;

    const actual: AcumuladorAusencia =
      porColaborador.get(s.colaborador_id) ?? {
        colaboradorId: s.colaborador_id,
        colaboradorNombre: colaborador?.nombre ?? "—",
        areaId,
        areaNombre: unoDeRelacion(colaborador?.areas ?? null)?.nombre ?? "—",
        diasVacaciones: 0,
        cantidadPermisos: 0,
        diasPermisoEquivalentes: 0,
        diasSubsidio: 0,
      };

    if (s.tipo === "VACACIONES") {
      actual.diasVacaciones += s.dias_solicitados ?? 0;
    } else if (s.tipo === "SUBSIDIO") {
      // Días calendario inclusivos: un subsidio INSS no excluye fines de
      // semana ni feriados, a diferencia del trigger de vacaciones.
      actual.diasSubsidio += s.fecha_inicio && s.fecha_fin ? diasCalendario(s.fecha_inicio, s.fecha_fin) + 1 : 0;
    } else {
      actual.cantidadPermisos += 1;
      actual.diasPermisoEquivalentes += diasEquivalentesPermiso(s);
    }

    porColaborador.set(s.colaborador_id, actual);
  }

  return Array.from(porColaborador.values())
    .map((f) => ({
      colaboradorId: f.colaboradorId,
      colaboradorNombre: f.colaboradorNombre,
      areaNombre: f.areaNombre,
      diasVacaciones: f.diasVacaciones,
      cantidadPermisos: f.cantidadPermisos,
      diasPermisoEquivalentes: f.diasPermisoEquivalentes,
      diasSubsidio: f.diasSubsidio,
      totalDiasAusencia:
        Math.round((f.diasVacaciones + f.diasPermisoEquivalentes + f.diasSubsidio) * 100) / 100,
    }))
    .sort((a, b) => b.totalDiasAusencia - a.totalDiasAusencia);
}

// -----------------------------------------------------------------------
// Reporte de ajustes manuales de saldo (auditoría)
// -----------------------------------------------------------------------

export type FiltrosReporteAjustes = {
  desde: string;
  hasta: string;
  areaId: string;
};

export type FilaReporteAjuste = {
  id: string;
  colaboradorNombre: string;
  areaId: string;
  areaNombre: string;
  cantidad: number;
  fecha: string;
  descripcion: string | null;
};

export async function obtenerReporteAjustes(filtros: FiltrosReporteAjustes): Promise<FilaReporteAjuste[]> {
  validarRango(filtros.desde, filtros.hasta);

  // Nota: no se especifica el nombre del FK porque `movimientos_vacaciones`
  // no está en las migraciones del repo (se creó desde el dashboard). Si
  // Supabase devuelve error de relación ambigua, hay que agregar aquí
  // `colaboradores!<nombre_del_constraint>(...)`.
  const { data, error } = await supabase
    .from("movimientos_vacaciones")
    .select("id, cantidad, fecha, descripcion, colaborador_id, colaboradores(nombre, area_id, areas(nombre))")
    .eq("tipo", "AJUSTE")
    .gte("fecha", filtros.desde)
    .lte("fecha", filtros.hasta)
    .order("fecha", { ascending: false });

  if (error) throw error;

  const filas = (data ?? []).map((m) => {
    const colaborador = unoDeRelacion(m.colaboradores as ColaboradorRelacion | ColaboradorRelacion[] | null);
    const area = colaborador ? unoDeRelacion(colaborador.areas) : null;

    return {
      id: m.id,
      colaboradorNombre: colaborador?.nombre ?? "—",
      areaId: colaborador?.area_id ?? "",
      areaNombre: area?.nombre ?? "—",
      cantidad: m.cantidad,
      fecha: m.fecha,
      descripcion: m.descripcion,
    };
  });

  return filtros.areaId ? filas.filter((f) => f.areaId === filtros.areaId) : filas;
}

// -----------------------------------------------------------------------
// Desglose anual por colaborador (hojas individuales del Excel de saldos)
// Reconstruye devengo/descanso/ajuste mes a mes desde `movimientos_vacaciones`
// para cualquier rango de fechas (puede cruzar años). El saldo al inicio del
// rango se calcula restando del saldo actual los movimientos del propio
// rango -- solo es exacto si no hay movimientos fechados después de "hoy"
// dentro de ese rango (no se puede reportar un período que todavía no ha
// ocurrido).
// -----------------------------------------------------------------------

export type FilaDesgloceMes = {
  anio: number;
  mes: number;
  saldoInicial: number;
  devengado: number;
  descansado: number;
  permiso: number;
  ajuste: number;
  saldoAcumulado: number;
};

export type DesgloceSaldoColaborador = {
  colaboradorId: string;
  codigo: string;
  nombre: string;
  areaNombre: string;
  saldoInicial: number;
  meses: FilaDesgloceMes[];
  totalDevengado: number;
  totalDescansado: number;
  totalPermiso: number;
  totalAjuste: number;
  saldoFinal: number;
  vacacionesDelRango: { fechaInicio: string; fechaFin: string; dias: number }[];
};

function mesesEnRango(fechaDesde: string, fechaHasta: string): { anio: number; mes: number }[] {
  const [anioIni, mesIni] = fechaDesde.split("-").map(Number);
  const [anioFin, mesFin] = fechaHasta.split("-").map(Number);
  const meses: { anio: number; mes: number }[] = [];
  let anio = anioIni;
  let mes = mesIni;
  while (anio < anioFin || (anio === anioFin && mes <= mesFin)) {
    meses.push({ anio, mes });
    mes += 1;
    if (mes > 12) {
      mes = 1;
      anio += 1;
    }
  }
  return meses;
}

export async function obtenerDesgloceSaldo(
  colaboradorIds: string[],
  fechaDesde: string,
  fechaHasta: string
): Promise<DesgloceSaldoColaborador[]> {
  if (colaboradorIds.length === 0) return [];

  const [colaboradoresRes, movimientosRes, saldosRes, vacacionesRes] = await Promise.all([
    supabase
      .from("colaboradores")
      .select("id, codigo, nombre, areas(nombre)")
      .in("id", colaboradorIds)
      .order("nombre"),
    supabase
      .from("movimientos_vacaciones")
      .select("colaborador_id, tipo, cantidad, fecha")
      .in("colaborador_id", colaboradorIds)
      .gte("fecha", fechaDesde)
      .lte("fecha", fechaHasta),
    supabase.from("saldo_vacaciones").select("colaborador_id, saldo_actual").in("colaborador_id", colaboradorIds),
    supabase
      .from("solicitudes")
      .select("colaborador_id, fecha_inicio, fecha_fin, dias_solicitados")
      .in("colaborador_id", colaboradorIds)
      .eq("tipo", "VACACIONES")
      .in("estado", ["APROBADA_AREA", "APROBADA", "DISFRUTADA"])
      // Se filtra por fecha_fin, no por fecha_inicio: el movimiento DESCANSO
      // que de verdad mueve el saldo (abajo, en movimientosRes) se registra
      // en fecha_fin (generar_descanso_vacaciones). Si se filtrara por
      // fecha_inicio, una solicitud que cruza el límite del rango aparecería
      // en este listado de un lado y su descuento se contabilizaría del otro.
      .gte("fecha_fin", fechaDesde)
      .lte("fecha_fin", fechaHasta),
  ]);

  if (colaboradoresRes.error) throw colaboradoresRes.error;
  if (movimientosRes.error) throw movimientosRes.error;
  if (saldosRes.error) throw saldosRes.error;
  if (vacacionesRes.error) throw vacacionesRes.error;

  const saldoPorId = new Map((saldosRes.data ?? []).map((s) => [s.colaborador_id, s.saldo_actual]));

  const movimientosPorColaborador = new Map<string, { tipo: string; cantidad: number; anio: number; mes: number }[]>();
  for (const m of movimientosRes.data ?? []) {
    const fecha = new Date(`${m.fecha}T00:00:00`);
    const lista = movimientosPorColaborador.get(m.colaborador_id) ?? [];
    lista.push({ tipo: m.tipo, cantidad: m.cantidad, anio: fecha.getFullYear(), mes: fecha.getMonth() + 1 });
    movimientosPorColaborador.set(m.colaborador_id, lista);
  }

  const vacacionesPorColaborador = new Map<string, { fechaInicio: string; fechaFin: string; dias: number }[]>();
  for (const v of vacacionesRes.data ?? []) {
    const lista = vacacionesPorColaborador.get(v.colaborador_id) ?? [];
    lista.push({ fechaInicio: v.fecha_inicio!, fechaFin: v.fecha_fin!, dias: v.dias_solicitados ?? 0 });
    vacacionesPorColaborador.set(v.colaborador_id, lista);
  }

  const mesesBase = mesesEnRango(fechaDesde, fechaHasta);

  return (colaboradoresRes.data ?? []).map((c) => {
    const movimientos = movimientosPorColaborador.get(c.id) ?? [];
    const meses: FilaDesgloceMes[] = mesesBase.map(({ anio, mes }) => ({
      anio,
      mes,
      saldoInicial: 0,
      devengado: 0,
      descansado: 0,
      permiso: 0,
      ajuste: 0,
      saldoAcumulado: 0,
    }));
    const indicePorClave = new Map(meses.map((f, i) => [`${f.anio}-${f.mes}`, i]));

    for (const m of movimientos) {
      const indice = indicePorClave.get(`${m.anio}-${m.mes}`);
      if (indice === undefined) continue;
      const fila = meses[indice];
      if (m.tipo === "DEVENGO") fila.devengado += m.cantidad;
      else if (m.tipo === "DESCANSO") fila.descansado += m.cantidad;
      else if (m.tipo === "PERMISO") fila.permiso += m.cantidad;
      else fila.ajuste += m.cantidad;
    }

    const totalDevengado = meses.reduce((acc, f) => acc + f.devengado, 0);
    const totalDescansado = meses.reduce((acc, f) => acc + f.descansado, 0);
    const totalPermiso = meses.reduce((acc, f) => acc + f.permiso, 0);
    const totalAjuste = meses.reduce((acc, f) => acc + f.ajuste, 0);
    const saldoActual = saldoPorId.get(c.id) ?? 0;
    // descansado y permiso ya vienen con signo negativo (son descuentos), así
    // que saldoActual = saldoInicial + devengado + descansado + permiso + ajuste
    // despeja directo, sin restar dos veces el mismo signo (bug anterior).
    const saldoInicial = saldoActual - totalDevengado - totalDescansado - totalPermiso - totalAjuste;

    let acumulado = saldoInicial;
    for (const fila of meses) {
      fila.saldoInicial = Math.round(acumulado * 100) / 100;
      acumulado = acumulado + fila.devengado + fila.descansado + fila.permiso + fila.ajuste;
      fila.devengado = Math.round(fila.devengado * 100) / 100;
      fila.descansado = Math.round(fila.descansado * 100) / 100;
      fila.permiso = Math.round(fila.permiso * 100) / 100;
      fila.ajuste = Math.round(fila.ajuste * 100) / 100;
      fila.saldoAcumulado = Math.round(acumulado * 100) / 100;
    }

    const area = unoDeRelacion(c.areas as { nombre: string } | { nombre: string }[] | null);

    return {
      colaboradorId: c.id,
      codigo: c.codigo,
      nombre: c.nombre,
      areaNombre: area?.nombre ?? "—",
      saldoInicial: Math.round(saldoInicial * 100) / 100,
      meses,
      totalDevengado: Math.round(totalDevengado * 100) / 100,
      totalDescansado: Math.round(totalDescansado * 100) / 100,
      totalPermiso: Math.round(totalPermiso * 100) / 100,
      totalAjuste: Math.round(totalAjuste * 100) / 100,
      saldoFinal: Math.round(saldoActual * 100) / 100,
      vacacionesDelRango: (vacacionesPorColaborador.get(c.id) ?? []).sort((a, b) =>
        a.fechaInicio.localeCompare(b.fechaInicio)
      ),
    };
  });
} 