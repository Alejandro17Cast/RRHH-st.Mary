// src/features/evaluacion/pages/EvaluacionPage.tsx
import { useEffect, useMemo, useState } from "react";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerPeriodoVigente,
  obtenerMiContexto,
  obtenerFormulario,
  obtenerMisEnvios,
  obtenerMiEquipoParaEvaluar,
  obtenerDetalleRespuesta,
  registrarRespuesta,
  type PeriodoEvaluacion,
  type MiContextoEvaluacion,
  type ModoEvaluacion,
  type FormularioCompleto,
  type PersonaParaEvaluar,
  type EstadoEnvio,
  type DetalleRespuesta,
  type RespuestaParaEnviar,
} from "../api";
import { DetalleRespuestaVista } from "../components/DetalleRespuestaVista";
import "./EvaluacionPage.css";

function extraerMensaje(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

const MODO_LABEL: Record<ModoEvaluacion, string> = {
  AUTOEVALUACION: "Autoevaluación",
  EVALUACION_ENCARGADO: "Evaluación al colaborador",
  EVALUACION_JEFE: "Evaluación de mi responsable inmediato",
};

type Vista =
  | { tipo: "resumen" }
  | { tipo: "formulario"; modo: ModoEvaluacion; evaluadoId: string; evaluadoNombre: string; formulario: FormularioCompleto }
  | { tipo: "detalle"; titulo: string; detalle: DetalleRespuesta };

function FormularioRespuesta({
  formulario,
  evaluadoNombre,
  enviando,
  onCancelar,
  onEnviar,
}: {
  formulario: FormularioCompleto;
  evaluadoNombre: string;
  enviando: boolean;
  onCancelar: () => void;
  onEnviar: (respuestas: RespuestaParaEnviar[], comentario: string) => void;
}) {
  const [valores, setValores] = useState<Record<string, number | boolean>>({});
  const [comentario, setComentario] = useState("");

  const todasLasPreguntas = useMemo(() => formulario.secciones.flatMap((s) => s.preguntas), [formulario]);
  const faltan = todasLasPreguntas.filter((p) => valores[p.id] === undefined);

  function handleSubmit() {
    const respuestas: RespuestaParaEnviar[] = todasLasPreguntas.map((p) =>
      p.tipoRespuesta === "SI_NO"
        ? { preguntaId: p.id, valorSiNo: valores[p.id] as boolean }
        : { preguntaId: p.id, valorEscala: valores[p.id] as number }
    );
    onEnviar(respuestas, comentario);
  }

  const progreso = todasLasPreguntas.length > 0 ? (todasLasPreguntas.length - faltan.length) / todasLasPreguntas.length : 0;

  return (
    <div className="evaluacion__formulario">
      <div className="evaluacion__encabezado">
        <div>
          <h2>{formulario.titulo}</h2>
          <p className="evaluacion__subtitulo">{todasLasPreguntas.length} preguntas en {formulario.secciones.length} secciones</p>
        </div>
        <span className="evaluacion__progreso-pill">
          {todasLasPreguntas.length - faltan.length} / {todasLasPreguntas.length} respondidas
        </span>
      </div>

      <div className="evaluacion__barra-progreso">
        <div className="evaluacion__barra-progreso-relleno" style={{ width: `${Math.round(progreso * 100)}%` }} />
      </div>

      <div className="evaluacion__perfil">
        <div>
          <span className="evaluacion__perfil-etiqueta">Evaluando a</span>
          <span className="evaluacion__perfil-valor">{evaluadoNombre}</span>
        </div>
      </div>

      {formulario.introduccion && <p className="evaluacion__introduccion">{formulario.introduccion}</p>}

      {formulario.secciones.map((seccion, indice) => (
        <fieldset className="evaluacion__seccion" key={seccion.id}>
          <legend>
            <span className="evaluacion__seccion-numero">{indice + 1}</span>
            {seccion.nombre}
          </legend>
          {seccion.preguntas.map((pregunta) => (
            <div className="evaluacion__pregunta" key={pregunta.id}>
              <p>{pregunta.texto}</p>
              <div className="evaluacion__opciones">
                {pregunta.tipoRespuesta === "SI_NO" ? (
                  <>
                    <label className="evaluacion__opcion evaluacion__opcion--sino">
                      <input
                        type="radio"
                        name={pregunta.id}
                        checked={valores[pregunta.id] === true}
                        onChange={() => setValores((actual) => ({ ...actual, [pregunta.id]: true }))}
                      />
                      Sí
                    </label>
                    <label className="evaluacion__opcion evaluacion__opcion--sino">
                      <input
                        type="radio"
                        name={pregunta.id}
                        checked={valores[pregunta.id] === false}
                        onChange={() => setValores((actual) => ({ ...actual, [pregunta.id]: false }))}
                      />
                      No
                    </label>
                  </>
                ) : (
                  formulario.escala.map((opcion) => (
                    <label className="evaluacion__opcion" key={opcion.valor}>
                      <input
                        type="radio"
                        name={pregunta.id}
                        checked={valores[pregunta.id] === opcion.valor}
                        onChange={() => setValores((actual) => ({ ...actual, [pregunta.id]: opcion.valor }))}
                      />
                      {opcion.etiqueta}
                    </label>
                  ))
                )}
              </div>
            </div>
          ))}
        </fieldset>
      ))}

      <label className="evaluacion__comentario">
        Comentarios
        <textarea
          value={comentario}
          onChange={(e) => setComentario(e.target.value)}
          rows={3}
          placeholder="Oportunidades de mejora, logros destacados, o cualquier observación que quieras compartir…"
        />
      </label>

      {faltan.length > 0 && (
        <p className="evaluacion__aviso">Faltan {faltan.length} pregunta(s) por responder.</p>
      )}

      <div className="evaluacion__acciones">
        <button type="button" className="evaluacion__boton-secundario" onClick={onCancelar} disabled={enviando}>
          Cancelar
        </button>
        <button type="button" className="evaluacion__boton" onClick={handleSubmit} disabled={enviando || faltan.length > 0}>
          {enviando ? "Enviando…" : "Enviar evaluación"}
        </button>
      </div>
    </div>
  );
}

export function EvaluacionPage() {
  const { session, colaborador } = useSession();
  const miId = session?.user.id ?? "";
  const soyRRHH = colaborador?.rol === "RRHH";
  const puedeTenerEquipo = colaborador?.rol === "RRHH" || colaborador?.rol === "ENCARGADO_AREA";

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [periodo, setPeriodo] = useState<PeriodoEvaluacion | null>(null);
  const [miContexto, setMiContexto] = useState<MiContextoEvaluacion | null>(null);
  const [misEnvios, setMisEnvios] = useState<Record<ModoEvaluacion, EstadoEnvio | null> | null>(null);
  const [miEquipo, setMiEquipo] = useState<PersonaParaEvaluar[]>([]);
  const [vista, setVista] = useState<Vista>({ tipo: "resumen" });
  const [enviando, setEnviando] = useState(false);

  async function cargarTodo() {
    if (!miId) return;
    setLoading(true);
    setError("");
    try {
      const miPeriodo = await obtenerPeriodoVigente();
      setPeriodo(miPeriodo);

      const contexto = await obtenerMiContexto(miId);
      setMiContexto(contexto);

      if (miPeriodo) {
        setMisEnvios(await obtenerMisEnvios(miPeriodo.id, miId));
        if (puedeTenerEquipo) {
          setMiEquipo(await obtenerMiEquipoParaEvaluar(miPeriodo.id, miId, soyRRHH));
        }
      } else {
        setMisEnvios(null);
        setMiEquipo([]);
      }
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar la información de evaluaciones."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargarTodo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [miId]);

  async function abrirFormulario(modo: ModoEvaluacion, evaluadoId: string, evaluadoNombre: string, categoriaId: string | null) {
    setError("");
    try {
      const formulario = await obtenerFormulario(modo, categoriaId);
      if (!formulario) {
        setError(
          modo === "AUTOEVALUACION"
            ? "Tu puesto de evaluación todavía no ha sido configurado. Contacta a Recursos Humanos."
            : "Esta persona todavía no tiene un puesto de evaluación configurado. Contacta a Recursos Humanos."
        );
        return;
      }
      setVista({ tipo: "formulario", modo, evaluadoId, evaluadoNombre, formulario });
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar el formulario."));
    }
  }

  async function abrirDetalle(titulo: string, respuestaId: string) {
    setError("");
    try {
      const detalle = await obtenerDetalleRespuesta(respuestaId);
      setVista({ tipo: "detalle", titulo, detalle });
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar la respuesta."));
    }
  }

  async function handleEnviar(respuestas: RespuestaParaEnviar[], comentario: string) {
    if (vista.tipo !== "formulario" || !periodo) return;
    setEnviando(true);
    setError("");
    try {
      await registrarRespuesta({
        periodoId: periodo.id,
        formularioId: vista.formulario.id,
        evaluadoId: vista.evaluadoId,
        comentario,
        respuestas,
      });
      setVista({ tipo: "resumen" });
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo enviar la evaluación."));
    } finally {
      setEnviando(false);
    }
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  return (
    <main className="evaluacion">
      <h1 className="evaluacion__titulo">Evaluación de desempeño</h1>
      {error && <p role="alert" className="evaluacion__error">{error}</p>}

      {vista.tipo === "formulario" && (
        <FormularioRespuesta
          formulario={vista.formulario}
          evaluadoNombre={vista.evaluadoNombre}
          enviando={enviando}
          onCancelar={() => setVista({ tipo: "resumen" })}
          onEnviar={handleEnviar}
        />
      )}

      {vista.tipo === "detalle" && (
        <>
          <button type="button" className="evaluacion__boton-secundario" onClick={() => setVista({ tipo: "resumen" })}>
            ← Volver
          </button>
          <DetalleRespuestaVista titulo={vista.titulo} detalle={vista.detalle} />
        </>
      )}

      {vista.tipo === "resumen" && !periodo && (
        <p className="evaluacion__vacio">No hay un periodo de evaluación abierto en este momento.</p>
      )}

      {vista.tipo === "resumen" && periodo && (
        <>
          <div className="evaluacion__banner-periodo">
            <span className="evaluacion__banner-icono">✓</span>
            <div>
              <span className="evaluacion__banner-etiqueta">Periodo abierto</span>
              <strong>{periodo.nombre}</strong>
              <span className="evaluacion__banner-fechas">
                {new Date(`${periodo.fechaInicio}T00:00:00`).toLocaleDateString("es-NI")} al{" "}
                {new Date(`${periodo.fechaFin}T00:00:00`).toLocaleDateString("es-NI")}
              </span>
            </div>
          </div>

          <section className="evaluacion__seccion-pagina">
            <h2>Mis evaluaciones</h2>
            <div className="evaluacion__tarjetas">
              <div className={`evaluacion__tarjeta ${misEnvios?.AUTOEVALUACION ? "evaluacion__tarjeta--completa" : ""}`}>
                <div className="evaluacion__tarjeta-encabezado">
                  <h3>{MODO_LABEL.AUTOEVALUACION}</h3>
                  <span
                    className={`evaluacion__badge ${misEnvios?.AUTOEVALUACION ? "evaluacion__badge--completa" : "evaluacion__badge--pendiente"}`}
                  >
                    {misEnvios?.AUTOEVALUACION ? "Completada" : "Pendiente"}
                  </span>
                </div>
                {misEnvios?.AUTOEVALUACION ? (
                  <button
                    type="button"
                    className="evaluacion__boton-secundario"
                    onClick={() => abrirDetalle(MODO_LABEL.AUTOEVALUACION, misEnvios!.AUTOEVALUACION!.respuestaId)}
                  >
                    Ver mi respuesta
                  </button>
                ) : (
                  <button
                    type="button"
                    className="evaluacion__boton"
                    onClick={() =>
                      void abrirFormulario(
                        "AUTOEVALUACION",
                        miId,
                        colaborador?.nombre ?? "Yo",
                        miContexto?.categoriaEvaluacionId ?? null
                      )
                    }
                  >
                    Responder
                  </button>
                )}
              </div>

              {miContexto?.jefeInmediatoId && (
                <div className={`evaluacion__tarjeta ${misEnvios?.EVALUACION_JEFE ? "evaluacion__tarjeta--completa" : ""}`}>
                  <div className="evaluacion__tarjeta-encabezado">
                    <h3>{MODO_LABEL.EVALUACION_JEFE}</h3>
                    <span
                      className={`evaluacion__badge ${misEnvios?.EVALUACION_JEFE ? "evaluacion__badge--completa" : "evaluacion__badge--pendiente"}`}
                    >
                      {misEnvios?.EVALUACION_JEFE ? "Completada" : "Pendiente"}
                    </span>
                  </div>
                  <p className="evaluacion__subtexto">Sobre: {miContexto.jefeInmediatoNombre ?? "—"}</p>
                  {misEnvios?.EVALUACION_JEFE ? (
                    <button
                      type="button"
                      className="evaluacion__boton-secundario"
                      onClick={() => abrirDetalle(MODO_LABEL.EVALUACION_JEFE, misEnvios!.EVALUACION_JEFE!.respuestaId)}
                    >
                      Ver mi respuesta
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="evaluacion__boton"
                      onClick={() =>
                        void abrirFormulario("EVALUACION_JEFE", miContexto.jefeInmediatoId!, miContexto.jefeInmediatoNombre ?? "—", null)
                      }
                    >
                      Responder
                    </button>
                  )}
                </div>
              )}
            </div>
          </section>

          {puedeTenerEquipo && miEquipo.length > 0 && (
            <section className="evaluacion__seccion-pagina">
              <h2>{soyRRHH ? "Colaboradores sin responsable asignado" : "Mi equipo — evaluaciones pendientes"}</h2>
              {soyRRHH && (
                <p className="evaluacion__subtexto">
                  Quien ya tiene un responsable inmediato le toca a esa persona evaluarlo — revísalos desde Panel
                  RRHH → Evaluaciones. Aquí solo aparece quien no tiene nadie asignado.
                </p>
              )}
              <div className="evaluacion__tabla-wrap">
                <table className="evaluacion__tabla">
                  <thead>
                    <tr>
                      <th>Colaborador</th>
                      <th>Puesto de evaluación</th>
                      <th>Autoevaluación</th>
                      <th>Mi evaluación</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {miEquipo.map((persona) => (
                      <tr key={persona.colaboradorId}>
                        <td data-label="Colaborador">
                          {persona.nombre} <span className="evaluacion__codigo-pill">{persona.codigo}</span>
                        </td>
                        <td data-label="Puesto de evaluación">{persona.categoriaEvaluacionNombre ?? "Sin asignar"}</td>
                        <td data-label="Autoevaluación">
                          {persona.autoevaluacionId ? (
                            <button
                              type="button"
                              className="evaluacion__boton-enlace"
                              onClick={() => abrirDetalle(MODO_LABEL.AUTOEVALUACION, persona.autoevaluacionId!)}
                            >
                              Ver
                            </button>
                          ) : (
                            <span className="evaluacion__badge evaluacion__badge--pendiente">Pendiente</span>
                          )}
                        </td>
                        <td data-label="Mi evaluación">
                          <span
                            className={`evaluacion__badge ${persona.respuestaId ? "evaluacion__badge--completa" : "evaluacion__badge--pendiente"}`}
                          >
                            {persona.respuestaId ? "Completada" : "Pendiente"}
                          </span>
                        </td>
                        <td data-label="Acción">
                          {persona.respuestaId ? (
                            <button
                              type="button"
                              className="evaluacion__boton-enlace"
                              onClick={() => abrirDetalle(MODO_LABEL.EVALUACION_ENCARGADO, persona.respuestaId!)}
                            >
                              Ver respuesta
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="evaluacion__boton-enlace"
                              disabled={!persona.categoriaEvaluacionId}
                              onClick={() =>
                                void abrirFormulario(
                                  "EVALUACION_ENCARGADO",
                                  persona.colaboradorId,
                                  persona.nombre,
                                  persona.categoriaEvaluacionId
                                )
                              }
                            >
                              Evaluar
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </>
      )}
    </main>
  );
}
