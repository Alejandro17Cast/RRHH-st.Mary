// Sube archivos a una carpeta de Google Drive de stmarydev4@gmail.com.
//
// Una cuenta de servicio normal NO sirve para esto: Google ya no les da
// cuota de almacenamiento propia, así que cualquier intento de crear un
// archivo falla con "Service Accounts do not have storage quota" aunque la
// carpeta esté compartida con ella (probado en este mismo proyecto). La
// alternativa sin Workspace/admin de dominio es actuar como la propia cuenta
// vía OAuth: stmarydev4@gmail.com autorizó una sola vez (flujo manual,
// client_id tipo "Aplicación web") y dejó un refresh_token guardado en el
// secreto GOOGLE_DRIVE_OAUTH, que se cambia aquí por un access_token nuevo
// en cada subida.
//
// Importante: mientras la pantalla de consentimiento de ese proyecto de
// Google Cloud siga en modo "Prueba" (no verificada ante Google), el
// refresh_token expira a los 7 días y hay que rehacer la autorización a
// mano. Para que esto no se rompa solo, hay que publicar/verificar esa app
// ante Google (soporta el scope de Drive, que es "sensible" y pide
// revisión, no el nivel "restringido" que exige auditoría de seguridad).

type CredencialesOAuth = { client_id: string; client_secret: string; refresh_token: string };

function leerCredencialesOAuth(): CredencialesOAuth {
  const json = Deno.env.get("GOOGLE_DRIVE_OAUTH");
  if (!json) {
    throw new Error("Falta el secreto GOOGLE_DRIVE_OAUTH en la Edge Function.");
  }
  const parsed = JSON.parse(json);
  if (!parsed.client_id || !parsed.client_secret || !parsed.refresh_token) {
    throw new Error("GOOGLE_DRIVE_OAUTH no tiene client_id/client_secret/refresh_token.");
  }
  return parsed;
}

async function obtenerAccessTokenDrive(): Promise<string> {
  const cred = leerCredencialesOAuth();

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: cred.client_id,
      client_secret: cred.client_secret,
      refresh_token: cred.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  if (!res.ok) {
    throw new Error(`No se pudo renovar el access token de Drive: ${await res.text()}`);
  }
  const datos = await res.json();
  return datos.access_token as string;
}

// Carpetas destino en el Drive de stmarydev4@gmail.com. No es información
// sensible (un ID de carpeta no sirve de nada sin el refresh_token de esa
// cuenta), así que se dejan fijas en vez de como secreto.
export const CARPETA_CONSTANCIAS_SUBSIDIO = "1Bhx4FyAfqOcFq7qJarj2fZxP2b1Ze8CX";
export const CARPETA_CONSTANCIAS_PERMISO = "1avMb1fOIE6lOjDSJ0efB9aF7utlaZR2f";

export type ArchivoSubido = { id: string; webViewLink: string };

export async function subirArchivoADrive(
  nombre: string,
  tipoMime: string,
  contenido: Uint8Array,
  carpetaId: string
): Promise<ArchivoSubido> {
  const accessToken = await obtenerAccessTokenDrive();

  const metadata = { name: nombre, parents: [carpetaId] };
  const boundary = `stmary-drive-${crypto.randomUUID()}`;
  const encoder = new TextEncoder();

  const cuerpo = new Blob([
    encoder.encode(
      `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
    ),
    encoder.encode(`--${boundary}\r\nContent-Type: ${tipoMime}\r\n\r\n`),
    contenido,
    encoder.encode(`\r\n--${boundary}--`),
  ]);

  const res = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: cuerpo,
    }
  );
  if (!res.ok) {
    throw new Error(`Drive rechazó la subida: ${await res.text()}`);
  }
  return (await res.json()) as ArchivoSubido;
}
