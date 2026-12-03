import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";

export type PanelGeneral = {
  totalDiasAcumulados: number;
  personasFueraHoy: number;
  solicitudesPendientes: number;
  porTipoPersonal: { nombre: string; total: number }[];
  porArea: { nombre: string; total: number }[];
};

export async function obtenerPanelGeneral(): Promise<PanelGeneral> {
  const hoy = new Date().toISOString().slice(0, 10);

  const [colaboradoresRes, saldosRes, fueraHoyRes, pendientesRes] = await Promise.all([
    supabase.from("colaboradores").select("id, tipos_personal(nombre), areas(nombre)").eq("activo", true),
    supabase.from("saldo_vacaciones").select("colaborador_id, saldo_actual"),
    supabase
      .from("solicitudes")
      .select("id", { count: "exact", head: true })
      .eq("tipo", "VACACIONES")
      .eq("estado", "APROBADA")
      .lte("fecha_inicio", hoy)
      .gte("fecha_fin", hoy),
    supabase
      .from("solicitudes")
      .select("id", { count: "exact", head: true })
      .in("estado", ["PENDIENTE", "APROBADA_AREA"]),
  ]);

  if (colaboradoresRes.error) throw colaboradoresRes.error;
  if (saldosRes.error) throw saldosRes.error;
  if (fueraHoyRes.error) throw fueraHoyRes.error;
  if (pendientesRes.error) throw pendientesRes.error;

  const saldoPorId = new Map((saldosRes.data ?? []).map((s) => [s.colaborador_id, s.saldo_actual]));

  const porTipoMap = new Map<string, number>();
  const porAreaMap = new Map<string, number>();
  let totalDiasAcumulados = 0;

  for (const c of colaboradoresRes.data ?? []) {
    const saldo = saldoPorId.get(c.id) ?? 0;
    totalDiasAcumulados += saldo;

    const tipoNombre =
      unoDeRelacion(c.tipos_personal as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "Sin tipo";
    porTipoMap.set(tipoNombre, (porTipoMap.get(tipoNombre) ?? 0) + saldo);

    const areaNombre =
      unoDeRelacion(c.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "Sin área";
    porAreaMap.set(areaNombre, (porAreaMap.get(areaNombre) ?? 0) + saldo);
  }

  return {
    totalDiasAcumulados: Math.round(totalDiasAcumulados * 100) / 100,
    personasFueraHoy: fueraHoyRes.count ?? 0,
    solicitudesPendientes: pendientesRes.count ?? 0,
    porTipoPersonal: Array.from(porTipoMap.entries()).map(([nombre, total]) => ({
      nombre,
      total: Math.round(total * 100) / 100,
    })),
    porArea: Array.from(porAreaMap.entries()).map(([nombre, total]) => ({
      nombre,
      total: Math.round(total * 100) / 100,
    })),
  };
}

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

export type SolicitudParaRRHH = {
  id: string;
  colaboradorNombre: string;
  areaNombre: string;
  tipo: "VACACIONES" | "PERMISO";
  estado: "PENDIENTE" | "APROBADA_AREA";
  fechaInicio: string | null;
  fechaFin: string | null;
  diasSolicitados: number | null;
  fechaPermiso: string | null;
  duracion: string | null;
  motivoPermiso: string | null;
  observaciones: string | null;
  creadoEn: string;
};

export async function obtenerSolicitudesParaRRHH(): Promise<SolicitudParaRRHH[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "id, tipo, estado, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, duracion, motivo_permiso, observaciones, creado_en, colaboradores!solicitudes_colaborador_id_fkey(nombre, areas(nombre))"
    )
    .in("estado", ["PENDIENTE", "APROBADA_AREA"])
    .order("creado_en", { ascending: true });

  if (error) throw error;

  return (data ?? []).map((s) => {
    const colaborador = unoDeRelacion(
      s.colaboradores as
        | { nombre: string; areas: { nombre: string } | { nombre: string }[] | null }
        | { nombre: string; areas: { nombre: string } | { nombre: string }[] | null }[]
        | null
    );
    const area = colaborador ? unoDeRelacion(colaborador.areas) : null;

    return {
      id: s.id,
      colaboradorNombre: colaborador?.nombre ?? "—",
      areaNombre: area?.nombre ?? "—",
      tipo: s.tipo,
      estado: s.estado,
      fechaInicio: s.fecha_inicio,
      fechaFin: s.fecha_fin,
      diasSolicitados: s.dias_solicitados,
      fechaPermiso: s.fecha_permiso,
      duracion: s.duracion,
      motivoPermiso: s.motivo_permiso,
      observaciones: s.observaciones,
      creadoEn: s.creado_en,
    };
  });
}

export async function aprobarSolicitudFinal(id: string) {
  const { error } = await supabase.from("solicitudes").update({ estado: "APROBADA" }).eq("id", id);
  if (error) throw error;
}

export async function rechazarSolicitudFinal(id: string, motivo: string) {
  const { error } = await supabase
    .from("solicitudes")
    .update({ estado: "RECHAZADA", motivo_rechazo: motivo })
    .eq("id", id);
  if (error) throw error;
}

export async function registrarAjusteSaldo(colaboradorId: string, cantidad: number, motivo: string) {
  const { error } = await supabase.from("movimientos_vacaciones").insert({
    colaborador_id: colaboradorId,
    tipo: "AJUSTE",
    cantidad,
    fecha: new Date().toISOString().slice(0, 10),
    descripcion: motivo,
  });
  if (error) throw error;
}
export type AusenciaColegio = {
  colaboradorNombre: string;
  areaNombre: string;
  tipoPersonalNombre: string;
  fechaInicio: string;
  fechaFin: string;
};

export async function obtenerVacacionesAprobadasColegio(): Promise<AusenciaColegio[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select(
      "fecha_inicio, fecha_fin, colaboradores!solicitudes_colaborador_id_fkey(nombre, tipos_personal(nombre), areas(nombre))"
    )
    .eq("tipo", "VACACIONES")
    .in("estado", ["APROBADA_AREA", "APROBADA"]);

  if (error) throw error;

  return (data ?? []).map((s) => {
    const colaborador = unoDeRelacion(
      s.colaboradores as
        | {
            nombre: string;
            tipos_personal: { nombre: string } | { nombre: string }[] | null;
            areas: { nombre: string } | { nombre: string }[] | null;
          }
        | {
            nombre: string;
            tipos_personal: { nombre: string } | { nombre: string }[] | null;
            areas: { nombre: string } | { nombre: string }[] | null;
          }[]
        | null
    );
    const area = colaborador ? unoDeRelacion(colaborador.areas) : null;
    const tipo = colaborador ? unoDeRelacion(colaborador.tipos_personal) : null;

    return {
      colaboradorNombre: colaborador?.nombre ?? "—",
      areaNombre: area?.nombre ?? "—",
      tipoPersonalNombre: tipo?.nombre ?? "—",
      fechaInicio: s.fecha_inicio!,
      fechaFin: s.fecha_fin!,
    };
  });
}
export type DetalleColaborador = {
  id: string;
  codigo: string;
  nombre: string;
  cargo: string | null;
  correo: string;
  rol: RolColaborador;
  activo: boolean;
  tipoPersonalNombre: string;
  areaNombre: string;
  jefeNombre: string | null;
  saldo: number;
};

export async function obtenerDetalleColaborador(id: string): Promise<DetalleColaborador> {
  const { data, error } = await supabase
    .from("colaboradores")
    .select(
      "id, codigo, nombre, cargo, correo, rol, activo, tipos_personal(nombre), areas(nombre), jefe:jefe_inmediato_id(nombre)"
    )
    .eq("id", id)
    .single();
  if (error) throw error;

  const { data: saldoData, error: errorSaldo } = await supabase
    .from("saldo_vacaciones")
    .select("saldo_actual")
    .eq("colaborador_id", id)
    .maybeSingle();
  if (errorSaldo) throw errorSaldo;

  return {
    id: data.id,
    codigo: data.codigo,
    nombre: data.nombre,
    cargo: data.cargo,
    correo: data.correo,
    rol: data.rol,
    activo: data.activo,
    tipoPersonalNombre:
      unoDeRelacion(data.tipos_personal as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    areaNombre: unoDeRelacion(data.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
    jefeNombre: unoDeRelacion(data.jefe as { nombre: string } | { nombre: string }[] | null)?.nombre ?? null,
    saldo: saldoData?.saldo_actual ?? 0,
  };
}

export type MovimientoHistorial = {
  id: string;
  tipo: string;
  cantidad: number;
  fecha: string;
  descripcion: string | null;
};

export async function obtenerHistorialMovimientos(id: string): Promise<MovimientoHistorial[]> {
  const { data, error } = await supabase
    .from("movimientos_vacaciones")
    .select("id, tipo, cantidad, fecha, descripcion")
    .eq("colaborador_id", id)
    .order("fecha", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type SolicitudHistorial = {
  id: string;
  tipo: string;
  estado: string;
  fechaInicio: string | null;
  fechaFin: string | null;
  diasSolicitados: number | null;
  fechaPermiso: string | null;
  motivoRechazo: string | null;
  creadoEn: string;
};

export async function obtenerHistorialSolicitudes(id: string): Promise<SolicitudHistorial[]> {
  const { data, error } = await supabase
    .from("solicitudes")
    .select("id, tipo, estado, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, motivo_rechazo, creado_en")
    .eq("colaborador_id", id)
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((s) => ({
    id: s.id,
    tipo: s.tipo,
    estado: s.estado,
    fechaInicio: s.fecha_inicio,
    fechaFin: s.fecha_fin,
    diasSolicitados: s.dias_solicitados,
    fechaPermiso: s.fecha_permiso,
    motivoRechazo: s.motivo_rechazo,
    creadoEn: s.creado_en,
  }));
}

export type NotaInterna = {
  id: string;
  nota: string;
  creadoEn: string;
};

export async function obtenerNotasInternas(id: string): Promise<NotaInterna[]> {
  const { data, error } = await supabase
    .from("notas_internas")
    .select("id, nota, creado_en")
    .eq("colaborador_id", id)
    .order("creado_en", { ascending: false });
  if (error) throw error;
  return (data ?? []).map((n) => ({ id: n.id, nota: n.nota, creadoEn: n.creado_en }));
}

export async function crearNotaInterna(colaboradorId: string, nota: string) {
  const { error } = await supabase.from("notas_internas").insert({ colaborador_id: colaboradorId, nota });
  if (error) throw error;
}

export async function eliminarNotaInterna(id: string) {
  const { error } = await supabase.from("notas_internas").delete().eq("id", id);
  if (error) throw error;
}