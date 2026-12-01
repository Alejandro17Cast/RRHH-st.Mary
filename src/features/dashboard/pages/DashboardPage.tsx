import { Link } from "react-router-dom";
import { useSession } from "../../../auth/AuthProvider";
import "./DashboardPage.css";

const ROL_LABEL: Record<string, string> = {
  RRHH: "Encargada de Recursos Humanos",
  ENCARGADO_AREA: "Encargado de área",
  PERSONAL: "Personal",
};

export function DashboardPage() {
  const { colaborador, signOut } = useSession();

  return (
    <main className="dashboard">
      <header className="dashboard__header">
        <div>
          <p className="dashboard__subtitle">Recursos Humanos · St. Mary School</p>
          <h1 className="dashboard__title">Hola, {colaborador?.nombre}</h1>
          <p className="dashboard__subtitle">
            {colaborador?.rol ? ROL_LABEL[colaborador.rol] ?? colaborador.rol : ""}
          </p>
        </div>
        <button type="button" className="dashboard__signout" onClick={() => void signOut()}>
          Cerrar sesión
        </button>
      </header>

            <section className="dashboard__card">
        <p>Módulos disponibles:</p>
        <Link to="/vacaciones" className="dashboard__modulo">
          Vacaciones
        </Link>
      </section>
    </main>
  );
}