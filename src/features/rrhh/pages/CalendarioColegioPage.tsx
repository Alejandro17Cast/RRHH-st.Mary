import { useEffect, useMemo, useState } from "react";
import { obtenerVacacionesAprobadasColegio, type AusenciaColegio } from "../api";
import "./CalendarioColegioPage.css";

function seSolapan(aInicio: string, aFin: string, bInicio: string, bFin: string) {
  return !(aFin < bInicio || aInicio > bFin);
}

export function CalendarioColegioPage() {
  const [ausencias, setAusencias] = useState<AusenciaColegio[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filtroArea, setFiltroArea] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");

  useEffect(() => {
    async function cargar() {
      try {
        const data = await obtenerVacacionesAprobadasColegio();
        setAusencias(data);
      } catch {
        setError("No se pudo cargar el calendario del colegio.");
      } finally {
        setLoading(false);
      }
    }
    void cargar();
  }, []);

  const areas = useMemo(() => Array.from(new Set(ausencias.map((a) => a.areaNombre))).sort(), [ausencias]);
  const tipos = useMemo(
    () => Array.from(new Set(ausencias.map((a) => a.tipoPersonalNombre))).sort(),
    [ausencias]
  );

  const filtradas = useMemo(() => {
    let lista = ausencias;
    if (filtroArea) lista = lista.filter((a) => a.areaNombre === filtroArea);
    if (filtroTipo) lista = lista.filter((a) => a.tipoPersonalNombre === filtroTipo);
    return lista;
  }, [ausencias, filtroArea, filtroTipo]);

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  const hoy = new Date();
  const hoyStr = hoy.toISOString().slice(0, 10);

  const inicioSemana = new Date(hoy);
  inicioSemana.setDate(hoy.getDate() - hoy.getDay());
  const finSemana = new Date(inicioSemana);
  finSemana.setDate(inicioSemana.getDate() + 6);

  const inicioMes = new Date(hoy.getFullYear(), hoy.getMonth(), 1);
  const finMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);

  const fueraHoy = filtradas.filter((a) => hoyStr >= a.fechaInicio && hoyStr <= a.fechaFin);
  const fueraSemana = filtradas.filter((a) =>
    seSolapan(
      a.fechaInicio,
      a.fechaFin,
      inicioSemana.toISOString().slice(0, 10),
      finSemana.toISOString().slice(0, 10)
    )
  );
  const fueraMes = filtradas.filter((a) =>
    seSolapan(a.fechaInicio, a.fechaFin, inicioMes.toISOString().slice(0, 10), finMes.toISOString().slice(0, 10))
  );

  return (
    <main className="calendario-colegio">
      <h1 className="calendario-colegio__titulo">Calendario de vacaciones — Todo el colegio</h1>

      <div className="calendario-colegio__filtros">
        <select value={filtroArea} onChange={(e) => setFiltroArea(e.target.value)}>
          <option value="">Todas las áreas</option>
          {areas.map((a) => (
            <option key={a} value={a}>
              {a}
            </option>
          ))}
        </select>
        <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
          <option value="">Todos los tipos</option>
          {tipos.map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      <div className="calendario-colegio__grid">
        <div className="calendario-colegio__bloque">
          <h2>Hoy</h2>
          {fueraHoy.length === 0 ? (
            <p className="calendario-colegio__vacio">Nadie fuera hoy.</p>
          ) : (
            <ul>
              {fueraHoy.map((a, i) => (
                <li key={i}>
                  {a.colaboradorNombre} <span>· {a.areaNombre}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="calendario-colegio__bloque">
          <h2>Esta semana</h2>
          {fueraSemana.length === 0 ? (
            <p className="calendario-colegio__vacio">Nadie fuera esta semana.</p>
          ) : (
            <ul>
              {fueraSemana.map((a, i) => (
                <li key={i}>
                  {a.colaboradorNombre} <span>· {a.areaNombre}</span> (
                  {new Date(a.fechaInicio).toLocaleDateString("es-NI")} -{" "}
                  {new Date(a.fechaFin).toLocaleDateString("es-NI")})
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="calendario-colegio__bloque">
          <h2>Este mes</h2>
          {fueraMes.length === 0 ? (
            <p className="calendario-colegio__vacio">Nadie fuera este mes.</p>
          ) : (
            <ul>
              {fueraMes.map((a, i) => (
                <li key={i}>
                  {a.colaboradorNombre} <span>· {a.areaNombre}</span> (
                  {new Date(a.fechaInicio).toLocaleDateString("es-NI")} -{" "}
                  {new Date(a.fechaFin).toLocaleDateString("es-NI")})
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </main>
  );
}