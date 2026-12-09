// Feriados nacionales de Nicaragua que caen en la misma fecha todos los años
// (a diferencia de Jueves/Viernes Santo, que dependen de la Pascua — ver
// semanaSanta.ts). Se calculan para cualquier año, sin necesidad de guardarlos
// en la tabla `feriados` cada vez.
//
// No incluye los feriados declarados "nuevos" en 2026 (Natalicio de Rubén
// Darío, Reconciliación y Paz, homenaje a Sandino, homenaje a Carlos Fonseca)
// porque todavía no se sabe si se repiten en años futuros — esos siguen
// viviendo en la tabla `feriados` y se agregan a mano año por año.
const FERIADOS_FIJOS: { mes: number; dia: number; nombre: string }[] = [
  { mes: 1, dia: 1, nombre: "Año Nuevo" },
  { mes: 5, dia: 1, nombre: "Día Internacional de los Trabajadores" },
  { mes: 5, dia: 30, nombre: "Día de las Madres" },
  { mes: 9, dia: 14, nombre: "Batalla de San Jacinto" },
  { mes: 9, dia: 15, nombre: "Independencia de Centroamérica" },
  { mes: 12, dia: 8, nombre: "Inmaculada Concepción de María" },
  { mes: 12, dia: 25, nombre: "Navidad" },
];

export function obtenerFeriadosFijos(anio: number): { fecha: string; nombre: string }[] {
  return FERIADOS_FIJOS.map(({ mes, dia, nombre }) => ({
    fecha: `${anio}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`,
    nombre,
  }));
}