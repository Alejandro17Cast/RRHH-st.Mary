import { useMemo, useState } from "react";
import { obtenerSemanaSanta } from "../../../utils/semanaSanta";
import { aFechaISO } from "../../../utils/format";
import "./CalendarioPersonal.css";

type RangoFechas = { fecha_inicio: string; fecha_fin: string };
type Feriado = { fecha: string; nombre: string };

const DIAS_SEMANA = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function aIso(fecha: Date) {
  return aFechaISO(fecha);
}

function estaEnRango(fecha: Date, inicio: string, fin: string) {
  const f = aIso(fecha);
  return f >= inicio && f <= fin;
}

type Props = {
  solicitudesAprobadas: RangoFechas[];
  feriados: Feriado[];
};

export function CalendarioPersonal({ solicitudesAprobadas, feriados }: Props) {
  const [mesActual, setMesActual] = useState(() => {
    const hoy = new Date();
    return new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  });

  const hoyIso = useMemo(() => aIso(new Date()), []);

  const feriadosPorFecha = useMemo(() => {
    const mapa = new Map(feriados.map((f) => [f.fecha, f.nombre]));
    for (const { fecha, nombre } of obtenerSemanaSanta(mesActual.getFullYear())) {
      mapa.set(fecha, nombre);
    }
    return mapa;
  }, [feriados, mesActual]);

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

      <div className="calendario__weekdays">
        {DIAS_SEMANA.map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>

      <div className="calendario__grid">
        {dias.map((dia, i) => {
          if (!dia) return <span key={i} className="calendario__dia calendario__dia--vacia" />;

          const iso = aIso(dia);
          const enVacaciones = solicitudesAprobadas.some((s) =>
            estaEnRango(dia, s.fecha_inicio, s.fecha_fin)
          );
          const nombreFeriado = feriadosPorFecha.get(iso);
          const esHoy = iso === hoyIso;

          return (
            <span
              key={i}
              className={`calendario__dia ${enVacaciones ? "calendario__dia--vacaciones" : ""}`}
              title={nombreFeriado}
            >
              <span className={`calendario__numero ${esHoy ? "calendario__numero--hoy" : ""}`}>
                {dia.getDate()}
              </span>
              {nombreFeriado && <span className="calendario__punto-feriado" aria-hidden="true" />}
            </span>
          );
        })}
      </div>

      <p className="calendario__leyenda">
        <span className="calendario__muestra calendario__muestra--vacaciones" /> Vacaciones aprobadas
        <span className="calendario__muestra calendario__muestra--feriado" /> Feriado nacional
      </p>
    </div>
  );
}