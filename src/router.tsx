// src/router.tsx
import { Navigate, Route, Routes } from "react-router-dom";
import { LoginPage } from "./auth/LoginPage";
import { ProtectedRoute } from "./auth/ProtectedRoute";
import { AppLayout } from "./layouts/AppLayout";
import { DashboardPage } from "./features/dashboard/pages/DashboardPage";
import { VacacionesPage } from "./features/vacaciones/pages/VacacionesPage";
import { FormularioSolicitudPage } from "./features/formulario/pages/FormularioSolicitudPage";
import { EquipoPage } from "./features/equipo/pages/EquipoPage";
import { RRHHPage } from "./features/rrhh/pages/RRHHPage";
import { ConfiguracionPage } from "./features/configuracion/pages/ConfiguracionPage";
import { CalendarioColegioPage } from "./features/rrhh/pages/CalendarioColegioPage";
import { DetalleColaboradorPage } from "./features/rrhh/pages/DetalleColaboradorPage";
import { ReconocimientosPage } from "./features/reconocimientos/pages/ReconocimientosPage";
import { ColaboradoresPage } from "./features/colaboradores/pages/ColaboradoresPage";
import { ReportesPage } from "./features/reportes/pages/ReportesPage";
import { MiCuentaPage } from "./features/cuenta/pages/MiCuentaPage";
// Asistencia desactivada temporalmente a pedido de RRHH (código intacto en
// src/features/asistencia, solo se quitó del router y del menú).
// import { AsistenciaPage } from "./features/asistencia/pages/AsistenciaPage";
import { EvaluacionPage } from "./features/evaluacion/pages/EvaluacionPage";
import { ReglamentoPage } from "./features/reglamento/pages/ReglamentoPage";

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
        <Route path="/evaluacion" element={<EvaluacionPage />} />
        <Route path="/solicitudes/nueva" element={<FormularioSolicitudPage />} />
        <Route
          path="/equipo"
          element={
            <ProtectedRoute roles={["RRHH", "ENCARGADO_AREA"]}>
              <EquipoPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/rrhh"
          element={
            <ProtectedRoute roles={["RRHH"]}>
              <RRHHPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/reportes"
          element={
            <ProtectedRoute roles={["RRHH"]}>
              <ReportesPage />
            </ProtectedRoute>
          }
        />
        {/* Asistencia desactivada temporalmente — ver nota junto al import. */}
        <Route
          path="/configuracion"
          element={
            <ProtectedRoute roles={["RRHH"]}>
              <ConfiguracionPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/calendario-colegio"
          element={
            <ProtectedRoute roles={["RRHH"]}>
              <CalendarioColegioPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/colaboradores"
          element={
            <ProtectedRoute roles={["RRHH"]}>
              <ColaboradoresPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/colaboradores/:id"
          element={
            <ProtectedRoute roles={["RRHH"]}>
              <DetalleColaboradorPage />
            </ProtectedRoute>
          }
        />
        <Route path="/reconocimientos" element={<ReconocimientosPage />} />
        <Route path="/reglamento" element={<ReglamentoPage />} />
        <Route path="/mi-cuenta" element={<MiCuentaPage />} />
        
        
       </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}