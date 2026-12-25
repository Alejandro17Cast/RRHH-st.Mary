// Fixtures para las pruebas de seguridad (Fase 3 de la auditoría).
//
// No hay un ambiente de Supabase separado para pruebas -- estas pruebas
// corren contra el proyecto real. Para no arriesgar ningún dato existente,
// cada corrida crea sus propios colaboradores de prueba (prefijo
// "qa.seguridad.", correo con sufijo aleatorio) y los borra por completo al
// terminar, incluida la cuenta de Auth. Nunca tocan una fila que no haya
// creado la propia prueba.
import { config } from "dotenv";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

config({ path: ".env.local" });

const SUPABASE_URL = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL;
const ANON_KEY = process.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_URL || !ANON_KEY || !SERVICE_ROLE_KEY) {
  throw new Error(
    "Faltan variables en .env.local (SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SERVICE_ROLE_KEY) para correr las pruebas de seguridad."
  );
}

export const supabaseUrl = SUPABASE_URL;
export const serviceRoleKey = SERVICE_ROLE_KEY;

export const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

export function clienteAnonimo(): SupabaseClient {
  return createClient(SUPABASE_URL!, ANON_KEY!);
}

const PASSWORD_PRUEBA = "ClaveDePrueba-QA-Seguridad-2026!";
const SUFIJO_CORRIDA = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export type ColaboradorPrueba = {
  id: string;
  email: string;
  client: SupabaseClient;
};

export type FixturesSeguridad = {
  empleadoA: ColaboradorPrueba;
  empleadoB: ColaboradorPrueba;
  encargadoA: ColaboradorPrueba;
  areaA: string;
  areaB: string;
};

function codigoAleatorio(): string {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `AD${n}`;
}

async function crearColaboradorPrueba(opts: {
  etiqueta: string;
  rol: "PERSONAL" | "ENCARGADO_AREA";
  areaId: string;
  tipoPersonalId: string;
}): Promise<ColaboradorPrueba> {
  const email = `qa.seguridad.${SUFIJO_CORRIDA}.${opts.etiqueta}@stmary.edu.ni`;

  const { data: creado, error: errorAuth } = await admin.auth.admin.createUser({
    email,
    password: PASSWORD_PRUEBA,
    email_confirm: true,
  });
  if (errorAuth || !creado.user) {
    throw new Error(`No se pudo crear el usuario de prueba ${email}: ${errorAuth?.message}`);
  }

  const { error: errorInsert } = await admin.from("colaboradores").insert({
    id: creado.user.id,
    nombre: `QA Seguridad (prueba automática, borrar si queda huérfana) - ${opts.etiqueta}`,
    codigo: codigoAleatorio(),
    correo: email,
    area_id: opts.areaId,
    tipo_personal_id: opts.tipoPersonalId,
    rol: opts.rol,
    activo: true,
  });
  if (errorInsert) {
    await admin.auth.admin.deleteUser(creado.user.id);
    throw new Error(`No se pudo crear el colaborador de prueba ${email}: ${errorInsert.message}`);
  }

  const client = clienteAnonimo();
  const { error: errorLogin } = await client.auth.signInWithPassword({ email, password: PASSWORD_PRUEBA });
  if (errorLogin) {
    throw new Error(`No se pudo iniciar sesión con el usuario de prueba ${email}: ${errorLogin.message}`);
  }

  return { id: creado.user.id, email, client };
}

export async function crearFixturesSeguridad(): Promise<FixturesSeguridad> {
  const { data: areas, error: errorAreas } = await admin.from("areas").select("id").limit(2);
  if (errorAreas || !areas || areas.length < 2) {
    throw new Error("Se necesitan al menos 2 áreas existentes en la base para estas pruebas.");
  }
  const { data: tipos, error: errorTipos } = await admin.from("tipos_personal").select("id").limit(1);
  if (errorTipos || !tipos || tipos.length < 1) {
    throw new Error("Se necesita al menos 1 tipo de personal existente en la base para estas pruebas.");
  }

  const areaA = areas[0].id as string;
  const areaB = areas[1].id as string;
  const tipoPersonalId = tipos[0].id as string;

  const empleadoA = await crearColaboradorPrueba({ etiqueta: "empleadoA", rol: "PERSONAL", areaId: areaA, tipoPersonalId });
  const empleadoB = await crearColaboradorPrueba({ etiqueta: "empleadoB", rol: "PERSONAL", areaId: areaB, tipoPersonalId });
  const encargadoA = await crearColaboradorPrueba({ etiqueta: "encargadoA", rol: "ENCARGADO_AREA", areaId: areaA, tipoPersonalId });

  return { empleadoA, empleadoB, encargadoA, areaA, areaB };
}

export async function borrarFixturesSeguridad(fixtures: FixturesSeguridad | null): Promise<void> {
  if (!fixtures) return;
  const ids = [fixtures.empleadoA.id, fixtures.empleadoB.id, fixtures.encargadoA.id];

  for (const id of ids) {
    await admin.from("movimientos_vacaciones").delete().eq("colaborador_id", id);
    await admin.from("solicitudes").delete().eq("colaborador_id", id);
  }
  await admin.from("colaboradores").delete().in("id", ids);
  for (const id of ids) {
    await admin.auth.admin.deleteUser(id);
  }
}
