import { useEffect, useState, type FormEvent } from "react";
import { useParams, Link } from "react-router-dom";
import {
  obtenerDetalleColaborador,
  obtenerHistorialMovimientos,
  obtenerHistorialSolicitudes,
  obtenerHistorialCambios,
  obtenerNotasInternas,
  crearNotaInterna,
  eliminarNotaInterna,
  diasSubsidio,
  type DetalleColaborador,
  type MovimientoHistorial,
  type SolicitudHistorial,
  type CambioHistorial,
  type NotaInterna,
} from "../api";
import { formatDias } from "../../../utils/format";
import "./DetalleColaboradorPage.css";

const TIPO_LABEL: Record<string, string> = { VACACIONES: "Vacaciones", PERMISO: "Permiso", SUBSIDIO: "Subsidio" };
const CAMPO_LABEL: Record<CambioHistorial["campo"], string> = { AREA: "Área", ROL: "Rol" };
const ROL_LABEL: Record<string, string> = {
  PERSONAL: "Trabajador",
  ENCARGADO_AREA: "Encargado de área",
  RRHH: "Encargado de RRHH",
};

function etiquetaValor(campo: CambioHistorial["campo"], valor: string): string {
  return campo === "ROL" ? (ROL_LABEL[valor] ?? valor) : valor;
}

function extraerMensaje(err: unknown, fallback: string): string {
  if (
    err &&
    typeof err === "object" &&
    "message" in err &&
    typeof (err as { message?: unknown }).message === "string"
  ) {
    return (err as { message: string }).message;
  }
  return fallback;
}

export function DetalleColaboradorPage() {
  const { id } = useParams<{ id: string }>();
  const [detalle, setDetalle] = useState<DetalleColaborador | null>(null);
  const [movimientos, setMovimientos] = useState<MovimientoHistorial[]>([]);
  const [solicitudes, setSolicitudes] = useState<SolicitudHistorial[]>([]);
  const [cambios, setCambios] = useState<CambioHistorial[]>([]);
  const [notas, setNotas] = useState<NotaInterna[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nuevaNota, setNuevaNota] = useState("");
  const [enviandoNota, setEnviandoNota] = useState(false);

  async function cargarTodo(colaboradorId: string) {
    try {
      const [miDetalle, misMovimientos, misSolicitudes, misCambios, misNotas] = await Promise.all([
        obtenerDetalleColaborador(colaboradorId),
        obtenerHistorialMovimientos(colaboradorId),
        obtenerHistorialSolicitudes(colaboradorId),
        obtenerHistorialCambios(colaboradorId),
        obtenerNotasInternas(colaboradorId),
      ]);
      setDetalle(miDetalle);
      setMovimientos(misMovimientos);
      setSolicitudes(misSolicitudes);
      setCambios(misCambios);
      setNotas(misNotas);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar el detalle del colaborador."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!id) return;
    void cargarTodo(id);
  }, [id]);

  async function handleAgregarNota(event: FormEvent) {
    event.preventDefault();
    if (!id || !nuevaNota.trim()) return;

    setEnviandoNota(true);
    try {
      await crearNotaInterna(id, nuevaNota);
      setNuevaNota("");
      await cargarTodo(id);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo guardar la nota."));
    } finally {
      setEnviandoNota(false);
    }
  }

  async function handleEliminarNota(notaId: string) {
    if (!id) return;
    try {
      await eliminarNotaInterna(notaId);
      await cargarTodo(id);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo eliminar la nota."));
    }
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error || !detalle) {
    return <p role="alert">{error || "No se encontró este colaborador."}</p>;
  }

  return (
    <main className="detalle-colaborador">
      <Link to="/rrhh" className="detalle-colaborador__volver">
        ← Volver al panel de RRHH
      </Link>

      <section className="detalle-colaborador__seccion">
        <h1 className="detalle-colaborador__titulo">{detalle.nombre}</h1>
        <div className="detalle-colaborador__ficha">
          <div>
            <span className="detalle-colaborador__etiqueta">Código</span>
            <span>{detalle.codigo}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Correo</span>
            <span>{detalle.correo}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Cargo</span>
            <span>{detalle.cargo ?? "—"}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Área</span>
            <span>{detalle.areaNombre}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Tipo de personal</span>
            <span>{detalle.tipoPersonalNombre}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Responsable inmediato</span>
            <span>{detalle.jefeNombre ?? "—"}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Estado</span>
            <span>{detalle.activo ? "Activo" : "Inactivo"}</span>
          </div>
          <div className="detalle-colaborador__saldo">
            <span className="detalle-colaborador__etiqueta">Saldo actual</span>
            <span className={detalle.saldo < 0 ? "detalle-colaborador__saldo--negativo" : ""}>
              {formatDias(detalle.saldo)} días
            </span>
          </div>
        </div>
      </section>

      <section className="detalle-colaborador__seccion">
        <h2>Notas internas (solo visibles para RRHH)</h2>

        <form className="detalle-colaborador__nota-form" onSubmit={handleAgregarNota}>
          <textarea
            placeholder="Escribe una nota interna..."
            value={nuevaNota}
            onChange={(e) => setNuevaNota(e.target.value)}
            rows={2}
          />
          <button type="submit" className="detalle-colaborador__boton" disabled={enviandoNota}>
            {enviandoNota ? "Guardando…" : "Agregar nota"}
          </button>
        </form>

        {notas.length === 0 ? (
          <p className="detalle-colaborador__vacio">No hay notas registradas.</p>
        ) : (
          <ul className="detalle-colaborador__notas">
            {notas.map((n) => (
              <li key={n.id}>
                <div>
                  <p>{n.nota}</p>
                  <span className="detalle-colaborador__nota-fecha">
                    {new Date(n.creadoEn).toLocaleString("es-NI")}
                  </span>
                </div>
                <button type="button" onClick={() => handleEliminarNota(n.id)}>
                  Eliminar
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="detalle-colaborador__seccion">
        <h2>Historial de cambios</h2>
        {cambios.length === 0 ? (
          <p className="detalle-colaborador__vacio">No tiene cambios de área o rol registrados.</p>
        ) : (
          <div className="detalle-colaborador__tabla-wrap">
            <table className="detalle-colaborador__tabla">
              <thead>
                <tr>
                  <th>Fecha y hora</th>
                  <th>Campo</th>
                  <th>Antes</th>
                  <th>Después</th>
                </tr>
              </thead>
              <tbody>
                {cambios.map((c) => (
                  <tr key={c.id}>
                    <td>{new Date(c.cambiadoEn).toLocaleString("es-NI")}</td>
                    <td>{CAMPO_LABEL[c.campo]}</td>
                    <td>{etiquetaValor(c.campo, c.valorAnterior)}</td>
                    <td>{etiquetaValor(c.campo, c.valorNuevo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="detalle-colaborador__seccion">
        <h2>Historial de solicitudes</h2>
        {solicitudes.length === 0 ? (
          <p className="detalle-colaborador__vacio">No tiene solicitudes registradas.</p>
        ) : (
          <div className="detalle-colaborador__tabla-wrap">
            <table className="detalle-colaborador__tabla">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Fecha(s)</th>
                  <th>Estado</th>
                  <th>Motivo de rechazo</th>
                </tr>
              </thead>
              <tbody>
                {solicitudes.map((s) => (
                  <tr key={s.id}>
                    <td>{TIPO_LABEL[s.tipo] ?? s.tipo}</td>
                    <td>
                      {s.tipo === "VACACIONES" || s.tipo === "SUBSIDIO"
                        ? `${new Date(s.fechaInicio!).toLocaleDateString("es-NI")} - ${new Date(
                            s.fechaFin!
                          ).toLocaleDateString("es-NI")}` +
                          (s.tipo === "SUBSIDIO"
                            ? ` (${formatDias(diasSubsidio(s.fechaInicio, s.fechaFin))} días)`
                            : "")
                        : new Date(s.fechaPermiso!).toLocaleDateString("es-NI")}
                    </td>
                    <td>{s.estado}</td>
                    <td>{s.motivoRechazo ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="detalle-colaborador__seccion">
        <h2>Historial de movimientos de vacaciones</h2>
        {movimientos.length === 0 ? (
          <p className="detalle-colaborador__vacio">No tiene movimientos registrados.</p>
        ) : (
          <div className="detalle-colaborador__tabla-wrap">
            <table className="detalle-colaborador__tabla">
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
                    <td>{m.tipo}</td>
                    <td className={m.cantidad < 0 ? "detalle-colaborador__saldo--negativo" : ""}>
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