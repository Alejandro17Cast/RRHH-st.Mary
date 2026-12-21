import { supabase } from "../../lib/supabase";
import { unoDeRelacion } from "../../utils/supabase-helpers";
import { leerFecha, fechaHoyNicaragua } from "../../utils/format";

export type Movimiento = {
  id: string;
  tipo: "DEVENGO" | "DESCANSO" | "PERMISO" | "AJUSTE" | "ANULACION" | "CAMBIO_TIPO";
  cantidad: number;
  fecha: string;
  descripcion: string | null;
};

export type ResumenSaldo = {
  disponibles: number;
  usadosEsteAnio: number;
  pendientes: number;
  proximoDevengo: number;
  tipoPersonalNombre: string;
  diasPorAnio: number;
};

export type Notificacion = {
  id: string;
  tipo: string;
  mensaje: string;
  leida: boolean;
  creado_en: string;
};

export async function obtenerMiSaldo(colaboradorId: string) {
  const { data, error } = await supabase
    .from("saldo_vacaciones")
    .select("saldo_actual")
    .eq("colaborador_id", colaboradorId)
    .maybeSingle();

  if (error) throw error;
  return data?.saldo_actual ?? 0;
}

export async function obtenerMisMovimientos(colaboradorId: string) {
  const { data, error } = await supabase
    .from("movimientos_vacaciones")
    .select("id, tipo, cantidad, fecha, descripcion")
    .eq("colaborador_id", colaboradorId)
    .order("fecha", { ascending: false });

  if (error) throw error;
  return data as Movimiento[];
}

export async function obtenerMisVacacionesAprobadas(colaboradorId: string) {
  const { data, error } = await supabase
    .from("solicitudes")
    .select("fecha_inicio, fecha_fin, dias_solicitados")
    .eq("colaborador_id", colaboradorId)
    .eq("tipo", "VACACIONES")
    .eq("estado", "APROBADA");

  if (error) throw error;
  return data as { fecha_inicio: string; fecha_fin: string; dias_solicitados: number | null }[];
}

export async function obtenerResumenSaldo(colaboradorId: string): Promise<ResumenSaldo> {
  const anioActual = new Date().getFullYear();
  const inicioAnio = `${anioActual}-01-01`;
  const finAnio = `${anioActual}-12-31`;

  const [saldoRes, usadosRes, pendientesRes, perfilRes] = await Promise.all([
    supabase.from("saldo_vacaciones").select("saldo_actual").eq("colaborador_id", colaboradorId).maybeSingle(),
    supabase
      .from("movimientos_vacaciones")
      .select("cantidad")
      .eq("colaborador_id", colaboradorId)
      .in("tipo", ["DESCANSO", "PERMISO"])
      .gte("fecha", inicioAnio)
      .lte("fecha", finAnio),
    supabase
      .from("solicitudes")
      .select("dias_solicitados")
      .eq("colaborador_id", colaboradorId)
      .eq("tipo", "VACACIONES")
      .in("estado", ["PENDIENTE", "APROBADA_AREA"]),
    supabase
      .from("colaboradores")
      .select("tipos_personal(nombre, dias_por_anio)")
      .eq("id", colaboradorId)
      .single(),
  ]);

  if (saldoRes.error) throw saldoRes.error;
  if (usadosRes.error) throw usadosRes.error;
  if (pendientesRes.error) throw pendientesRes.error;
  if (perfilRes.error) throw perfilRes.error;

  const usadosEsteAnio = (usadosRes.data ?? []).reduce((acc, m) => acc + Math.abs(m.cantidad), 0);
  const pendientes = (pendientesRes.data ?? []).reduce((acc, s) => acc + Number(s.dias_solicitados), 0);

  const tipoPersonal = unoDeRelacion(
    perfilRes.data.tipos_personal as
      | { nombre: string; dias_por_anio: number }
      | { nombre: string; dias_por_anio: number }[]
      | null
  );

  const diasPorAnio = tipoPersonal?.dias_por_anio ?? 0;

  return {
    disponibles: saldoRes.data?.saldo_actual ?? 0,
    usadosEsteAnio,
    pendientes,
    proximoDevengo: Math.round((diasPorAnio / 12) * 100) / 100,
    tipoPersonalNombre: tipoPersonal?.nombre ?? "—",
    diasPorAnio,
  };
}

/** Vacaciones aprobadas cuyo período todavía no se descuenta del saldo (eso
 * pasa solo), porque su fecha_fin aún no pasa -- las mismas que muestra el
 * calendario personal. */
export type VacacionAprobada = { fecha_inicio: string; fecha_fin: string; dias_solicitados: number | null };

export function proyectarSaldo(
  saldoActual: number,
  diasPorAnio: number,
  fechaFutura: string,
  vacacionesAprobadas: VacacionAprobada[] = []
): number {
  // "Hoy" se fija a la hora de Nicaragua (no al reloj/zona del dispositivo):
  // el job que descuenta las vacaciones corre en el servidor con ese mismo
  // criterio, así que la proyección debe usar el mismo "hoy" que él.
  const hoyIso = fechaHoyNicaragua();
  const hoy = leerFecha(hoyIso);
  const fin = leerFecha(fechaFutura);
  let meses = (fin.getFullYear() - hoy.getFullYear()) * 12 + (fin.getMonth() - hoy.getMonth());
  if (meses < 0) meses = 0;
  const devengoMensual = diasPorAnio / 12;

  // Una vacación aprobada se descuenta sola (automáticamente) en cuanto pasa
  // su fecha_fin. Para la fecha que se está proyectando, cualquier período
  // que para entonces ya haya concluido (o concluya hoy mismo -- el job
  // todavía no corre, pero ya no hay nada que lo detenga) debe restarse --
  // si no, la proyección mostraría días que en la práctica ya se van a haber
  // gastado. Un período que todavía no concluye para esa fecha no se resta:
  // no se habrá descontado todavía en el sistema real.
  const diasPorDescontar = vacacionesAprobadas
    .filter((v) => v.fecha_fin >= hoyIso && v.fecha_fin <= fechaFutura)
    .reduce((total, v) => {
      const dias =
        v.dias_solicitados ??
        Math.round((leerFecha(v.fecha_fin).getTime() - leerFecha(v.fecha_inicio).getTime()) / 86_400_000) + 1;
      return total + dias;
    }, 0);

  return Math.round((saldoActual + meses * devengoMensual - diasPorDescontar) * 100) / 100;
}

export async function obtenerMisNotificaciones(colaboradorId: string) {
  const { data, error } = await supabase
    .from("notificaciones")
    .select("id, tipo, mensaje, leida, creado_en")
    .eq("colaborador_id", colaboradorId)
    .order("creado_en", { ascending: false })
    .limit(10);

  if (error) throw error;
  return data as Notificacion[];
}

export async function marcarNotificacionLeida(id: string) {
  const { error } = await supabase.from("notificaciones").update({ leida: true }).eq("id", id);
  if (error) throw error;
}