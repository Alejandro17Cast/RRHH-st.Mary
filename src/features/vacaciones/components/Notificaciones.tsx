import { marcarNotificacionLeida, type Notificacion } from "../api";
import "./Notificaciones.css";

export function Notificaciones({
  notificaciones,
  onMarcarLeida,
}: {
  notificaciones: Notificacion[];
  onMarcarLeida: (id: string) => void;
}) {
  const sinLeer = notificaciones.filter((n) => !n.leida);

  if (sinLeer.length === 0) return null;

  async function handleMarcar(id: string) {
    try {
      await marcarNotificacionLeida(id);
      onMarcarLeida(id);
    } catch {
      // Si falla, la notificación simplemente sigue apareciendo — no es crítico.
    }
  }

  return (
    <div className="notificaciones">
      {sinLeer.map((n) => (
        <div key={n.id} className={`notificaciones__item notificaciones__item--${n.tipo.toLowerCase()}`}>
          <span>{n.mensaje}</span>
          <button type="button" onClick={() => handleMarcar(n.id)} aria-label="Marcar como leída">
            ×
          </button>
        </div>
      ))}
    </div>
  );
}