import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerMiPerfilSolicitud,
  obtenerMisSolicitudes,
  crearSolicitudVacaciones,
  crearSolicitudPermiso,
  crearSolicitudSubsidio,
  subirConstancia,
  esMotivoCitaMedica,
  cancelarSolicitud,
  type PerfilSolicitud,
  type Solicitud,
  type DuracionPermiso,
  type MotivoPermiso,
} from "../api";
import { notificarNuevaSolicitud } from "../../../lib/notificaciones";
import { formatDias, formatFecha } from "../../../utils/format";
import { imprimirSolicitud } from "../../../utils/imprimirSolicitud";
import { ModalAviso } from "../../../components/ModalAviso";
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

type Tipo = "VACACIONES" | "PERMISO" | "SUBSIDIO";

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

  const [fechaPermiso, setFechaPermiso] = useState("");
  const [horaInicio, setHoraInicio] = useState("");
  const [horaFin, setHoraFin] = useState("");
  const [duracion, setDuracion] = useState<DuracionPermiso>("HORAS");
  const [fechaRegresoPermiso, setFechaRegresoPermiso] = useState("");
  const [motivoPermiso, setMotivoPermiso] = useState<MotivoPermiso>("CITA_MEDICA");
  const [motivoOtro, setMotivoOtro] = useState("");
  const [constanciaPermisoArchivo, setConstanciaPermisoArchivo] = useState<File | null>(null);

  const [fechaInicioSubsidio, setFechaInicioSubsidio] = useState("");
  const [fechaFinSubsidio, setFechaFinSubsidio] = useState("");
  const [constanciaArchivo, setConstanciaArchivo] = useState<File | null>(null);

  const [observaciones, setObservaciones] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errorForm, setErrorForm] = useState("");
  const [avisoModal, setAvisoModal] = useState<string | null>(null);
  const [confirmacion, setConfirmacion] = useState(false);

  const [subiendoConstanciaId, setSubiendoConstanciaId] = useState<string | null>(null);
  const [errorConstanciaId, setErrorConstanciaId] = useState<string | null>(null);

  const inputConstanciaRef = useRef<HTMLInputElement>(null);
  const inputConstanciaPermisoRef = useRef<HTMLInputElement>(null);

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
    setConstanciaPermisoArchivo(null);
    setFechaInicioSubsidio("");
    setFechaFinSubsidio("");
    setConstanciaArchivo(null);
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
    } else if (tipo === "PERMISO") {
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
    } else {
      if (!fechaInicioSubsidio || !fechaFinSubsidio) {
        setErrorForm("Completa el período del subsidio.");
        return;
      }
      if (fechaFinSubsidio < fechaInicioSubsidio) {
        setErrorForm("La fecha de fin no puede ser anterior a la fecha de inicio.");
        return;
      }
      if (!constanciaArchivo) {
        setErrorForm("Adjunta una foto o escaneo de la constancia del INSS.");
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
      } else if (tipo === "PERMISO") {
        const solicitudId = await crearSolicitudPermiso({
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

        if (esMotivoCitaMedica(motivoPermiso) && constanciaPermisoArchivo) {
          try {
            await subirConstancia(solicitudId, constanciaPermisoArchivo);
          } catch (errConstancia) {
            await cargar(colaboradorId);
            limpiarFormulario();
            setErrorForm(
              `La solicitud se guardó, pero la constancia no se pudo subir (${extraerMensaje(
                errConstancia,
                "intenta de nuevo"
              )}). Puedes volver a intentarlo desde "Mis solicitudes".`
            );
            return;
          }
        }
      } else {
        const solicitudId = await crearSolicitudSubsidio({
          colaboradorId,
          fechaInicio: fechaInicioSubsidio,
          fechaFin: fechaFinSubsidio,
          observaciones: observacionesLimpias,
        });

        try {
          await subirConstancia(solicitudId, constanciaArchivo!);
          void notificarNuevaSolicitud(solicitudId);
        } catch (errConstancia) {
          await cargar(colaboradorId);
          limpiarFormulario();
          setErrorForm(
            `La solicitud se guardó, pero la constancia no se pudo subir (${extraerMensaje(
              errConstancia,
              "intenta de nuevo"
            )}). Puedes volver a intentarlo desde "Mis solicitudes".`
          );
          return;
        }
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

  async function handleSubirConstancia(solicitudId: string, archivo: File, tipo: Tipo) {
    setErrorConstanciaId(null);
    setSubiendoConstanciaId(solicitudId);
    try {
      await subirConstancia(solicitudId, archivo);
      // Para subsidio, el correo de "nueva solicitud" se difirió hasta que la
      // constancia quedara adjunta (ver handleSubmit); para permiso ya se
      // notificó al crearlo, así que aquí solo se re-notificaría de más.
      if (tipo === "SUBSIDIO") void notificarNuevaSolicitud(solicitudId);
      const colaboradorId = session?.user.id;
      if (colaboradorId) await cargar(colaboradorId);
    } catch (err) {
      setErrorConstanciaId(solicitudId);
      setErrorForm(extraerMensaje(err, "No se pudo subir la constancia. Intenta de nuevo."));
    } finally {
      setSubiendoConstanciaId(null);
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
      const mensaje = extraerMensaje(err, "No se pudo cancelar la solicitud.");
      // El trigger de la base rechaza cancelar una vacación institucional
      // (programada por Dirección) con este mensaje -- ahí no hay nada que
      // decidir, es solo un aviso de por qué no se pudo.
      if (mensaje.includes("programada por Dirección General")) {
        setAvisoModal(mensaje);
      } else {
        setError(mensaje);
      }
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
            <label>
              <input
                type="radio"
                name="tipo"
                checked={tipo === "SUBSIDIO"}
                onChange={() => setTipo("SUBSIDIO")}
              />
              Subsidio (reposo médico INSS)
            </label>
          </div>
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
          </section>
        ) : tipo === "SUBSIDIO" ? (
          <section className="formulario__seccion formulario__seccion--subsidio">
            <h2 className="formulario__seccion-titulo">Solicitud de subsidio</h2>
            <div className="formulario__fila">
              <label className="formulario__campo">
                Del
                <input
                  type="date"
                  required
                  value={fechaInicioSubsidio}
                  onChange={(e) => setFechaInicioSubsidio(e.target.value)}
                />
              </label>
              <label className="formulario__campo">
                Al
                <input
                  type="date"
                  required
                  value={fechaFinSubsidio}
                  onChange={(e) => setFechaFinSubsidio(e.target.value)}
                />
              </label>
            </div>

            <div className="formulario__campo">
              <span>Foto o escaneo de la constancia del INSS</span>
              <div className="formulario__adjunto">
                <button
                  type="button"
                  className="formulario__boton-archivo"
                  onClick={() => inputConstanciaRef.current?.click()}
                >
                  {constanciaArchivo ? "Cambiar archivo" : "Seleccionar archivo"}
                </button>
                <span className="formulario__adjunto-nombre">
                  {constanciaArchivo ? constanciaArchivo.name : "Ningún archivo seleccionado"}
                </span>
                <input
                  ref={inputConstanciaRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  onChange={(e) => setConstanciaArchivo(e.target.files?.[0] ?? null)}
                  hidden
                />
              </div>
              <p className="formulario__nota">JPG, PNG, WEBP o PDF · máximo 8 MB</p>
            </div>
            <p className="formulario__nota">
              Este subsidio quedará pendiente hasta que RRHH revise la constancia y lo apruebe.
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

            {esMotivoCitaMedica(motivoPermiso) && (
              <div className="formulario__campo">
                <span>Constancia médica (opcional)</span>
                <div className="formulario__adjunto">
                  <button
                    type="button"
                    className="formulario__boton-archivo"
                    onClick={() => inputConstanciaPermisoRef.current?.click()}
                  >
                    {constanciaPermisoArchivo ? "Cambiar archivo" : "Seleccionar archivo"}
                  </button>
                  <span className="formulario__adjunto-nombre">
                    {constanciaPermisoArchivo ? constanciaPermisoArchivo.name : "Ningún archivo seleccionado"}
                  </span>
                  <input
                    ref={inputConstanciaPermisoRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => setConstanciaPermisoArchivo(e.target.files?.[0] ?? null)}
                    hidden
                  />
                </div>
                <p className="formulario__nota">
                  Si no la tienes a mano ahora, puedes subirla después desde "Mis solicitudes".
                </p>
              </div>
            )}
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
                      {s.tipo === "VACACIONES" ? (
                        `${formatDias(s.dias_solicitados ?? 0)} días`
                      ) : s.tipo === "SUBSIDIO" ? (
                        s.constancia_url ? (
                          <a href={s.constancia_url} target="_blank" rel="noreferrer">
                            Ver constancia
                          </a>
                        ) : (
                          "Constancia pendiente"
                        )
                      ) : (
                        <>
                          {`${DURACION_LABEL[s.duracion!]} · ${
                            s.motivo_permiso === "OTRO" ? s.motivo_otro : MOTIVO_LABEL[s.motivo_permiso!]
                          }`}
                          {esMotivoCitaMedica(s.motivo_permiso) && (
                            <>
                              {" · "}
                              {s.constancia_url ? (
                                <a href={s.constancia_url} target="_blank" rel="noreferrer">
                                  Ver constancia
                                </a>
                              ) : (
                                "constancia pendiente"
                              )}
                            </>
                          )}
                        </>
                      )}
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
                      {/* Un subsidio ya aprobado (lo cargó RRHH) solo lo corrige o cancela RRHH;
                          uno que el propio colaborador autoregistró y sigue PENDIENTE sí lo puede cancelar.
                          Una vacación programada por Dirección (calendario institucional) tampoco se
                          puede cancelar por cuenta propia -- la base de datos lo rechaza igual, esto
                          solo evita mostrar un botón que de todas formas va a fallar. */}
                      {(s.tipo !== "SUBSIDIO" || s.estado === "PENDIENTE") &&
                        !s.bloqueada_cancelacion &&
                        ESTADOS_CANCELABLES.includes(s.estado) && (
                          <button
                            type="button"
                            className="formulario__boton-cancelar"
                            disabled={cancelandoId === s.id}
                            onClick={() => handleCancelar(s.id)}
                          >
                            {cancelandoId === s.id ? "Cancelando…" : "Cancelar"}
                          </button>
                        )}
                      {((s.tipo === "SUBSIDIO" && s.estado === "PENDIENTE") ||
                        (s.tipo === "PERMISO" &&
                          esMotivoCitaMedica(s.motivo_permiso) &&
                          s.estado !== "CANCELADA" &&
                          s.estado !== "RECHAZADA")) &&
                        !s.constancia_url && (
                          <label className="formulario__boton-subir-constancia">
                            {subiendoConstanciaId === s.id
                              ? "Subiendo…"
                              : errorConstanciaId === s.id
                                ? "Reintentar constancia"
                                : "Adjuntar constancia"}
                            <input
                              type="file"
                              hidden
                              accept="image/jpeg,image/png,image/webp,application/pdf"
                              disabled={subiendoConstanciaId === s.id}
                              onChange={(e) => {
                                const archivo = e.target.files?.[0];
                                e.target.value = "";
                                if (archivo) void handleSubirConstancia(s.id, archivo, s.tipo);
                              }}
                            />
                          </label>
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

      {avisoModal && (
        <ModalAviso
          variante="aviso"
          titulo="No se puede cancelar"
          mensaje={avisoModal}
          onAceptar={() => setAvisoModal(null)}
        />
      )}
    </main>
  );
}