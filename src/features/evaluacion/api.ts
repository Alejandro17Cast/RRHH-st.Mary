// src/features/evaluacion/api.ts
import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";
import { aFechaISO } from "../../utils/format";

export type ModoEvaluacion = "AUTOEVALUACION" | "EVALUACION_ENCARGADO" | "EVALUACION_JEFE";

export type PeriodoEvaluacion = {
  id: string;
  nombre: string;
  fechaInicio: string;
  fechaFin: string;
};

export async function obtenerPeriodoVigente(): Promise<PeriodoEvaluacion | null> {
  const hoy = aFechaISO();
  const { data, error } = await supabase
    .from("periodos_evaluacion")
    .select("id, nombre, fecha_inicio, fecha_fin")
    .eq("activo", true)
    .lte("fecha_inicio", hoy)
    .gte("fecha_fin", hoy)
    .order("fecha_inicio", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  return { id: data.id, nombre: data.nombre, fechaInicio: data.fecha_inicio, fechaFin: data.fecha_fin };
}

export type MiContextoEvaluacion = {
  categoriaEvaluacionId: string | null;
  categoriaEvaluacionNombre: string | null;
  jefeInmediatoId: string | null;
  jefeInmediatoNombre: string | null;
};

export async function obtenerMiContexto(miId: string): Promise<MiContextoEvaluacion> {
  const { data, error } = await supabase
    .from("colaboradores")
    .select("categoria_evaluacion_id, categorias_evaluacion(nombre), jefe_inmediato_id, jefe:jefe_inmediato_id(nombre)")
    .eq("id", miId)
    .single();
  if (error) throw error;

  return {
    categoriaEvaluacionId: data.categoria_evaluacion_id,
    categoriaEvaluacionNombre:
      unoDeRelacion(data.categorias_evaluacion as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
    jefeInmediatoId: data.jefe_inmediato_id,
    jefeInmediatoNombre: unoDeRelacion(data.jefe as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
  };
}

export type EscalaOpcion = { valor: number; etiqueta: string; peso?: number };

export type PreguntaFormulario = {
  id: string;
  orden: number;
  texto: string;
  tipoRespuesta: "ESCALA" | "SI_NO";
};

export type SeccionFormulario = {
  id: string;
  orden: number;
  nombre: string;
  preguntas: PreguntaFormulario[];
};

export type FormularioCompleto = {
  id: string;
  modo: ModoEvaluacion;
  titulo: string;
  introduccion: string | null;
  escala: EscalaOpcion[];
  secciones: SeccionFormulario[];
};

async function construirFormularioCompleto(formularioRow: {
  id: string;
  modo: ModoEvaluacion;
  titulo: string;
  introduccion: string | null;
  escala: EscalaOpcion[];
}): Promise<FormularioCompleto> {
  const { data: secciones, error: errorSecciones } = await supabase
    .from("formulario_secciones")
    .select("id, orden, nombre, formulario_preguntas(id, orden, texto, tipo_respuesta)")
    .eq("formulario_id", formularioRow.id)
    .order("orden");
  if (errorSecciones) throw errorSecciones;

  return {
    ...formularioRow,
    secciones: (secciones ?? []).map((s) => ({
      id: s.id,
      orden: s.orden,
      nombre: s.nombre,
      preguntas: (
        (s.formulario_preguntas ?? []) as { id: string; orden: number; texto: string; tipo_respuesta: "ESCALA" | "SI_NO" }[]
      )
        .map((p) => ({
          id: p.id,
          orden: p.orden,
          texto: p.texto,
          tipoRespuesta: p.tipo_respuesta,
        }))
        .sort((a, b) => a.orden - b.orden),
    })),
  };
}

/** Formulario que le toca a un colaborador según el modo y su categoría (null para el universal de EVALUACION_JEFE). */
export async function obtenerFormulario(
  modo: ModoEvaluacion,
  categoriaEvaluacionId: string | null
): Promise<FormularioCompleto | null> {
  let consulta = supabase
    .from("formularios_evaluacion")
    .select("id, modo, titulo, introduccion, escala")
    .eq("modo", modo)
    .eq("activo", true);

  consulta = categoriaEvaluacionId
    ? consulta.eq("categoria_evaluacion_id", categoriaEvaluacionId)
    : consulta.is("categoria_evaluacion_id", null);

  const { data, error } = await consulta.maybeSingle();
  if (error) throw error;
  if (!data) return null;

  return construirFormularioCompleto(data as unknown as FormularioCompleto);
}

export async function obtenerFormularioPorId(formularioId: string): Promise<FormularioCompleto> {
  const { data, error } = await supabase
    .from("formularios_evaluacion")
    .select("id, modo, titulo, introduccion, escala")
    .eq("id", formularioId)
    .single();
  if (error) throw error;
  return construirFormularioCompleto(data as unknown as FormularioCompleto);
}

export type EstadoEnvio = { respuestaId: string; formularioId: string };

/** De mis propias respuestas en el periodo: la autoevaluación que envié y la evaluación que hice de mi jefe, si aplica. */
export async function obtenerMisEnvios(periodoId: string, miId: string): Promise<Record<ModoEvaluacion, EstadoEnvio | null>> {
  const { data, error } = await supabase
    .from("respuestas_evaluacion")
    .select("id, formulario_id, formularios_evaluacion(modo)")
    .eq("periodo_id", periodoId)
    .eq("colaborador_evaluador_id", miId);
  if (error) throw error;

  const resultado: Record<ModoEvaluacion, EstadoEnvio | null> = {
    AUTOEVALUACION: null,
    EVALUACION_ENCARGADO: null,
    EVALUACION_JEFE: null,
  };

  for (const fila of data ?? []) {
    const modo = unoDeRelacion(
      fila.formularios_evaluacion as { modo: ModoEvaluacion } | { modo: ModoEvaluacion }[] | null
    )?.modo;
    if (modo === "AUTOEVALUACION") resultado.AUTOEVALUACION = { respuestaId: fila.id, formularioId: fila.formulario_id };
    if (modo === "EVALUACION_JEFE") resultado.EVALUACION_JEFE = { respuestaId: fila.id, formularioId: fila.formulario_id };
  }

  return resultado;
}

export type PersonaParaEvaluar = {
  colaboradorId: string;
  nombre: string;
  codigo: string;
  categoriaEvaluacionId: string | null;
  categoriaEvaluacionNombre: string | null;
  respuestaId: string | null;
  autoevaluacionId: string | null;
};

/** Colaboradores a mi cargo (el mismo "mi equipo" de vacaciones: mi área/delegada
 * unida con quien me tenga de responsable inmediato), o todos los activos sin
 * responsable asignado si soy RRHH, con su estado en el periodo dado. */
export async function obtenerMiEquipoParaEvaluar(
  periodoId: string,
  miId: string,
  soyRRHH: boolean
): Promise<PersonaParaEvaluar[]> {
  let colaboradores: {
    id: string;
    nombre: string;
    codigo: string;
    categoria_evaluacion_id: string | null;
    categorias_evaluacion: { nombre: string } | { nombre: string }[] | null;
  }[];

  if (soyRRHH) {
    // RRHH es respaldo solo de quien no tiene responsable inmediato asignado
    // -- quien sí lo tiene ya le toca a ese responsable, y RRHH los revisa
    // igual desde el Panel RRHH → Evaluaciones (filtrado por área).
    const { data, error } = await supabase
      .from("colaboradores")
      .select("id, nombre, codigo, categoria_evaluacion_id, categorias_evaluacion(nombre)")
      .eq("activo", true)
      .neq("id", miId)
      .is("jefe_inmediato_id", null)
      .order("nombre");
    if (error) throw error;
    colaboradores = data ?? [];
  } else {
    // Mismo criterio que "Mi equipo" (vacaciones): ver obtener_mi_equipo_evaluacion().
    const { data, error } = await supabase.rpc("obtener_mi_equipo_evaluacion");
    if (error) throw error;
    const filas = (data ?? []) as {
      colaborador_id: string;
      nombre: string;
      codigo: string;
      categoria_evaluacion_id: string | null;
      categoria_nombre: string | null;
    }[];
    colaboradores = filas.map((c) => ({
      id: c.colaborador_id,
      nombre: c.nombre,
      codigo: c.codigo,
      categoria_evaluacion_id: c.categoria_evaluacion_id,
      categorias_evaluacion: c.categoria_nombre ? { nombre: c.categoria_nombre } : null,
    }));
  }

  if (colaboradores.length === 0) return [];

  const { data: formularios, error: errorFormularios } = await supabase
    .from("formularios_evaluacion")
    .select("id, modo")
    .in("modo", ["EVALUACION_ENCARGADO", "AUTOEVALUACION"]);
  if (errorFormularios) throw errorFormularios;
  const idsFormularioEncargado = (formularios ?? []).filter((f) => f.modo === "EVALUACION_ENCARGADO").map((f) => f.id);
  const idsFormularioAuto = (formularios ?? []).filter((f) => f.modo === "AUTOEVALUACION").map((f) => f.id);

  const idsEquipo = colaboradores.map((c) => c.id);

  const [{ data: respuestas, error: errorRespuestas }, { data: autoevaluaciones, error: errorAuto }] = await Promise.all([
    supabase
      .from("respuestas_evaluacion")
      .select("id, colaborador_evaluado_id")
      .eq("periodo_id", periodoId)
      .eq("colaborador_evaluador_id", miId)
      .in("formulario_id", idsFormularioEncargado.length > 0 ? idsFormularioEncargado : [""]),
    supabase
      .from("respuestas_evaluacion")
      .select("id, colaborador_evaluado_id")
      .eq("periodo_id", periodoId)
      .in("colaborador_evaluado_id", idsEquipo)
      .in("formulario_id", idsFormularioAuto.length > 0 ? idsFormularioAuto : [""]),
  ]);
  if (errorRespuestas) throw errorRespuestas;
  if (errorAuto) throw errorAuto;

  const respuestaPorEvaluado = new Map((respuestas ?? []).map((r) => [r.colaborador_evaluado_id, r.id]));
  const autoevaluacionPorEvaluado = new Map((autoevaluaciones ?? []).map((r) => [r.colaborador_evaluado_id, r.id]));

  return colaboradores.map((c) => ({
    colaboradorId: c.id,
    nombre: c.nombre,
    codigo: c.codigo,
    categoriaEvaluacionId: c.categoria_evaluacion_id,
    categoriaEvaluacionNombre:
      unoDeRelacion(c.categorias_evaluacion as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
    respuestaId: respuestaPorEvaluado.get(c.id) ?? null,
    autoevaluacionId: autoevaluacionPorEvaluado.get(c.id) ?? null,
  }));
}

export type RespuestaParaEnviar = {
  preguntaId: string;
  valorEscala?: number;
  valorSiNo?: boolean;
};

export async function registrarRespuesta(input: {
  periodoId: string;
  formularioId: string;
  evaluadoId: string;
  comentario: string;
  respuestas: RespuestaParaEnviar[];
}): Promise<string> {
  const { data, error } = await supabase.rpc("registrar_respuesta_evaluacion", {
    p_periodo_id: input.periodoId,
    p_formulario_id: input.formularioId,
    p_evaluado_id: input.evaluadoId,
    p_comentario: input.comentario,
    p_respuestas: input.respuestas,
  });
  if (error) throw error;
  return data as string;
}

export type DetalleRespuesta = {
  comentario: string | null;
  enviadoEn: string;
  evaluadoNombre: string;
  evaluadorNombre: string;
  formulario: FormularioCompleto;
  valores: Record<string, { valorEscala: number | null; valorSiNo: boolean | null }>;
};

export async function obtenerDetalleRespuesta(respuestaId: string): Promise<DetalleRespuesta> {
  const { data, error } = await supabase
    .from("respuestas_evaluacion")
    .select(
      "comentario, enviado_en, formulario_id, evaluado:colaborador_evaluado_id(nombre), evaluador:colaborador_evaluador_id(nombre)"
    )
    .eq("id", respuestaId)
    .single();
  if (error) throw error;

  const [formulario, detalleRes] = await Promise.all([
    obtenerFormularioPorId(data.formulario_id),
    supabase.from("respuestas_evaluacion_detalle").select("pregunta_id, valor_escala, valor_si_no").eq("respuesta_id", respuestaId),
  ]);
  if (detalleRes.error) throw detalleRes.error;

  const valores: DetalleRespuesta["valores"] = {};
  for (const fila of detalleRes.data ?? []) {
    valores[fila.pregunta_id] = { valorEscala: fila.valor_escala, valorSiNo: fila.valor_si_no };
  }

  return {
    comentario: data.comentario,
    enviadoEn: data.enviado_en,
    evaluadoNombre: unoDeRelacion(data.evaluado as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    evaluadorNombre: unoDeRelacion(data.evaluador as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    formulario,
    valores,
  };
}
