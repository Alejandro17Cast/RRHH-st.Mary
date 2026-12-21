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
  calcularLiquidacionSugerida,
  aplicarLiquidacion,
  type DetalleColaborador,
  type MovimientoHistorial,
  type SolicitudHistorial,
  type CambioHistorial,
  type NotaInterna,
  type LiquidacionSugerida,
} from "../api";
import { formatDias, formatFecha } from "../../../utils/format";
import {
  IconoFlechaIzquierda,
  IconoNota,
  IconoHistorial,
  IconoSolicitudes,
  IconoCalendario,
  IconoVacio,
} from "../../../components/iconos";
import { ModalAviso } from "../../../components/ModalAviso";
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
  const [confirmarEliminarNota, setConfirmarEliminarNota] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [nuevaNota, setNuevaNota] = useState("");
  const [enviandoNota, setEnviandoNota] = useState(false);

  const [fechaCese, setFechaCese] = useState("");
  const [liquidacion, setLiquidacion] = useState<LiquidacionSugerida | null>(null);
  const [calculandoLiquidacion, setCalculandoLiquidacion] = useState(false);
  const [aplicandoLiquidacion, setAplicandoLiquidacion] = useState(false);
  const [errorLiquidacion, setErrorLiquidacion] = useState("");
  const [mensajeLiquidacion, setMensajeLiquidacion] = useState("");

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

  function handleEliminarNota(notaId: string) {
    setConfirmarEliminarNota(notaId);
  }

  async function confirmarEliminarNotaAhora() {
    const notaId = confirmarEliminarNota;
    if (!id || !notaId) return;
    setConfirmarEliminarNota(null);
    try {
      await eliminarNotaInterna(notaId);
      await cargarTodo(id);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo eliminar la nota."));
    }
  }

  async function handleCalcularLiquidacion() {
    if (!id || !fechaCese) return;
    setErrorLiquidacion("");
    setMensajeLiquidacion("");
    setLiquidacion(null);
    setCalculandoLiquidacion(true);
    try {
      const resultado = await calcularLiquidacionSugerida(id, fechaCese);
      setLiquidacion(resultado);
    } catch (err) {
      setErrorLiquidacion(extraerMensaje(err, "No se pudo calcular la liquidación."));
    } finally {
      setCalculandoLiquidacion(false);
    }
  }

  async function handleAplicarLiquidacion() {
    if (!id || !fechaCese) return;
    setErrorLiquidacion("");
    setAplicandoLiquidacion(true);
    try {
      await aplicarLiquidacion(id, fechaCese);
      setMensajeLiquidacion("Liquidación aplicada. El colaborador quedó marcado como inactivo.");
      setLiquidacion(null);
      setFechaCese("");
      await cargarTodo(id);
    } catch (err) {
      setErrorLiquidacion(extraerMensaje(err, "No se pudo aplicar la liquidación."));
    } finally {
      setAplicandoLiquidacion(false);
    }
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error || !detalle) {
    return (
      <p role="alert" className="detalle-colaborador__error">
        {error || "No se encontró este colaborador."}
      </p>
    );
  }

  return (
    <main className="detalle-colaborador">
      <Link to="/rrhh" className="detalle-colaborador__volver">
        <IconoFlechaIzquierda /> Volver al panel de RRHH
      </Link>

      <section className="detalle-colaborador__seccion detalle-colaborador__hero">
        <div className="detalle-colaborador__avatar">{detalle.nombre.charAt(0).toUpperCase()}</div>
        <div className="detalle-colaborador__hero-texto">
          <div className="detalle-colaborador__hero-titulo">
            <h1 className="detalle-colaborador__titulo">{detalle.nombre}</h1>
            <span
              className={`detalle-colaborador__badge ${
                detalle.activo ? "detalle-colaborador__badge--activo" : "detalle-colaborador__badge--inactivo"
              }`}
            >
              {detalle.activo ? "Activo" : "Inactivo"}
            </span>
          </div>
          <p className="detalle-colaborador__hero-sub">
            {detalle.cargo ?? "Sin cargo asignado"} · {detalle.areaNombre}
          </p>
        </div>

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
            <span className="detalle-colaborador__etiqueta">Tipo de personal</span>
            <span>{detalle.tipoPersonalNombre}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Responsable inmediato</span>
            <span>{detalle.jefeNombre ?? "—"}</span>
          </div>
          <div>
            <span className="detalle-colaborador__etiqueta">Fecha de ingreso</span>
            <span>{detalle.fechaIngreso ? formatFecha(detalle.fechaIngreso) : "No registrada"}</span>
          </div>
          {detalle.fechaCese && (
            <div>
              <span className="detalle-colaborador__etiqueta">Fecha de cese</span>
              <span>{formatFecha(detalle.fechaCese)}</span>
            </div>
          )}
          <div className="detalle-colaborador__saldo">
            <span className="detalle-colaborador__etiqueta">Saldo actual</span>
            <span className={detalle.saldo < 0 ? "detalle-colaborador__saldo--negativo" : ""}>
              {formatDias(detalle.saldo)} días
            </span>
          </div>
        </div>
      </section>

      <section className="detalle-colaborador__seccion">
        <div className="detalle-colaborador__encabezado">
          <span className="detalle-colaborador__icono"><IconoNota /></span>
          <h2>Notas internas (solo visibles para RRHH)</h2>
        </div>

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
          <div className="detalle-colaborador__vacio">
            <IconoVacio />
            <p>No hay notas registradas.</p>
          </div>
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

      {detalle.activo && (
        <section className="detalle-colaborador__seccion">
          <div className="detalle-colaborador__encabezado">
            <span className="detalle-colaborador__icono"><IconoCalendario /></span>
            <h2>Cese de contrato y liquidación</h2>
          </div>
          <p className="detalle-colaborador__nota-fecha">
            Calcula cuánto le correspondería por el mes incompleto hasta la fecha de cese, prorrateado
            según los días trabajados de ese mes, sumado a su saldo actual. No se aplica nada hasta que
            confirmes.
          </p>

          <div className="detalle-colaborador__nota-form">
            <input
              type="date"
              value={fechaCese}
              onChange={(e) => {
                setFechaCese(e.target.value);
                setLiquidacion(null);
                setMensajeLiquidacion("");
              }}
            />
            <button
              type="button"
              className="detalle-colaborador__boton"
              disabled={!fechaCese || calculandoLiquidacion}
              onClick={handleCalcularLiquidacion}
            >
              {calculandoLiquidacion ? "Calculando…" : "Calcular"}
            </button>
          </div>

          {errorLiquidacion && (
            <p role="alert" className="detalle-colaborador__error">
              {errorLiquidacion}
            </p>
          )}
          {mensajeLiquidacion && <p role="status">{mensajeLiquidacion}</p>}

          {liquidacion && (
            <>
              <div className="detalle-colaborador__ficha">
                <div>
                  <span className="detalle-colaborador__etiqueta">Días trabajados del mes final</span>
                  <span>
                    {liquidacion.diasTrabajadosMesFinal} de {liquidacion.diasEnMesFinal}
                  </span>
                </div>
                <div>
                  <span className="detalle-colaborador__etiqueta">Devengo prorrateado</span>
                  <span>{formatDias(liquidacion.devengoProrrateado)} días</span>
                </div>
                <div>
                  <span className="detalle-colaborador__etiqueta">Saldo actual</span>
                  <span>{formatDias(liquidacion.saldoActual)} días</span>
                </div>
                <div className="detalle-colaborador__saldo">
                  <span className="detalle-colaborador__etiqueta">Saldo final sugerido</span>
                  <span className={liquidacion.saldoFinalSugerido < 0 ? "detalle-colaborador__saldo--negativo" : ""}>
                    {formatDias(liquidacion.saldoFinalSugerido)} días
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="detalle-colaborador__boton"
                disabled={aplicandoLiquidacion}
                onClick={handleAplicarLiquidacion}
              >
                {aplicandoLiquidacion ? "Aplicando…" : "Confirmar liquidación y marcar inactivo"}
              </button>
            </>
          )}
        </section>
      )}

      <section className="detalle-colaborador__seccion">
        <div className="detalle-colaborador__encabezado">
          <span className="detalle-colaborador__icono"><IconoHistorial /></span>
          <h2>Historial de cambios</h2>
        </div>
        {cambios.length === 0 ? (
          <div className="detalle-colaborador__vacio">
            <IconoVacio />
            <p>No tiene cambios de área o rol registrados.</p>
          </div>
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
                    <td data-label="Fecha y hora">{new Date(c.cambiadoEn).toLocaleString("es-NI")}</td>
                    <td data-label="Campo">{CAMPO_LABEL[c.campo]}</td>
                    <td data-label="Antes">{etiquetaValor(c.campo, c.valorAnterior)}</td>
                    <td data-label="Después">{etiquetaValor(c.campo, c.valorNuevo)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="detalle-colaborador__seccion">
        <div className="detalle-colaborador__encabezado">
          <span className="detalle-colaborador__icono"><IconoSolicitudes /></span>
          <h2>Historial de solicitudes</h2>
        </div>
        {solicitudes.length === 0 ? (
          <div className="detalle-colaborador__vacio">
            <IconoVacio />
            <p>No tiene solicitudes registradas.</p>
          </div>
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
                    <td data-label="Tipo">{TIPO_LABEL[s.tipo] ?? s.tipo}</td>
                    <td data-label="Fecha(s)">
                      {s.tipo === "VACACIONES" || s.tipo === "SUBSIDIO"
                        ? `${formatFecha(s.fechaInicio!)} - ${formatFecha(s.fechaFin!)}` +
                          (s.tipo === "SUBSIDIO"
                            ? ` (${formatDias(diasSubsidio(s.fechaInicio, s.fechaFin))} días)`
                            : "")
                        : formatFecha(s.fechaPermiso!)}
                    </td>
                    <td data-label="Estado">{s.estado}</td>
                    <td data-label="Motivo de rechazo">{s.motivoRechazo ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="detalle-colaborador__seccion">
        <div className="detalle-colaborador__encabezado">
          <span className="detalle-colaborador__icono"><IconoCalendario /></span>
          <h2>Historial de movimientos de vacaciones</h2>
        </div>
        {movimientos.length === 0 ? (
          <div className="detalle-colaborador__vacio">
            <IconoVacio />
            <p>No tiene movimientos registrados.</p>
          </div>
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
                    <td data-label="Fecha">{formatFecha(m.fecha)}</td>
                    <td data-label="Tipo">{m.tipo}</td>
                    <td
                      data-label="Días"
                      className={m.cantidad < 0 ? "detalle-colaborador__saldo--negativo" : ""}
                    >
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

      {confirmarEliminarNota && (
        <ModalAviso
          variante="confirmacion"
          titulo="Eliminar nota"
          mensaje="¿Eliminar esta nota interna? Esta acción no se puede deshacer."
          textoAceptar="Eliminar"
          peligroso
          onAceptar={() => void confirmarEliminarNotaAhora()}
          onCancelar={() => setConfirmarEliminarNota(null)}
        />
      )}
    </main>
  );
}