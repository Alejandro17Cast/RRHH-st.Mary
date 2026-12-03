import { useEffect, useState, type FormEvent } from "react";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerDirectorio,
  obtenerMuroAprobados,
  obtenerMisReconocimientos,
  crearReconocimiento,
  obtenerPendientesAprobacion,
  aprobarReconocimiento,
  rechazarReconocimiento,
  type ColaboradorDirectorio,
  type Reconocimiento,
} from "../api";
import "./ReconocimientosPage.css";

const ESTADO_LABEL: Record<Reconocimiento["estado"], string> = {
  PENDIENTE: "Pendiente",
  APROBADO: "Aprobado",
  RECHAZADO: "Rechazado",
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

export function ReconocimientosPage() {
  const { session, colaborador } = useSession();
  const [directorio, setDirectorio] = useState<ColaboradorDirectorio[]>([]);
  const [muro, setMuro] = useState<Reconocimiento[]>([]);
  const [mios, setMios] = useState<Reconocimiento[]>([]);
  const [pendientes, setPendientes] = useState<Reconocimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");

  const [destinatarioId, setDestinatarioId] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [enviando, setEnviando] = useState(false);

  const [procesando, setProcesando] = useState<string | null>(null);
  const [rechazoAbiertoId, setRechazoAbiertoId] = useState<string | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");

  const esRRHH = colaborador?.rol === "RRHH";

  async function cargarTodo() {
    try {
      const tareas: Promise<unknown>[] = [
        obtenerDirectorio(),
        obtenerMuroAprobados(),
        obtenerMisReconocimientos(session!.user.id),
      ];
      if (esRRHH) tareas.push(obtenerPendientesAprobacion());

      const resultados = await Promise.all(tareas);
      setDirectorio(resultados[0] as ColaboradorDirectorio[]);
      setMuro(resultados[1] as Reconocimiento[]);
      setMios(resultados[2] as Reconocimiento[]);
      if (esRRHH) setPendientes(resultados[3] as Reconocimiento[]);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar la información."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!session?.user.id) return;
    void cargarTodo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id]);

  function mostrarExito(texto: string) {
    setMensajeExito(texto);
    setError("");
    setTimeout(() => setMensajeExito(""), 3000);
  }

  async function handleCrear(event: FormEvent) {
    event.preventDefault();

    if (!destinatarioId || mensaje.trim().length < 10) {
      setError("Elige a quién reconocer y escribe al menos 10 caracteres.");
      return;
    }

    setEnviando(true);
    try {
      await crearReconocimiento(session!.user.id, destinatarioId, mensaje);
      setDestinatarioId("");
      setMensaje("");
      mostrarExito("Reconocimiento enviado. Queda pendiente de aprobación por RRHH.");
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo enviar el reconocimiento."));
    } finally {
      setEnviando(false);
    }
  }

  async function handleAprobar(id: string) {
    setProcesando(id);
    try {
      await aprobarReconocimiento(id);
      mostrarExito("Reconocimiento aprobado y publicado.");
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo aprobar."));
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
      await rechazarReconocimiento(id, motivoRechazo);
      setRechazoAbiertoId(null);
      setMotivoRechazo("");
      mostrarExito("Reconocimiento rechazado.");
      await cargarTodo();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo rechazar."));
    } finally {
      setProcesando(null);
    }
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  return (
    <main className="reconocimientos">
      <h1 className="reconocimientos__titulo">Reconocimientos</h1>
      {error && <p role="alert" className="reconocimientos__error">{error}</p>}
      {mensajeExito && <p role="status" className="reconocimientos__exito">{mensajeExito}</p>}

      <section className="reconocimientos__seccion">
        <h2>Redactar un reconocimiento</h2>
        <form className="reconocimientos__form" onSubmit={handleCrear}>
          <label className="reconocimientos__campo">
            ¿A quién quieres reconocer?
            <select value={destinatarioId} onChange={(e) => setDestinatarioId(e.target.value)} required>
              <option value="">Selecciona a alguien</option>
              {directorio
                .filter((c) => c.id !== session?.user.id)
                .map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nombre} — {c.areaNombre}
                  </option>
                ))}
            </select>
          </label>

          <label className="reconocimientos__campo">
            Mensaje
            <textarea
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
              rows={3}
              placeholder="Escribe por qué quieres reconocer a esta persona..."
            />
          </label>

          <button type="submit" className="reconocimientos__boton" disabled={enviando}>
            {enviando ? "Enviando…" : "Enviar reconocimiento"}
          </button>
        </form>
      </section>

      {esRRHH && (
        <section className="reconocimientos__seccion">
          <h2>Pendientes de aprobación</h2>
          {pendientes.length === 0 ? (
            <p className="reconocimientos__vacio">No hay reconocimientos esperando revisión.</p>
          ) : (
            <div className="reconocimientos__muro">
              {pendientes.map((r) => (
                <div key={r.id} className="reconocimientos__tarjeta">
                  <p className="reconocimientos__tarjeta-nombres">
                    {r.autorNombre} → {r.destinatarioNombre}
                  </p>
                  <p className="reconocimientos__tarjeta-mensaje">{r.mensaje}</p>
                  <span className="reconocimientos__tarjeta-fecha">
                    {new Date(r.creadoEn).toLocaleString("es-NI")}
                  </span>

                  <div className="reconocimientos__acciones">
                    <button
                      type="button"
                      className="reconocimientos__boton-aprobar"
                      disabled={procesando === r.id}
                      onClick={() => handleAprobar(r.id)}
                    >
                      Aprobar
                    </button>
                    <button
                      type="button"
                      className="reconocimientos__boton-rechazar"
                      disabled={procesando === r.id}
                      onClick={() => setRechazoAbiertoId(rechazoAbiertoId === r.id ? null : r.id)}
                    >
                      Rechazar
                    </button>
                  </div>

                  {rechazoAbiertoId === r.id && (
                    <div className="reconocimientos__rechazo">
                      <textarea
                        placeholder="Motivo del rechazo (obligatorio)"
                        value={motivoRechazo}
                        onChange={(e) => setMotivoRechazo(e.target.value)}
                        rows={2}
                      />
                      <button
                        type="button"
                        className="reconocimientos__boton-confirmar"
                        disabled={procesando === r.id}
                        onClick={() => handleRechazar(r.id)}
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

      <section className="reconocimientos__seccion">
        <h2>Mis reconocimientos (enviados y recibidos)</h2>
        {mios.length === 0 ? (
          <p className="reconocimientos__vacio">Todavía no tienes reconocimientos.</p>
        ) : (
          <div className="reconocimientos__muro">
            {mios.map((r) => (
              <div key={r.id} className="reconocimientos__tarjeta">
                <p className="reconocimientos__tarjeta-nombres">
                  {r.autorNombre} → {r.destinatarioNombre}
                  <span className={`reconocimientos__badge reconocimientos__badge--${r.estado.toLowerCase()}`}>
                    {ESTADO_LABEL[r.estado]}
                  </span>
                </p>
                <p className="reconocimientos__tarjeta-mensaje">{r.mensaje}</p>
                <span className="reconocimientos__tarjeta-fecha">
                  {new Date(r.creadoEn).toLocaleString("es-NI")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="reconocimientos__seccion">
        <h2>Muro de reconocimientos</h2>
        {muro.length === 0 ? (
          <p className="reconocimientos__vacio">Todavía no hay reconocimientos públicos.</p>
        ) : (
          <div className="reconocimientos__muro">
            {muro.map((r) => (
              <div key={r.id} className="reconocimientos__tarjeta">
                <p className="reconocimientos__tarjeta-nombres">
                  {r.autorNombre} → {r.destinatarioNombre}
                </p>
                <p className="reconocimientos__tarjeta-mensaje">{r.mensaje}</p>
                <span className="reconocimientos__tarjeta-fecha">
                  {new Date(r.creadoEn).toLocaleString("es-NI")}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}