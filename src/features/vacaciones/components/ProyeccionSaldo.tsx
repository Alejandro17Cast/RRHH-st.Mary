import { useState } from "react";
import { proyectarSaldo, type VacacionAprobada } from "../api";
import { formatDias } from "../../../utils/format";
import "./ProyeccionSaldo.css";

export function ProyeccionSaldo({
  saldoActual,
  diasPorAnio,
  vacacionesAprobadas,
}: {
  saldoActual: number;
  diasPorAnio: number;
  vacacionesAprobadas: VacacionAprobada[];
}) {
  const [fecha, setFecha] = useState("");

  const resultado = fecha ? proyectarSaldo(saldoActual, diasPorAnio, fecha, vacacionesAprobadas) : null;

  return (
    <div className="proyeccion">
      <label className="proyeccion__campo">
        ¿Cuántos días tendré disponibles el...?
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </label>

      {resultado !== null && (
        <>
          <p className="proyeccion__resultado">
            Tendrías aproximadamente <strong>{formatDias(resultado)} días</strong> disponibles.
          </p>
          <p className="proyeccion__nota">
            Ya tiene en cuenta tus vacaciones aprobadas que para esa fecha ya se habrán tomado.
          </p>
        </>
      )}
    </div>
  );
}