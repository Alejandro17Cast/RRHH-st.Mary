// src/layouts/Sidebar.tsx
import { useEffect, useState } from "react";
import { NavLink, useLocation } from "react-router-dom";
import { useSession } from "../auth/AuthProvider";
import "./Sidebar.css";

const ROL_LABEL: Record<string, string> = {
  RRHH: "Encargada de RRHH",
  ENCARGADO_AREA: "Encargado de área",
  PERSONAL: "Personal",
};

const MODULOS = [
  {
    to: "/dashboard",
    label: "Inicio",
    roles: ["RRHH", "ENCARGADO_AREA", "PERSONAL"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 11l9-7 9 7" />
        <path d="M5 10v9a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1v-9" />
      </svg>
    ),
  },
  {
    to: "/vacaciones",
    label: "Vacaciones",
    roles: ["RRHH", "ENCARGADO_AREA", "PERSONAL"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="5" width="18" height="16" rx="2" />
        <path d="M16 3v4M8 3v4M3 10h18" />
      </svg>
    ),
  },
  {
    to: "/solicitudes/nueva",
    label: "Nueva solicitud",
    roles: ["RRHH", "ENCARGADO_AREA", "PERSONAL"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14 3v4a1 1 0 0 0 1 1h4" />
        <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2Z" />
        <path d="M12 11v6M9 14h6" />
      </svg>
    ),
  },
  {
    to: "/rrhh",
    label: "Panel RRHH",
    roles: ["RRHH"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 3v18h18" />
        <path d="M7 15l4-6 4 3 5-8" />
      </svg>
    ),
  },
  {
    to: "/reportes",
    label: "Reportes",
    roles: ["RRHH"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M4 20V10M12 20V4M20 20v-7" />
      </svg>
    ),
  },
  // Asistencia desactivada temporalmente — ver nota en router.tsx.
  {
    to: "/equipo",
    label: "Mi equipo",
    roles: ["RRHH", "ENCARGADO_AREA"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="9" cy="8" r="3" />
        <path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6" />
        <circle cx="18" cy="9" r="2.5" />
        <path d="M15.5 14c2.5.3 4.5 2.3 4.5 6" />
      </svg>
    ),
  },
  {
    to: "/evaluacion",
    label: "Evaluación",
    roles: ["RRHH", "ENCARGADO_AREA", "PERSONAL"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
    ),
  },
  {
    to: "/reconocimientos",
    label: "Reconocimientos",
    roles: ["RRHH", "ENCARGADO_AREA", "PERSONAL"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M12 2l2.4 7.2H22l-6 4.4 2.3 7.2L12 16.4l-6.3 4.4 2.3-7.2-6-4.4h7.6z" />
      </svg>
    ),
  },
    {
    to: "/reglamento",
    label: "Reglamento Interno",
    roles: ["RRHH", "ENCARGADO_AREA", "PERSONAL"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M14 3v4a1 1 0 0 0 1 1h4" />
        <path d="M6 21a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8l5 5v11a2 2 0 0 1-2 2Z" />
        <path d="M8 13h8M8 17h5" />
      </svg>
    ),
  },
  {
    to: "/mi-cuenta",
    label: "Mi cuenta",
    roles: ["RRHH", "ENCARGADO_AREA", "PERSONAL"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4.4 3.6-8 8-8s8 3.6 8 8" />
      </svg>
    ),
  },

  {
    to: "/configuracion",
    label: "Configuración",
    roles: ["RRHH"],
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
      </svg>
    ),
  },
];

function leerPreferencia() {
  try {
    return localStorage.getItem("stm-sidebar-colapsado") === "1";
  } catch {
    return false;
  }
}

export function Sidebar() {
  const { colaborador, signOut } = useSession();
  const [colapsado, setColapsado] = useState(leerPreferencia);
  const [menuMovilAbierto, setMenuMovilAbierto] = useState(false);
  const location = useLocation();

  useEffect(() => {
    try {
      localStorage.setItem("stm-sidebar-colapsado", colapsado ? "1" : "0");
    } catch {
      // Si el navegador bloquea localStorage, simplemente no se recuerda la preferencia.
    }
  }, [colapsado]);

  // Cierra el panel móvil cada vez que se navega a otra pantalla.
  useEffect(() => {
    setMenuMovilAbierto(false);
  }, [location.pathname]);

  // Bloquea el scroll de fondo mientras el panel móvil está abierto.
  useEffect(() => {
    document.body.style.overflow = menuMovilAbierto ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuMovilAbierto]);

  // Alto real visible, para el panel móvil. En Safari/iOS, `100vh` se basa en
  // el viewport más grande (como si la barra de direcciones estuviera
  // oculta) y `100dvh` ha tenido fallas en versiones recientes al combinarse
  // con `position: fixed` -- el panel queda más alto que el área
  // efectivamente visible y el pie (nombre + cerrar sesión) termina oculto
  // detrás de la barra de direcciones. visualViewport.height sí refleja el
  // alto visible real en todo momento.
  useEffect(() => {
    function actualizarAltoVisible() {
      const alto = window.visualViewport?.height ?? window.innerHeight;
      document.documentElement.style.setProperty("--alto-visible", `${alto}px`);
    }

    actualizarAltoVisible();
    window.visualViewport?.addEventListener("resize", actualizarAltoVisible);
    window.addEventListener("resize", actualizarAltoVisible);
    window.addEventListener("orientationchange", actualizarAltoVisible);

    return () => {
      window.visualViewport?.removeEventListener("resize", actualizarAltoVisible);
      window.removeEventListener("resize", actualizarAltoVisible);
      window.removeEventListener("orientationchange", actualizarAltoVisible);
    };
  }, []);

  const modulosVisibles = MODULOS.filter(
    (modulo) => colaborador && modulo.roles.includes(colaborador.rol)
  );

  return (
    <>
      <header className="sidebar__barra-movil">
        <button
          type="button"
          className="sidebar__hamburguesa"
          onClick={() => setMenuMovilAbierto(true)}
          aria-label="Abrir menú"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 7h16M4 12h16M4 17h16" />
          </svg>
        </button>
        <img src="/logo-stmary.png" alt="St. Mary School" className="sidebar__logo" />
        <span className="sidebar__brand-text">Portal RRHH</span>
      </header>

      {menuMovilAbierto && (
        <div className="sidebar__fondo" onClick={() => setMenuMovilAbierto(false)} aria-hidden="true" />
      )}

      <aside
        className={`sidebar ${colapsado ? "sidebar--colapsado" : ""} ${
          menuMovilAbierto ? "sidebar--movil-abierto" : ""
        }`}
      >
        <div className="sidebar__top">
          <div className="sidebar__brand">
            <img src="/logo-stmary.png" alt="St. Mary School" className="sidebar__logo" />
            <span className="sidebar__brand-text">Portal RRHH</span>
          </div>

          <button
            type="button"
            className="sidebar__toggle"
            onClick={() => setColapsado((valor) => !valor)}
            aria-label={colapsado ? "Expandir menú" : "Contraer menú"}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {colapsado ? <path d="M9 6l6 6-6 6" /> : <path d="M15 6l-6 6 6 6" />}
            </svg>
          </button>

          <button
            type="button"
            className="sidebar__cerrar-movil"
            onClick={() => setMenuMovilAbierto(false)}
            aria-label="Cerrar menú"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* DIAGNÓSTICO TEMPORAL -- quitar apenas se resuelva el corte en iOS. */}
        <p
          style={{
            background: "#ff0000",
            color: "#ffffff",
            fontSize: "11px",
            padding: "6px",
            margin: 0,
            wordBreak: "break-all",
          }}
        >
          DEBUG: modulos={modulosVisibles.length} rol={colaborador?.rol ?? "null"} vv=
          {typeof window !== "undefined" ? (window.visualViewport?.height ?? "sin-vv") : "ssr"} ih=
          {typeof window !== "undefined" ? window.innerHeight : "ssr"}
        </p>

        <nav className="sidebar__nav">
          {modulosVisibles.map((modulo) => (
            <NavLink
              key={modulo.to}
              to={modulo.to}
              title={colapsado ? modulo.label : undefined}
              className={({ isActive }) =>
                `sidebar__item ${isActive ? "sidebar__item--activo" : ""}`
              }
            >
              {modulo.icon}
              <span>{modulo.label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar__footer">
          {colaborador?.fotoUrl ? (
            <img src={colaborador.fotoUrl} alt={colaborador.nombre} className="sidebar__avatar" />
          ) : (
            <span className="sidebar__avatar sidebar__avatar--inicial">
              {colaborador?.nombre?.charAt(0).toUpperCase() ?? "?"}
            </span>
          )}
          <div className="sidebar__usuario-datos">
            <p className="sidebar__usuario-nombre">{colaborador?.nombre}</p>
            <p className="sidebar__usuario-rol">
              {colaborador?.rol ? ROL_LABEL[colaborador.rol] ?? colaborador.rol : ""}
            </p>
          </div>
          <button
            type="button"
            className="sidebar__signout"
            title={colapsado ? "Cerrar sesión" : undefined}
            onClick={() => void signOut()}
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </>
  );
}