import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomBytes } from "node:crypto";

config({ path: ".env.local" });

const HOST = process.env.HIKVISION_HOST;
const USER = process.env.HIKVISION_USER;
const PASSWORD = process.env.HIKVISION_PASSWORD;
const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

for (const [nombre, valor] of Object.entries({ HOST, USER, PASSWORD, SUPABASE_URL, SERVICE_ROLE_KEY })) {
  if (!valor) throw new Error(`Falta definir ${nombre} en .env.local`);
}

const supabase = createClient(SUPABASE_URL!, SERVICE_ROLE_KEY!);

function md5(texto: string) {
  return createHash("md5").update(texto).digest("hex");
}

// El equipo responde 401 con un reto Digest; esta función resuelve ese reto
// (ISAPI de Hikvision no soporta Basic Auth por defecto).
async function fetchConDigest(path: string, body: string) {
  const url = `http://${HOST}${path}`;
  const metodo = "POST";

  const primeraRespuesta = await fetch(url, { method: metodo, body });
  if (primeraRespuesta.status !== 401) return primeraRespuesta;

  const authHeader = primeraRespuesta.headers.get("www-authenticate") ?? "";
  const realm = /realm="([^"]+)"/.exec(authHeader)?.[1] ?? "";
  const nonce = /nonce="([^"]+)"/.exec(authHeader)?.[1] ?? "";
  const qop = /qop="?([^",]+)"?/.exec(authHeader)?.[1] ?? "auth";

  const nc = "00000001";
  const cnonce = randomBytes(8).toString("hex");
  const ha1 = md5(`${USER}:${realm}:${PASSWORD}`);
  const ha2 = md5(`${metodo}:${path}`);
  const response = md5(`${ha1}:${nonce}:${nc}:${cnonce}:${qop}:${ha2}`);

  const authorization =
    `Digest username="${USER}", realm="${realm}", nonce="${nonce}", uri="${path}", ` +
    `qop=${qop}, nc=${nc}, cnonce="${cnonce}", response="${response}"`;

  return fetch(url, {
    method: metodo,
    headers: { Authorization: authorization, "Content-Type": "application/json" },
    body,
  });
}

type EventoAcceso = {
  time: string;
  employeeNoString?: string;
  major: number;
  minor: number;
};

async function obtenerEventosDeHoy(): Promise<EventoAcceso[]> {
  const hoy = new Date().toISOString().slice(0, 10);
  const eventos: EventoAcceso[] = [];
  let posicion = 0;

  while (true) {
    const cuerpo = JSON.stringify({
      AcsEventCond: {
        searchID: crypto.randomUUID(),
        searchResultPosition: posicion,
        maxResults: 30,
        major: 0,
        minor: 0,
        startTime: `${hoy}T00:00:00-06:00`,
        endTime: `${hoy}T23:59:59-06:00`,
      },
    });

    const respuesta = await fetchConDigest("/ISAPI/AccessControl/AcsEvent?format=json", cuerpo);
    const data = await respuesta.json();
    const lote = data?.AcsEvent?.InfoList ?? [];
    eventos.push(...lote);

    if (lote.length < 30) break;
    posicion += 30;
  }

  return eventos;
}

async function main() {
  const eventos = await obtenerEventosDeHoy();
  const codigos = [...new Set(eventos.map((e) => e.employeeNoString).filter(Boolean))];

  const { data: colaboradores, error } = await supabase
    .from("colaboradores")
    .select("id, codigo")
    .in("codigo", codigos as string[]);
  if (error) throw error;

  const idPorCodigo = new Map(colaboradores?.map((c) => [c.codigo, c.id]));

  const filas = eventos
    .filter((e) => e.employeeNoString && idPorCodigo.has(e.employeeNoString))
    .map((e) => {
      const fechaHora = new Date(e.time);
      return {
        colaborador_id: idPorCodigo.get(e.employeeNoString!),
        fecha: fechaHora.toISOString().slice(0, 10),
        hora: fechaHora.toISOString().slice(11, 19),
        tipo: e.minor === 1 ? "ENTRADA" : "SALIDA", // confirmar códigos minor contra el equipo real
        evento_id_dispositivo: `${e.employeeNoString}-${e.time}`,
      };
    });

  if (filas.length === 0) {
    console.log("No hay marcaciones nuevas para hoy.");
    return;
  }

  const { error: errorInsert } = await supabase
    .from("marcaciones")
    .upsert(filas, { onConflict: "evento_id_dispositivo" });
  if (errorInsert) throw errorInsert;

  console.log(`${filas.length} marcaciones sincronizadas.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});