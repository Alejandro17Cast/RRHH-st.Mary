// Recibe una foto/escaneo de constancia médica que el colaborador adjunta a
// su propia solicitud y la sube a Drive, guardando el link resultante en la
// solicitud. Dos casos, cada uno a su carpeta:
//   - SUBSIDIO (reposo médico INSS): obligatoria al crear, solo mientras
//     sigue PENDIENTE de revisión.
//   - PERMISO por cita médica (propia o de hijos): opcional — si no se
//     adjunta al enviar la solicitud, queda pendiente y se puede adjuntar
//     después desde "Mis solicitudes", en cualquier estado salvo uno ya
//     cancelado o rechazado (no tiene sentido adjuntar prueba a algo que no
//     se va a usar).
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { subirArchivoADrive, CARPETA_CONSTANCIAS_SUBSIDIO, CARPETA_CONSTANCIAS_PERMISO } from "../_shared/drive.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const TIPOS_PERMITIDOS = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const TAMANO_MAXIMO = 8 * 1024 * 1024; // 8 MB
const MOTIVOS_CITA_MEDICA = ["CITA_MEDICA", "CITA_MEDICA_HIJOS"];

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

    const formData = await req.formData();
    const solicitudId = formData.get("solicitudId");
    const archivo = formData.get("archivo");

    if (typeof solicitudId !== "string" || !solicitudId) {
      return json({ error: "Falta solicitudId." }, 400);
    }
    if (!(archivo instanceof File)) {
      return json({ error: "Falta el archivo de la constancia." }, 400);
    }
    if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
      return json({ error: "La constancia debe ser JPG, PNG, WEBP o PDF." }, 400);
    }
    if (archivo.size > TAMANO_MAXIMO) {
      return json({ error: "El archivo no puede pesar más de 8 MB." }, 400);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: solicitud, error: errorSolicitud } = await admin
      .from("solicitudes")
      .select("id, colaborador_id, tipo, estado, motivo_permiso, colaboradores!solicitudes_colaborador_id_fkey(nombre)")
      .eq("id", solicitudId)
      .single();
    if (errorSolicitud || !solicitud) return json({ error: "No se encontró la solicitud." }, 404);
    if (solicitud.colaborador_id !== user.id) {
      return json({ error: "Esta solicitud no te pertenece." }, 403);
    }

    let carpetaId: string;
    let etiquetaArchivo: string;

    if (solicitud.tipo === "SUBSIDIO") {
      if (solicitud.estado !== "PENDIENTE") {
        return json(
          { error: "Solo se puede adjuntar la constancia mientras el subsidio está pendiente de revisión." },
          400
        );
      }
      carpetaId = CARPETA_CONSTANCIAS_SUBSIDIO;
      etiquetaArchivo = "Constancia INSS";
    } else if (solicitud.tipo === "PERMISO" && MOTIVOS_CITA_MEDICA.includes(solicitud.motivo_permiso ?? "")) {
      if (solicitud.estado === "CANCELADA" || solicitud.estado === "RECHAZADA") {
        return json({ error: "Esta solicitud ya no admite adjuntar una constancia." }, 400);
      }
      carpetaId = CARPETA_CONSTANCIAS_PERMISO;
      etiquetaArchivo = "Constancia cita médica";
    } else {
      return json({ error: "Este tipo de solicitud no admite adjuntar una constancia." }, 400);
    }

    const colaborador = Array.isArray(solicitud.colaboradores) ? solicitud.colaboradores[0] : solicitud.colaboradores;
    const extension = archivo.name.split(".").pop()?.toLowerCase() || "jpg";
    const nombreArchivo = `${etiquetaArchivo} - ${colaborador?.nombre ?? "colaborador"} - ${solicitudId}.${extension}`;

    const contenido = new Uint8Array(await archivo.arrayBuffer());
    const subido = await subirArchivoADrive(nombreArchivo, archivo.type, contenido, carpetaId);

    const { error: errorUpdate } = await admin
      .from("solicitudes")
      .update({ constancia_url: subido.webViewLink, constancia_recibida: true })
      .eq("id", solicitudId);
    if (errorUpdate) throw errorUpdate;

    return json({ url: subido.webViewLink });
  } catch (err) {
    console.error("Error en subir-constancia-drive:", err);
    return json({ error: String(err) }, 500);
  }
});
