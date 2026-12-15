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
