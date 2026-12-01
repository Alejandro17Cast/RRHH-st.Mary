import { supabase } from "../../lib/supabase";

export type Movimiento = {
  id: string;
  tipo: "DEVENGO" | "DESCANSO" | "AJUSTE";
  cantidad: number;
  fecha: string;
  descripcion: string | null;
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