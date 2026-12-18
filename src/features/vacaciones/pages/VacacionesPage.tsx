import { useEffect, useState } from "react";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerMisMovimientos,
  obtenerMisVacacionesAprobadas,
  obtenerResumenSaldo,
  obtenerMisNotificaciones,
  type Movimiento,
  type ResumenSaldo as ResumenSaldoType,
  type Notificacion,
  type VacacionAprobada,
} from "../api";
import { obtenerFeriados } from "../../configuracion/api";
import { formatDias, formatFecha } from "../../../utils/format";
import { ResumenSaldo } from "../components/ResumenSaldo";
import { ProyeccionSaldo } from "../components/ProyeccionSaldo";
import { CalendarioPersonal } from "../components/CalendarioPersonal";
import { Notificaciones } from "../components/Notificaciones";
import "./VacacionesPage.css";

const TIPO_LABEL: Record<Movimiento["tipo"], string> = {
  DEVENGO: "Devengo",
  DESCANSO: "Descanso",
  PERMISO: "Permiso",
  AJUSTE: "Ajuste",
  ANULACION: "Anulación",
  CAMBIO_TIPO: "Cambio de tipo de personal",
};

export function VacacionesPage() {
  const { session } = useSession();
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [vacacionesAprobadas, setVacacionesAprobadas] = useState<VacacionAprobada[]>([]);
  const [resumen, setResumen] = useState<ResumenSaldoType | null>(null);
  const [notificaciones, setNotificaciones] = useState<Notificacion[]>([]);
  const [feriados, setFeriados] = useState<{ fecha: string; nombre: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const colaboradorId = session?.user.id;
    if (!colaboradorId) return;

    let cancelled = false;

    async function cargar(id: string) {
      try {
        const [historial, aprobadas, miResumen, misNotificaciones, misFeriados] = await Promise.all([
          obtenerMisMovimientos(id),
          obtenerMisVacacionesAprobadas(id),
          obtenerResumenSaldo(id),
          obtenerMisNotificaciones(id),
          obtenerFeriados(),
        ]);

        if (cancelled) return;
        setMovimientos(historial);
        setVacacionesAprobadas(aprobadas);
        setResumen(miResumen);
        setNotificaciones(misNotificaciones);
        setFeriados(misFeriados);
      } catch {
        if (cancelled) return;
        setError("No se pudo cargar tu información de vacaciones.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void cargar(colaboradorId);

    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

  function handleNotificacionLeida(id: string) {
    setNotificaciones((actuales) => actuales.map((n) => (n.id === id ? { ...n, leida: true } : n)));
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  return (
    <main className="vacaciones">
      <Notificaciones notificaciones={notificaciones} onMarcarLeida={handleNotificacionLeida} />

      {resumen && <ResumenSaldo resumen={resumen} />}

      <div className="vacaciones__columnas">
        <section className="vacaciones__columna">
          <h2 className="vacaciones__subtitulo">Historial de movimientos</h2>

          {movimientos.length === 0 ? (
            <p className="vacaciones__vacio">Todavía no tienes movimientos registrados.</p>
          ) : (
            <div className="vacaciones__tabla-wrap">
              <table className="vacaciones__tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Tipo</th>
                    <th>Días</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {movimientos.map((m) => (
                    <tr key={m.id}>
                      <td data-label="Fecha">{formatFecha(m.fecha)}</td>
                      <td data-label="Tipo">{TIPO_LABEL[m.tipo]}</td>
                      <td data-label="Días" className={m.cantidad < 0 ? "vacaciones__cantidad--negativa" : ""}>
                        {m.cantidad > 0 ? "+" : ""}
                        {formatDias(m.cantidad)}
                      </td>
                      <td data-label="Detalle">{m.descripcion ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="vacaciones__columna">
          <h2 className="vacaciones__subtitulo">Proyección</h2>
          {resumen && (
            <ProyeccionSaldo
              saldoActual={resumen.disponibles}
              diasPorAnio={resumen.diasPorAnio}
              vacacionesAprobadas={vacacionesAprobadas}
            />
          )}

          <h2 className="vacaciones__subtitulo vacaciones__subtitulo--espaciado">Calendario personal</h2>
          <CalendarioPersonal solicitudesAprobadas={vacacionesAprobadas} feriados={feriados} />
        </section>
      </div>
    </main>
  );
}