// Envía correo por la Gmail API impersonando a un usuario real del Workspace
// vía domain-wide delegation (la cuenta de servicio necesita el scope
// gmail.send delegado en el Admin Console de Google Workspace). No usa
// ninguna librería externa: todo con fetch + Web Crypto (Deno las trae).

export type CuentaServicio = {
  client_email: string;
  private_key: string;
};

function leerCuentaServicio(): CuentaServicio {
  const json = Deno.env.get("GOOGLE_SERVICE_ACCOUNT_JSON");
  if (!json) {
    throw new Error("Falta el secreto GOOGLE_SERVICE_ACCOUNT_JSON en la Edge Function.");
  }
  const parsed = JSON.parse(json);
  if (!parsed.client_email || !parsed.private_key) {
    throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON no tiene client_email/private_key.");
  }
  return parsed;
}

function base64url(datos: Uint8Array): string {
  let binario = "";
  for (const byte of datos) binario += String.fromCharCode(byte);
  return btoa(binario).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function firmarJwt(cuenta: CuentaServicio, impersonar: string, scope: string): Promise<string> {
  const encoder = new TextEncoder();
  const ahora = Math.floor(Date.now() / 1000);

  const encabezado = base64url(encoder.encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const reclamo = base64url(
    encoder.encode(
      JSON.stringify({
        iss: cuenta.client_email,
        sub: impersonar,
        scope,
        aud: "https://oauth2.googleapis.com/token",
        iat: ahora,
        exp: ahora + 3600,
      })
    )
  );
  const sinFirmar = `${encabezado}.${reclamo}`;

  const pem = cuenta.private_key
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s+/g, "");
  const llave = await crypto.subtle.importKey(
    "pkcs8",
    Uint8Array.from(atob(pem), (c) => c.charCodeAt(0)),
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const firma = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", llave, encoder.encode(sinFirmar));
  return `${sinFirmar}.${base64url(new Uint8Array(firma))}`;
}

async function obtenerAccessToken(impersonar: string, scope = "https://www.googleapis.com/auth/gmail.send") {
  const cuenta = leerCuentaServicio();
  const jwt = await firmarJwt(cuenta, impersonar, scope);

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!res.ok) {
    throw new Error(`No se pudo autenticar con Gmail como ${impersonar}: ${await res.text()}`);
  }
  const datos = await res.json();
  return datos.access_token as string;
}

function codificarAsunto(asunto: string): string {
  return `=?UTF-8?B?${btoa(unescape(encodeURIComponent(asunto)))}?=`;
}

export type EnvioCorreo = {
  impersonar: string;
  destinatarios: string[];
  asunto: string;
  html: string;
  threadId?: string;
  inReplyTo?: string;
  references?: string;
};

export type ResultadoEnvio = {
  gmailMessageId: string;
  threadId: string;
  messageIdHeader: string | null;
};

export async function enviarCorreo(input: EnvioCorreo): Promise<ResultadoEnvio> {
  if (input.destinatarios.length === 0) {
    throw new Error("No hay destinatarios para este correo.");
  }

  const accessToken = await obtenerAccessToken(input.impersonar);

  const encabezados = [
    `To: ${input.destinatarios.join(", ")}`,
    `Subject: ${codificarAsunto(input.asunto)}`,
    `MIME-Version: 1.0`,
    `Content-Type: text/html; charset="UTF-8"`,
  ];
  if (input.inReplyTo) encabezados.push(`In-Reply-To: ${input.inReplyTo}`);
  if (input.references) encabezados.push(`References: ${input.references}`);

  const mime = `${encabezados.join("\r\n")}\r\n\r\n${input.html}`;
  const raw = base64url(new TextEncoder().encode(mime));

  const body: Record<string, unknown> = { raw };
  if (input.threadId) body.threadId = input.threadId;

  const res = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: { Authorization: `Bearer ${accessToken}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Gmail rechazó el envío: ${await res.text()}`);
  }
  const enviado = await res.json();

  // El Message-ID (encabezado RFC822) no viene en la respuesta del envío —
  // hay que pedirlo aparte para poder responder "en el mismo hilo" con
  // In-Reply-To/References correctos (threadId solo no basta para que Gmail
  // lo muestre agrupado si esos encabezados no calzan).
  let messageIdHeader: string | null = null;
  try {
    const metaRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${enviado.id}?format=metadata&metadataHeaders=Message-ID`,
      { headers: { Authorization: `Bearer ${accessToken}` } }
    );
    if (metaRes.ok) {
      const meta = await metaRes.json();
      type Header = { name: string; value: string };
      const headers: Header[] = meta.payload?.headers ?? [];
      messageIdHeader = headers.find((h) => h.name.toLowerCase() === "message-id")?.value ?? null;
    }
  } catch {
    // Si falla, simplemente no se podrá hilar por Message-ID — threadId
    // sigue guardado y la mayoría de los casos (todos en el mismo Workspace)
    // de todas formas agrupan bien.
  }

  return { gmailMessageId: enviado.id, threadId: enviado.threadId, messageIdHeader };
}
