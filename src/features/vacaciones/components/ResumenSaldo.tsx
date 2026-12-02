import { formatDias } from "../../../utils/format";
import type { ResumenSaldo as ResumenSaldoType } from "../api";
import "./ResumenSaldo.css";

export function ResumenSaldo({ resumen }: { resumen: ResumenSaldoType }) {
  return (
    <div className="resumen-saldo">
      <div className="resumen-saldo__item resumen-saldo__item--principal">
        <span className="resumen-saldo__etiqueta">Disponibles</span>
        <span
          className={`resumen-saldo__valor ${
            resumen.disponibles < 0 ? "resumen-saldo__valor--negativo" : ""
          }`}
        >
          {formatDias(resumen.disponibles)}
        </span>
      </div>

      <div className="resumen-saldo__item">
        <span className="resumen-saldo__etiqueta">Usados este año</span>
        <span className="resumen-saldo__valor">{formatDias(resumen.usadosEsteAnio)}</span>
      </div>

      <div className="resumen-saldo__item">
        <span className="resumen-saldo__etiqueta">Pendientes de aprobar</span>
        <span className="resumen-saldo__valor">{formatDias(resumen.pendientes)}</span>
      </div>

      <div className="resumen-saldo__item">
        <span className="resumen-saldo__etiqueta">Próximo a acumular</span>
        <span className="resumen-saldo__valor">{formatDias(resumen.proximoDevengo)}</span>
      </div>

      <div className="resumen-saldo__item">
        <span className="resumen-saldo__etiqueta">Tipo de personal</span>
        <span className="resumen-saldo__valor resumen-saldo__valor--texto">
          {resumen.tipoPersonalNombre} ({formatDias(resumen.diasPorAnio)} días/año)
        </span>
      </div>
    </div>
  );
}