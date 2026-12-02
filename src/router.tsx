import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./auth/LoginPage";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { AppLayout } from "./layouts/AppLayout";
import { DashboardPage } from "./features/dashboard/pages/DashboardPage";
import { VacacionesPage } from "./features/vacaciones/pages/VacacionesPage";
import { FormularioSolicitudPage } from "./features/formulario/pages/FormularioSolicitudPage";
import { EquipoPage } from "./features/equipo/pages/EquipoPage";
import { RRHHPage } from "./features/rrhh/pages/RRHHPage";

export function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />

      <Route
        element={
          <ProtectedRoute>
            <AppLayout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/vacaciones" element={<VacacionesPage />} />
        <Route path="/solicitudes/nueva" element={<FormularioSolicitudPage />} />
        <Route path="/equipo" element={<EquipoPage />} />
        <Route path="/rrhh" element={<RRHHPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}