// Siembra de datos ficticios para el entorno de QA (juvvzbhektrcfsmvwujo).
// Réplica del TAMAÑO real de producción (65 activos, 12 áreas, 7 encargados,
// 1 RRHH) con personas 100% inventadas. Semilla fija (ver SEMILLA) para que
// la distribución sea reproducible entre corridas.
//
// Seguridad: se niega a correr si SUPABASE_URL no es el proyecto de QA.
import { config } from "dotenv";
import { createClient } from "@supabase/supabase-js";

config({ path: ".env.qa.local" });

const REF_QA = "juvvzbhektrcfsmvwujo";
const SUPABASE_URL = process.env.SUPABASE_URL!;
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!SUPABASE_URL?.includes(REF_QA)) {
  throw new Error(
    `SUPABASE_URL no apunta al proyecto de QA (${REF_QA}). Abortando para no sembrar datos ficticios en el lugar equivocado.`
  );
}

const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

const SEMILLA = 20270101;
function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rng = mulberry32(SEMILLA);
function elegir<T>(lista: T[]): T {
  return lista[Math.floor(rng() * lista.length)];
}
function entero(min: number, max: number): number {
  return min + Math.floor(rng() * (max - min + 1));
}

const NOMBRES = [
  "María", "José", "Ana", "Carlos", "Lucía", "Miguel", "Fernanda", "Roberto", "Gabriela", "Francisco",
  "Valeria", "Ernesto", "Camila", "Ricardo", "Daniela", "Alejandro", "Paola", "Julio", "Mariana", "Sergio",
  "Patricia", "Eduardo", "Karla", "Marcos", "Silvia", "Rodrigo", "Elena", "Álvaro", "Teresa", "Oscar",
];
const APELLIDOS = [
  "Gutiérrez", "Martínez", "López", "Hernández", "Rivas", "Castro", "Mendoza", "Blandón", "Guido", "Vargas",
  "Lanuza", "Espinoza", "Zúniga", "Morales", "Baltodano", "Aguirre", "Sequeira", "Mejía", "Chamorro", "Reyes",
];

type AreaPlan = { nombre: string; tipo: "Administrativo" | "Académico"; encargado: boolean; personal: number };

const PLAN: AreaPlan[] = [
  { nombre: "Dirección", tipo: "Administrativo", encargado: true, personal: 0 },
  { nombre: "Finanzas/Administración", tipo: "Administrativo", encargado: true, personal: 3 },
  { nombre: "Educación Inicial", tipo: "Académico", encargado: true, personal: 5 },
  { nombre: "Primaria", tipo: "Académico", encargado: true, personal: 13 },
  { nombre: "Secundaria", tipo: "Académico", encargado: true, personal: 13 },
  { nombre: "Admisión", tipo: "Administrativo", encargado: false, personal: 2 },
  { nombre: "Comunicaciones", tipo: "Administrativo", encargado: false, personal: 2 },
  { nombre: "Conserjería", tipo: "Administrativo", encargado: true, personal: 6 },
  { nombre: "Mantenimiento", tipo: "Administrativo", encargado: false, personal: 3 },
  { nombre: "Mantenimiento y Conserjería", tipo: "Administrativo", encargado: false, personal: 2 },
  { nombre: "Seguridad", tipo: "Administrativo", encargado: true, personal: 6 },
  { nombre: "Transporte", tipo: "Administrativo", encargado: false, personal: 2 },
];

async function main() {
  const { data: areas } = await admin.from("areas").select("id, nombre");
  const { data: tipos } = await admin.from("tipos_personal").select("id, nombre");
  const areaPorNombre = new Map((areas ?? []).map((a) => [a.nombre, a.id as string]));
  const tipoPorNombre = new Map((tipos ?? []).map((t) => [t.nombre, t.id as string]));

  let totalCreados = 0;
  let contadorAD = 1;
  let contadorAC = 1;
  const creados: { email: string; id: string }[] = [];

  async function crearColaborador(opts: {
    rol: "RRHH" | "ENCARGADO_AREA" | "PERSONAL";
    esDirector: boolean;
    areaNombre: string;
    tipoNombre: "Administrativo" | "Académico";
    jefeInmediatoId: string | null;
  }) {
    const nombre = `${elegir(NOMBRES)} ${elegir(APELLIDOS)} ${elegir(APELLIDOS)} (QA ficticio)`;
    const prefijo = opts.tipoNombre === "Académico" ? "AC" : "AD";
    const numero = opts.tipoNombre === "Académico" ? contadorAC++ : contadorAD++;
    const codigo = `${prefijo}${String(numero).padStart(3, "0")}`;
    const email = `qa.${codigo.toLowerCase()}@qa.stmary.test`;
    const fechaIngreso = `20${entero(18, 26)}-${String(entero(1, 12)).padStart(2, "0")}-${String(entero(1, 28)).padStart(2, "0")}`;

    const { data: creado, error: errorAuth } = await admin.auth.admin.createUser({
      email,
      password: "QaFicticio-2027!",
      email_confirm: true,
    });
    if (errorAuth || !creado.user) throw new Error(`Error creando ${email}: ${errorAuth?.message}`);

    const { error: errorInsert } = await admin.from("colaboradores").insert({
      id: creado.user.id,
      nombre,
      codigo,
      correo: email,
      area_id: areaPorNombre.get(opts.areaNombre),
      tipo_personal_id: tipoPorNombre.get(opts.tipoNombre),
      rol: opts.rol,
      es_director: opts.esDirector,
      activo: true,
      fecha_ingreso: fechaIngreso,
      jefe_inmediato_id: opts.jefeInmediatoId,
      cargo: opts.rol === "ENCARGADO_AREA" ? `Encargado(a) de ${opts.areaNombre}` : opts.rol === "RRHH" ? "Recursos Humanos" : null,
    });
    if (errorInsert) {
      await admin.auth.admin.deleteUser(creado.user.id);
      throw new Error(`Error insertando colaborador ${email}: ${errorInsert.message}`);
    }

    totalCreados++;
    creados.push({ email, id: creado.user.id });
    console.log(`  ${codigo} ${opts.rol}${opts.esDirector ? "+DIRECTOR" : ""} — ${opts.areaNombre} — ${email}`);
    return creado.user.id;
  }

  // RRHH primero (sin jefe inmediato)
  await crearColaborador({
    rol: "RRHH",
    esDirector: false,
    areaNombre: "Finanzas/Administración",
    tipoNombre: "Administrativo",
    jefeInmediatoId: null,
  });

  for (const area of PLAN) {
    console.log(`\n== ${area.nombre} ==`);
    let jefeId: string | null = null;

    if (area.encargado) {
      jefeId = await crearColaborador({
        rol: "ENCARGADO_AREA",
        esDirector: area.nombre === "Dirección",
        areaNombre: area.nombre,
        tipoNombre: area.tipo,
        jefeInmediatoId: null,
      });
    }

    for (let i = 0; i < area.personal; i++) {
      await crearColaborador({
        rol: "PERSONAL",
        esDirector: false,
        areaNombre: area.nombre,
        tipoNombre: area.tipo,
        jefeInmediatoId: jefeId,
      });
    }
  }

  console.log(`\nTotal creados: ${totalCreados}`);
  console.log(`Contraseña de todos (ficticia, solo QA): QaFicticio-2027!`);
}

main().catch((e) => {
  console.error("Error general:", e);
  process.exit(1);
});
