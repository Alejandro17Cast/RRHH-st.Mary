import { useEffect, useState } from "react";
import { useSession } from "../../../auth/AuthProvider";
import { obtenerMiSaldo, obtenerMisMovimientos, type Movimiento } from "../api";
import { formatDias } from "../../../utils/format";
import "./VacacionesPage.css";

const TIPO_LABEL: Record<Movimiento["tipo"], string> = {
  DEVENGO: "Devengo",
  DESCANSO: "Descanso",
  AJUSTE: "Ajuste",
};

export function VacacionesPage() {
  const { session } = useSession();
  const [saldo, setSaldo] = useState<number | null>(null);
  const [movimientos, setMovimientos] = useState<Movimiento[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const colaboradorId = session?.user.id;
    if (!colaboradorId) return;

    let cancelled = false;

    async function cargar() {
      try {
        const [saldoActual, historial] = await Promise.all([
          obtenerMiSaldo(colaboradorId),
          obtenerMisMovimientos(colaboradorId),
        ]);

        if (cancelled) return;
        setSaldo(saldoActual);
        setMovimientos(historial);
      } catch {
        if (cancelled) return;
        setError("No se pudo cargar tu información de vacaciones.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void cargar();

    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  return (
    <main className="vacaciones">
      <section className="vacaciones__resumen">
        <p className="vacaciones__etiqueta">Saldo actual</p>
        <p
          className={`vacaciones__saldo ${
            saldo !== null && saldo < 0 ? "vacaciones__saldo--negativo" : ""
          }`}
        >
          {formatDias(saldo ?? 0)} días
        </p>
      </section>

      <section>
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
                    <td>{new Date(m.fecha).toLocaleDateString("es-NI")}</td>
                    <td>{TIPO_LABEL[m.tipo]}</td>
                    <td className={m.cantidad < 0 ? "vacaciones__cantidad--negativa" : ""}>
                      {m.cantidad > 0 ? "+" : ""}
                      {formatDias(m.cantidad)}
                    </td>
                    <td>{m.descripcion ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}