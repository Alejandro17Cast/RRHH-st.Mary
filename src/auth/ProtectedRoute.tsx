import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useSession } from "./AuthProvider";
import "./ProtectedRoute.css";

type Rol = "RRHH" | "ENCARGADO_AREA" | "PERSONAL";

export function ProtectedRoute({ children, roles }: { children: ReactNode; roles?: Rol[] }) {
  const { session, colaborador, loading, error } = useSession();

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (error || !colaborador?.activo) {
    return <p role="alert">{error ?? "Tu cuenta está desactivada."}</p>;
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