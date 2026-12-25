// src/features/cuenta/components/SeccionMfa.tsx
// Activación/baja de verificación en dos pasos (TOTP). Fase A: nadie está
// obligado todavía a activarla -- esto solo permite hacerlo. La exigencia
// real (bloquear a RRHH/Dirección sin ella, y pedirla en RLS) es aparte.
import { useEffect, useState, type FormEvent } from "react";
import {
  cancelarInscripcionTotp,
  confirmarInscripcionTotp,
  iniciarInscripcionTotp,
  listarFactoresTotp,
  type FactorTotp,
} from "../../../auth/mfa";
import { useSession } from "../../../auth/AuthProvider";

type InscripcionPendiente = { factorId: string; qrCode: string; secret: string };

function extraerMensaje(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

export function SeccionMfa() {
  const { refrescarAal } = useSession();

  const [factores, setFactores] = useState<FactorTotp[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [exito, setExito] = useState("");

  const [inscripcion, setInscripcion] = useState<InscripcionPendiente | null>(null);
  const [codigo, setCodigo] = useState("");
  const [procesando, setProcesando] = useState(false);

  const [confirmandoBaja, setConfirmandoBaja] = useState(false);

  async function cargar() {
    setCargando(true);
    setError("");
    try {
      setFactores(await listarFactoresTotp());
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar el estado de la verificación en dos pasos."));
    } finally {
      setCargando(false);
    }
  }

  useEffect(() => {
    void cargar();
  }, []);

  const factorVerificado = factores.find((f) => f.status === "verified") ?? null;

  async function handleActivar() {
    setProcesando(true);
    setError("");
    try {
      // Limpia cualquier intento abandonado antes de empezar uno nuevo.
      for (const pendiente of factores.filter((f) => f.status === "unverified")) {
        await cancelarInscripcionTotp(pendiente.id);
      }
      const nueva = await iniciarInscripcionTotp();
      setInscripcion(nueva);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo iniciar la activación."));
    } finally {
      setProcesando(false);
    }
  }

  async function handleConfirmar(event: FormEvent) {
    event.preventDefault();
    if (!inscripcion) return;

    setProcesando(true);
    setError("");
    try {
      await confirmarInscripcionTotp(inscripcion.factorId, codigo);
      setInscripcion(null);
      setCodigo("");
      setExito("Verificación en dos pasos activada.");
      await refrescarAal();
      await cargar();
      setTimeout(() => setExito(""), 4000);
    } catch (err) {
      setError(extraerMensaje(err, "Código incorrecto. Verifica la hora de tu teléfono e intenta de nuevo."));
    } finally {
      setProcesando(false);
    }
  }

  async function handleDesactivar() {
    if (!factorVerificado) return;
    setProcesando(true);
    setError("");
    try {
      await cancelarInscripcionTotp(factorVerificado.id);
      setConfirmandoBaja(false);
      await refrescarAal();
      await cargar();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo desactivar."));
    } finally {
      setProcesando(false);
    }
  }

  if (cargando) {
    return (
      <section className="cuenta__seccion">
        <h2>Verificación en dos pasos</h2>
        <p role="status">Cargando…</p>
      </section>
    );
  }

  return (
    <section className="cuenta__seccion">
      <h2>Verificación en dos pasos</h2>

      {error && (
        <p role="alert" className="cuenta__error">
          {error}
        </p>
      )}
      {exito && (
        <p role="status" className="cuenta__exito">
          {exito}
        </p>
      )}

      {factorVerificado && !confirmandoBaja && (
        <>
          <p className="cuenta__ayuda">✅ Activada. Cada vez que inicies sesión te pedirá un código de tu app de autenticación.</p>
          <button type="button" className="cuenta__boton-secundario" onClick={() => setConfirmandoBaja(true)} disabled={procesando}>
            Desactivar
          </button>
        </>
      )}

      {factorVerificado && confirmandoBaja && (
        <>
          <p role="alert" className="cuenta__error">
            Si la desactivas, tu cuenta quedará protegida solo con tu contraseña. ¿Confirmas?
          </p>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" className="cuenta__boton-principal" onClick={() => void handleDesactivar()} disabled={procesando}>
              {procesando ? "Desactivando…" : "Sí, desactivar"}
            </button>
            <button type="button" className="cuenta__boton-secundario" onClick={() => setConfirmandoBaja(false)} disabled={procesando}>
              Cancelar
            </button>
          </div>
        </>
      )}

      {!factorVerificado && !inscripcion && (
        <>
          <p className="cuenta__ayuda">No está activada. Necesitas una app de autenticación (Google Authenticator, Authy, etc.).</p>
          <button type="button" className="cuenta__boton-principal" onClick={() => void handleActivar()} disabled={procesando}>
            {procesando ? "Preparando…" : "Activar verificación en dos pasos"}
          </button>
        </>
      )}

      {!factorVerificado && inscripcion && (
        <form className="cuenta__form" onSubmit={handleConfirmar}>
          <p className="cuenta__ayuda">Escanea este código con tu app de autenticación:</p>
          <img src={inscripcion.qrCode} alt="Código QR para activar la verificación en dos pasos" style={{ width: "10rem", height: "10rem" }} />
          <p className="cuenta__ayuda">
            ¿No puedes escanear? Ingresa esta clave manualmente: <code>{inscripcion.secret}</code>
          </p>

          <label className="cuenta__campo">
            Código de 6 dígitos
            <input
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
            />
          </label>

          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="submit" className="cuenta__boton-principal" disabled={procesando || codigo.length !== 6}>
              {procesando ? "Confirmando…" : "Confirmar"}
            </button>
            <button type="button" className="cuenta__boton-secundario" onClick={() => setInscripcion(null)} disabled={procesando}>
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  );
}
