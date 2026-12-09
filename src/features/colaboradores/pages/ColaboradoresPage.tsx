import { useEffect, useMemo, useState, Fragment, type FormEvent } from "react";
import { Link } from "react-router-dom";
import {
  obtenerTodosLosColaboradores,
  obtenerOpcionesEdicion,
  actualizarColaborador,
  crearColaborador,
  type ColaboradorConSaldo,
  type OpcionSimple,
  type RolColaborador,
} from "../api";
import { exportarColaboradoresAExcel } from "../../rrhh/export";
import { formatDias } from "../../../utils/format";
import "./ColaboradoresPage.css";

type Orden = "nombre" | "saldo";

const ROL_OPCIONES: { valor: RolColaborador; etiqueta: string }[] = [
  { valor: "PERSONAL", etiqueta: "Trabajador" },
  { valor: "ENCARGADO_AREA", etiqueta: "Encargado de área" },
  { valor: "RRHH", etiqueta: "Encargado de RRHH" },
];

type FormularioEdicion = {
  nombre: string;
  cargo: string;
  codigo: string;
  tipoPersonalId: string;
  areaId: string;
  rol: RolColaborador;
  jefeInmediatoId: string;
  activo: boolean;
};

function extraerMensaje(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
}

export function ColaboradoresPage() {
  const [colaboradores, setColaboradores] = useState<ColaboradorConSaldo[]>([]);
  const [opciones, setOpciones] = useState<{ tipos: OpcionSimple[]; areas: OpcionSimple[] }>({
    tipos: [],
    areas: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");

  const [filtroArea, setFiltroArea] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("nombre");

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormularioEdicion | null>(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);

  const [nuevo, setNuevo] = useState({
    email: "",
    password: "",
    nombre: "",
    codigo: "",
    cargo: "",
    tipoPersonalId: "",
    areaId: "",
    rol: "PERSONAL" as RolColaborador,
    jefeInmediatoId: "",
  });
  const [creando, setCreando] = useState(false);

  async function cargarTodo() {
    try {
      const [misColaboradores, misOpciones] = await Promise.all([
        obtenerTodosLosColaboradores(),
        obtenerOpcionesEdicion(),
      ]);
      setColaboradores(misColaboradores);
      setOpciones(misOpciones);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar la información."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargarTodo();
  }, []);

  function mostrarExito(texto: string) {
    setMensajeExito(texto);
    setError("");
    setTimeout(() => setMensajeExito(""), 4000);
  }

  async function handleCrear(event: FormEvent) {
    event.preventDefault();

    if (
      !nuevo.email ||
      !nuevo.password ||
      !nuevo.nombre ||
      !nuevo.codigo ||
      !nuevo.tipoPersonalId ||
      !nuevo.areaId
    ) {
      setError("Completa correo, contraseña, nombre, código, tipo de personal y área.");
      return;
    }

    setCreando(true);
    try {
      await crearColaborador(nuevo);
      setNuevo({
        email: "",
        password: "",
        nombre: "",
        codigo: "",
        cargo: "",
        tipoPersonalId: "",
        areaId: "",
        rol: "PERSONAL",
        jefeInmediatoId: "",
      });
      mostrarExito(
        "Colaborador creado. Comunícale su correo y contraseña por un medio seguro — todavía no hay envío automático de correo."
      );
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo crear el colaborador."));
    } finally {
      setCreando(false);
    }
  }

  function abrirEdicion(c: ColaboradorConSaldo) {
    setEditandoId(c.id);
    setEditForm({
      nombre: c.nombre,
      cargo: c.cargo ?? "",
      codigo: c.codigo,
      tipoPersonalId: c.tipoPersonalId,
      areaId: c.areaId,
      rol: c.rol,
      jefeInmediatoId: c.jefeInmediatoId ?? "",
      activo: c.activo,
    });
  }

  function cerrarEdicion() {
    setEditandoId(null);
    setEditForm(null);
  }

  async function handleGuardarEdicion() {
    if (!editandoId || !editForm) return;

    setGuardandoEdicion(true);
    try {
      await actualizarColaborador(editandoId, editForm);
      cerrarEdicion();
      mostrarExito("Colaborador actualizado.");
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo guardar los cambios."));
    } finally {
      setGuardandoEdicion(false);
    }
  }

  const areas = useMemo(
    () => Array.from(new Set(colaboradores.map((c) => c.areaNombre))).sort(),
    [colaboradores]
  );
  const tipos = useMemo(
    () => Array.from(new Set(colaboradores.map((c) => c.tipoPersonalNombre))).sort(),
    [colaboradores]
  );

  const colaboradoresFiltrados = useMemo(() => {
    let lista = colaboradores;
    if (filtroArea) lista = lista.filter((c) => c.areaNombre === filtroArea);
    if (filtroTipo) lista = lista.filter((c) => c.tipoPersonalNombre === filtroTipo);
    if (busqueda.trim()) {
      const texto = busqueda.trim().toLowerCase();
      lista = lista.filter(
        (c) =>
          c.nombre.toLowerCase().includes(texto) ||
          c.codigo.toLowerCase().includes(texto) ||
          (c.cargo ?? "").toLowerCase().includes(texto)
      );
    }
    return [...lista].sort((a, b) =>
      orden === "saldo" ? a.saldo - b.saldo : a.nombre.localeCompare(b.nombre)
    );
  }, [colaboradores, filtroArea, filtroTipo, busqueda, orden]);

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  return (
    <main className="colaboradores">
      <h1 className="colaboradores__titulo">Gestión de colaboradores</h1>
      {error && <p role="alert" className="colaboradores__error">{error}</p>}
      {mensajeExito && <p role="status" className="colaboradores__exito">{mensajeExito}</p>}

      <section className="colaboradores__seccion">
        <h2>Nuevo colaborador</h2>
        <p className="colaboradores__nota">
          Esto crea su cuenta de acceso y su registro de RRHH al mismo tiempo. Todavía no hay envío automático de
          correo de bienvenida — tendrás que comunicarle sus credenciales por tu cuenta.
        </p>

        <form className="colaboradores__form" onSubmit={handleCrear}>
          <label className="colaboradores__campo">
            Correo institucional
            <input
              type="email"
              value={nuevo.email}
              onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })}
            />
          </label>

          <label className="colaboradores__campo">
            Contraseña temporal
            <input
              type="text"
              value={nuevo.password}
              onChange={(e) => setNuevo({ ...nuevo, password: e.target.value })}
            />
          </label>

          <label className="colaboradores__campo">
            Nombre completo
            <input
              type="text"
              value={nuevo.nombre}
              onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
            />
          </label>

          <label className="colaboradores__campo">
            Código (AC### / AD###)
            <input
              type="text"
              value={nuevo.codigo}
              onChange={(e) => setNuevo({ ...nuevo, codigo: e.target.value })}
            />
          </label>

          <label className="colaboradores__campo">
            Cargo
            <input
              type="text"
              value={nuevo.cargo}
              onChange={(e) => setNuevo({ ...nuevo, cargo: e.target.value })}
            />
          </label>

          <label className="colaboradores__campo">
            Tipo de personal
            <select
              value={nuevo.tipoPersonalId}
              onChange={(e) => setNuevo({ ...nuevo, tipoPersonalId: e.target.value })}
            >
              <option value="">Selecciona</option>
              {opciones.tipos.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="colaboradores__campo">
            Área
            <select value={nuevo.areaId} onChange={(e) => setNuevo({ ...nuevo, areaId: e.target.value })}>
              <option value="">Selecciona</option>
              {opciones.areas.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="colaboradores__campo">
            Rol
            <select
              value={nuevo.rol}
              onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as RolColaborador })}
            >
              {ROL_OPCIONES.map((r) => (
                <option key={r.valor} value={r.valor}>
                  {r.etiqueta}
                </option>
              ))}
            </select>
          </label>

          <label className="colaboradores__campo">
            Responsable inmediato (opcional)
            <select
              value={nuevo.jefeInmediatoId}
              onChange={(e) => setNuevo({ ...nuevo, jefeInmediatoId: e.target.value })}
            >
              <option value="">Sin asignar</option>
              {colaboradores.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
          </label>

          <button type="submit" className="colaboradores__boton colaboradores__form-ancho" disabled={creando}>
            {creando ? "Creando…" : "Crear colaborador"}
          </button>
        </form>
      </section>

      <section className="colaboradores__seccion">
        <h2>Todos los colaboradores</h2>

        <div className="colaboradores__filtros">
          <select value={filtroArea} onChange={(e) => setFiltroArea(e.target.value)}>
            <option value="">Todas las áreas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            {tipos.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Buscar por nombre, código o cargo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />

          <button
            type="button"
            className="colaboradores__boton-exportar"
            onClick={() => exportarColaboradoresAExcel(colaboradoresFiltrados, filtroArea || "todas-las-areas")}
          >
            Exportar a Excel
          </button>
        </div>

        <div className="colaboradores__tabla-wrap">
          <table className="colaboradores__tabla">
            <thead>
              <tr>
                <th>Código</th>
                <th onClick={() => setOrden("nombre")}>Nombre</th>
                <th>Cargo</th>
                <th>Área</th>
                <th>Tipo de personal</th>
                <th>Rol</th>
                <th>Responsable</th>
                <th onClick={() => setOrden("saldo")}>Saldo</th>
                <th>Activo</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {colaboradoresFiltrados.map((c) => (
                <Fragment key={c.id}>
                  <tr className={!c.activo ? "colaboradores__fila-inactiva" : ""}>
                    <td>{c.codigo}</td>
                    <td>{c.nombre}</td>
                    <td>{c.cargo ?? "—"}</td>
                    <td>{c.areaNombre}</td>
                    <td>{c.tipoPersonalNombre}</td>
                    <td>{ROL_OPCIONES.find((r) => r.valor === c.rol)?.etiqueta ?? c.rol}</td>
                    <td>{c.encargadoNombre ?? "—"}</td>
                    <td className={c.saldo < 0 ? "colaboradores__saldo--negativo" : ""}>{formatDias(c.saldo)}</td>
                    <td>{c.activo ? "Sí" : "No"}</td>
                    <td>
                      <Link to={`/colaboradores/${c.id}`} className="colaboradores__boton-editar">
                        Detalle
                      </Link>{" "}
                      <button
                        type="button"
                        className="colaboradores__boton-editar"
                        onClick={() => (editandoId === c.id ? cerrarEdicion() : abrirEdicion(c))}
                      >
                        {editandoId === c.id ? "Cerrar" : "Editar"}
                      </button>
                    </td>
                  </tr>

                  {editandoId === c.id && editForm && (
                    <tr>
                      <td colSpan={10}>
                        <div className="colaboradores__edicion">
                          <label className="colaboradores__campo">
                            Nombre
                            <input
                              type="text"
                              value={editForm.nombre}
                              onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                            />
                          </label>
                          <label className="colaboradores__campo">
                            Código
                            <input
                              type="text"
                              value={editForm.codigo}
                              onChange={(e) => setEditForm({ ...editForm, codigo: e.target.value })}
                            />
                          </label>
                          <label className="colaboradores__campo">
                            Cargo
                            <input
                              type="text"
                              value={editForm.cargo}
                              onChange={(e) => setEditForm({ ...editForm, cargo: e.target.value })}
                            />
                          </label>
                          <label className="colaboradores__campo">
                            Tipo de personal
                            <select
                              value={editForm.tipoPersonalId}
                              onChange={(e) => setEditForm({ ...editForm, tipoPersonalId: e.target.value })}
                            >
                              {opciones.tipos.map((t) => (
                                <option key={t.id} value={t.id}>
                                  {t.nombre}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="colaboradores__campo">
                            Área
                            <select
                              value={editForm.areaId}
                              onChange={(e) => setEditForm({ ...editForm, areaId: e.target.value })}
                            >
                              {opciones.areas.map((a) => (
                                <option key={a.id} value={a.id}>
                                  {a.nombre}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="colaboradores__campo">
                            Rol
                            <select
                              value={editForm.rol}
                              onChange={(e) =>
                                setEditForm({ ...editForm, rol: e.target.value as RolColaborador })
                              }
                            >
                              {ROL_OPCIONES.map((r) => (
                                <option key={r.valor} value={r.valor}>
                                  {r.etiqueta}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="colaboradores__campo">
                            Responsable inmediato
                            <select
                              value={editForm.jefeInmediatoId}
                              onChange={(e) => setEditForm({ ...editForm, jefeInmediatoId: e.target.value })}
                            >
                              <option value="">Sin asignar</option>
                              {colaboradores
                                .filter((otro) => otro.id !== c.id)
                                .map((otro) => (
                                  <option key={otro.id} value={otro.id}>
                                    {otro.nombre}
                                  </option>
                                ))}
                            </select>
                          </label>
                          <label className="colaboradores__campo colaboradores__campo--checkbox">
                            <input
                              type="checkbox"
                              checked={editForm.activo}
                              onChange={(e) => setEditForm({ ...editForm, activo: e.target.checked })}
                            />
                            Activo
                          </label>

                          <button
                            type="button"
                            className="colaboradores__boton"
                            disabled={guardandoEdicion}
                            onClick={handleGuardarEdicion}
                          >
                            {guardandoEdicion ? "Guardando…" : "Guardar cambios"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}