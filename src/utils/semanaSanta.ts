// Calcula el Domingo de Resurrección para cualquier año (calendario gregoriano,
// algoritmo de Meeus/Jones/Butcher). Jueves y Viernes Santo son fechas fijas
// relativas a ese domingo (-3 y -2 días), así que se derivan sin necesidad de
// guardarlas a mano año por año.
export function calcularDomingoResurreccion(anio: number): Date {
  const a = anio % 19;
  const b = Math.floor(anio / 100);
  const c = anio % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(anio, mes - 1, dia);
}

function aIso(fecha: Date) {
  return fecha.toISOString().slice(0, 10);
}

function restarDias(fecha: Date, dias: number) {
  const copia = new Date(fecha);
  copia.setDate(copia.getDate() - dias);
  return copia;
}

/** Jueves y Viernes Santo de un año dado, calculados (no almacenados). */
export function obtenerSemanaSanta(anio: number): { fecha: string; nombre: string }[] {
  const domingo = calcularDomingoResurreccion(anio);
  return [
    { fecha: aIso(restarDias(domingo, 3)), nombre: "Jueves Santo" },
    { fecha: aIso(restarDias(domingo, 2)), nombre: "Viernes Santo" },
  ];
}