// src/auth/MfaChallenge.tsx
// Se muestra cuando ya hay sesión pero falta completar el segundo factor
// (currentLevel distinto de nextLevel). Bloquea el acceso al resto de la
// app hasta que se verifique el código.
import { useEffect, useState, type FormEvent } from "react";
import { listarFactoresTotp, verificarDesafioLogin } from "./mfa";
import { useSession } from "./AuthProvider";
import "./ProtectedRoute.css";

export function MfaChallenge() {
  const { refrescarAal, signOut } = useSession();
  const [factorId, setFactorId] = useState<string | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(true);
  const [verificando, setVerificando] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const factores = await listarFactoresTotp();
        const verificado = factores.find((f) => f.status === "verified");
        if (!verificado) {
          setError("No se encontró tu verificación en dos pasos. Contacta a RRHH.");
        } else {
          setFactorId(verificado.id);
        }
      } catch {
        setError("No se pudo cargar la verificación en dos pasos.");
      } finally {
        setCargando(false);
      }
    })();
  }, []);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!factorId) return;

    setVerificando(true);
    setError("");
    try {
      await verificarDesafioLogin(factorId, codigo);
      await refrescarAal();
    } catch {
      setError("Código incorrecto o expirado. Intenta de nuevo.");
    } finally {
      setVerificando(false);
      setCodigo("");
    }
  }

  if (cargando) {
    return <p role="status">Cargando…</p>;
  }

  return (
    <main className="sin-acceso">
      <h1>Verificación en dos pasos</h1>
      <p>Ingresa el código de 6 dígitos de tu aplicación de autenticación para continuar.</p>

      {factorId && (
        <form
          onSubmit={handleSubmit}
          style={{ display: "flex", flexDirection: "column", gap: "0.75rem", alignItems: "center" }}
        >
          <label htmlFor="mfa-codigo" className="sr-only">
            Código de verificación
          </label>
          <input
            id="mfa-codigo"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            value={codigo}
            onChange={(e) => setCodigo(e.target.value.replace(/\D/g, "").slice(0, 6))}
            autoFocus
            style={{
              fontSize: "1.5rem",
              letterSpacing: "0.4em",
              textAlign: "center",
              width: "9rem",
              padding: "0.5rem",
            }}
          />
          <button type="submit" className="sin-acceso__boton" disabled={verificando || codigo.length !== 6}>
            {verificando ? "Verificando…" : "Verificar"}
          </button>
        </form>
      )}

      {error && <p role="alert">{error}</p>}

      <button type="button" className="sin-acceso__boton" onClick={() => void signOut()}>
        Cerrar sesión
      </button>
    </main>
  );
}
