// src/features/asistencia/api.ts
import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";
import {
  ORDEN_GRUPOS,
  GRUPO_LABEL,
  clasificarDia,
  type GrupoReporte,
  type Marcacion,
  type Codigo,
  type ResultadoDia,
} from "./reglas";

export type { GrupoReporte, Codigo } from "./reglas";

export type FilaAsistencia = ResultadoDia & {
  codigo: Codigo;
  colaboradorNombre: string;
  codigoColaborador: string;
  grupoReporte: GrupoReporte;
};

export type GrupoAsistencia = {
  grupo: GrupoReporte;
  etiqueta: string;
  personas: FilaAsistencia[];
  totalColaboradores: number;
  presentesOJustificados: number;
  tarde: number;
};

export type MarcacionFueraDeRoster = {
  colaboradorId: string;
  colaboradorNombre: string;
  codigoColaborador: string;
  hora: string;
  tipo: "ENTRADA" | "SALIDA";
};

export type ReporteDelDia = {
  fecha: string;
  grupos: GrupoAsistencia[];
  totales: { colaboradores: number; presentesOJustificados: number; tarde: number };
  fueraDeRoster: MarcacionFueraDeRoster[];
};

type ConfigRow = {
  colaborador_id: string;
  grupo_reporte: GrupoReporte;
  hora_entrada_autorizada: string | null;
  excluido_de_reporte: boolean;
  solo_salida_valida: boolean;
  marcaje_invertido: boolean;
  colaboradores:
    | { nombre: string; codigo: string; activo: boolean }
    | { nombre: string; codigo: string; activo: boolean }[]
    | null;
};

/**
 * El activo/inactivo de un colaborador se define una sola vez, en
 * Colaboradores (`colaboradores.activo`) — aquí solo se lee ese valor
 * (join con `!inner` para poder filtrar por él) en vez de mantener una
 * bandera de "activo" aparte en `configuracion_asistencia` que podía
 * quedar desincronizada.
 */
async function obtenerConfiguracionActiva() {
  const { data, error } = await supabase
    .from("configuracion_asistencia")
    .select(
      "colaborador_id, grupo_reporte, hora_entrada_autorizada, excluido_de_reporte, solo_salida_valida, marcaje_invertido, colaboradores!inner(nombre, codigo, activo)"
    )
    .eq("colaboradores.activo", true);

  if (error) throw error;
  return (data ?? []) as ConfigRow[];
}

async function obtenerSolicitudesVigentes(fecha: string) {
  const { data, error } = await supabase
    .from("solicitudes")
    .select("colaborador_id, tipo, estado, fecha_inicio, fecha_fin, fecha_permiso, fecha_regreso")
    .in("tipo", ["VACACIONES", "PERMISO", "SUBSIDIO"])
    .in("estado", ["APROBADA_AREA", "APROBADA"])
    .or(
      `and(fecha_inicio.lte.${fecha},fecha_fin.gte.${fecha}),and(fecha_permiso.lte.${fecha},fecha_regreso.gte.${fecha}),fecha_permiso.eq.${fecha}`
    );

  if (error) throw error;

  const vigentePorColaborador = new Map<string, "VACACIONES" | "PERMISO" | "SUBSIDIO">();
  for (const s of data ?? []) {
    // (TJ) solo cuenta con permiso real confirmado por RRHH — estado final APROBADA.
    if (s.tipo === "PERMISO" && s.estado !== "APROBADA") continue;
    if (s.tipo === "SUBSIDIO" && s.estado !== "APROBADA") continue;
    if (!vigentePorColaborador.has(s.colaborador_id)) {
      vigentePorColaborador.set(s.colaborador_id, s.tipo as "VACACIONES" | "PERMISO" | "SUBSIDIO");
    }
  }
  return vigentePorColaborador;
}

async function obtenerJustificacionesManuales(fecha: string) {
  const { data, error } = await supabase
    .from("justificaciones_asistencia")
    .select("id, colaborador_id, codigo, nota")
    .eq("fecha", fecha);

  if (error) throw error;

  const mapa = new Map<string, { id: string; codigo: "AJ" | "J"; nota: string | null }>();
  for (const j of data ?? []) {
    mapa.set(j.colaborador_id, { id: j.id, codigo: j.codigo as "AJ" | "J", nota: j.nota });
  }
  return mapa;
}

async function obtenerMarcacionesDelDia(fecha: string) {
  const { data, error } = await supabase
    .from("marcaciones")
    .select("colaborador_id, hora, tipo")
    .eq("fecha", fecha);

  if (error) throw error;

  const porColaborador = new Map<string, Marcacion[]>();
  for (const m of data ?? []) {
    const lista = porColaborador.get(m.colaborador_id) ?? [];
    lista.push({ tipo: m.tipo as "ENTRADA" | "SALIDA", hora: m.hora });
    porColaborador.set(m.colaborador_id, lista);
  }
  return porColaborador;
}

export async function obtenerReporteDelDia(fecha: string): Promise<ReporteDelDia> {
  const [config, solicitudes, justificaciones, marcaciones] = await Promise.all([
    obtenerConfiguracionActiva(),
    obtenerSolicitudesVigentes(fecha),
    obtenerJustificacionesManuales(fecha),
    obtenerMarcacionesDelDia(fecha),
  ]);

  const idsEnRoster = new Set(config.map((c) => c.colaborador_id));

  const filas: FilaAsistencia[] = config.map((c) => {
    const colaborador = unoDeRelacion(c.colaboradores);
    const resultado = clasificarDia({
      config: {
        colaboradorId: c.colaborador_id,
        grupoReporte: c.grupo_reporte,
        horaEntradaAutorizada: c.hora_entrada_autorizada,
        excluidoDeReporte: c.excluido_de_reporte,
        soloSalidaValida: c.solo_salida_valida,
        marcajeInvertido: c.marcaje_invertido,
      },
      fechaISO: fecha,
      marcaciones: marcaciones.get(c.colaborador_id) ?? [],
      solicitudVigente: solicitudes.get(c.colaborador_id) ?? null,
      justificacionManual: justificaciones.get(c.colaborador_id) ?? null,
    });

    return {
      ...resultado,
      colaboradorNombre: colaborador?.nombre ?? "—",
      codigoColaborador: colaborador?.codigo ?? "—",
      grupoReporte: c.grupo_reporte,
    };
  });

  const grupos: GrupoAsistencia[] = ORDEN_GRUPOS.map((grupo) => {
    const personas = filas
      .filter((f) => f.grupoReporte === grupo)
      .sort((a, b) => a.colaboradorNombre.localeCompare(b.colaboradorNombre));
    const tarde = personas.filter((p) => p.sumaAlTotal).length;
    return {
      grupo,
      etiqueta: GRUPO_LABEL[grupo],
      personas,
      totalColaboradores: personas.length,
      presentesOJustificados: personas.length - tarde,
      tarde,
    };
  });

  const totales = grupos.reduce(
    (acc, g) => ({
      colaboradores: acc.colaboradores + g.totalColaboradores,
      presentesOJustificados: acc.presentesOJustificados + g.presentesOJustificados,
      tarde: acc.tarde + g.tarde,
    }),
    { colaboradores: 0, presentesOJustificados: 0, tarde: 0 }
  );

  const fueraDeRoster: MarcacionFueraDeRoster[] = [];
  if (marcaciones.size > 0) {
    const idsFuera = [...marcaciones.keys()].filter((id) => !idsEnRoster.has(id));
    if (idsFuera.length > 0) {
      const { data } = await supabase.from("colaboradores").select("id, nombre, codigo").in("id", idsFuera);
      for (const c of data ?? []) {
        const [primera] = (marcaciones.get(c.id) ?? []).sort((a, b) => a.hora.localeCompare(b.hora));
        if (primera) {
          fueraDeRoster.push({
            colaboradorId: c.id,
            colaboradorNombre: c.nombre,
            codigoColaborador: c.codigo,
            hora: primera.hora,
            tipo: primera.tipo,
          });
        }
      }
    }
  }

  return { fecha, grupos, totales, fueraDeRoster };
}

// ---------------------------------------------------------------------------
// Reportes por periodo (semana/mes/trimestre/semestre/año) — reutiliza el
// mismo motor de clasificación que el reporte del día, pero sobre todos los
// "días evaluados" del rango (los que sí tienen marcaciones cargadas, por
// CSV o por el dispositivo; un día sin datos no se cuenta como ausente).
// ---------------------------------------------------------------------------

type SolicitudRango = {
  colaborador_id: string;
  tipo: "VACACIONES" | "PERMISO" | "SUBSIDIO";
  estado: string;
  fecha_inicio: string | null;
  fecha_fin: string | null;
  fecha_permiso: string | null;
  fecha_regreso: string | null;
};

async function obtenerSolicitudesEnRango(desde: string, hasta: string): Promise<SolicitudRango[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select("colaborador_id, tipo, estado, fecha_inicio, fecha_fin, fecha_permiso, fecha_regreso")
    .in("tipo", ["VACACIONES", "PERMISO", "SUBSIDIO"])
    .in("estado", ["APROBADA_AREA", "APROBADA"])
    .or(
      `and(fecha_inicio.lte.${hasta},fecha_fin.gte.${desde}),and(fecha_permiso.lte.${hasta},fecha_regreso.gte.${desde}),and(fecha_permiso.gte.${desde},fecha_permiso.lte.${hasta})`
    );
  if (error) throw error;
  return (data ?? []) as SolicitudRango[];
}

function solicitudVigenteEnFecha(solicitudes: SolicitudRango[], colaboradorId: string, fecha: string) {
  for (const s of solicitudes) {
    if (s.colaborador_id !== colaboradorId) continue;
    if (s.tipo === "PERMISO" && s.estado !== "APROBADA") continue;
    if (s.tipo === "SUBSIDIO" && s.estado !== "APROBADA") continue;

    if (s.tipo === "VACACIONES" || s.tipo === "SUBSIDIO") {
      if (s.fecha_inicio && s.fecha_fin && s.fecha_inicio <= fecha && fecha <= s.fecha_fin) return s.tipo;
    } else if (s.tipo === "PERMISO" && s.fecha_permiso) {
      const fin = s.fecha_regreso ?? s.fecha_permiso;
      if (s.fecha_permiso <= fecha && fecha <= fin) return s.tipo;
    }
  }
  return null;
}

async function obtenerJustificacionesEnRango(desde: string, hasta: string) {
  const { data, error } = await supabase
    .from("justificaciones_asistencia")
    .select("colaborador_id, fecha, codigo, nota")
    .gte("fecha", desde)
    .lte("fecha", hasta);
  if (error) throw error;

  const mapa = new Map<string, Map<string, { codigo: "AJ" | "J"; nota: string | null }>>();
  for (const j of data ?? []) {
    const porFecha = mapa.get(j.fecha) ?? new Map();
    porFecha.set(j.colaborador_id, { codigo: j.codigo as "AJ" | "J", nota: j.nota });
    mapa.set(j.fecha, porFecha);
  }
  return mapa;
}

async function obtenerMarcacionesEnRango(desde: string, hasta: string) {
  const { data, error } = await supabase
    .from("marcaciones")
    .select("colaborador_id, fecha, hora, tipo")
    .gte("fecha", desde)
    .lte("fecha", hasta);
  if (error) throw error;

  const mapa = new Map<string, Map<string, Marcacion[]>>();
  for (const m of data ?? []) {
    const porColaborador = mapa.get(m.fecha) ?? new Map<string, Marcacion[]>();
    const lista = porColaborador.get(m.colaborador_id) ?? [];
    lista.push({ tipo: m.tipo as "ENTRADA" | "SALIDA", hora: m.hora });
    porColaborador.set(m.colaborador_id, lista);
    mapa.set(m.fecha, porColaborador);
  }
  return mapa;
}

export type FilaGrupoPeriodo = {
  grupo: GrupoReporte;
  etiqueta: string;
  colaboradores: number;
  personaDias: number;
  tarde: number;
  porcentajePuntualidad: number;
};

export type FilaColaboradorPeriodo = {
  colaboradorId: string;
  colaboradorNombre: string;
  codigoColaborador: string;
  grupoReporte: GrupoReporte;
  diasEvaluados: number;
  tarde: number;
};

export type FilaDiaPeriodo = { fecha: string; tarde: number; personaDias: number };

export type ReportePeriodo = {
  desde: string;
  hasta: string;
  diasEvaluados: string[];
  grupos: FilaGrupoPeriodo[];
  totales: { personaDias: number; tarde: number; porcentajePuntualidad: number };
  porDia: FilaDiaPeriodo[];
  rankingTarde: FilaColaboradorPeriodo[];
};

export async function obtenerReportePeriodo(desde: string, hasta: string): Promise<ReportePeriodo> {
  const [config, solicitudes, justificacionesPorFecha, marcacionesPorFecha] = await Promise.all([
    obtenerConfiguracionActiva(),
    obtenerSolicitudesEnRango(desde, hasta),
    obtenerJustificacionesEnRango(desde, hasta),
    obtenerMarcacionesEnRango(desde, hasta),
  ]);

  const diasEvaluados = [...marcacionesPorFecha.keys()].sort();

  const porColaborador = new Map<string, FilaColaboradorPeriodo>();
  for (const c of config) {
    const colaborador = unoDeRelacion(c.colaboradores);
    porColaborador.set(c.colaborador_id, {
      colaboradorId: c.colaborador_id,
      colaboradorNombre: colaborador?.nombre ?? "—",
      codigoColaborador: colaborador?.codigo ?? "—",
      grupoReporte: c.grupo_reporte,
      diasEvaluados: 0,
      tarde: 0,
    });
  }

  const porDia: FilaDiaPeriodo[] = [];
  const tardePorGrupo = new Map<GrupoReporte, number>();
  const diasPorGrupo = new Map<GrupoReporte, number>();

  for (const fecha of diasEvaluados) {
    const marcacionesDelDia = marcacionesPorFecha.get(fecha) ?? new Map<string, Marcacion[]>();
    const justificacionesDelDia = justificacionesPorFecha.get(fecha) ?? new Map();
    let tardeDelDia = 0;
    let personaDiasDelDia = 0;

    for (const c of config) {
      const resultado = clasificarDia({
        config: {
          colaboradorId: c.colaborador_id,
          grupoReporte: c.grupo_reporte,
          horaEntradaAutorizada: c.hora_entrada_autorizada,
          excluidoDeReporte: c.excluido_de_reporte,
          soloSalidaValida: c.solo_salida_valida,
          marcajeInvertido: c.marcaje_invertido,
        },
        fechaISO: fecha,
        marcaciones: marcacionesDelDia.get(c.colaborador_id) ?? [],
        solicitudVigente: solicitudVigenteEnFecha(solicitudes, c.colaborador_id, fecha),
        justificacionManual: justificacionesDelDia.get(c.colaborador_id) ?? null,
      });

      personaDiasDelDia += 1;
      diasPorGrupo.set(c.grupo_reporte, (diasPorGrupo.get(c.grupo_reporte) ?? 0) + 1);

      if (resultado.sumaAlTotal) {
        tardeDelDia += 1;
        tardePorGrupo.set(c.grupo_reporte, (tardePorGrupo.get(c.grupo_reporte) ?? 0) + 1);
        const fila = porColaborador.get(c.colaborador_id)!;
        fila.tarde += 1;
      }
      porColaborador.get(c.colaborador_id)!.diasEvaluados += 1;
    }

    porDia.push({ fecha, tarde: tardeDelDia, personaDias: personaDiasDelDia });
  }

  const grupos: FilaGrupoPeriodo[] = ORDEN_GRUPOS.map((grupo) => {
    const colaboradoresEnGrupo = config.filter((c) => c.grupo_reporte === grupo).length;
    const personaDias = diasPorGrupo.get(grupo) ?? 0;
    const tarde = tardePorGrupo.get(grupo) ?? 0;
    return {
      grupo,
      etiqueta: GRUPO_LABEL[grupo],
      colaboradores: colaboradoresEnGrupo,
      personaDias,
      tarde,
      porcentajePuntualidad: personaDias > 0 ? (personaDias - tarde) / personaDias : 1,
    };
  });

  const totalPersonaDias = grupos.reduce((acc, g) => acc + g.personaDias, 0);
  const totalTarde = grupos.reduce((acc, g) => acc + g.tarde, 0);

  const rankingTarde = [...porColaborador.values()]
    .filter((f) => f.tarde > 0)
    .sort((a, b) => b.tarde - a.tarde)
    .slice(0, 10);

  return {
    desde,
    hasta,
    diasEvaluados,
    grupos,
    totales: {
      personaDias: totalPersonaDias,
      tarde: totalTarde,
      porcentajePuntualidad: totalPersonaDias > 0 ? (totalPersonaDias - totalTarde) / totalPersonaDias : 1,
    },
    porDia,
    rankingTarde,
  };
}

export async function registrarJustificacion(input: {
  colaboradorId: string;
  fecha: string;
  codigo: "AJ" | "J";
  nota: string;
}) {
  const { error } = await supabase
    .from("justificaciones_asistencia")
    .upsert(
      {
        colaborador_id: input.colaboradorId,
        fecha: input.fecha,
        codigo: input.codigo,
        nota: input.nota.trim() || null,
      },
      { onConflict: "colaborador_id,fecha" }
    );
  if (error) throw error;
}

export async function eliminarJustificacion(colaboradorId: string, fecha: string) {
  const { error } = await supabase
    .from("justificaciones_asistencia")
    .delete()
    .eq("colaborador_id", colaboradorId)
    .eq("fecha", fecha);
  if (error) throw error;
}

export type ColaboradorParaVinculo = { id: string; nombre: string; codigo: string };

/** Roster del módulo (colaboradores activos, según Colaboradores) para la pantalla de vínculos del importador. */
export async function obtenerRosterParaVinculos(): Promise<ColaboradorParaVinculo[]> {
  const { data, error } = await supabase
    .from("configuracion_asistencia")
    .select("colaborador_id, colaboradores!inner(nombre, codigo, activo)")
    .eq("colaboradores.activo", true);
  if (error) throw error;

  return (data ?? []).map((c) => {
    const colaborador = unoDeRelacion(
      c.colaboradores as
        | { nombre: string; codigo: string; activo: boolean }
        | { nombre: string; codigo: string; activo: boolean }[]
        | null
    );
    return { id: c.colaborador_id, nombre: colaborador?.nombre ?? "—", codigo: colaborador?.codigo ?? "—" };
  });
}

/** `id_dispositivo` → `colaborador_id`, para que el importador de CSV reconozca a quien ya vinculó antes. */
export async function obtenerMapaIdDispositivo(): Promise<Map<string, string>> {
  const { data, error } = await supabase
    .from("configuracion_asistencia")
    .select("colaborador_id, id_dispositivo")
    .not("id_dispositivo", "is", null);
  if (error) throw error;

  return new Map((data ?? []).map((c) => [c.id_dispositivo as string, c.colaborador_id as string]));
}

export async function vincularIdDispositivo(colaboradorId: string, idDispositivo: string) {
  const { error } = await supabase
    .from("configuracion_asistencia")
    .update({ id_dispositivo: idDispositivo })
    .eq("colaborador_id", colaboradorId);
  if (error) throw error;
}

export type PersonaAsistencia = {
  colaboradorId: string;
  nombre: string;
  codigo: string;
  grupoReporte: GrupoReporte | null;
  horaEntradaAutorizada: string | null;
  excluidoDeReporte: boolean;
  soloSalidaValida: boolean;
  marcajeInvertido: boolean;
};

/**
 * Todos los colaboradores activos (el activo/inactivo se define en
 * Colaboradores, no aquí), con su configuración de asistencia si ya la
 * tienen (valores por defecto en lo demás si no).
 */
export async function obtenerPersonasAsistencia(): Promise<PersonaAsistencia[]> {
  const [colaboradoresRes, configRes] = await Promise.all([
    supabase.from("colaboradores").select("id, nombre, codigo").eq("activo", true).order("nombre"),
    supabase
      .from("configuracion_asistencia")
      .select(
        "colaborador_id, grupo_reporte, hora_entrada_autorizada, excluido_de_reporte, solo_salida_valida, marcaje_invertido"
      ),
  ]);

  if (colaboradoresRes.error) throw colaboradoresRes.error;
  if (configRes.error) throw configRes.error;

  const configPorId = new Map((configRes.data ?? []).map((c) => [c.colaborador_id, c]));

  return (colaboradoresRes.data ?? []).map((c) => {
    const config = configPorId.get(c.id);
    return {
      colaboradorId: c.id,
      nombre: c.nombre,
      codigo: c.codigo,
      grupoReporte: (config?.grupo_reporte as GrupoReporte | undefined) ?? null,
      horaEntradaAutorizada: config?.hora_entrada_autorizada ?? null,
      excluidoDeReporte: config?.excluido_de_reporte ?? false,
      soloSalidaValida: config?.solo_salida_valida ?? false,
      marcajeInvertido: config?.marcaje_invertido ?? false,
    };
  });
}

/**
 * Crea o actualiza la configuración de asistencia de un colaborador (grupo de
 * reporte y excepciones). Un colaborador sin fila todavía queda dado de alta
 * la primera vez que se guarda aquí -- por eso el grupo es obligatorio: sin
 * él, el motor de reglas (reglas.ts) no sabe contra qué límite de hora
 * evaluarlo. El activo/inactivo no se toca aquí: se hereda de Colaboradores.
 */
export async function actualizarPersonaAsistencia(
  colaboradorId: string,
  cambios: {
    grupoReporte: GrupoReporte;
    horaEntradaAutorizada: string | null;
    excluidoDeReporte: boolean;
    soloSalidaValida: boolean;
    marcajeInvertido: boolean;
  }
) {
  const { error } = await supabase.from("configuracion_asistencia").upsert(
    {
      colaborador_id: colaboradorId,
      grupo_reporte: cambios.grupoReporte,
      hora_entrada_autorizada: cambios.horaEntradaAutorizada,
      excluido_de_reporte: cambios.excluidoDeReporte,
      solo_salida_valida: cambios.soloSalidaValida,
      marcaje_invertido: cambios.marcajeInvertido,
    },
    { onConflict: "colaborador_id" }
  );
  if (error) throw error;
}
