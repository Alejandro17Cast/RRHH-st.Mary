import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerMiPerfilSolicitud,
  obtenerMisSolicitudes,
  crearSolicitudVacaciones,
  crearSolicitudPermiso,
  cancelarSolicitud,
  calcularDiasHabiles,
  type PerfilSolicitud,
  type Solicitud,
  type DuracionPermiso,
  type MotivoPermiso,
} from "../api";
import { formatDias, formatFecha } from "../../../utils/format";
import { imprimirSolicitud } from "../../../utils/imprimirSolicitud";
import "./FormularioSolicitudPage.css";

const DURACION_LABEL: Record<DuracionPermiso, string> = {
  HORAS: "Horas",
  MEDIO_DIA: "Medio día",
  DIA_COMPLETO: "Día completo",
  VARIOS_DIAS: "Varios días",
};

const MOTIVO_LABEL: Record<MotivoPermiso, string> = {
  CITA_MEDICA: "Cita médica",
  CITA_MEDICA_HIJOS: "Cita médica de hijos(as)",
  TRAMITE_PERSONAL: "Trámite personal",
  EMERGENCIA_FAMILIAR: "Emergencia familiar",
  DUELO: "Duelo",
  ESTUDIOS_O_EXAMEN: "Estudios o examen",
  CITACION_JUDICIAL_O_INSS: "Citación judicial o INSS",
  OTRO: "Otro",
};

const ESTADO_LABEL: Record<Solicitud["estado"], string> = {
  PENDIENTE: "Pendiente",
  APROBADA_AREA: "Aprobada por área",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
  DISFRUTADA: "Disfrutada",
  ESPECIAL: "En revisión por Dirección",
};

const ESTADOS_CANCELABLES: Solicitud["estado"][] = ["PENDIENTE", "APROBADA_AREA", "APROBADA"];

type Tipo = "VACACIONES" | "PERMISO";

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

export function FormularioSolicitudPage() {
  const { session } = useSession();
  const [perfil, setPerfil] = useState<PerfilSolicitud | null>(null);
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [cancelandoId, setCancelandoId] = useState<string | null>(null);
  const [errorPdfId, setErrorPdfId] = useState<string | null>(null);

  const [tipo, setTipo] = useState<Tipo>("VACACIONES");
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [fechaRegresoVacaciones, setFechaRegresoVacaciones] = useState("");
  const [diasVacacionesPreview, setDiasVacacionesPreview] = useState<number | null>(null);
  const [calculandoDiasVacaciones, setCalculandoDiasVacaciones] = useState(false);

  const [fechaPermiso, setFechaPermiso] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const [duracion, setDuracion] = useState<DuracionPermiso>("HORAS");
  const [fechaRegresoPermiso, setFechaRegresoPermiso] = useState("");
  const [motivoPermiso, setMotivoPermiso] = useState<MotivoPermiso>("CITA_MEDICA");
  const [motivoOtro, setMotivoOtro] = useState("");

  const [observaciones, setObservaciones] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState("");
  const [confirmacion, setConfirmacion] = useState(false);

  async function cargar(colaboradorId: string) {
    try {
      const [miPerfil, misSolicitudes] = await Promise.all([
        obtenerMiPerfilSolicitud(colaboradorId),
        obtenerMisSolicitudes(colaboradorId),
      ]);
      setPerfil(miPerfil);
      setSolicitudes(misSolicitudes);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar la información del formulario."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const colaboradorId = session?.user.id;
    if (!colaboradorId) return;

    let cancelled = false;

    async function cargarInicial(id: string) {
      await cargar(id);
      if (cancelled) return;
    }

    void cargarInicial(colaboradorId);

    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

  useEffect(() => {
    const colaboradorId = session?.user.id;
    if (tipo !== "VACACIONES" || !colaboradorId || !fechaInicio || !fechaFin || fechaFin < fechaInicio) {
      setDiasVacacionesPreview(null);
      return;
    }

    let cancelled = false;
    setCalculandoDiasVacaciones(true);
    calcularDiasHabiles(colaboradorId, fechaInicio, fechaFin)
      .then((dias) => {
        if (!cancelled) setDiasVacacionesPreview(dias);
      })
      .catch(() => {
        if (!cancelled) setDiasVacacionesPreview(null);
      })
      .finally(() => {
        if (!cancelled) setCalculandoDiasVacaciones(false);
      });

    return () => {
      cancelled = true;
    };
  }, [tipo, fechaInicio, fechaFin, session?.user.id]);

  const diasPermisoPreview = (() => {
    if (duracion === "DIA_COMPLETO") return 1;
    if (duracion === "MEDIO_DIA") return 0.5;
    if (duracion === "VARIOS_DIAS") {
      if (!fechaPermiso || !fechaRegresoPermiso || fechaRegresoPermiso < fechaPermiso) return null;
      const ms = new Date(fechaRegresoPermiso).getTime() - new Date(fechaPermiso).getTime();
      return Math.round(ms / (1000 * 60 * 60 * 24));
    }
    return null;
  })();

  const horasPermisoPreview = (() => {
    if (duracion !== "HORAS" || !horaInicio || !horaFin || horaFin <= horaInicio) return null;
    const [hIni, mIni] = horaInicio.split(":").map(Number);
    const [hFin, mFin] = horaFin.split(":").map(Number);
    return (hFin * 60 + mFin - (hIni * 60 + mIni)) / 60;
  })();

  function limpiarFormulario() {
    setFechaInicio("");
    setFechaFin("");
    setFechaRegresoVacaciones("");
    setFechaPermiso("");
    setHoraInicio("");
    setHoraFin("");
    setDuracion("HORAS");
    setFechaRegresoPermiso("");
    setMotivoPermiso("CITA_MEDICA");
    setMotivoOtro("");
    setObservaciones("");
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const colaboradorId = session?.user.id;
    if (!colaboradorId) return;

    setErrorForm("");

    const observacionesLimpias = observaciones.trim();

    if (tipo === "VACACIONES") {
      if (!fechaInicio || !fechaFin) {
        setErrorForm("Completa el período de vacaciones.");
        return;
      }
      if (fechaFin < fechaInicio) {
        setErrorForm("La fecha de fin no puede ser anterior a la fecha de inicio.");
        return;
      }
      if (fechaRegresoVacaciones && fechaRegresoVacaciones < fechaFin) {
        setErrorForm("La fecha de regreso no puede ser anterior al fin de las vacaciones.");
        return;
      }
    } else {
      if (!fechaPermiso || !duracion || !motivoPermiso) {
        setErrorForm("Completa la fecha, la duración y el motivo del permiso.");
        return;
      }
      const motivoOtroLimpio = motivoOtro.trim();
      if (motivoPermiso === "OTRO" && !motivoOtroLimpio) {
        setErrorForm("Especifica el motivo en 'Otro'.");
        return;
      }
      if (duracion === "VARIOS_DIAS" && !fechaRegresoPermiso) {
        setErrorForm("Indica la fecha de regreso para un permiso de varios días.");
        return;
      }
      if (horaInicio && horaFin && horaFin <= horaInicio) {
        setErrorForm("La hora de fin debe ser posterior a la hora de inicio.");
        return;
      }
    }

    setEnviando(true);

    try {
      if (tipo === "VACACIONES") {
        await crearSolicitudVacaciones({
          colaboradorId,
          fechaInicio,
          fechaFin,
          fechaRegreso: fechaRegresoVacaciones,
          observaciones: observacionesLimpias,
        });
      } else {
        await crearSolicitudPermiso({
          colaboradorId,
          fechaPermiso,
          horaInicio,
          horaFin,
          duracion,
          fechaRegreso: fechaRegresoPermiso,
          motivoPermiso,
          motivoOtro: motivoOtro.trim(),
          observaciones: observacionesLimpias,
        });
      }

      await cargar(colaboradorId);
      limpiarFormulario();
      setConfirmacion(true);
    } catch (err) {
      setErrorForm(extraerMensaje(err, "No se pudo enviar la solicitud. Intenta de nuevo."));
    } finally {
      setEnviando(false);
    }
  }

  async function handleCancelar(id: string) {
    const colaboradorId = session?.user.id;
    if (!colaboradorId) return;

    setCancelandoId(id);
    try {
      await cancelarSolicitud(id);
      await cargar(colaboradorId);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cancelar la solicitud."));
    } finally {
      setCancelandoId(null);
    }
  }

  function handleDescargarPdf(solicitud: Solicitud) {
    setErrorPdfId(null);
    imprimirSolicitud(solicitud, perfil, (mensaje) => {
      setErrorPdfId(solicitud.id);
      setError(mensaje);
    });
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  return (
    <main className="formulario">
      <header className="formulario__encabezado">
        <h1 className="formulario__titulo">Solicitud y Autorización de Personal</h1>
        <p className="formulario__fecha">
          Fecha de solicitud: {new Date().toLocaleDateString("es-NI")}
        </p>
      </header>

      {confirmacion && (
        <div className="formulario__confirmacion" role="status">
          Solicitud enviada. Preséntate en Recursos Humanos dentro de las próximas{" "}
          <strong>24 horas</strong> para firmar el documento.
          <button type="button" onClick={() => setConfirmacion(false)} aria-label="Cerrar">
            ×
          </button>
        </div>
      )}

      <form className="formulario__form" onSubmit={handleSubmit}>
        <section className="formulario__seccion">
          <h2 className="formulario__seccion-titulo">Datos del colaborador</h2>
          <div className="formulario__perfil">
            <div>
              <span className="formulario__perfil-etiqueta">Nombre</span>
              <span>{perfil?.nombre ?? "—"}</span>
            </div>
            <div>
              <span className="formulario__perfil-etiqueta">Cargo / área</span>
              <span>
                {perfil?.cargo ?? "—"} / {perfil?.area_nombre ?? "—"}
              </span>
            </div>
            <div>
              <span className="formulario__perfil-etiqueta">Responsable inmediato</span>
              <span>{perfil?.jefe_nombre ?? "No asignado todavía"}</span>
            </div>
          </div>
        </section>

        <section className="formulario__seccion">
          <h2 className="formulario__seccion-titulo">Tipo de solicitud</h2>
          <div className="formulario__tipo">
            <label>
              <input
                type="radio"
                name="tipo"
                checked={tipo === "VACACIONES"}
                onChange={() => setTipo("VACACIONES")}
              />
              Vacaciones
            </label>
            <label>
              <input
                type="radio"
                name="tipo"
                checked={tipo === "PERMISO"}
                onChange={() => setTipo("PERMISO")}
              />
              Permiso
            </label>
          </div>
          <p className="formulario__nota">
            La deducción de salario no está disponible todavía en este sistema.
          </p>
        </section>

        {tipo === "VACACIONES" ? (
          <section className="formulario__seccion formulario__seccion--vacaciones">
            <h2 className="formulario__seccion-titulo">Solicitud de vacaciones</h2>
            <div className="formulario__fila">
              <label className="formulario__campo">
                Del
                <input type="date" required value={fechaInicio} onChange={(e) => setFechaInicio(e.target.value)} />
              </label>
              <label className="formulario__campo">
                Al
                <input type="date" required value={fechaFin} onChange={(e) => setFechaFin(e.target.value)} />
              </label>
              <label className="formulario__campo">
                Regresa el (opcional)
                <input
                  type="date"
                  value={fechaRegresoVacaciones}
                  onChange={(e) => setFechaRegresoVacaciones(e.target.value)}
                />
              </label>
            </div>
            <p className="formulario__nota">
              {calculandoDiasVacaciones
                ? "Calculando días hábiles…"
                : diasVacacionesPreview !== null
                  ? `Serían ${formatDias(diasVacacionesPreview)} días hábiles (excluyendo fines de semana y feriados).`
                  : "El total de días se calcula automáticamente (excluyendo fines de semana y feriados)."}
            </p>
          </section>
        ) : (
          <section className="formulario__seccion formulario__seccion--permiso">
            <h2 className="formulario__seccion-titulo">Solicitud de permiso</h2>
            <div className="formulario__fila">
              <label className="formulario__campo">
                Fecha
                <input type="date" required value={fechaPermiso} onChange={(e) => setFechaPermiso(e.target.value)} />
              </label>
              <label className="formulario__campo">
                Horario de
                <input type="time" value={horaInicio} onChange={(e) => setHoraInicio(e.target.value)} />
              </label>
              <label className="formulario__campo">
                a
                <input type="time" value={horaFin} onChange={(e) => setHoraFin(e.target.value)} />
              </label>
            </div>

            <div className="formulario__campo">
              <span>Duración</span>
              <div className="formulario__opciones">
                {(Object.keys(DURACION_LABEL) as DuracionPermiso[]).map((opcion) => (
                  <label key={opcion}>
                    <input
                      type="radio"
                      name="duracion"
                      checked={duracion === opcion}
                      onChange={() => setDuracion(opcion)}
                    />
                    {DURACION_LABEL[opcion]}
                  </label>
                ))}
              </div>
              {diasPermisoPreview !== null && (
                <p className="formulario__nota">
                  Equivale a {formatDias(diasPermisoPreview)} día(s).
                </p>
              )}
              {horasPermisoPreview !== null && (
                <p className="formulario__nota">
                  Duración: {formatDias(horasPermisoPreview)} hora(s). Un permiso por horas no descuenta días de
                  vacaciones.
                </p>
              )}
            </div>

            <label className="formulario__campo">
              Regresa el
              <input
                type="date"
                value={fechaRegresoPermiso}
                onChange={(e) => setFechaRegresoPermiso(e.target.value)}
              />
            </label>

            <div className="formulario__campo">
              <span>Motivo</span>
              <div className="formulario__opciones">
                {(Object.keys(MOTIVO_LABEL) as MotivoPermiso[]).map((opcion) => (
                  <label key={opcion}>
                    <input
                      type="radio"
                      name="motivo"
                      checked={motivoPermiso === opcion}
                      onChange={() => setMotivoPermiso(opcion)}
                    />
                    {MOTIVO_LABEL[opcion]}
                  </label>
                ))}
              </div>
              {motivoPermiso === "OTRO" && (
                <input
                  type="text"
                  placeholder="Especifica el motivo"
                  value={motivoOtro}
                  onChange={(e) => setMotivoOtro(e.target.value)}
                />
              )}
            </div>
          </section>
        )}

        <label className="formulario__campo">
          Observaciones
          <textarea value={observaciones} onChange={(e) => setObservaciones(e.target.value)} rows={2} />
        </label>

        {errorForm && <p role="alert" className="formulario__error">{errorForm}</p>}

        <button type="submit" className="formulario__enviar" disabled={enviando}>
          {enviando ? "Enviando…" : "Enviar solicitud"}
        </button>
      </form>

      <section className="formulario__seccion">
        <h2 className="formulario__seccion-titulo">Mis solicitudes</h2>

        {solicitudes.length === 0 ? (
          <p className="formulario__vacio">Todavía no has enviado ninguna solicitud.</p>
        ) : (
          <div className="formulario__tabla-wrap">
            <table className="formulario__tabla">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Fecha(s)</th>
                  <th>Detalle</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((s) => (
                  <tr key={s.id}>
                    <td data-label="Tipo">
                      {s.tipo === "VACACIONES" ? "Vacaciones" : s.tipo === "SUBSIDIO" ? "Subsidio" : "Permiso"}
                    </td>
                    <td data-label="Fecha(s)">
                      {s.tipo === "VACACIONES" || s.tipo === "SUBSIDIO"
                        ? `${formatFecha(s.fecha_inicio!)} - ${formatFecha(s.fecha_fin!)}`
                        : formatFecha(s.fecha_permiso!)}
                    </td>
                    <td data-label="Detalle">
                      {s.tipo === "VACACIONES"
                        ? `${formatDias(s.dias_solicitados ?? 0)} días`
                        : s.tipo === "SUBSIDIO"
                          ? s.constancia_recibida
                            ? "Constancia recibida"
                            : "Constancia pendiente"
                          : `${DURACION_LABEL[s.duracion!]} · ${
                              s.motivo_permiso === "OTRO" ? s.motivo_otro : MOTIVO_LABEL[s.motivo_permiso!]
                            }`}
                    </td>
                    <td data-label="Estado">
                      <span className={`formulario__badge formulario__badge--${s.estado.toLowerCase()}`}>
                        {ESTADO_LABEL[s.estado]}
                      </span>
                      {s.director_recibido && (
                        <span className="formulario__badge formulario__badge--especial formulario__badge--secundario">
                          Visto por Dirección
                        </span>
                      )}
                    </td>
                    <td data-label="Acciones" className="formulario__acciones">
                      {/* Un subsidio lo corrige o cancela RRHH, no el propio colaborador. */}
                      {s.tipo !== "SUBSIDIO" && ESTADOS_CANCELABLES.includes(s.estado) && (
                        <button
                          type="button"
                          className="formulario__boton-cancelar"
                          disabled={cancelandoId === s.id}
                          onClick={() => handleCancelar(s.id)}
                        >
                          {cancelandoId === s.id ? "Cancelando…" : "Cancelar"}
                        </button>
                      )}
                      <button
                        type="button"
                        className="formulario__boton-pdf"
                        onClick={() => handleDescargarPdf(s)}
                      >
                        {errorPdfId === s.id ? "Reintentar" : "Descargar PDF"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}