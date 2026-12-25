// Fase 3 de la auditoría de seguridad: demuestra contra el proyecto real de
// Supabase que el servidor (RLS + triggers), no el navegador, es quien
// decide qué puede ver y cambiar cada colaborador.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  admin,
  borrarFixturesSeguridad,
  clienteAnonimo,
  crearFixturesSeguridad,
  type FixturesSeguridad,
} from "./fixtures";

let fixtures: FixturesSeguridad | null = null;

beforeAll(async () => {
  fixtures = await crearFixturesSeguridad();
});

afterAll(async () => {
  await borrarFixturesSeguridad(fixtures);
});

describe("Un empleado no puede cambiar su propio rol", () => {
  it("rechaza un UPDATE directo a colaboradores.rol", async () => {
    const { empleadoA } = fixtures!;

    const { error } = await empleadoA.client.from("colaboradores").update({ rol: "RRHH" }).eq("id", empleadoA.id);

    expect(error).not.toBeNull();

    const { data: filaReal } = await admin.from("colaboradores").select("rol").eq("id", empleadoA.id).single();
    expect(filaReal?.rol).toBe("PERSONAL");
  });

  it("rechaza marcarse a sí mismo como director (es_director)", async () => {
    const { empleadoA } = fixtures!;

    const { error } = await empleadoA.client.from("colaboradores").update({ es_director: true }).eq("id", empleadoA.id);

    expect(error).not.toBeNull();

    const { data: filaReal } = await admin.from("colaboradores").select("es_director").eq("id", empleadoA.id).single();
    expect(filaReal?.es_director).toBe(false);
  });
});

describe("Un empleado no puede ver los datos de otro colaborador cambiando el ID", () => {
  it("no puede leer el perfil de otro colaborador por su id", async () => {
    const { empleadoA, empleadoB } = fixtures!;

    const { data, error } = await empleadoA.client.from("colaboradores").select("*").eq("id", empleadoB.id);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("no puede leer el historial de vacaciones de otro colaborador por su id", async () => {
    const { empleadoA, empleadoB } = fixtures!;

    const { error: errorInsert } = await admin.from("movimientos_vacaciones").insert({
      colaborador_id: empleadoB.id,
      tipo: "AJUSTE",
      cantidad: 5,
      descripcion: "Movimiento de prueba (QA seguridad)",
      creado_por: empleadoB.id,
    });
    expect(errorInsert).toBeNull();

    const { data, error } = await empleadoA.client.from("movimientos_vacaciones").select("*").eq("colaborador_id", empleadoB.id);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("sí puede leer su propio perfil (control positivo: la RLS no está bloqueando todo)", async () => {
    const { empleadoA } = fixtures!;

    const { data, error } = await empleadoA.client.from("colaboradores").select("id").eq("id", empleadoA.id);

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });
});

describe("Un encargado de área no puede acceder a personas fuera de su equipo", () => {
  it("no puede ver el perfil de un colaborador de otra área", async () => {
    const { encargadoA, empleadoB } = fixtures!;

    const { data, error } = await encargadoA.client.from("colaboradores").select("*").eq("id", empleadoB.id);

    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("sí puede ver a su propio equipo (control positivo)", async () => {
    const { encargadoA, empleadoA } = fixtures!;

    const { data, error } = await encargadoA.client.from("colaboradores").select("id").eq("id", empleadoA.id);

    expect(error).toBeNull();
    expect(data).toHaveLength(1);
  });

  it("no puede aprobar la solicitud de alguien fuera de su equipo", async () => {
    const { encargadoA, empleadoB } = fixtures!;

    const { data: solicitud, error: errorInsert } = await admin
      .from("solicitudes")
      .insert({ colaborador_id: empleadoB.id, tipo: "PERMISO", fecha_permiso: "2027-02-01", motivo_permiso: "OTRO", motivo_otro: "prueba QA" })
      .select("id")
      .single();
    expect(errorInsert).toBeNull();

    const { error, count } = await encargadoA.client
      .from("solicitudes")
      .update({ estado: "APROBADA_AREA" }, { count: "exact" })
      .eq("id", solicitud!.id);

    // RLS no deja ver la fila, así que el UPDATE no afecta ninguna: no hay
    // "error" (PostgREST no distingue "prohibido" de "no existe"), pero el
    // conteo de filas afectadas debe ser 0.
    expect(error).toBeNull();
    expect(count).toBe(0);

    const { data: filaReal } = await admin.from("solicitudes").select("estado").eq("id", solicitud!.id).single();
    expect(filaReal?.estado).toBe("PENDIENTE");
  });
});

describe("Sin sesión válida, ningún endpoint privado responde con datos", () => {
  it("una consulta sin iniciar sesión no devuelve ningún colaborador", async () => {
    const anonimo = clienteAnonimo();

    const { data, error } = await anonimo.from("colaboradores").select("*");

    // Lo único que importa para la seguridad es que no llegue ningún dato
    // real. Postgres puede negarlo de dos formas igual de correctas: un
    // error "permission denied" (no hay GRANT para anon) o una lista
    // vacía (hay GRANT pero RLS filtra todas las filas).
    if (error) {
      expect(error.code).toBe("42501");
    } else {
      expect(data).toEqual([]);
    }
  });

  it("una función administrativa (aplicar_liquidacion) rechaza al llamador sin sesión", async () => {
    const { empleadoA } = fixtures!;
    const anonimo = clienteAnonimo();

    const { error } = await anonimo.rpc("aplicar_liquidacion", {
      p_colaborador_id: empleadoA.id,
      p_fecha_cese: "2027-01-01",
    });

    expect(error).not.toBeNull();

    const { data: filaReal } = await admin.from("colaboradores").select("activo").eq("id", empleadoA.id).single();
    expect(filaReal?.activo).toBe(true);
  });
});

describe("Un empleado no puede manipular su saldo cancelando una solicitud con fechas alteradas", () => {
  it("rechaza cambiar fecha_permiso en el mismo UPDATE que cancela", async () => {
    const { empleadoA } = fixtures!;

    const { data: creada, error: errorInsert } = await empleadoA.client
      .from("solicitudes")
      .insert({ tipo: "PERMISO", fecha_permiso: "2027-03-01", motivo_permiso: "OTRO", motivo_otro: "prueba QA", colaborador_id: empleadoA.id })
      .select("id")
      .single();
    expect(errorInsert).toBeNull();

    const { error } = await empleadoA.client
      .from("solicitudes")
      .update({ estado: "CANCELADA", fecha_permiso: "2099-01-01" })
      .eq("id", creada!.id);

    expect(error).not.toBeNull();

    const { data: filaReal } = await admin.from("solicitudes").select("estado, fecha_permiso").eq("id", creada!.id).single();
    expect(filaReal?.estado).toBe("PENDIENTE");
    expect(filaReal?.fecha_permiso).toBe("2027-03-01");
  });
});
