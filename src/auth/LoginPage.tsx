import { useState, type FormEvent } from "react";
import { Navigate } from "react-router-dom";
import { supabase } from "../lib/supabase";
import { useSession } from "./AuthProvider";
import "./LoginPage.css";

export function LoginPage() {
  const { session } = useSession();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  if (session) {
    return <Navigate to="/dashboard" replace />;
  }

  async function handleSubmit(event: FormEvent) {
  event.preventDefault();
  setLoading(true);
  setError("");

  try {
    const { error } = await supabase.auth.signInWithPassword({ email, password });

    if (error) {
      setError("Correo o contraseña incorrectos.");
    }
  } catch {
    setError("No se pudo conectar. Revisa tu conexión a internet e intenta de nuevo.");
  } finally {
    setLoading(false);
  }
}

  return (
    <main className="login">
      <form onSubmit={handleSubmit} className="login__card">
        <div className="login__logo">
          <img src="/logo-stmary.png" alt="St. Mary School" />
        </div>

        <h1 className="login__title">Portal RRHH</h1>
        <p className="login__subtitle">St. Mary School</p>

        <div className="login__field">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
          </svg>
          <label htmlFor="email" className="sr-only">Correo institucional</label>
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            placeholder="Correo institucional"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>

        <div className="login__field">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="5" y="11" width="14" height="9" rx="2" />
            <path d="M8 11V7a4 4 0 0 1 8 0v4" />
          </svg>
          <label htmlFor="password" className="sr-only">Contraseña</label>
          <input
            id="password"
            type="password"
            required
            autoComplete="current-password"
            placeholder="Contraseña"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>

        {error && <p role="alert" className="login__error">{error}</p>}

        <button type="submit" className="login__submit" disabled={loading}>
          {loading ? "Ingresando…" : "Iniciar sesión"}
        </button>
      </form>
    </main>
  );
}