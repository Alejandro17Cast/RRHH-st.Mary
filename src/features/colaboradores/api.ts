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
  saldo: number;
};

export async function obtenerTodosLosColaboradores(): Promise<ColaboradorConSaldo[]> {
  const { data, error } = await supabase
    .from("colaboradores")
    .select(
      "id, codigo, nombre, cargo, rol, activo, tipo_personal_id, area_id, jefe_inmediato_id, tipos_personal(nombre), areas(nombre), jefe:jefe_inmediato_id(nombre)"
    )
    .order("nombre");

  if (error) throw error;

  const ids = (data ?? []).map((c) => c.id);
  if (ids.length === 0) return [];

  const { data: saldos, error: errorSaldos } = await supabase
    .from("saldo_vacaciones")
    .select("colaborador_id, saldo_actual")
    .in("colaborador_id", ids);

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
    saldo: saldoPorId.get(c.id) ?? 0,
  }));
}

export type OpcionSimple = { id: string; nombre: string };

export async function obtenerOpcionesEdicion(): Promise<{ tipos: OpcionSimple[]; areas: OpcionSimple[] }> {
  const [tiposRes, areasRes] = await Promise.all([
    supabase.from("tipos_personal").select("id, nombre").eq("activo", true).order("nombre"),
    supabase.from("areas").select("id, nombre").eq("activo", true).order("nombre"),
  ]);

  if (tiposRes.error) throw tiposRes.error;
  if (areasRes.error) throw areasRes.error;

  return { tipos: tiposRes.data ?? [], areas: areasRes.data ?? [] };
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