import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { enviarCorreo } from "../_shared/gmail.ts";
import { plantillaNuevaSolicitud, plantillaDecision } from "../_shared/plantillaCorreo.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const DURACION_LABEL: Record<string, string> = {
  HORAS: "Horas",
  MEDIO_DIA: "Medio día",
  DIA_COMPLETO: "Día completo",
  VARIOS_DIAS: "Varios días",
};

const MOTIVO_LABEL: Record<string, string> = {
  CITA_MEDICA: "Cita médica",
  CITA_MEDICA_HIJOS: "Cita médica de hijos(as)",
  TRAMITE_PERSONAL: "Trámite personal",
  EMERGENCIA_FAMILIAR: "Emergencia familiar",
  DUELO: "Duelo",
  ESTUDIOS_O_EXAMEN: "Estudios o examen",
  CITACION_JUDICIAL_O_INSS: "Citación judicial o INSS",
  OTRO: "Otro",
};

const TIPO_LABEL: Record<string, string> = { VACACIONES: "vacaciones", PERMISO: "permiso", SUBSIDIO: "subsidio" };

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "No autorizado" }, 401);

    const comoUsuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
    } = await comoUsuario.auth.getUser();
    if (!user) return json({ error: "No autorizado" }, 401);

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: solicitante, error: errorSolicitante } = await admin
      .from("colaboradores")
      .select("id, nombre, correo, rol, area_id, jefe_inmediato_id, es_director")
      .eq("id", user.id)
      .single();
    if (errorSolicitante || !solicitante) return json({ error: "No se encontró tu perfil." }, 403);

    const body = await req.json();
    const { tipo, solicitudId } = body as { tipo: "nueva" | "decision"; solicitudId: string };
    if (!tipo || !solicitudId) return json({ error: "Faltan tipo o solicitudId." }, 400);

    const { data: solicitud, error: errorSolicitud } = await admin
      .from("solicitudes")
      .select(
        "id, tipo, colaborador_id, fecha_inicio, fecha_fin, dias_solicitados, fecha_permiso, hora_inicio, hora_fin, duracion, motivo_permiso, motivo_otro, observaciones, constancia_url, email_thread_id, email_message_id, colaboradores!solicitudes_colaborador_id_fkey(id, nombre, correo, jefe_inmediato_id, area_id, areas(nombre))"
      )
      .eq("id", solicitudId)
      .single();
    if (errorSolicitud || !solicitud) return json({ error: "No se encontró la solicitud." }, 404);

    const colaboradorSolicitud = Array.isArray(solicitud.colaboradores)
      ? solicitud.colaboradores[0]
      : solicitud.colaboradores;
    if (!colaboradorSolicitud) return json({ error: "La solicitud no tiene colaborador asociado." }, 400);

    const logoUrl = `${Deno.env.get("SUPABASE_URL")}/storage/v1/object/public/avatars/_branding/logo-stmary.png`;

    // --- Resolver destinatarios: jefe inmediato + RRHH activos + Dirección ---
    async function resolverDestinatariosInternos(): Promise<string[]> {
      const correos = new Set<string>();

      if (colaboradorSolicitud.jefe_inmediato_id) {
        const { data: jefe } = await admin
          .from("colaboradores")
          .select("correo")
          .eq("id", colaboradorSolicitud.jefe_inmediato_id)
          .single();
        if (jefe?.correo) correos.add(jefe.correo);
      }

      const { data: rrhh } = await admin.from("colaboradores").select("correo").eq("rol", "RRHH").eq("activo", true);
      for (const r of rrhh ?? []) if (r.correo) correos.add(r.correo);

      const { data: direccion } = await admin.from("areas").select("id").eq("nombre", "Dirección").maybeSingle();
      if (direccion?.id) {
        const { data: directores } = await admin
          .from("colaboradores")
          .select("correo")
          .eq("area_id", direccion.id)
          .eq("activo", true);
        for (const d of directores ?? []) if (d.correo) correos.add(d.correo);
      }

      return Array.from(correos);
    }

    if (tipo === "nueva") {
      if (colaboradorSolicitud.id !== user.id) {
        return json({ error: "Solo puedes notificar tu propia solicitud." }, 403);
      }
      if (!["VACACIONES", "PERMISO", "SUBSIDIO"].includes(solicitud.tipo)) {
        return json({ ok: true, omitido: "Este tipo de solicitud no envía correo." });
      }

      const destinatarios = await resolverDestinatariosInternos();
      if (destinatarios.length === 0) {
        return json({ ok: true, omitido: "No hay destinatarios configurados (sin jefe/RRHH/Dirección)." });
      }

      const areaNombre = Array.isArray(colaboradorSolicitud.areas)
        ? colaboradorSolicitud.areas[0]?.nombre
        : colaboradorSolicitud.areas?.nombre;

      const html = plantillaNuevaSolicitud({
        logoUrl,
        nombreSolicitante: colaboradorSolicitud.nombre,
        areaNombre: areaNombre ?? "—",
        tipo: solicitud.tipo,
        fechaInicio: solicitud.fecha_inicio,
        fechaFin: solicitud.fecha_fin,
        diasSolicitados: solicitud.dias_solicitados,
        fechaPermiso: solicitud.fecha_permiso,
        horaInicio: solicitud.hora_inicio,
        horaFin: solicitud.hora_fin,
        duracionLabel: solicitud.duracion ? DURACION_LABEL[solicitud.duracion] ?? solicitud.duracion : null,
        motivoLabel: solicitud.motivo_permiso
          ? solicitud.motivo_permiso === "OTRO"
            ? solicitud.motivo_otro
            : MOTIVO_LABEL[solicitud.motivo_permiso] ?? solicitud.motivo_permiso
          : null,
        constanciaUrl: solicitud.constancia_url,
        observaciones: solicitud.observaciones,
      });

      const asunto = `Solicitud de ${TIPO_LABEL[solicitud.tipo] ?? solicitud.tipo} — ${colaboradorSolicitud.nombre}`;

      const resultado = await enviarCorreo({
        impersonar: colaboradorSolicitud.correo,
        destinatarios,
        asunto,
        html,
      });

      await admin
        .from("solicitudes")
        .update({ email_thread_id: resultado.threadId, email_message_id: resultado.messageIdHeader })
        .eq("id", solicitudId);

      return json({ ok: true, threadId: resultado.threadId });
    }

    if (tipo === "decision") {
      const { decision } = body as {
        decision?: { aprobada: boolean; quienDecide: "AREA" | "RRHH" | "DIRECTOR"; motivoRechazo?: string };
      };
      if (!decision) return json({ error: "Falta decision." }, 400);

      if (decision.quienDecide === "RRHH" && solicitante.rol !== "RRHH") {
        return json({ error: "Solo RRHH puede notificar la autorización final." }, 403);
      }
      if (decision.quienDecide === "AREA" && !["ENCARGADO_AREA", "RRHH"].includes(solicitante.rol)) {
        return json({ error: "Solo un encargado de área o RRHH puede notificar esta decisión." }, 403);
      }
      if (decision.quienDecide === "DIRECTOR" && !solicitante.es_director) {
        return json({ error: "Solo Dirección puede notificar esta decisión." }, 403);
      }

      if (!solicitud.email_thread_id) {
        return json({ ok: true, omitido: "Esta solicitud no tiene un correo inicial para responder." });
      }

      const destinatarios = (await resolverDestinatariosInternos())
        .concat(colaboradorSolicitud.correo ? [colaboradorSolicitud.correo] : [])
        .filter((correo) => correo !== solicitante.correo);

      if (destinatarios.length === 0) {
        return json({ ok: true, omitido: "No hay destinatarios para la respuesta." });
      }

      const QUIEN_DECIDE_LABEL = {
        RRHH: "RECURSOS HUMANOS",
        AREA: "ENCARGADO DE ÁREA",
        DIRECTOR: "DIRECCIÓN",
      } as const;

      const html = plantillaDecision({
        logoUrl,
        aprobada: decision.aprobada,
        quienDecide: QUIEN_DECIDE_LABEL[decision.quienDecide],
        nombreQuienDecide: solicitante.nombre,
        motivoRechazo: decision.motivoRechazo,
        esFinal: decision.quienDecide === "RRHH" || decision.quienDecide === "DIRECTOR",
      });

      const asuntoBase = `Solicitud de ${TIPO_LABEL[solicitud.tipo] ?? solicitud.tipo} — ${colaboradorSolicitud.nombre}`;

      const resultado = await enviarCorreo({
        impersonar: solicitante.correo,
        destinatarios,
        asunto: `Re: ${asuntoBase}`,
        html,
        threadId: solicitud.email_thread_id,
        inReplyTo: solicitud.email_message_id ?? undefined,
        references: solicitud.email_message_id ?? undefined,
      });

      return json({ ok: true, threadId: resultado.threadId });
    }

    return json({ error: "tipo debe ser 'nueva' o 'decision'." }, 400);
  } catch (err) {
    console.error("Error en notificar-solicitud:", err);
    return json({ error: String(err) }, 500);
  }
});
