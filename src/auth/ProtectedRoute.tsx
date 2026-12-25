// src/auth/ProtectedRoute.tsx
import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useSession } from "./AuthProvider";
import { MfaChallenge } from "./MfaChallenge";
import "./ProtectedRoute.css";
import "./CuentaDesactivada.css";

type Rol = "RRHH" | "ENCARGADO_AREA" | "PERSONAL";

export function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: Rol[] }) {
  const { session, colaborador, loading, error, signOut, aal } = useSession();

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (aal && aal.nextLevel === "aal2" && aal.currentLevel !== "aal2") {
    return <MfaChallenge />;
  }

  if (colaborador && !colaborador.activo) {
    return (
      <main className="cuenta-desactivada">
        <div className="cuenta-desactivada__tarjeta">
          <img src="/logo-stmary.png" alt="St. Mary School" className="cuenta-desactivada__logo" />
          <span className="cuenta-desactivada__icono" aria-hidden="true">
            🔒
          </span>
          <h1>Tu cuenta no está activa</h1>
          <p>
            Tu usuario en el sistema de Recursos Humanos de St. Mary School está marcado como
            inactivo, así que no puedes entrar por ahora.
          </p>
          <p className="cuenta-desactivada__ayuda">
            Si crees que esto es un error, acércate o comunícate con el/la encargado(a) de
            Recursos Humanos.
          </p>
          <button type="button" className="cuenta-desactivada__boton" onClick={() => void signOut()}>
            Cerrar sesión
          </button>
        </div>
      </main>
    );
  }

  if (error || !colaborador) {
    return (
      <main className="sin-acceso">
        <h1>No se pudo cargar tu cuenta</h1>
        <p role="alert">{error ?? "No se encontró tu perfil de colaborador."}</p>
        <button type="button" className="sin-acceso__boton" onClick={() => void signOut()}>
          Cerrar sesión
        </button>
      </main>
    );
  }

  if (roles && !roles.includes(colaborador.rol as Rol)) {
    return (
      <main className="sin-acceso">
        <h1>No tienes acceso a esta sección</h1>
        <p>
          Esta parte del sistema está reservada para otro rol. Si crees que esto es un error, contacta a
          Recursos Humanos.
        </p>
      </main>
    );
  }

  return <>{children}</>;
}