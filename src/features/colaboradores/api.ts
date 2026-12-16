import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";

export type RolColaborador = "RRHH" | "ENCARGADO_AREA" | "PERSONAL";

export type ColaboradorConSaldo = {
  id: string;
  codigo: string;
  nombre: string;
  cargo: string | null;
  rol: RolColaborador;
  activo: boolean;
  tipoPersonalId: string;
  tipoPersonalNombre: string;
  areaId: string;
  areaNombre: string;
  jefeInmediatoId: string | null;
  encargadoNombre: string | null;
  categoriaEvaluacionId: string | null;
  categoriaEvaluacionNombre: string | null;
  esDirector: boolean;
  fechaIngreso: string | null;
  fechaCese: string | null;
  saldo: number;
};

export async function obtenerTodosLosColaboradores(): Promise<ColaboradorConSaldo[]> {
  const { data, error } = await supabase
    .from("colaboradores")
    .select(
      "id, codigo, nombre, cargo, rol, activo, tipo_personal_id, area_id, jefe_inmediato_id, categoria_evaluacion_id, es_director, fecha_ingreso, fecha_cese, tipos_personal(nombre), areas(nombre), jefe:jefe_inmediato_id(nombre), categorias_evaluacion(nombre)"
    )
    .order("nombre");

  if (error) throw error;
  if ((data ?? []).length === 0) return [];

  // Sin filtro .in(ids): con ~150+ colaboradores esa lista de uuids en la URL
  // crece sin límite. saldo_vacaciones ya es una vista liviana (un número por
  // colaborador), así que traerla completa es más barato que armar esa URL.
  const { data: saldos, error: errorSaldos } = await supabase.from("saldo_vacaciones").select("colaborador_id, saldo_actual");

  if (errorSaldos) throw errorSaldos;

  const saldoPorId = new Map((saldos ?? []).map((s) => [s.colaborador_id, s.saldo_actual]));

  return (data ?? []).map((c) => ({
    id: c.id,
    codigo: c.codigo,
    nombre: c.nombre,
    cargo: c.cargo,
    rol: c.rol,
    activo: c.activo,
    tipoPersonalId: c.tipo_personal_id,
    tipoPersonalNombre:
      unoDeRelacion(c.tipos_personal as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    areaId: c.area_id,
    areaNombre: unoDeRelacion(c.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    jefeInmediatoId: c.jefe_inmediato_id,
    encargadoNombre: unoDeRelacion(c.jefe as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
    categoriaEvaluacionId: c.categoria_evaluacion_id,
    categoriaEvaluacionNombre:
      unoDeRelacion(c.categorias_evaluacion as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
    esDirector: c.es_director,
    fechaIngreso: c.fecha_ingreso,
    fechaCese: c.fecha_cese,
    saldo: saldoPorId.get(c.id) ?? 0,
  }));
}

export type OpcionSimple = { id: string; nombre: string };
export type OpcionTipoPersonal = OpcionSimple & { prefijoCodigo: string | null };

export async function obtenerOpcionesEdicion(): Promise<{
  tipos: OpcionTipoPersonal[];
  areas: OpcionSimple[];
  categoriasEvaluacion: OpcionSimple[];
}> {
  const [tiposRes, areasRes, categoriasRes] = await Promise.all([
    supabase.from("tipos_personal").select("id, nombre, prefijo_codigo").eq("activo", true).order("nombre"),
    supabase.from("areas").select("id, nombre").eq("activo", true).order("nombre"),
    supabase.from("categorias_evaluacion").select("id, nombre").eq("activo", true).order("nombre"),
  ]);

  if (tiposRes.error) throw tiposRes.error;
  if (areasRes.error) throw areasRes.error;
  if (categoriasRes.error) throw categoriasRes.error;

  const tipos = (tiposRes.data ?? []).map((t) => ({
    id: t.id,
    nombre: t.nombre,
    prefijoCodigo: t.prefijo_codigo,
  }));

  return { tipos, areas: areasRes.data ?? [], categoriasEvaluacion: categoriasRes.data ?? [] };
}

/**
 * Siguiente código disponible para un prefijo de tipo de personal (p. ej.
 * "AD" -> "AD125" si el mayor existente es AD124). Calcula el máximo en JS
 * en vez de ordenar por texto en la base de datos porque "AD999" > "AD1000"
 * alfabéticamente aunque sea menor numéricamente.
 */
export async function obtenerSiguienteCodigo(prefijoCodigo: string): Promise<string> {
  const prefijo = prefijoCodigo.trim().toUpperCase();

  const { data, error } = await supabase.from("colaboradores").select("codigo").ilike("codigo", `${prefijo}%`);
  if (error) throw error;

  let maxNumero = 0;
  for (const fila of data ?? []) {
    const coincidencia = new RegExp(`^${prefijo}(\\d+)$`).exec(fila.codigo);
    if (coincidencia) {
      maxNumero = Math.max(maxNumero, Number(coincidencia[1]));
    }
  }

  const siguiente = maxNumero + 1;
  return `${prefijo}${String(siguiente).padStart(3, "0")}`;
}

export async function actualizarColaborador(
  id: string,
  cambios: {
    nombre: string;
    cargo: string;
    codigo: string;
    tipoPersonalId: string;
    areaId: string;
    rol: RolColaborador;
    jefeInmediatoId: string;
    activo: boolean;
    categoriaEvaluacionId: string;
    esDirector: boolean;
    fechaIngreso: string;
  }
) {
  const { error } = await supabase
    .from("colaboradores")
    .update({
      nombre: cambios.nombre,
      cargo: cambios.cargo || null,
      codigo: cambios.codigo,
      tipo_personal_id: cambios.tipoPersonalId,
      area_id: cambios.areaId,
      rol: cambios.rol,
      jefe_inmediato_id: cambios.jefeInmediatoId || null,
      activo: cambios.activo,
      categoria_evaluacion_id: cambios.categoriaEvaluacionId || null,
      es_director: cambios.esDirector,
      fecha_ingreso: cambios.fechaIngreso || null,
    })
    .eq("id", id);
  if (error) throw error;
}

export async function crearColaborador(input: {
  email: string;
  password: string;
  nombre: string;
  codigo: string;
  cargo: string;
  tipoPersonalId: string;
  areaId: string;
  rol: RolColaborador;
  jefeInmediatoId: string;
}) {
  const { data: sessionData } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;

  if (!accessToken) {
    throw new Error("No hay sesión activa.");
  }

  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string;

  const response = await fetch(`${supabaseUrl}/functions/v1/crear-colaborador`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      email: input.email,
      password: input.password,
      nombre: input.nombre,
      codigo: input.codigo,
      cargo: input.cargo,
      tipoPersonalId: input.tipoPersonalId,
      areaId: input.areaId,
      rol: input.rol,
      jefeInmediatoId: input.jefeInmediatoId || undefined,
    }),
  });

  const resultado = await response.json();

  if (!response.ok) {
    throw new Error(resultado.error ?? "No se pudo crear el colaborador.");
  }

  return resultado as { id: string };
}