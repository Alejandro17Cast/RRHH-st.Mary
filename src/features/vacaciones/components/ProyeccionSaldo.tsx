import { useState } from "react";
import { proyectarSaldo } from "../api";
import { formatDias } from "../../../utils/format";
import "./ProyeccionSaldo.css";

export function ProyeccionSaldo({
  saldoActual,
  diasPorAnio,
}: {
  saldoActual: number;
  diasPorAnio: number;
}) {
  const [fecha, setFecha] = useState("");

  const resultado = fecha ? proyectarSaldo(saldoActual, diasPorAnio, fecha) : null;

  return (
    <div className="proyeccion">
      <label className="proyeccion__campo">
        ¿Cuántos días tendré disponibles el...?
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
      </label>

      {resultado !== null && (
        <p className="proyeccion__resultado">
          Tendrías aproximadamente <strong>{formatDias(resultado)} días</strong> disponibles.
        </p>
      )}
    </div>
  );
}