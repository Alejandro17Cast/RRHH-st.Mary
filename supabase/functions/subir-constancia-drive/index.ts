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

const ORIGENES_PERMITIDOS = ["https://rrhh-st-mary.pages.dev", "http://localhost:5173"];

function construirCorsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGENES_PERMITIDOS.includes(origin) ? origin : ORIGENES_PERMITIDOS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    Vary: "Origin",
  };
}

const TIPOS_PERMITIDOS = ["image/jpeg", "image/png", "image/webp", "application/pdf"];
const TAMANO_MAXIMO = 8 * 1024 * 1024; // 8 MB
const MOTIVOS_CITA_MEDICA = ["CITA_MEDICA", "CITA_MEDICA_HIJOS"];

// El Content-Type que manda el navegador es solo una etiqueta que el cliente
// puede falsificar (ej. renombrar un .html a "foto.jpg"). Esto confirma que
// los primeros bytes del archivo realmente corresponden a alguno de los
// tipos permitidos, sin depender de lo que diga el navegador.
function detectarTipoReal(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return "image/webp";
  }
  if (bytes.length >= 5 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46 && bytes[4] === 0x2d) {
    return "application/pdf";
  }
  return null;
}

function json(corsHeaders: Record<string, string>, body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req) => {
  const corsHeaders = construirCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json(corsHeaders, { error: "No autorizado" }, 401);

    const comoUsuario = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const {
      data: { user },
    } = await comoUsuario.auth.getUser();
    if (!user) return json(corsHeaders, { error: "No autorizado" }, 401);

    const formData = await req.formData();
    const solicitudId = formData.get("solicitudId");
    const archivo = formData.get("archivo");

    if (typeof solicitudId !== "string" || !solicitudId) {
      return json(corsHeaders, { error: "Falta solicitudId." }, 400);
    }
    if (!(archivo instanceof File)) {
      return json(corsHeaders, { error: "Falta el archivo de la constancia." }, 400);
    }
    if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
      return json(corsHeaders, { error: "La constancia debe ser JPG, PNG, WEBP o PDF." }, 400);
    }
    if (archivo.size > TAMANO_MAXIMO) {
      return json(corsHeaders, { error: "El archivo no puede pesar más de 8 MB." }, 400);
    }

    const contenido = new Uint8Array(await archivo.arrayBuffer());
    const tipoReal = detectarTipoReal(contenido);
    if (!tipoReal || tipoReal !== archivo.type) {
      return json(corsHeaders, { error: "El contenido del archivo no corresponde a un JPG, PNG, WEBP o PDF válido." }, 400);
    }

    const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: solicitud, error: errorSolicitud } = await admin
      .from("solicitudes")
      .select("id, colaborador_id, tipo, estado, motivo_permiso, colaboradores!solicitudes_colaborador_id_fkey(nombre)")
      .eq("id", solicitudId)
      .single();
    if (errorSolicitud || !solicitud) return json(corsHeaders, { error: "No se encontró la solicitud." }, 404);
    if (solicitud.colaborador_id !== user.id) {
      return json(corsHeaders, { error: "Esta solicitud no te pertenece." }, 403);
    }

    let carpetaId: string;
    let etiquetaArchivo: string;

    if (solicitud.tipo === "SUBSIDIO") {
      if (solicitud.estado !== "PENDIENTE") {
        return json(
          corsHeaders,
          { error: "Solo se puede adjuntar la constancia mientras el subsidio está pendiente de revisión." },
          400
        );
      }
      carpetaId = CARPETA_CONSTANCIAS_SUBSIDIO;
      etiquetaArchivo = "Constancia INSS";
    } else if (solicitud.tipo === "PERMISO" && MOTIVOS_CITA_MEDICA.includes(solicitud.motivo_permiso ?? "")) {
      if (solicitud.estado === "CANCELADA" || solicitud.estado === "RECHAZADA") {
        return json(corsHeaders, { error: "Esta solicitud ya no admite adjuntar una constancia." }, 400);
      }
      carpetaId = CARPETA_CONSTANCIAS_PERMISO;
      etiquetaArchivo = "Constancia cita médica";
    } else {
      return json(corsHeaders, { error: "Este tipo de solicitud no admite adjuntar una constancia." }, 400);
    }

    const colaborador = Array.isArray(solicitud.colaboradores) ? solicitud.colaboradores[0] : solicitud.colaboradores;
    const EXTENSION_POR_TIPO: Record<string, string> = {
      "image/jpeg": "jpg",
      "image/png": "png",
      "image/webp": "webp",
      "application/pdf": "pdf",
    };
    const extension = EXTENSION_POR_TIPO[tipoReal] ?? "bin";
    const nombreArchivo = `${etiquetaArchivo} - ${colaborador?.nombre ?? "colaborador"} - ${solicitudId}.${extension}`;

    const subido = await subirArchivoADrive(nombreArchivo, tipoReal, contenido, carpetaId);

    const { error: errorUpdate } = await admin
      .from("solicitudes")
      .update({ constancia_url: subido.webViewLink, constancia_recibida: true })
      .eq("id", solicitudId);
    if (errorUpdate) throw errorUpdate;

    return json(corsHeaders, { url: subido.webViewLink });
  } catch (err) {
    console.error("Error en subir-constancia-drive:", err);
    return json(corsHeaders, { error: String(err) }, 500);
  }
});
