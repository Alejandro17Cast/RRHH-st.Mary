// src/components/iconos.tsx
//
// Iconos de línea compartidos por las páginas del portal, dibujados a mano
// con el mismo trazo que Sidebar.tsx (viewBox 24x24, stroke=currentColor,
// strokeWidth=2) para no mezclar estilos de icono dentro del portal.

export function IconoResumen() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="3" width="8" height="5" rx="1.5" />
      <rect x="13" y="12" width="8" height="9" rx="1.5" />
      <rect x="3" y="15" width="8" height="6" rx="1.5" />
    </svg>
  );
}

export function IconoAprobacion() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3l7 3v5c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3Z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

export function IconoSolicitudes() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M14 3v4a1 1 0 0 0 1 1h4" />
      <path d="M17 21H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7l5 5v11a2 2 0 0 1-2 2Z" />
      <path d="M8 13h8M8 17h5" />
    </svg>
  );
}

export function IconoAjuste() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 7h10M17 7h3" />
      <circle cx="14" cy="7" r="2.3" />
      <path d="M4 17h3M10 17h10" />
      <circle cx="7" cy="17" r="2.3" />
    </svg>
  );
}

export function IconoSubsidio() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 7v10M7 12h10" />
      <circle cx="12" cy="12" r="9" />
    </svg>
  );
}

export function IconoColaboradores() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="9" cy="8" r="3" />
      <path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6" />
      <circle cx="18" cy="9" r="2.5" />
      <path d="M15.5 14c2.5.3 4.5 2.3 4.5 6" />
    </svg>
  );
}

export function IconoEvaluaciones() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M9 11l3 3L22 4" />
      <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
    </svg>
  );
}

export function IconoAdvertencia() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M12 3.5 21.5 20h-19L12 3.5Z" />
      <path d="M12 10v4M12 17h.01" />
    </svg>
  );
}

export function IconoCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 12l5 5L20 6" />
    </svg>
  );
}

export function IconoVacio() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
      <path d="M3 10.5 6 4h12l3 6.5" />
      <path d="M3 10.5h5.5l1 2.5h5l1-2.5H21V18a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7.5Z" />
    </svg>
  );
}

export function IconoOrden({ activo, direccion }: { activo: boolean; direccion: "asc" | "desc" }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      className={`rrhh__icono-orden ${activo ? "rrhh__icono-orden--activo" : ""} ${
        activo && direccion === "desc" ? "rrhh__icono-orden--desc" : ""
      }`}
    >
      <path d="M7 10l5-5 5 5M7 14l5 5 5-5" />
    </svg>
  );
}

export function IconoCalendario() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

export function IconoFlechaIzquierda() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </svg>
  );
}

export function IconoAusente() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3.5 2" />
    </svg>
  );
}

export function IconoCerrar() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M6 6l12 12M18 6L6 18" />
    </svg>
  );
}

export function IconoNota() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 4h12l4 4v12H4Z" />
      <path d="M16 4v4h4" />
      <path d="M8 12h8M8 16h5" />
    </svg>
  );
}

export function IconoHistorial() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v4.5h4.5" />
      <path d="M12 8v4l3 2" />
    </svg>
  );
}

export function IconoDelegar() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 7h11l-3-3M20 17H9l3 3" />
    </svg>
  );
}
