import { useMemo, useState } from "react";
type RangoFechas = { fecha_inicio: string; fecha_fin: string };
import "./CalendarioPersonal.css";

const DIAS_SEMANA = ["D", "L", "M", "M", "J", "V", "S"];
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function estaEnRango(fecha: Date, inicio: string, fin: string) {
  const f = fecha.toISOString().slice(0, 10);
  return f >= inicio && f <= fin;
}

export function CalendarioPersonal({ solicitudesAprobadas }: { solicitudesAprobadas: RangoFechas[] }) {
  const [mesActual, setMesActual] = useState(() => {
    const hoy = new Date();
    return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  });

  const dias = useMemo(() => {
    const anio = mesActual.getFullYear();
    const mes = mesActual.getMonth();
    const primerDia = new Date(anio, mes, 1);
    const ultimoDia = new Date(anio, mes + 1, 0);
    const inicioOffset = primerDia.getDay();

    const celdas: (Date | null)[] = [];
    for (let i = 0; i < inicioOffset; i++) celdas.push(null);
    for (let d = 1; d <= ultimoDia.getDate(); d++) celdas.push(new Date(anio, mes, d));
    return celdas;
  }, [mesActual]);

  function cambiarMes(delta: number) {
    setMesActual((actual) => new Date(actual.getFullYear(), actual.getMonth() + delta, 1));
  }

  return (
    <div className="calendario">
      <div className="calendario__header">
        <button type="button" onClick={() => cambiarMes(-1)} aria-label="Mes anterior">‹</button>
        <span>
          {MESES[mesActual.getMonth()]} {mesActual.getFullYear()}
        </span>
        <button type="button" onClick={() => cambiarMes(1)} aria-label="Mes siguiente">›</button>
      </div>

      <div className="calendario__grid calendario__grid--encabezado">
        {DIAS_SEMANA.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="calendario__grid">
        {dias.map((dia, i) => {
          if (!dia) return <span key={i} />;

          const enVacaciones = solicitudesAprobadas.some((s) =>
            estaEnRango(dia, s.fecha_inicio, s.fecha_fin)
          );

          return (
            <span key={i} className={`calendario__dia ${enVacaciones ? "calendario__dia--vacaciones" : ""}`}>
              {dia.getDate()}
            </span>
          );
        })}
      </div>

      <p className="calendario__leyenda">
        <span className="calendario__muestra" /> Vacaciones aprobadas
      </p>
    </div>
  );
}