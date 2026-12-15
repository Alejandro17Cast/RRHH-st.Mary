// src/features/dashboard/pages/DashboardPage.tsx
import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerDirectorio,
  obtenerMuroAprobados,
  crearReconocimiento,
  type ColaboradorDirectorio,
  type Reconocimiento,
} from "../../reconocimientos/api";
import { obtenerFeriados, type Feriado } from "../../configuracion/api";
import { obtenerFeriadosFijos } from "../../../utils/feriadosFijos";
import { obtenerSemanaSanta } from "../../../utils/semanaSanta";
import { aFechaISO } from "../../../utils/format";
import "./DashboardPage.css";

const PALETA_COLORES = ["#fef3c7", "#dcfce7", "#dbeafe", "#fce7f3", "#ede9fe", "#ffe4e0"];
const ICONO_RAPIDO = "⭐";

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

function capitalizar(texto: string): string {
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return (
    partes
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

function tiempoRelativo(fechaIso: string): string {
  const minutos = Math.floor((Date.now() - new Date(fechaIso).getTime()) / 60000);
  if (minutos < 1) return "justo ahora";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias < 7) return `hace ${dias} d`;
  return new Date(fechaIso).toLocaleDateString("es-NI", { day: "numeric", month: "short" });
}

function diasEntre(desde: string, hasta: string): number {
  const ms = new Date(`${hasta}T00:00:00`).getTime() - new Date(`${desde}T00:00:00`).getTime();
  return Math.round(ms / (1000 * 60 * 60 * 24));
}

// Cuenta días consecutivos (terminando hoy) en los que hubo al menos un
// reconocimiento aprobado — se rompe apenas hay un día sin ninguno.
function calcularRacha(fechasConActividad: Set<string>): number {
  let racha = 0;
  const cursor = new Date();
  while (racha < 365) {
    const iso = aFechaISO(cursor);
    if (!fechasConActividad.has(iso)) break;
    racha += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return racha;
}

export function DashboardPage() {
  const { session, colaborador } = useSession();

  const [directorio, setDirectorio] = useState<ColaboradorDirectorio[]>([]);
  const [muro, setMuro] = useState<Reconocimiento[]>([]);
  const [feriados, setFeriados] = useState<Feriado[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [destinatarioId, setDestinatarioId] = useState("");
  const [mensaje, setMensaje] = useState("");
  const [color, setColor] = useState(PALETA_COLORES[0]);
  const [enviando, setEnviando] = useState(false);
  const [exito, setExito] = useState("");

  async function cargar() {
    try {
      const [misColegas, miMuro, misFeriados] = await Promise.all([
        obtenerDirectorio(),
        obtenerMuroAprobados(),
        obtenerFeriados(),
      ]);
      setDirectorio(misColegas);
      setMuro(miMuro);
      setFeriados(misFeriados);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar la información."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!session?.user.id) return;
    void cargar();
  }, [session?.user.id]);

  async function handleEnviar(event: FormEvent) {
    event.preventDefault();

    if (!destinatarioId || mensaje.trim().length < 10) {
      setError("Elige a quién reconocer y escribe al menos 10 caracteres.");
      return;
    }

    setEnviando(true);
    setError("");
    try {
      await crearReconocimiento(session!.user.id, destinatarioId, mensaje, color, ICONO_RAPIDO);
      setDestinatarioId("");
      setMensaje("");
      setColor(PALETA_COLORES[0]);
      setExito("Enviado. Quedará pendiente de aprobación por RRHH antes de salir en el muro.");
      setTimeout(() => setExito(""), 4000);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo enviar el reconocimiento."));
    } finally {
      setEnviando(false);
    }
  }

  const hoyIso = useMemo(() => aFechaISO(), []);

  const fechaLarga = capitalizar(
    new Date().toLocaleDateString("es-NI", { weekday: "long", day: "numeric", month: "long" })
  );

  const destinatarios = useMemo(
    () => directorio.filter((c) => c.id !== session?.user.id),
    [directorio, session?.user.id]
  );

  // --- Reconocimiento destacado (el más reciente) ---
  const destacado = muro[0] ?? null;
  const restoFeed = muro.slice(1, 9);

  // --- Próximo descanso: feriados de la BD + fijos/Semana Santa calculados,
  // para que nunca se quede sin datos aunque la BD no tenga el año siguiente. ---
  const proximoFeriado = useMemo(() => {
    const anioActual = new Date().getFullYear();
    const mapa = new Map<string, string>();
    for (const f of feriados) mapa.set(f.fecha, f.nombre);
    for (const anio of [anioActual, anioActual + 1]) {
      for (const f of obtenerFeriadosFijos(anio)) if (!mapa.has(f.fecha)) mapa.set(f.fecha, f.nombre);
      for (const f of obtenerSemanaSanta(anio)) if (!mapa.has(f.fecha)) mapa.set(f.fecha, f.nombre);
    }
    return Array.from(mapa.entries())
      .map(([fecha, nombre]) => ({ fecha, nombre }))
      .sort((a, b) => a.fecha.localeCompare(b.fecha))
      .find((f) => f.fecha >= hoyIso);
  }, [feriados, hoyIso]);

  const diasParaDescanso = proximoFeriado ? diasEntre(hoyIso, proximoFeriado.fecha) : null;

  // --- Estadísticas rápidas ---
  const reconocimientosEsteMes = useMemo(
    () => muro.filter((r) => aFechaISO(new Date(r.creadoEn)).slice(0, 7) === hoyIso.slice(0, 7)).length,
    [muro, hoyIso]
  );

  const racha = useMemo(() => {
    const fechas = new Set(muro.map((r) => aFechaISO(new Date(r.creadoEn))));
    return calcularRacha(fechas);
  }, [muro]);

  return (
    <main className="dashboard">
      <header className="dashboard__header">
        <span className="dashboard__eyebrow">{fechaLarga}</span>
        <h1 className="dashboard__titulo">Hola, {colaborador?.nombre?.split(" ")[0] ?? ""}</h1>
      </header>

      {!loading && (
        <div className="dashboard__destacados">
          {destacado && (
            <article
              className="dashboard__hero dashboard__hero--reconocimiento"
              style={{ background: `linear-gradient(135deg, ${destacado.color} 0%, white 150%)` }}
            >
              <span className="dashboard__hero-eyebrow">Lo último en el muro</span>
              <div className="dashboard__hero-cuerpo">
                <span className="dashboard__avatar dashboard__avatar--grande">
                  {iniciales(destacado.autorNombre)}
                </span>
                <div className="dashboard__hero-info">
                  <p className="dashboard__hero-nombre">
                    {destacado.autorNombre} <span className="dashboard__post-flecha">→</span>{" "}
                    {destacado.destinatarioNombre}
                  </p>
                  <span className="dashboard__post-fecha">{tiempoRelativo(destacado.creadoEn)}</span>
                </div>
                <span className="dashboard__hero-icono">{destacado.icono}</span>
              </div>
              <p className="dashboard__hero-mensaje">{destacado.mensaje}</p>
            </article>
          )}

          <article className="dashboard__hero dashboard__hero--descanso">
            <span className="dashboard__hero-eyebrow">Próximo descanso</span>
            {proximoFeriado ? (
              <>
                <p className="dashboard__hero-nombre-descanso">{proximoFeriado.nombre}</p>
                <div className="dashboard__hero-cuenta">
                  <span className="dashboard__hero-numero">{diasParaDescanso}</span>
                  <span className="dashboard__hero-unidad">{diasParaDescanso === 1 ? "día" : "días"}</span>
                </div>
                <span className="dashboard__hero-fecha-descanso">
                  {diasParaDescanso === 0
                    ? "¡Es hoy!"
                    : new Date(`${proximoFeriado.fecha}T00:00:00`).toLocaleDateString("es-NI", {
                        day: "numeric",
                        month: "long",
                      })}
                </span>
              </>
            ) : (
              <p className="dashboard__vacio">No hay descansos próximos registrados.</p>
            )}
          </article>
        </div>
      )}

      <div className="dashboard__panel">
        <div className="dashboard__panel-header">
          <h2 className="dashboard__panel-titulo">Reconocimientos</h2>
          <Link to="/reconocimientos" className="dashboard__ver-todos">
            Ver todos
          </Link>
        </div>

        {error && (
          <p role="alert" className="dashboard__error">
            {error}
          </p>
        )}

        {!loading && muro.length > 0 && (
          <p className="dashboard__stats-strip">
            🎉 <strong>{reconocimientosEsteMes}</strong> este mes
            {racha > 0 ? (
              <>
                {" "}
                · 🔥 racha de <strong>{racha}</strong> día{racha === 1 ? "" : "s"} seguidos
              </>
            ) : (
              <> · ¡sé el primero en reconocer hoy!</>
            )}
          </p>
        )}

        {loading ? (
          <p role="status" className="dashboard__vacio">
            Cargando…
          </p>
        ) : muro.length === 0 ? (
          <p className="dashboard__vacio">Todavía no hay reconocimientos publicados.</p>
        ) : (
          restoFeed.length > 0 && (
            <div className="dashboard__feed">
              {restoFeed.map((r, indice) => (
                <article
                  key={r.id}
                  className="dashboard__post"
                  style={{ background: r.color, animationDelay: `${indice * 60}ms` }}
                >
                  <div className="dashboard__post-header">
                    <span className="dashboard__avatar">{iniciales(r.autorNombre)}</span>
                    <div className="dashboard__post-info">
                      <p className="dashboard__post-nombre">
                        {r.autorNombre} <span className="dashboard__post-flecha">→</span> {r.destinatarioNombre}
                      </p>
                      <span className="dashboard__post-fecha">{tiempoRelativo(r.creadoEn)}</span>
                    </div>
                    <span className="dashboard__post-icono" aria-hidden="true">
                      {r.icono}
                    </span>
                  </div>
                  <p className="dashboard__post-mensaje">{r.mensaje}</p>
                </article>
              ))}
            </div>
          )
        )}

        <form className="dashboard__compositor" onSubmit={handleEnviar}>
          <span className="dashboard__avatar dashboard__avatar--propio">
            {colaborador ? iniciales(colaborador.nombre) : "?"}
          </span>

          <div className="dashboard__compositor-campos">
            <select
              className="dashboard__compositor-select"
              value={destinatarioId}
              onChange={(e) => setDestinatarioId(e.target.value)}
            >
              <option value="">¿A quién quieres reconocer?</option>
              {destinatarios.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre} — {c.areaNombre}
                </option>
              ))}
            </select>
            <input
              type="text"
              className="dashboard__compositor-input"
              placeholder="Escribe algo lindo..."
              value={mensaje}
              onChange={(e) => setMensaje(e.target.value)}
            />
          </div>

          <div className="dashboard__compositor-colores">
            {PALETA_COLORES.map((c) => (
              <button
                key={c}
                type="button"
                className={`dashboard__color ${color === c ? "dashboard__color--activo" : ""}`}
                style={{ background: c }}
                onClick={() => setColor(c)}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>

          <button type="submit" className="dashboard__enviar" disabled={enviando}>
            {enviando ? "Enviando…" : "Enviar"}
          </button>
        </form>

        {exito && (
          <p role="status" className="dashboard__exito">
            {exito}
          </p>
        )}
      </div>
    </main>
  );
}