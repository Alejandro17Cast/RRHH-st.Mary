import { useEffect, useMemo, useState, Fragment, type FormEvent } from "react";
import {
  obtenerPanelGeneral,
  obtenerTodosLosColaboradores,
  obtenerSolicitudesParaRRHH,
  obtenerOpcionesEdicion,
  actualizarColaborador,
  aprobarSolicitudFinal,
  rechazarSolicitudFinal,
  registrarAjusteSaldo,
  type PanelGeneral,
  type ColaboradorConSaldo,
  type SolicitudParaRRHH,
  type OpcionSimple,
  type RolColaborador,
} from "../api";
import { exportarColaboradoresAExcel } from "../export";
import { obtenerConfiguracionGeneral } from "../../../lib/configuracion";
import { formatDias } from "../../../utils/format";
import "./RRHHPage.css";
import { Link } from "react-router-dom";
type Orden = "nombre" | "saldo";

const DURACION_LABEL: Record<string, string> = {
  HORAS: "Horas",
  MEDIO_DIA: "Medio día",
  DIA_COMPLETO: "Día completo",
  VARIOS_DIAS: "Varios días",
};

const ESTADO_ORIGEN_LABEL: Record<string, string> = {
  PENDIENTE: "Sin pasar por encargado de área",
  APROBADA_AREA: "Aprobada por encargado de área",
};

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

export function RRHHPage() {
  const [panel, setPanel] = useState<PanelGeneral | null>(null);
  const [colaboradores, setColaboradores] = useState<ColaboradorConSaldo[]>([]);
  const [pendientesFinal, setPendientesFinal] = useState<SolicitudParaRRHH[]>([]);
  const [opciones, setOpciones] = useState<{ tipos: OpcionSimple[]; areas: OpcionSimple[] }>({
    tipos: [],
    areas: [],
  });
  const [diasEscalamiento, setDiasEscalamiento] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [procesando, setProcesando] = useState<string | null>(null);
  const [rechazoAbiertoId, setRechazoAbiertoId] = useState<string | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [errorAccion, setErrorAccion] = useState("");

  const [filtroArea, setFiltroArea] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("nombre");

  const [ajusteColaboradorId, setAjusteColaboradorId] = useState("");
  const [ajusteCantidad, setAjusteCantidad] = useState("");
  const [ajusteMotivo, setAjusteMotivo] = useState("");
  const [enviandoAjuste, setEnviandoAjuste] = useState(false);

  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormularioEdicion | null>(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);

  async function cargarTodo() {
    try {
      const [miPanel, misColaboradores, misPendientesFinal, miConfig, misOpciones] = await Promise.all([
        obtenerPanelGeneral(),
        obtenerTodosLosColaboradores(),
        obtenerSolicitudesParaRRHH(),
        obtenerConfiguracionGeneral(),
        obtenerOpcionesEdicion(),
      ]);
      setPanel(miPanel);
      setColaboradores(misColaboradores);
      setPendientesFinal(misPendientesFinal);
      setDiasEscalamiento(miConfig.diasEscalamiento);
      setOpciones(misOpciones);
    } catch (err) {
      console.error("Error cargando panel de RRHH:", err);
      setError("No se pudo cargar la información.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargarTodo();
  }, []);

  async function handleAprobar(id: string) {
    setProcesando(id);
    try {
      await aprobarSolicitudFinal(id);
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo aprobar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleRechazar(id: string) {
    if (!motivoRechazo.trim()) {
      setErrorAccion("Escribe el motivo del rechazo.");
      return;
    }

    setProcesando(id);
    try {
      await rechazarSolicitudFinal(id, motivoRechazo);
      setRechazoAbiertoId(null);
      setMotivoRechazo("");
      setErrorAccion("");
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo rechazar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleAjuste(event: FormEvent) {
    event.preventDefault();

    const cantidadNumero = Number(ajusteCantidad.replace(",", "."));

    if (!ajusteColaboradorId || !ajusteMotivo.trim() || Number.isNaN(cantidadNumero) || cantidadNumero === 0) {
      setErrorAccion("Selecciona un colaborador, una cantidad distinta de cero y escribe el motivo.");
      return;
    }

    setEnviandoAjuste(true);
    try {
      await registrarAjusteSaldo(ajusteColaboradorId, cantidadNumero, ajusteMotivo);
      setAjusteColaboradorId("");
      setAjusteCantidad("");
      setAjusteMotivo("");
      setErrorAccion("");
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo registrar el ajuste."));
    } finally {
      setEnviandoAjuste(false);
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
      setErrorAccion("");
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo guardar los cambios del colaborador."));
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

    lista = [...lista].sort((a, b) =>
      orden === "saldo" ? a.saldo - b.saldo : a.nombre.localeCompare(b.nombre)
    );

    return lista;
  }, [colaboradores, filtroArea, filtroTipo, busqueda, orden]);

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  return (
    <main className="rrhh">
      <h1 className="rrhh__titulo">Panel de Recursos Humanos</h1>
      {errorAccion && <p role="alert" className="rrhh__error-accion">{errorAccion}</p>}

      {panel && (
        <>
          <div className="rrhh__panel">
            <div className="rrhh__tarjeta rrhh__tarjeta--principal">
              <span className="rrhh__tarjeta-etiqueta">Días acumulados (colegio)</span>
              <span className="rrhh__tarjeta-valor">{formatDias(panel.totalDiasAcumulados)}</span>
            </div>
            <div className="rrhh__tarjeta">
              <span className="rrhh__tarjeta-etiqueta">De vacaciones hoy</span>
              <span className="rrhh__tarjeta-valor">{panel.personasFueraHoy}</span>
            </div>
            <div className="rrhh__tarjeta">
              <span className="rrhh__tarjeta-etiqueta">Solicitudes pendientes</span>
              <span className="rrhh__tarjeta-valor">{panel.solicitudesPendientes}</span>
            </div>
          </div>

          <div className="rrhh__desglose">
            <div className="rrhh__desglose-bloque">
              <h3>Días acumulados por tipo de personal</h3>
              {panel.porTipoPersonal.map((t) => (
                <div className="rrhh__desglose-fila" key={t.nombre}>
                  <span>{t.nombre}</span>
                  <span>{formatDias(t.total)}</span>
                </div>
              ))}
            </div>

            <div className="rrhh__desglose-bloque">
              <h3>Días acumulados por área</h3>
              {panel.porArea.map((a) => (
                <div className="rrhh__desglose-fila" key={a.nombre}>
                  <span>{a.nombre}</span>
                  <span>{formatDias(a.total)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <section className="rrhh__seccion">
        <h2 className="rrhh__titulo">Aprobación final</h2>

        {pendientesFinal.length === 0 ? (
          <p className="rrhh__vacio">No hay solicitudes esperando tu aprobación final.</p>
        ) : (
          <div className="rrhh__lista">
            {pendientesFinal.map((s) => {
              const diasEspera = Math.floor((Date.now() - new Date(s.creadoEn).getTime()) / (1000 * 60 * 60 * 24));
              const estaEscalada =
                s.estado === "PENDIENTE" && diasEscalamiento !== null && diasEspera >= diasEscalamiento;

              return (
                <div key={s.id} className="rrhh__solicitud">
                  <div className="rrhh__solicitud-info">
                    <p className="rrhh__solicitud-nombre">
                      {s.colaboradorNombre} <span className="rrhh__solicitud-area">· {s.areaNombre}</span>
                    </p>
                    <p className="rrhh__solicitud-detalle">
                      {s.tipo === "VACACIONES"
                        ? `Vacaciones: ${new Date(s.fechaInicio!).toLocaleDateString("es-NI")} al ${new Date(
                            s.fechaFin!
                          ).toLocaleDateString("es-NI")} (${formatDias(s.diasSolicitados ?? 0)} días)`
                        : `Permiso: ${new Date(s.fechaPermiso!).toLocaleDateString("es-NI")} · ${
                            DURACION_LABEL[s.duracion ?? ""] ?? s.duracion
                          }`}
                    </p>
                    <p className="rrhh__solicitud-origen">{ESTADO_ORIGEN_LABEL[s.estado]}</p>
                    {s.observaciones && <p className="rrhh__solicitud-obs">{s.observaciones}</p>}
                    {estaEscalada && (
                      <p className="rrhh__escalada">
                        ⚠ Escalada: lleva {diasEspera} días sin que el encargado de área la revise.
                      </p>
                    )}
                  </div>

                  <div className="rrhh__solicitud-acciones">
                    <button
                      type="button"
                      className="rrhh__boton-aprobar"
                      disabled={procesando === s.id}
                      onClick={() => handleAprobar(s.id)}
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      className="rrhh__boton-rechazar"
                      disabled={procesando === s.id}
                      onClick={() => setRechazoAbiertoId(rechazoAbiertoId === s.id ? null : s.id)}
                    >
                      Rechazar
                    </button>
                  </div>

                  {rechazoAbiertoId === s.id && (
                    <div className="rrhh__rechazo">
                      <textarea
                        placeholder="Motivo del rechazo (obligatorio)"
                        value={motivoRechazo}
                        onChange={(e) => setMotivoRechazo(e.target.value)}
                        rows={2}
                      />
                      <button
                        type="button"
                        className="rrhh__boton-confirmar-rechazo"
                        disabled={procesando === s.id}
                        onClick={() => handleRechazar(s.id)}
                      >
                        Confirmar rechazo
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="rrhh__seccion">
        <h2 className="rrhh__titulo">Ajuste manual de saldo</h2>

        <form className="rrhh__ajuste-form" onSubmit={handleAjuste}>
          <label className="rrhh__campo">
            Colaborador
            <select value={ajusteColaboradorId} onChange={(e) => setAjusteColaboradorId(e.target.value)} required>
              <option value="">Selecciona un colaborador</option>
              {colaboradores.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.codigo} — {c.nombre}
                </option>
              ))}
            </select>
          </label>

          <label className="rrhh__campo">
            Cantidad de días (negativo para restar)
            <input
              type="text"
              inputMode="decimal"
              placeholder="Ej: 2 o -1,5"
              value={ajusteCantidad}
              onChange={(e) => setAjusteCantidad(e.target.value)}
              required
            />
          </label>

          <label className="rrhh__campo rrhh__campo--ancho">
            Motivo (obligatorio)
            <textarea value={ajusteMotivo} onChange={(e) => setAjusteMotivo(e.target.value)} rows={2} required />
          </label>

          <button type="submit" className="rrhh__boton-aprobar" disabled={enviandoAjuste}>
            {enviandoAjuste ? "Guardando…" : "Registrar ajuste"}
          </button>
        </form>
      </section>

      <section className="rrhh__seccion">
        <h2 className="rrhh__titulo">Colaboradores</h2>

        <div className="rrhh__filtros">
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
            className="rrhh__boton-exportar"
            onClick={() => exportarColaboradoresAExcel(colaboradoresFiltrados, filtroArea || "todas-las-areas")}
          >
            Exportar a Excel
          </button>
        </div>

        <div className="rrhh__tabla-wrap">
          <table className="rrhh__tabla">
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
                  <tr className={!c.activo ? "rrhh__fila-inactiva" : ""}>
                    <td>{c.codigo}</td>
                    <td>{c.nombre}</td>
                    <td>{c.cargo ?? "—"}</td>
                    <td>{c.areaNombre}</td>
                    <td>{c.tipoPersonalNombre}</td>
                    <td>{ROL_OPCIONES.find((r) => r.valor === c.rol)?.etiqueta ?? c.rol}</td>
                    <td>{c.encargadoNombre ?? "—"}</td>
                    <td className={c.saldo < 0 ? "rrhh__saldo--negativo" : ""}>{formatDias(c.saldo)}</td>
                    <td>{c.activo ? "Sí" : "No"}</td>
                                        <td>
                      <Link to={`/colaboradores/${c.id}`} className="rrhh__boton-editar">
                        Detalle
                      </Link>{" "}
                      <button
                        type="button"
                        className="rrhh__boton-editar"
                        onClick={() => (editandoId === c.id ? cerrarEdicion() : abrirEdicion(c))}
                      >
                        {editandoId === c.id ? "Cerrar" : "Editar"}
                      </button>
                    </td>
                  </tr>

                  {editandoId === c.id && editForm && (
                    <tr>
                      <td colSpan={10}>
                        <div className="rrhh__edicion">
                          <label className="rrhh__campo">
                            Nombre
                            <input
                              type="text"
                              value={editForm.nombre}
                              onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                            />
                          </label>
                          <label className="rrhh__campo">
                            Código
                            <input
                              type="text"
                              value={editForm.codigo}
                              onChange={(e) => setEditForm({ ...editForm, codigo: e.target.value })}
                            />
                          </label>
                          <label className="rrhh__campo">
                            Cargo
                            <input
                              type="text"
                              value={editForm.cargo}
                              onChange={(e) => setEditForm({ ...editForm, cargo: e.target.value })}
                            />
                          </label>
                          <label className="rrhh__campo">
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
                          <label className="rrhh__campo">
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
                          <label className="rrhh__campo">
                            Rol
                            <select
                              value={editForm.rol}
                              onChange={(e) => setEditForm({ ...editForm, rol: e.target.value as RolColaborador })}
                            >
                              {ROL_OPCIONES.map((r) => (
                                <option key={r.valor} value={r.valor}>
                                  {r.etiqueta}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="rrhh__campo">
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
                          <label className="rrhh__campo rrhh__campo--checkbox">
                            <input
                              type="checkbox"
                              checked={editForm.activo}
                              onChange={(e) => setEditForm({ ...editForm, activo: e.target.checked })}
                            />
                            Activo
                          </label>

                          <button
                            type="button"
                            className="rrhh__boton-aprobar"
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