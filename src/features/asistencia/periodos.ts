// src/features/asistencia/periodos.ts
//
// Cálculo de rangos de fecha para las pestañas de reporte (día, semana, mes,
// trimestre, semestre, año) — mismo espíritu que los filtros de "Reportes",
// pero con más granularidad porque la asistencia se mide todos los días.

export type Rango = { desde: string; hasta: string };

function formatearISO(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

export function hoyISO(): string {
  return formatearISO(new Date());
}

/** valor tipo <input type="week"> ("2026-W50") → lunes a domingo de esa semana ISO. */
export function rangoSemana(valorSemana: string): Rango {
  const [anioStr, semanaStr] = valorSemana.split("-W");
  const anio = Number(anioStr);
  const semana = Number(semanaStr);

  const cuatroDeEnero = new Date(anio, 0, 4);
  const diaSemanaCuatro = cuatroDeEnero.getDay() || 7;
  const lunesSemana1 = new Date(cuatroDeEnero);
  lunesSemana1.setDate(cuatroDeEnero.getDate() - diaSemanaCuatro + 1);

  const lunes = new Date(lunesSemana1);
  lunes.setDate(lunesSemana1.getDate() + (semana - 1) * 7);
  const domingo = new Date(lunes);
  domingo.setDate(lunes.getDate() + 6);

  return { desde: formatearISO(lunes), hasta: formatearISO(domingo) };
}

/** Semana ISO ("AAAA-Www") que contiene una fecha dada. */
export function semanaDe(fechaISO: string): string {
  const fecha = new Date(`${fechaISO}T00:00:00`);
  const diaSemana = fecha.getDay() || 7;
  const jueves = new Date(fecha);
  jueves.setDate(fecha.getDate() - diaSemana + 4);
  const primerDeAnio = new Date(jueves.getFullYear(), 0, 1);
  const semana = Math.ceil(((jueves.getTime() - primerDeAnio.getTime()) / 86400000 + 1) / 7);
  return `${jueves.getFullYear()}-W${String(semana).padStart(2, "0")}`;
}

/** valor tipo <input type="month"> ("2026-12") → primer y último día del mes. */
export function rangoMes(valorMes: string): Rango {
  const [anio, mes] = valorMes.split("-").map(Number);
  const desde = new Date(anio, mes - 1, 1);
  const hasta = new Date(anio, mes, 0);
  return { desde: formatearISO(desde), hasta: formatearISO(hasta) };
}

export function mesDe(fechaISO: string): string {
  return fechaISO.slice(0, 7);
}

export function rangoTrimestre(anio: number, trimestre: number): Rango {
  const mesInicio = (trimestre - 1) * 3;
  const desde = new Date(anio, mesInicio, 1);
  const hasta = new Date(anio, mesInicio + 3, 0);
  return { desde: formatearISO(desde), hasta: formatearISO(hasta) };
}

export function rangoSemestre(anio: number, semestre: number): Rango {
  const mesInicio = semestre === 1 ? 0 : 6;
  const desde = new Date(anio, mesInicio, 1);
  const hasta = new Date(anio, mesInicio + 6, 0);
  return { desde: formatearISO(desde), hasta: formatearISO(hasta) };
}

export function rangoAnio(anio: number): Rango {
  return { desde: `${anio}-01-01`, hasta: `${anio}-12-31` };
}
