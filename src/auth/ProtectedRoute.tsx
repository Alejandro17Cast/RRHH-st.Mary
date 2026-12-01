import type { ReactNode } from "react";
import { Navigate } from "react-router-dom";
import { useSession } from "./AuthProvider";

export function ProtectedRoute({ children }: { children: ReactNode }) {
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

  return <>{children}</>;
}