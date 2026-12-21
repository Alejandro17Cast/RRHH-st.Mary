import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerMiEquipo,
  obtenerSolicitudesPendientesEquipo,
  aprobarSolicitudArea,
  rechazarSolicitudArea,
  obtenerAusenciasAprobadasEquipo,
  calcularRangoAusencia,
  obtenerMiArea,
  obtenerMisDelegaciones,
  crearDelegacion,
  eliminarDelegacion,
  buscarChoques,
  obtenerSolicitudesEspeciales,
  decidirSolicitudEspecial,
  obtenerTodasLasSolicitudesParaDirector,
  marcarRecibidoDirector,
  type MiembroEquipo,
  type SolicitudPendienteEquipo,
  type AusenciaEquipo,
  type InfoArea,
  type Delegacion,
  type SolicitudEspecial,
  type SolicitudParaDirector,
} from "../api";
import { aFechaISO, formatDias, formatFecha } from "../../../utils/format";
import { ModalAviso } from "../../../components/ModalAviso";
import "./EquipoPage.css";

const DURACION_LABEL: Record<string, string> = {
  HORAS: "Horas",
  MEDIO_DIA: "Medio día",
  DIA_COMPLETO: "Día completo",
  VARIOS_DIAS: "Varios días",
};

type Tab = "equipo" | "calendario" | "solicitudes" | "delegaciones" | "especiales" | "todas";

const ESTADO_LABEL: Record<string, string> = {
  PENDIENTE: "Pendiente",
  APROBADA_AREA: "Aprobada por área",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
  DISFRUTADA: "Disfrutada",
  ESPECIAL: "En espera de Dirección",
};

function seSolapan(aInicio: string, aFin: string, bInicio: string, bFin: string) {
  return !(aFin < bInicio || aInicio > bFin);
}

function Avatar({ nombre, fotoUrl }: { nombre: string; fotoUrl: string | null }) {
  const iniciales = nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return fotoUrl ? (
    <img src={fotoUrl} alt={nombre} className="equipo__avatar" />
  ) : (
    <span className="equipo__avatar equipo__avatar--iniciales">{iniciales}</span>
  );
}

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

export function EquipoPage() {
  const { session, colaborador } = useSession();
  const esRRHH = colaborador?.rol === "RRHH";
  const esDirector = colaborador?.esDirector ?? false;

  const [tab, setTab] = useState<Tab>("equipo");

  const [equipo, setEquipo] = useState<MiembroEquipo[]>([]);
  const [pendientes, setPendientes] = useState<SolicitudPendienteEquipo[]>([]);
  const [ausencias, setAusencias] = useState<AusenciaEquipo[]>([]);
  const [infoArea, setInfoArea] = useState<InfoArea | null>(null);
  const [delegaciones, setDelegaciones] = useState<Delegacion[]>([]);
  const [confirmarEliminarDelegacion, setConfirmarEliminarDelegacion] = useState<Delegacion | null>(null);
  const [solicitudesEspeciales, setSolicitudesEspeciales] = useState<SolicitudEspecial[]>([]);
  const [todasLasSolicitudes, setTodasLasSolicitudes] = useState<SolicitudParaDirector[]>([]);
  const [filtroTipoTodas, setFiltroTipoTodas] = useState<"" | "VACACIONES" | "PERMISO">("");
  const [filtroEstadoTodas, setFiltroEstadoTodas] = useState("");
  const [filtroAreaTodas, setFiltroAreaTodas] = useState("");
  const [filtroRecibidoTodas, setFiltroRecibidoTodas] = useState<"" | "SI" | "NO">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [procesando, setProcesando] = useState<string | null>(null);
  const [rechazoAbiertoId, setRechazoAbiertoId] = useState<string | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");

  const [delegadoId, setDelegadoId] = useState("");
  const [delegacionInicio, setDelegacionInicio] = useState("");
  const [delegacionFin, setDelegacionFin] = useState("");
  const [enviandoDelegacion, setEnviandoDelegacion] = useState(false);

  async function cargarTodo() {
    try {
      const [miEquipo, misPendientes, misAusencias, miArea, misDelegaciones, misEspeciales, misTodas] =
        await Promise.all([
          obtenerMiEquipo(session!.user.id),
          obtenerSolicitudesPendientesEquipo(),
          obtenerAusenciasAprobadasEquipo(),
          obtenerMiArea(session!.user.id),
          obtenerMisDelegaciones(session!.user.id),
          esDirector ? obtenerSolicitudesEspeciales() : Promise.resolve([]),
          esDirector ? obtenerTodasLasSolicitudesParaDirector() : Promise.resolve([]),
        ]);
      setEquipo(miEquipo);
      setPendientes(misPendientes);
      setAusencias(misAusencias);
      setInfoArea(miArea);
      setDelegaciones(misDelegaciones);
      setSolicitudesEspeciales(misEspeciales);
      setTodasLasSolicitudes(misTodas);
    } catch (err) {
      console.error("Error real en cargarTodo:", err);
      setError(extraerMensaje(err, "No se pudo cargar la información de tu equipo."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!session?.user.id) return;
    void cargarTodo();
  }, [session?.user.id]);

  useEffect(() => {
    if (esRRHH && tab === "solicitudes") {
      setTab("equipo");
    }
    if (!esDirector && (tab === "especiales" || tab === "todas")) {
      setTab("equipo");
    }
  }, [esRRHH, esDirector, tab]);

  const areasTodas = useMemo(() => {
    const nombres = new Set(todasLasSolicitudes.map((s) => s.areaNombre));
    return Array.from(nombres).sort((a, b) => a.localeCompare(b));
  }, [todasLasSolicitudes]);

  const solicitudesFiltradas = useMemo(() => {
    return todasLasSolicitudes.filter((s) => {
      if (filtroTipoTodas && s.tipo !== filtroTipoTodas) return false;
      if (filtroEstadoTodas && s.estado !== filtroEstadoTodas) return false;
      if (filtroAreaTodas && s.areaNombre !== filtroAreaTodas) return false;
      if (filtroRecibidoTodas === "SI" && !s.directorRecibido) return false;
      if (filtroRecibidoTodas === "NO" && s.directorRecibido) return false;
      return true;
    });
  }, [todasLasSolicitudes, filtroTipoTodas, filtroEstadoTodas, filtroAreaTodas, filtroRecibidoTodas]);

  const hayFiltrosTodas = Boolean(filtroTipoTodas || filtroEstadoTodas || filtroAreaTodas || filtroRecibidoTodas);

  async function handleAprobar(id: string) {
    setProcesando(id);
    try {
      await aprobarSolicitudArea(id);
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo aprobar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleRechazar(id: string) {
    if (!motivoRechazo.trim()) {
      setError("Escribe el motivo del rechazo.");
      return;
    }

    setProcesando(id);
    try {
      await rechazarSolicitudArea(id, motivoRechazo);
      setRechazoAbiertoId(null);
      setMotivoRechazo("");
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo rechazar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleAprobarEspecial(id: string) {
    setProcesando(id);
    try {
      await decidirSolicitudEspecial(id, true);
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo aprobar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleRechazarEspecial(id: string) {
    if (!motivoRechazo.trim()) {
      setError("Escribe el motivo del rechazo.");
      return;
    }

    setProcesando(id);
    try {
      await decidirSolicitudEspecial(id, false, motivoRechazo);
      setRechazoAbiertoId(null);
      setMotivoRechazo("");
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo rechazar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleRecibido(id: string, recibido: boolean) {
    setProcesando(id);
    try {
      await marcarRecibidoDirector(id, recibido);
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, recibido ? "No se pudo marcar como recibido." : "No se pudo desmarcar."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleCrearDelegacion(event: FormEvent) {
    event.preventDefault();

    if (!delegadoId || !delegacionInicio || !delegacionFin || !infoArea) {
      setError("Completa el suplente y el rango de fechas de la delegación.");
      return;
    }

    setEnviandoDelegacion(true);
    try {
      await crearDelegacion({
        encargadoId: session!.user.id,
        areaId: infoArea.id,
        delegadoId,
        fechaInicio: delegacionInicio,
        fechaFin: delegacionFin,
      });
      setDelegadoId("");
      setDelegacionInicio("");
      setDelegacionFin("");
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo crear la delegación."));
    } finally {
      setEnviandoDelegacion(false);
    }
  }

  function handleEliminarDelegacion(delegacion: Delegacion) {
    setConfirmarEliminarDelegacion(delegacion);
  }

  async function confirmarEliminarDelegacionAhora() {
    const delegacion = confirmarEliminarDelegacion;
    if (!delegacion) return;
    setConfirmarEliminarDelegacion(null);
    try {
      await eliminarDelegacion(delegacion.id);
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo eliminar la delegación."));
    }
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  const hoy = new Date();
  const hoyStr = aFechaISO(hoy);

  const inicioSemana = new Date(hoy);
  inicioSemana.setDate(hoy.getDate() - hoy.getDay());
  const finSemana = new Date(inicioSemana);
  finSemana.setDate(inicioSemana.getDate() + 6);

  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const finMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);

  const fueraHoy = ausencias.filter((a) => hoyStr >= a.fechaInicio && hoyStr <= a.fechaFin);
  const fueraSemana = ausencias.filter((a) =>
    seSolapan(
      a.fechaInicio,
      a.fechaFin,
      aFechaISO(inicioSemana),
      aFechaISO(finSemana)
    )
  );
  const fueraMes = ausencias.filter((a) =>
    seSolapan(a.fechaInicio, a.fechaFin, aFechaISO(inicioMes), aFechaISO(finMes))
  );

  return (
    <main className="equipo">
      <header className="equipo__header">
        <h1 className="equipo__titulo">Mi equipo</h1>
      </header>

      {error && <p role="alert" className="equipo__error">{error}</p>}

      <div className="equipo__tabs-wrap">
        <nav className="equipo__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "equipo"}
            className={`equipo__tab ${tab === "equipo" ? "equipo__tab--activa" : ""}`}
            onClick={() => setTab("equipo")}
          >
            Mi equipo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "calendario"}
            className={`equipo__tab ${tab === "calendario" ? "equipo__tab--activa" : ""}`}
            onClick={() => setTab("calendario")}
          >
            Calendario del área
          </button>
          {!esRRHH && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "solicitudes"}
              className={`equipo__tab ${tab === "solicitudes" ? "equipo__tab--activa" : ""}`}
              onClick={() => setTab("solicitudes")}
            >
              Solicitudes pendientes
              {pendientes.length > 0 && <span className="equipo__tab-contador">{pendientes.length}</span>}
            </button>
          )}
          <button
            type="button"
            role="tab"
            aria-selected={tab === "delegaciones"}
            className={`equipo__tab ${tab === "delegaciones" ? "equipo__tab--activa" : ""}`}
            onClick={() => setTab("delegaciones")}
          >
            Delegar aprobación
          </button>
          {esDirector && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "especiales"}
              className={`equipo__tab ${tab === "especiales" ? "equipo__tab--activa" : ""}`}
              onClick={() => setTab("especiales")}
            >
              Solicitudes especiales
              {solicitudesEspeciales.length > 0 && (
                <span className="equipo__tab-contador">{solicitudesEspeciales.length}</span>
              )}
            </button>
          )}
          {esDirector && (
            <button
              type="button"
              role="tab"
              aria-selected={tab === "todas"}
              className={`equipo__tab ${tab === "todas" ? "equipo__tab--activa" : ""}`}
              onClick={() => setTab("todas")}
            >
              Todas las solicitudes
            </button>
          )}
        </nav>
      </div>

      {tab === "equipo" && (
        <section className="equipo__seccion">
          <h2 className="equipo__subtitulo">Colaboradores de tu área</h2>

          {equipo.length === 0 ? (
            <p className="equipo__vacio">No tienes colaboradores asignados a tu área todavía.</p>
          ) : (
            <div className="equipo__tabla-wrap">
              <table className="equipo__tabla">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th>Nombre</th>
                    <th>Tipo de personal</th>
                    <th>Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {equipo.map((m) => (
                    <tr key={m.id}>
                      <td data-label="Código">{m.codigo}</td>
                      <td data-label="Nombre">
                        <span className="equipo__celda-nombre">
                          <Avatar nombre={m.nombre} fotoUrl={m.fotoUrl} />
                          {m.nombre}
                        </span>
                      </td>
                      <td data-label="Tipo de personal">{m.tipoPersonalNombre}</td>
                      <td data-label="Saldo" className={m.saldo < 0 ? "equipo__saldo--negativo" : ""}>
                        {formatDias(m.saldo)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "calendario" && (
        <section className="equipo__seccion">
          <h2 className="equipo__subtitulo">Calendario del área</h2>
          <div className="equipo__calendario-grid">
            <div className="equipo__calendario-bloque">
              <h3>Hoy</h3>
              {fueraHoy.length === 0 ? (
                <p className="equipo__vacio">Nadie fuera hoy.</p>
              ) : (
                <ul>
                  {fueraHoy.map((a, i) => (
                    <li key={i}>{a.colaboradorNombre}</li>
                  ))}
                </ul>
              )}
            </div>

            <div className="equipo__calendario-bloque">
              <h3>Esta semana</h3>
              {fueraSemana.length === 0 ? (
                <p className="equipo__vacio">Nadie fuera esta semana.</p>
              ) : (
                <ul>
                  {fueraSemana.map((a, i) => (
                    <li key={i}>
                      {a.colaboradorNombre} ({formatFecha(a.fechaInicio)} -{" "}
                      {formatFecha(a.fechaFin)})
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="equipo__calendario-bloque">
              <h3>Este mes</h3>
              {fueraMes.length === 0 ? (
                <p className="equipo__vacio">Nadie fuera este mes.</p>
              ) : (
                <ul>
                  {fueraMes.map((a, i) => (
                    <li key={i}>
                      {a.colaboradorNombre} ({formatFecha(a.fechaInicio)} -{" "}
                      {formatFecha(a.fechaFin)})
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </section>
      )}

      {!esRRHH && tab === "solicitudes" && (
        <section className="equipo__seccion">
          <h2 className="equipo__subtitulo">Solicitudes pendientes de tu equipo</h2>

          {pendientes.length === 0 ? (
            <p className="equipo__vacio">No hay solicitudes pendientes de revisión.</p>
          ) : (
            <div className="equipo__lista">
              {pendientes.map((s) => {
                const rango = calcularRangoAusencia(
                  s.tipo,
                  s.fechaInicio,
                  s.fechaFin,
                  s.fechaPermiso,
                  s.duracion,
                  s.fechaRegreso
                );

                const choques = buscarChoques(rango.inicio, rango.fin, ausencias).filter(
                  (a) => a.colaboradorNombre !== s.colaboradorNombre
                );

                const disponiblesSiSeAprueba = infoArea ? infoArea.totalColaboradores - (choques.length + 1) : null;

                const bajaDelMinimo =
                  disponiblesSiSeAprueba !== null &&
                  infoArea !== null &&
                  infoArea.minimoPersonal !== null &&
                  disponiblesSiSeAprueba < infoArea.minimoPersonal;

                return (
                  <div key={s.id} className="equipo__solicitud">
                    <div className="equipo__solicitud-info">
                      <p className="equipo__solicitud-nombre">{s.colaboradorNombre}</p>
                      <p className="equipo__solicitud-detalle">
                        {s.tipo === "VACACIONES"
                          ? `Vacaciones: ${formatFecha(s.fechaInicio!)} al ${formatFecha(s.fechaFin!)} (${formatDias(s.diasSolicitados ?? 0)} días)`
                          : `Permiso: ${formatFecha(s.fechaPermiso!)} · ${
                              DURACION_LABEL[s.duracion ?? ""] ?? s.duracion
                            }`}
                      </p>
                      {s.observaciones && <p className="equipo__solicitud-obs">{s.observaciones}</p>}
                      {s.directorRecibido && (
                        <span className="equipo__badge equipo__badge--especial">Visto por Dirección</span>
                      )}

                      {choques.length > 0 && (
                        <p className="equipo__choque">
                          ⚠ También fuera en esas fechas: {choques.map((c) => c.colaboradorNombre).join(", ")}
                        </p>
                      )}

                      {bajaDelMinimo && (
                        <p className="equipo__minimo-alerta">
                          ⚠ Si apruebas esto, el área quedaría con {disponiblesSiSeAprueba} persona(s)
                          disponible(s), por debajo del mínimo de {infoArea!.minimoPersonal}.
                        </p>
                      )}
                    </div>

                    <div className="equipo__solicitud-acciones">
                      <button
                        type="button"
                        className="equipo__boton-aprobar"
                        disabled={procesando === s.id}
                        onClick={() => handleAprobar(s.id)}
                      >
                        Aprobar
                      </button>
                      <button
                        type="button"
                        className="equipo__boton-rechazar"
                        disabled={procesando === s.id}
                        onClick={() => setRechazoAbiertoId(rechazoAbiertoId === s.id ? null : s.id)}
                      >
                        Rechazar
                      </button>
                    </div>

                    {rechazoAbiertoId === s.id && (
                      <div className="equipo__rechazo">
                        <textarea
                          placeholder="Motivo del rechazo (obligatorio)"
                          value={motivoRechazo}
                          onChange={(e) => setMotivoRechazo(e.target.value)}
                          rows={2}
                        />
                        <button
                          type="button"
                          className="equipo__boton-confirmar-rechazo"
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
      )}

      {tab === "delegaciones" && (
        <section className="equipo__seccion">
          <h2 className="equipo__subtitulo">Delegar aprobación</h2>

          <form className="equipo__delegacion-form" onSubmit={handleCrearDelegacion}>
            <label className="equipo__campo">
              Suplente
              <select value={delegadoId} onChange={(e) => setDelegadoId(e.target.value)} required>
                <option value="">Selecciona a alguien de tu equipo</option>
                {equipo.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="equipo__campo">
              Desde
              <input
                type="date"
                required
                value={delegacionInicio}
                onChange={(e) => setDelegacionInicio(e.target.value)}
              />
            </label>

            <label className="equipo__campo">
              Hasta
              <input type="date" required value={delegacionFin} onChange={(e) => setDelegacionFin(e.target.value)} />
            </label>

            <button type="submit" className="equipo__boton-aprobar" disabled={enviandoDelegacion}>
              {enviandoDelegacion ? "Guardando…" : "Delegar"}
            </button>
          </form>

          {delegaciones.length === 0 ? (
            <p className="equipo__vacio">No has delegado tu aprobación a nadie.</p>
          ) : (
            <ul className="equipo__delegaciones-lista">
              {delegaciones.map((d) => (
                <li key={d.id}>
                  {d.delegadoNombre}: {formatFecha(d.fechaInicio)} -{" "}
                  {formatFecha(d.fechaFin)}
                  <button type="button" onClick={() => handleEliminarDelegacion(d)}>
                    Eliminar
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {esDirector && tab === "especiales" && (
        <section className="equipo__seccion">
          <h2 className="equipo__subtitulo">Solicitudes especiales</h2>
          <p className="equipo__subtexto">
            RRHH te derivó estas solicitudes de cualquier área del colegio. Tu decisión es definitiva.
          </p>

          {solicitudesEspeciales.length === 0 ? (
            <p className="equipo__vacio">No hay solicitudes especiales pendientes.</p>
          ) : (
            <div className="equipo__lista">
              {solicitudesEspeciales.map((s) => (
                <div key={s.id} className="equipo__solicitud">
                  <div className="equipo__solicitud-info">
                    <div className="equipo__solicitud-cabecera">
                      <p className="equipo__solicitud-nombre">
                        {s.colaboradorNombre} <span className="equipo__area-pill">{s.areaNombre}</span>
                      </p>
                      <span className={`equipo__badge equipo__badge--tipo-${s.tipo.toLowerCase()}`}>
                        {s.tipo === "VACACIONES" ? "Vacaciones" : "Permiso"}
                      </span>
                    </div>
                    <p className="equipo__solicitud-detalle">
                      {s.tipo === "VACACIONES"
                        ? `${formatFecha(s.fechaInicio!)} al ${formatFecha(s.fechaFin!)} · ${formatDias(s.diasSolicitados ?? 0)} días`
                        : `${formatFecha(s.fechaPermiso!)} · ${DURACION_LABEL[s.duracion ?? ""] ?? s.duracion}`}
                    </p>
                    {s.observaciones && <p className="equipo__solicitud-obs">{s.observaciones}</p>}
                    <p className="equipo__solicitud-meta">Solicitada el {formatFecha(s.creadoEn)}</p>
                  </div>

                  <div className="equipo__solicitud-acciones">
                    <button
                      type="button"
                      className="equipo__boton-aprobar"
                      disabled={procesando === s.id}
                      onClick={() => handleAprobarEspecial(s.id)}
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      className="equipo__boton-rechazar"
                      disabled={procesando === s.id}
                      onClick={() => setRechazoAbiertoId(rechazoAbiertoId === s.id ? null : s.id)}
                    >
                      Rechazar
                    </button>
                  </div>

                  {rechazoAbiertoId === s.id && (
                    <div className="equipo__rechazo">
                      <textarea
                        placeholder="Motivo del rechazo (obligatorio)"
                        value={motivoRechazo}
                        onChange={(e) => setMotivoRechazo(e.target.value)}
                        rows={2}
                      />
                      <button
                        type="button"
                        className="equipo__boton-confirmar-rechazo"
                        disabled={procesando === s.id}
                        onClick={() => handleRechazarEspecial(s.id)}
                      >
                        Confirmar rechazo
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {esDirector && tab === "todas" && (
        <section className="equipo__seccion">
          <h2 className="equipo__subtitulo">Todas las solicitudes</h2>
          <p className="equipo__subtexto">
            Vacaciones y permisos de todo el colegio, para que tengas una vista general. Aquí no decides nada —
            solo puedes marcar que ya te enteraste. Lo que sí decides está en "Solicitudes especiales".
          </p>

          {todasLasSolicitudes.length === 0 ? (
            <p className="equipo__vacio">No hay solicitudes registradas todavía.</p>
          ) : (
            <>
              <div className="equipo__filtros">
                <label className="equipo__campo">
                  Tipo
                  <select
                    value={filtroTipoTodas}
                    onChange={(e) => setFiltroTipoTodas(e.target.value as typeof filtroTipoTodas)}
                  >
                    <option value="">Todos</option>
                    <option value="VACACIONES">Vacaciones</option>
                    <option value="PERMISO">Permiso</option>
                  </select>
                </label>

                <label className="equipo__campo">
                  Estado
                  <select value={filtroEstadoTodas} onChange={(e) => setFiltroEstadoTodas(e.target.value)}>
                    <option value="">Todos</option>
                    {Object.entries(ESTADO_LABEL).map(([valor, etiqueta]) => (
                      <option key={valor} value={valor}>
                        {etiqueta}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="equipo__campo">
                  Área
                  <select value={filtroAreaTodas} onChange={(e) => setFiltroAreaTodas(e.target.value)}>
                    <option value="">Todas</option>
                    {areasTodas.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="equipo__campo">
                  Dirección
                  <select
                    value={filtroRecibidoTodas}
                    onChange={(e) => setFiltroRecibidoTodas(e.target.value as typeof filtroRecibidoTodas)}
                  >
                    <option value="">Todas</option>
                    <option value="NO">Sin revisar</option>
                    <option value="SI">Recibidas</option>
                  </select>
                </label>

                {hayFiltrosTodas && (
                  <button
                    type="button"
                    className="equipo__boton-enlace equipo__boton-limpiar-filtros"
                    onClick={() => {
                      setFiltroTipoTodas("");
                      setFiltroEstadoTodas("");
                      setFiltroAreaTodas("");
                      setFiltroRecibidoTodas("");
                    }}
                  >
                    Limpiar filtros
                  </button>
                )}
              </div>

              <p className="equipo__resultados-contador">
                {solicitudesFiltradas.length === todasLasSolicitudes.length
                  ? `${todasLasSolicitudes.length} solicitudes`
                  : `${solicitudesFiltradas.length} de ${todasLasSolicitudes.length} solicitudes`}
              </p>

              {solicitudesFiltradas.length === 0 ? (
                <p className="equipo__vacio">Ninguna solicitud coincide con los filtros.</p>
              ) : (
                <div className="equipo__tabla-wrap">
                  <table className="equipo__tabla">
                    <thead>
                      <tr>
                        <th>Colaborador</th>
                        <th>Tipo</th>
                        <th>Detalle</th>
                        <th>Estado</th>
                        <th>Solicitada</th>
                        <th>Dirección</th>
                      </tr>
                    </thead>
                    <tbody>
                      {solicitudesFiltradas.map((s) => (
                        <tr key={s.id} className={s.directorRecibido ? "equipo__fila-recibida" : ""}>
                          <td data-label="Colaborador">
                            {s.colaboradorNombre} <span className="equipo__area-pill">{s.areaNombre}</span>
                          </td>
                          <td data-label="Tipo">
                            <span className={`equipo__badge equipo__badge--tipo-${s.tipo.toLowerCase()}`}>
                              {s.tipo === "VACACIONES" ? "Vacaciones" : "Permiso"}
                            </span>
                          </td>
                          <td data-label="Detalle">
                            {s.tipo === "VACACIONES"
                              ? `${formatFecha(s.fechaInicio!)} al ${formatFecha(s.fechaFin!)} · ${formatDias(s.diasSolicitados ?? 0)} días`
                              : `${formatFecha(s.fechaPermiso!)} · ${DURACION_LABEL[s.duracion ?? ""] ?? s.duracion}`}
                          </td>
                          <td data-label="Estado">
                            <span className={`equipo__badge equipo__badge--${s.estado.toLowerCase()}`}>
                              {ESTADO_LABEL[s.estado] ?? s.estado}
                            </span>
                          </td>
                          <td data-label="Solicitada">{formatFecha(s.creadoEn)}</td>
                          <td data-label="Dirección">
                            <div className="equipo__recibido-celda">
                              {s.directorRecibido ? (
                                <>
                                  <span
                                    className="equipo__badge equipo__badge--completa"
                                    title={s.directorRecibidoEn ? `El ${formatFecha(s.directorRecibidoEn)}` : undefined}
                                  >
                                    Recibido
                                  </span>
                                  <button
                                    type="button"
                                    className="equipo__boton-enlace"
                                    disabled={procesando === s.id}
                                    onClick={() => handleRecibido(s.id, false)}
                                  >
                                    Deshacer
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="equipo__boton-enlace"
                                  disabled={procesando === s.id}
                                  onClick={() => handleRecibido(s.id, true)}
                                >
                                  Marcar recibido
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {confirmarEliminarDelegacion && (
        <ModalAviso
          variante="confirmacion"
          titulo="Eliminar delegación"
          mensaje={`¿Dejar de delegar la aprobación en ${confirmarEliminarDelegacion.delegadoNombre}?`}
          textoAceptar="Eliminar"
          peligroso
          onAceptar={() => void confirmarEliminarDelegacionAhora()}
          onCancelar={() => setConfirmarEliminarDelegacion(null)}
        />
      )}
    </main>
  );
}