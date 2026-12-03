import { supabase } from "./supabase";

export async function obtenerConfiguracionGeneral() {
  const { data, error } = await supabase
    .from("configuracion_general")
    .select("limite_acumulacion_dias, dias_escalamiento")
    .single();

  if (error) throw error;

  return {
    limiteAcumulacionDias: data.limite_acumulacion_dias as number | null,
    diasEscalamiento: data.dias_escalamiento as number | null,
  };
}