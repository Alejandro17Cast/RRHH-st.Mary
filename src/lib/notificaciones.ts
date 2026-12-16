// Dispara los correos de notificación de solicitudes (Edge Function
// notificar-solicitud, vía Gmail API). Nunca debe romper el flujo principal
// (crear/aprobar/rechazar una solicitud) si el correo falla — por eso cada
// función atrapa su propio error y solo lo deja en consola.
import { supabase } from "./supabase";

export async function notificarNuevaSolicitud(solicitudId: string): Promise<void> {
  try {
    const { error } = await supabase.functions.invoke("notificar-solicitud", {
      body: { tipo: "nueva", solicitudId },
    });
    if (error) console.error("No se pudo enviar el correo de la nueva solicitud:", error);
  } catch (err) {
    console.error("No se pudo enviar el correo de la nueva solicitud:", err);
  }
}

export type QuienDecide = "AREA" | "RRHH" | "DIRECTOR";

export async function notificarDecisionSolicitud(
  solicitudId: string,
  decision: { aprobada: boolean; quienDecide: QuienDecide; motivoRechazo?: string }
): Promise<void> {
  try {
    const { error } = await supabase.functions.invoke("notificar-solicitud", {
      body: { tipo: "decision", solicitudId, decision },
    });
    if (error) console.error("No se pudo enviar el correo de la decisión:", error);
  } catch (err) {
    console.error("No se pudo enviar el correo de la decisión:", err);
  }
}
