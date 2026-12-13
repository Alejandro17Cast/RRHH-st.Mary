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

const PALETA_COLORES: { valor: string; etiqueta: string }[] = [
  { valor: "#fef3c7", etiqueta: "Amarillo" },
  { valor: "#dcfce7", etiqueta: "Verde" },
  { valor: "#dbeafe", etiqueta: "Azul" },
  { valor: "#fce7f3", etiqueta: "Rosa" },
  { valor: "#ede9fe", etiqueta: "Lavanda" },
  { valor: "#ffe4e0", etiqueta: "Durazno" },
];

const ICONOS = ["⭐", "🎉", "👏", "💚", "🏆", "🙌", "💡", "❤️"];

type Tab = "muro" | "redactar" | "mios" | "pendientes";

function Avatar({ nombre, fotoUrl }: { nombre: string; fotoUrl: string | null }) {
  const iniciales = nombre
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  return fotoUrl ? (
    <img src={fotoUrl} alt={nombre} className="reconocimientos__avatar" />
  ) : (
    <span className="reconocimientos__avatar reconocimientos__avatar--iniciales">{iniciales}</span>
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

export function ReconocimientosPage() {
  const { session, colaborador } = useSession();

  const [tab, setTab] = useState<Tab>("muro");

  const [directorio, setDirectorio] = useState<ColaboradorDirectorio[]>([]);
  const [muro, setMuro] = useState<Reconocimiento[]>([]);
  const [mios, setMios] = useState<Reconocimiento[]>([]);
  const [pendientes, setPendientes] = useState<Reconocimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");

  const [destinatarioId, setDestinatarioId] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [color, setColor] = useState(PALETA_COLORES[0].valor);
  const [icono, setIcono] = useState(ICONOS[0]);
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
      await crearReconocimiento(session!.user.id, destinatarioId, mensaje, color, icono);
      setDestinatarioId("");
      setMensaje("");
      setColor(PALETA_COLORES[0].valor);
      setIcono(ICONOS[0]);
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
      <header className="reconocimientos__header">
        <span className="reconocimientos__eyebrow">Cultura y clima</span>
        <h1 className="reconocimientos__titulo">Reconocimientos</h1>
      </header>

      {error && <p role="alert" className="reconocimientos__error">{error}</p>}
      {mensajeExito && <p role="status" className="reconocimientos__exito">{mensajeExito}</p>}

      <nav className="reconocimientos__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "muro"}
          className={`reconocimientos__tab ${tab === "muro" ? "reconocimientos__tab--activa" : ""}`}
          onClick={() => setTab("muro")}
        >
          Muro
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "redactar"}
          className={`reconocimientos__tab ${tab === "redactar" ? "reconocimientos__tab--activa" : ""}`}
          onClick={() => setTab("redactar")}
        >
          Redactar
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "mios"}
          className={`reconocimientos__tab ${tab === "mios" ? "reconocimientos__tab--activa" : ""}`}
          onClick={() => setTab("mios")}
        >
          Mis reconocimientos
        </button>
        {esRRHH && (
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pendientes"}
            className={`reconocimientos__tab ${tab === "pendientes" ? "reconocimientos__tab--activa" : ""}`}
            onClick={() => setTab("pendientes")}
          >
            Pendientes de aprobación
            {pendientes.length > 0 && (
              <span className="reconocimientos__tab-contador">{pendientes.length}</span>
            )}
          </button>
        )}
      </nav>

      {tab === "muro" && (
        <section className="reconocimientos__seccion">
          <h2>Muro de reconocimientos</h2>
          {muro.length === 0 ? (
            <p className="reconocimientos__vacio">Todavía no hay reconocimientos públicos.</p>
          ) : (
            <div className="reconocimientos__muro">
              {muro.map((r) => (
                <div key={r.id} className="reconocimientos__tarjeta" style={{ background: r.color }}>
                  <span className="reconocimientos__tarjeta-icono">{r.icono}</span>
                  <p className="reconocimientos__tarjeta-nombres">
                    <Avatar nombre={r.autorNombre} fotoUrl={r.autorFotoUrl} />
                    {r.autorNombre}
                    <span className="reconocimientos__flecha">→</span>
                    <Avatar nombre={r.destinatarioNombre} fotoUrl={r.destinatarioFotoUrl} />
                    {r.destinatarioNombre}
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
      )}

      {tab === "redactar" && (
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
              {destinatarioId && (
                <div className="reconocimientos__destinatario-elegido">
                  <Avatar
                    nombre={directorio.find((c) => c.id === destinatarioId)?.nombre ?? ""}
                    fotoUrl={directorio.find((c) => c.id === destinatarioId)?.fotoUrl ?? null}
                  />
                  {directorio.find((c) => c.id === destinatarioId)?.nombre}
                </div>
              )}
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

            <div className="reconocimientos__campo">
              Color de la nota
              <div className="reconocimientos__paleta">
                {PALETA_COLORES.map((c) => (
                  <button
                    key={c.valor}
                    type="button"
                    className={`reconocimientos__color ${color === c.valor ? "reconocimientos__color--activo" : ""}`}
                    style={{ background: c.valor }}
                    title={c.etiqueta}
                    aria-label={c.etiqueta}
                    onClick={() => setColor(c.valor)}
                  />
                ))}
              </div>
            </div>

            <div className="reconocimientos__campo">
              Ícono
              <div className="reconocimientos__iconos">
                {ICONOS.map((i) => (
                  <button
                    key={i}
                    type="button"
                    className={`reconocimientos__icono-boton ${icono === i ? "reconocimientos__icono-boton--activo" : ""}`}
                    onClick={() => setIcono(i)}
                  >
                    {i}
                  </button>
                ))}
              </div>
            </div>

            <div className="reconocimientos__campo">
              Vista previa
              <div className="reconocimientos__tarjeta reconocimientos__tarjeta--previa" style={{ background: color }}>
                <span className="reconocimientos__tarjeta-icono">{icono}</span>
                <p className="reconocimientos__tarjeta-nombres">
                  <Avatar nombre={colaborador?.nombre ?? "Tú"} fotoUrl={colaborador?.fotoUrl ?? null} />
                  Tú
                  <span className="reconocimientos__flecha">→</span>
                  {destinatarioId && (
                    <Avatar
                      nombre={directorio.find((c) => c.id === destinatarioId)?.nombre ?? ""}
                      fotoUrl={directorio.find((c) => c.id === destinatarioId)?.fotoUrl ?? null}
                    />
                  )}
                  {directorio.find((c) => c.id === destinatarioId)?.nombre ?? "..."}
                </p>
                <p className="reconocimientos__tarjeta-mensaje">
                  {mensaje.trim() || "Así se verá tu nota en el muro."}
                </p>
              </div>
            </div>

            <button type="submit" className="reconocimientos__boton" disabled={enviando}>
              {enviando ? "Enviando…" : "Enviar reconocimiento"}
            </button>
          </form>
        </section>
      )}

      {tab === "mios" && (
        <section className="reconocimientos__seccion">
          <h2>Mis reconocimientos (enviados y recibidos)</h2>
          {mios.length === 0 ? (
            <p className="reconocimientos__vacio">Todavía no tienes reconocimientos.</p>
          ) : (
            <div className="reconocimientos__muro">
              {mios.map((r) => (
                <div key={r.id} className="reconocimientos__tarjeta" style={{ background: r.color }}>
                  <span className="reconocimientos__tarjeta-icono">{r.icono}</span>
                  <p className="reconocimientos__tarjeta-nombres">
                    <Avatar nombre={r.autorNombre} fotoUrl={r.autorFotoUrl} />
                    {r.autorNombre}
                    <span className="reconocimientos__flecha">→</span>
                    <Avatar nombre={r.destinatarioNombre} fotoUrl={r.destinatarioFotoUrl} />
                    {r.destinatarioNombre}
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
      )}

      {esRRHH && tab === "pendientes" && (
        <section className="reconocimientos__seccion">
          <h2>Pendientes de aprobación</h2>
          {pendientes.length === 0 ? (
            <p className="reconocimientos__vacio">No hay reconocimientos esperando revisión.</p>
          ) : (
            <div className="reconocimientos__muro">
              {pendientes.map((r) => (
                <div key={r.id} className="reconocimientos__tarjeta" style={{ background: r.color }}>
                  <span className="reconocimientos__tarjeta-icono">{r.icono}</span>
                  <p className="reconocimientos__tarjeta-nombres">
                    <Avatar nombre={r.autorNombre} fotoUrl={r.autorFotoUrl} />
                    {r.autorNombre}
                    <span className="reconocimientos__flecha">→</span>
                    <Avatar nombre={r.destinatarioNombre} fotoUrl={r.destinatarioFotoUrl} />
                    {r.destinatarioNombre}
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
    </main>
  );
}