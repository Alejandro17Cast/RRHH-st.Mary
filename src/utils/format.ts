const formatter = new Intl.NumberFormat("es-NI", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 2,
});

export function formatDias(valor: number) {
  return formatter.format(valor);
}

/**
 * Convierte una fecha de la base de datos a Date sin correrla de día.
 * `new Date("2027-01-11")` se interpreta en UTC y en Nicaragua (UTC-6) cae en
 * el 10 de enero; por eso las fechas sin hora se leen como hora local.
 */
export function leerFecha(valor: string): Date {
  return new Date(/^\d{4}-\d{2}-\d{2}$/.test(valor) ? `${valor}T00:00:00` : valor);
}

export function formatFecha(valor: string): string {
  return leerFecha(valor).toLocaleDateString("es-NI");
}

/**
 * Fecha "YYYY-MM-DD" según la hora local. No usar `toISOString().slice(0, 10)`:
 * da la fecha en UTC, que en Nicaragua ya es "mañana" desde las 6:00 p. m.
 */
export function aFechaISO(fecha: Date = new Date()): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

/**
 * Fecha "YYYY-MM-DD" de "hoy" según la hora de Nicaragua (America/Managua),
 * sin importar la zona horaria del dispositivo de quien mira la pantalla.
 * El resto del sistema (cron jobs, saldo_de_mi_equipo) ya calcula "hoy" así
 * del lado del servidor; esta es la versión del lado del cliente para no
 * depender del reloj/zona del navegador (útil para quien viaja o tiene el
 * dispositivo mal configurado).
 */
export function fechaHoyNicaragua(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Managua",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
