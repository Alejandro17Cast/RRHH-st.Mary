// src/features/reportes/pages/ReportesPage.tsx
import { useEffect, useMemo, useState } from "react";
import {
  obtenerReporteSolicitudes,
  obtenerReporteAusentismo,
  obtenerReporteAjustes,
  type FilaReporteSolicitud,
  type FilaReporteAusentismo,
  type FilaReporteAjuste,
} from "../api";
import {
  exportarReporteSolicitudesAExcel,
  exportarReporteSaldosAExcel,
  exportarReporteAusentismoAExcel,
  exportarReporteAjustesAExcel,
} from "../export";
import {
  obtenerTodosLosColaboradores,
  obtenerOpcionesEdicion,
  type ColaboradorConSaldo,
  type OpcionSimple,
} from "../../colaboradores/api";
import type { TipoSolicitud, EstadoSolicitud } from "../../formulario/api";
import { diasSubsidio } from "../../rrhh/api";
import { formatDias } from "../../../utils/format";
import "./ReportesPage.css";

type Tab = "solicitudes" | "saldos" | "ausentismo" | "ajustes";

const TIPO_LABEL: Record<TipoSolicitud, string> = {
  VACACIONES: "Vacaciones",
  PERMISO: "Permiso",
  SUBSIDIO: "Subsidio",
};

const ESTADO_LABEL: Record<string, string> = {
  PENDIENTE: "Pendiente",
  APROBADA_AREA: "Aprobada por área",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
  DISFRUTADA: "Disfrutada",
};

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

function primerDiaDelMes(): string {
  const hoy = new Date();
  return new Date(hoy.getFullYear(), hoy.getMonth(), 1).toISOString().slice(0, 10);
}

function hoyISO(): string {
  return new Date().toISOString().slice(0, 10);
}

function GraficoBarras({
  datos,
  formato = (valor: number) => String(valor),
}: {
  datos: { nombre: string; total: number }[];
  formato?: (valor: number) => string;
}) {
  if (datos.length === 0) {
    return <p className="reportes__vacio">No hay datos para graficar.</p>;
  }

  const valorMax = Math.max(...datos.map((d) => Math.abs(d.total)), 1);

  return (
    <div className="reportes__grafico">
      {datos.map((d) => (
        <div className="reportes__barra-fila" key={d.nombre}>
          <span className="reportes__barra-etiqueta">{d.nombre}</span>
          <div className="reportes__barra-pista">
            <div
              className={`reportes__barra ${d.total < 0 ? "reportes__barra--negativa" : ""}`}
              style={{ width: `${Math.min(100, (Math.abs(d.total) / valorMax) * 100)}%` }}
            />
          </div>
          <span className="reportes__barra-valor">{formato(d.total)}</span>
        </div>
      ))}
    </div>
  );
}

export function ReportesPage() {
  const [tab, setTab] = useState<Tab>("solicitudes");

  const [opciones, setOpciones] = useState<{ tipos: OpcionSimple[]; areas: OpcionSimple[] }>({
    tipos: [],
    areas: [],
  });
  const [loadingOpciones, setLoadingOpciones] = useState(true);
  const [errorGeneral, setErrorGeneral] = useState("");

  useEffect(() => {
    obtenerOpcionesEdicion()
      .then(setOpciones)
      .catch((err) => setErrorGeneral(extraerMensaje(err, "No se pudieron cargar las áreas.")))
      .finally(() => setLoadingOpciones(false));
  }, []);

  // --- Pestaña Solicitudes ---
  const [filtrosSol, setFiltrosSol] = useState({
    desde: primerDiaDelMes(),
    hasta: hoyISO(),
    areaId: "",
    tipo: "" as TipoSolicitud | "",
    estado: "" as EstadoSolicitud | "",
  });
  const [filasSol, setFilasSol] = useState<FilaReporteSolicitud[]>([]);
  const [loadingSol, setLoadingSol] = useState(false);
  const [errorSol, setErrorSol] = useState("");
  const [consultadoSol, setConsultadoSol] = useState(false);

  async function generarReporteSolicitudes() {
    setLoadingSol(true);
    setErrorSol("");
    try {
      const filas = await obtenerReporteSolicitudes(filtrosSol);
      setFilasSol(filas);
      setConsultadoSol(true);
    } catch (err) {
      setErrorSol(extraerMensaje(err, "No se pudo generar el reporte."));
    } finally {
      setLoadingSol(false);
    }
  }

  useEffect(() => {
    void generarReporteSolicitudes();
  }, []);

  const resumenSol = useMemo(() => {
    const total = filasSol.length;
    const vacaciones = filasSol.filter((f) => f.tipo === "VACACIONES").length;
    const permisos = filasSol.filter((f) => f.tipo === "PERMISO").length;
    const rechazadas = filasSol.filter((f) => f.estado === "RECHAZADA").length;
    return { total, vacaciones, permisos, rechazadas };
  }, [filasSol]);

  const porAreaSol = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const f of filasSol) mapa.set(f.areaNombre, (mapa.get(f.areaNombre) ?? 0) + 1);
    return Array.from(mapa.entries())
      .map(([nombre, total]) => ({ nombre, total }))
      .sort((a, b) => b.total - a.total);
  }, [filasSol]);

  // --- Pestaña Saldos ---
  const [colaboradores, setColaboradores] = useState<ColaboradorConSaldo[]>([]);
  const [loadingSaldos, setLoadingSaldos] = useState(false);
  const [errorSaldos, setErrorSaldos] = useState("");
  const [cargadoSaldos, setCargadoSaldos] = useState(false);
  const [filtroAreaSaldos, setFiltroAreaSaldos] = useState("");
  const [filtroTipoSaldos, setFiltroTipoSaldos] = useState("");
  const [soloActivos, setSoloActivos] = useState(true);
  const [exportandoSaldos, setExportandoSaldos] = useState(false);

async function exportarSaldos() {
  setExportandoSaldos(true);
  try {
    await exportarReporteSaldosAExcel(
      filasSaldos,
      filtroAreaSaldos ? opciones.areas.find((a) => a.id === filtroAreaSaldos)?.nombre ?? "area" : "Todas las áreas"
    );
  } catch (err) {
    setErrorSaldos(extraerMensaje(err, "No se pudo generar el Excel."));
  } finally {
    setExportandoSaldos(false);
  }
}

  async function cargarSaldos() {
    setLoadingSaldos(true);
    setErrorSaldos("");
    try {
      const data = await obtenerTodosLosColaboradores();
      setColaboradores(data);
      setCargadoSaldos(true);
    } catch (err) {
      setErrorSaldos(extraerMensaje(err, "No se pudieron cargar los saldos."));
    } finally {
      setLoadingSaldos(false);
    }
  }

  useEffect(() => {
    if (tab === "saldos" && !cargadoSaldos) void cargarSaldos();
  }, [tab, cargadoSaldos]);

  const filasSaldos = useMemo(() => {
    let lista = colaboradores;
    if (soloActivos) lista = lista.filter((c) => c.activo);
    if (filtroAreaSaldos) lista = lista.filter((c) => c.areaId === filtroAreaSaldos);
    if (filtroTipoSaldos) lista = lista.filter((c) => c.tipoPersonalId === filtroTipoSaldos);
    return lista;
  }, [colaboradores, soloActivos, filtroAreaSaldos, filtroTipoSaldos]);

  const resumenSaldos = useMemo(() => {
    const total = filasSaldos.reduce((acc, c) => acc + c.saldo, 0);
    return {
      totalColaboradores: filasSaldos.length,
      totalDias: Math.round(total * 100) / 100,
      promedio: filasSaldos.length ? Math.round((total / filasSaldos.length) * 100) / 100 : 0,
    };
  }, [filasSaldos]);

  const porAreaSaldos = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const c of filasSaldos) mapa.set(c.areaNombre, (mapa.get(c.areaNombre) ?? 0) + c.saldo);
    return Array.from(mapa.entries())
      .map(([nombre, total]) => ({ nombre, total: Math.round(total * 100) / 100 }))
      .sort((a, b) => b.total - a.total);
  }, [filasSaldos]);

  // --- Pestaña Ausentismo ---
  const [filtrosAus, setFiltrosAus] = useState({ desde: primerDiaDelMes(), hasta: hoyISO(), areaId: "" });
  const [filasAus, setFilasAus] = useState<FilaReporteAusentismo[]>([]);
  const [loadingAus, setLoadingAus] = useState(false);
  const [errorAus, setErrorAus] = useState("");
  const [cargadoAus, setCargadoAus] = useState(false);

  async function generarReporteAusentismo() {
    setLoadingAus(true);
    setErrorAus("");
    try {
      const filas = await obtenerReporteAusentismo(filtrosAus);
      setFilasAus(filas);
      setCargadoAus(true);
    } catch (err) {
      setErrorAus(extraerMensaje(err, "No se pudo generar el reporte."));
    } finally {
      setLoadingAus(false);
    }
  }

  useEffect(() => {
    if (tab === "ausentismo" && !cargadoAus) void generarReporteAusentismo();
  }, [tab, cargadoAus]);

  const resumenAus = useMemo(() => {
    const diasVacaciones = filasAus.reduce((acc, f) => acc + f.diasVacaciones, 0);
    const permisos = filasAus.reduce((acc, f) => acc + f.cantidadPermisos, 0);
    const diasSubsidio = filasAus.reduce((acc, f) => acc + f.diasSubsidio, 0);
    return {
      diasVacaciones: Math.round(diasVacaciones * 100) / 100,
      permisos,
      diasSubsidio: Math.round(diasSubsidio * 100) / 100,
      masAusente: filasAus[0] ?? null,
    };
  }, [filasAus]);

  const porAreaAus = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const f of filasAus) mapa.set(f.areaNombre, (mapa.get(f.areaNombre) ?? 0) + f.totalDiasAusencia);
    return Array.from(mapa.entries())
      .map(([nombre, total]) => ({ nombre, total: Math.round(total * 100) / 100 }))
      .sort((a, b) => b.total - a.total);
  }, [filasAus]);

  // --- Pestaña Ajustes ---
  const [filtrosAj, setFiltrosAj] = useState({ desde: primerDiaDelMes(), hasta: hoyISO(), areaId: "" });
  const [filasAj, setFilasAj] = useState<FilaReporteAjuste[]>([]);
  const [loadingAj, setLoadingAj] = useState(false);
  const [errorAj, setErrorAj] = useState("");
  const [cargadoAj, setCargadoAj] = useState(false);

  async function generarReporteAjustes() {
    setLoadingAj(true);
    setErrorAj("");
    try {
      const filas = await obtenerReporteAjustes(filtrosAj);
      setFilasAj(filas);
      setCargadoAj(true);
    } catch (err) {
      setErrorAj(extraerMensaje(err, "No se pudo generar el reporte."));
    } finally {
      setLoadingAj(false);
    }
  }

  useEffect(() => {
    if (tab === "ajustes" && !cargadoAj) void generarReporteAjustes();
  }, [tab, cargadoAj]);

  const resumenAj = useMemo(() => {
    const neto = filasAj.reduce((acc, f) => acc + f.cantidad, 0);
    return {
      total: filasAj.length,
      neto: Math.round(neto * 100) / 100,
      positivos: filasAj.filter((f) => f.cantidad > 0).length,
      negativos: filasAj.filter((f) => f.cantidad < 0).length,
    };
  }, [filasAj]);

  const porAreaAj = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const f of filasAj) mapa.set(f.areaNombre, (mapa.get(f.areaNombre) ?? 0) + f.cantidad);
    return Array.from(mapa.entries())
      .map(([nombre, total]) => ({ nombre, total: Math.round(total * 100) / 100 }))
      .sort((a, b) => Math.abs(b.total) - Math.abs(a.total));
  }, [filasAj]);

  if (loadingOpciones) {
    return <p role="status">Cargando…</p>;
  }

  return (
    <main className="reportes">
      <header className="reportes__header">
        <span className="reportes__eyebrow">Recursos Humanos</span>
        <h1 className="reportes__titulo">Reportes</h1>
      </header>

      {errorGeneral && (
        <p role="alert" className="reportes__error">
          {errorGeneral}
        </p>
      )}

      <nav className="reportes__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "solicitudes"}
          className={`reportes__tab ${tab === "solicitudes" ? "reportes__tab--activa" : ""}`}
          onClick={() => setTab("solicitudes")}
        >
          Solicitudes
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "saldos"}
          className={`reportes__tab ${tab === "saldos" ? "reportes__tab--activa" : ""}`}
          onClick={() => setTab("saldos")}
        >
          Saldos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ausentismo"}
          className={`reportes__tab ${tab === "ausentismo" ? "reportes__tab--activa" : ""}`}
          onClick={() => setTab("ausentismo")}
        >
          Ausentismo
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "ajustes"}
          className={`reportes__tab ${tab === "ajustes" ? "reportes__tab--activa" : ""}`}
          onClick={() => setTab("ajustes")}
        >
          Ajustes
        </button>
      </nav>

      {tab === "solicitudes" && (
        <section className="reportes__seccion">
          <h2 className="reportes__titulo-seccion">Solicitudes por periodo</h2>
          <p className="reportes__ayuda">
            Muestra las solicitudes cuyo periodo de vacaciones o fecha de permiso cae dentro del rango seleccionado.
          </p>

          <div className="reportes__filtros">
            <label className="reportes__campo">
              Desde
              <input
                type="date"
                value={filtrosSol.desde}
                onChange={(e) => setFiltrosSol({ ...filtrosSol, desde: e.target.value })}
              />
            </label>
            <label className="reportes__campo">
              Hasta
              <input
                type="date"
                value={filtrosSol.hasta}
                onChange={(e) => setFiltrosSol({ ...filtrosSol, hasta: e.target.value })}
              />
            </label>
            <label className="reportes__campo">
              Área
              <select
                value={filtrosSol.areaId}
                onChange={(e) => setFiltrosSol({ ...filtrosSol, areaId: e.target.value })}
              >
                <option value="">Todas</option>
                {opciones.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="reportes__campo">
              Tipo
              <select
                value={filtrosSol.tipo}
                onChange={(e) => setFiltrosSol({ ...filtrosSol, tipo: e.target.value as TipoSolicitud | "" })}
              >
                <option value="">Todos</option>
                <option value="VACACIONES">Vacaciones</option>
                <option value="PERMISO">Permiso</option>
                <option value="SUBSIDIO">Subsidio</option>
              </select>
            </label>
            <label className="reportes__campo">
              Estado
              <select
                value={filtrosSol.estado}
                onChange={(e) => setFiltrosSol({ ...filtrosSol, estado: e.target.value as EstadoSolicitud | "" })}
              >
                <option value="">Todos</option>
                <option value="PENDIENTE">Pendiente</option>
                <option value="APROBADA_AREA">Aprobada por área</option>
                <option value="APROBADA">Aprobada</option>
                <option value="RECHAZADA">Rechazada</option>
                <option value="CANCELADA">Cancelada</option>
                <option value="DISFRUTADA">Disfrutada</option>
              </select>
            </label>
            <button
              type="button"
              className="reportes__boton-generar"
              onClick={generarReporteSolicitudes}
              disabled={loadingSol}
            >
              {loadingSol ? "Generando…" : "Generar reporte"}
            </button>
          </div>

          {errorSol && (
            <p role="alert" className="reportes__error">
              {errorSol}
            </p>
          )}

          {consultadoSol && !loadingSol && (
            <>
              <div className="reportes__tarjetas">
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Total solicitudes</span>
                  <span className="reportes__tarjeta-valor">{resumenSol.total}</span>
                </div>
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Vacaciones</span>
                  <span className="reportes__tarjeta-valor">{resumenSol.vacaciones}</span>
                </div>
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Permisos</span>
                  <span className="reportes__tarjeta-valor">{resumenSol.permisos}</span>
                </div>
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Rechazadas</span>
                  <span className="reportes__tarjeta-valor">{resumenSol.rechazadas}</span>
                </div>
              </div>

              <div className="reportes__bloque">
                <h3>Solicitudes por área</h3>
                <GraficoBarras datos={porAreaSol} />
              </div>

              <div className="reportes__tabla-header">
                <h3>Detalle</h3>
                <button
                  type="button"
                  className="reportes__boton-exportar"
                  onClick={() => exportarReporteSolicitudesAExcel(filasSol, filtrosSol.desde, filtrosSol.hasta)}
                  disabled={filasSol.length === 0}
                >
                  Exportar a Excel
                </button>
              </div>

              {filasSol.length === 0 ? (
                <p className="reportes__vacio">No hay solicitudes en ese rango.</p>
              ) : (
                <div className="reportes__tabla-wrap">
                  <table className="reportes__tabla">
                    <thead>
                      <tr>
                        <th>Colaborador</th>
                        <th>Área</th>
                        <th>Tipo</th>
                        <th>Fechas</th>
                        <th>Días</th>
                        <th>Estado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasSol.map((f) => (
                        <tr key={f.id}>
                          <td>{f.colaboradorNombre}</td>
                          <td>{f.areaNombre}</td>
                          <td>{TIPO_LABEL[f.tipo]}</td>
                          <td>
                            {f.tipo === "VACACIONES" || f.tipo === "SUBSIDIO"
                              ? `${new Date(f.fechaInicio!).toLocaleDateString("es-NI")} - ${new Date(
                                  f.fechaFin!
                                ).toLocaleDateString("es-NI")}`
                              : new Date(f.fechaPermiso!).toLocaleDateString("es-NI")}
                          </td>
                          <td>
                            {f.tipo === "SUBSIDIO"
                              ? formatDias(diasSubsidio(f.fechaInicio, f.fechaFin))
                              : f.diasSolicitados != null
                                ? formatDias(f.diasSolicitados)
                                : "—"}
                          </td>
                          <td>
                            <span className={`reportes__badge reportes__badge--${f.estado.toLowerCase()}`}>
                              {ESTADO_LABEL[f.estado] ?? f.estado}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === "saldos" && (
        <section className="reportes__seccion">
          <h2 className="reportes__titulo-seccion">Saldos de vacaciones</h2>
          <p className="reportes__ayuda">Foto del saldo actual acumulado por colaborador.</p>

          <div className="reportes__filtros">
            <label className="reportes__campo">
              Área
              <select value={filtroAreaSaldos} onChange={(e) => setFiltroAreaSaldos(e.target.value)}>
                <option value="">Todas</option>
                {opciones.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="reportes__campo">
              Tipo de personal
              <select value={filtroTipoSaldos} onChange={(e) => setFiltroTipoSaldos(e.target.value)}>
                <option value="">Todos</option>
                {opciones.tipos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nombre}
                  </option>
                ))}
              </select>
            </label>
            <label className="reportes__campo reportes__campo--checkbox">
              <input type="checkbox" checked={soloActivos} onChange={(e) => setSoloActivos(e.target.checked)} />
              Solo activos
            </label>
          </div>

          {loadingSaldos && <p role="status">Cargando…</p>}
          {errorSaldos && (
            <p role="alert" className="reportes__error">
              {errorSaldos}
            </p>
          )}

          {!loadingSaldos && !errorSaldos && (
            <>
              <div className="reportes__tarjetas">
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Colaboradores</span>
                  <span className="reportes__tarjeta-valor">{resumenSaldos.totalColaboradores}</span>
                </div>
                <div className="reportes__tarjeta reportes__tarjeta--principal">
                  <span className="reportes__tarjeta-etiqueta">Días acumulados</span>
                  <span className="reportes__tarjeta-valor">{formatDias(resumenSaldos.totalDias)}</span>
                </div>
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Promedio por colaborador</span>
                  <span className="reportes__tarjeta-valor">{formatDias(resumenSaldos.promedio)}</span>
                </div>
              </div>

              <div className="reportes__bloque">
                <h3>Días acumulados por área</h3>
                <GraficoBarras datos={porAreaSaldos} formato={(v) => formatDias(v)} />
              </div>

              <div className="reportes__tabla-header">
                <h3>Detalle</h3>
                <button
                  type="button"
                  className="reportes__boton-exportar"
                  onClick={() =>
                    exportarReporteSaldosAExcel(
                      filasSaldos,
                      filtroAreaSaldos
                        ? opciones.areas.find((a) => a.id === filtroAreaSaldos)?.nombre ?? "area"
                        : "Todas las áreas"
                    )
                  }
                  disabled={filasSaldos.length === 0}
                >
                  Exportar a Excel
                </button>
              </div>

              {filasSaldos.length === 0 ? (
                <p className="reportes__vacio">No hay colaboradores que coincidan con el filtro.</p>
              ) : (
                <div className="reportes__tabla-wrap">
                  <table className="reportes__tabla">
                    <thead>
                      <tr>
                        <th>Código</th>
                        <th>Nombre</th>
                        <th>Área</th>
                        <th>Tipo</th>
                        <th>Activo</th>
                        <th>Saldo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasSaldos.map((c) => (
                        <tr key={c.id} className={!c.activo ? "reportes__fila-inactiva" : ""}>
                          <td>{c.codigo}</td>
                          <td>{c.nombre}</td>
                          <td>{c.areaNombre}</td>
                          <td>{c.tipoPersonalNombre}</td>
                          <td>{c.activo ? "Sí" : "No"}</td>
                          <td className={c.saldo < 0 ? "reportes__saldo-negativo" : ""}>{formatDias(c.saldo)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === "ausentismo" && (
        <section className="reportes__seccion">
          <h2 className="reportes__titulo-seccion">Ausentismo por periodo</h2>
          <p className="reportes__ayuda">
            Suma los días de vacaciones y permisos ya aprobados (al menos por el encargado de área) cuyo periodo cae
            en el rango seleccionado.
          </p>

          <div className="reportes__filtros">
            <label className="reportes__campo">
              Desde
              <input
                type="date"
                value={filtrosAus.desde}
                onChange={(e) => setFiltrosAus({ ...filtrosAus, desde: e.target.value })}
              />
            </label>
            <label className="reportes__campo">
              Hasta
              <input
                type="date"
                value={filtrosAus.hasta}
                onChange={(e) => setFiltrosAus({ ...filtrosAus, hasta: e.target.value })}
              />
            </label>
            <label className="reportes__campo">
              Área
              <select
                value={filtrosAus.areaId}
                onChange={(e) => setFiltrosAus({ ...filtrosAus, areaId: e.target.value })}
              >
                <option value="">Todas</option>
                {opciones.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="reportes__boton-generar"
              onClick={generarReporteAusentismo}
              disabled={loadingAus}
            >
              {loadingAus ? "Generando…" : "Generar reporte"}
            </button>
          </div>

          {errorAus && (
            <p role="alert" className="reportes__error">
              {errorAus}
            </p>
          )}

          {cargadoAus && !loadingAus && (
            <>
              <div className="reportes__tarjetas">
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Días de vacaciones</span>
                  <span className="reportes__tarjeta-valor">{formatDias(resumenAus.diasVacaciones)}</span>
                </div>
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Permisos</span>
                  <span className="reportes__tarjeta-valor">{resumenAus.permisos}</span>
                </div>
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Días de subsidio</span>
                  <span className="reportes__tarjeta-valor">{formatDias(resumenAus.diasSubsidio)}</span>
                </div>
                <div className="reportes__tarjeta reportes__tarjeta--principal">
                  <span className="reportes__tarjeta-etiqueta">Con más ausencias</span>
                  <span className="reportes__tarjeta-valor reportes__tarjeta-valor--texto">
                    {resumenAus.masAusente
                      ? `${resumenAus.masAusente.colaboradorNombre} (${formatDias(resumenAus.masAusente.totalDiasAusencia)})`
                      : "—"}
                  </span>
                </div>
              </div>

              <div className="reportes__bloque">
                <h3>Total de ausencia por área</h3>
                <GraficoBarras datos={porAreaAus} formato={(v) => formatDias(v)} />
              </div>

              <div className="reportes__tabla-header">
                <h3>Detalle por colaborador</h3>
                              <button
                  type="button"
                  className="reportes__boton-exportar"
                  onClick={exportarSaldos}
                  disabled={filasSaldos.length === 0 || exportandoSaldos}
                >
                  {exportandoSaldos ? "Generando…" : "Exportar a Excel"}
                </button>
              </div>

              {filasAus.length === 0 ? (
                <p className="reportes__vacio">No hay ausencias registradas en ese rango.</p>
              ) : (
                <div className="reportes__tabla-wrap">
                  <table className="reportes__tabla">
                    <thead>
                      <tr>
                        <th>Colaborador</th>
                        <th>Área</th>
                        <th>Días vacaciones</th>
                        <th>Permisos</th>
                        <th>Días permiso (equiv.)</th>
                        <th>Días subsidio</th>
                        <th>Total días</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasAus.map((f) => (
                        <tr key={f.colaboradorId}>
                          <td>{f.colaboradorNombre}</td>
                          <td>{f.areaNombre}</td>
                          <td>{formatDias(f.diasVacaciones)}</td>
                          <td>{f.cantidadPermisos}</td>
                          <td>{formatDias(f.diasPermisoEquivalentes)}</td>
                          <td>{formatDias(f.diasSubsidio)}</td>
                          <td>
                            <strong>{formatDias(f.totalDiasAusencia)}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {tab === "ajustes" && (
        <section className="reportes__seccion">
          <h2 className="reportes__titulo-seccion">Auditoría de ajustes manuales</h2>
          <p className="reportes__ayuda">
            Ajustes de saldo registrados manualmente desde el panel de RRHH (no incluye el devengo automático ni el
            descuento por vacaciones disfrutadas).
          </p>

          <div className="reportes__filtros">
            <label className="reportes__campo">
              Desde
              <input
                type="date"
                value={filtrosAj.desde}
                onChange={(e) => setFiltrosAj({ ...filtrosAj, desde: e.target.value })}
              />
            </label>
            <label className="reportes__campo">
              Hasta
              <input
                type="date"
                value={filtrosAj.hasta}
                onChange={(e) => setFiltrosAj({ ...filtrosAj, hasta: e.target.value })}
              />
            </label>
            <label className="reportes__campo">
              Área
              <select
                value={filtrosAj.areaId}
                onChange={(e) => setFiltrosAj({ ...filtrosAj, areaId: e.target.value })}
              >
                <option value="">Todas</option>
                {opciones.areas.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              className="reportes__boton-generar"
              onClick={generarReporteAjustes}
              disabled={loadingAj}
            >
              {loadingAj ? "Generando…" : "Generar reporte"}
            </button>
          </div>

          {errorAj && (
            <p role="alert" className="reportes__error">
              {errorAj}
            </p>
          )}

          {cargadoAj && !loadingAj && (
            <>
              <div className="reportes__tarjetas">
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Total de ajustes</span>
                  <span className="reportes__tarjeta-valor">{resumenAj.total}</span>
                </div>
                <div className="reportes__tarjeta">
                  <span className="reportes__tarjeta-etiqueta">Positivos / negativos</span>
                  <span className="reportes__tarjeta-valor">
                    {resumenAj.positivos} / {resumenAj.negativos}
                  </span>
                </div>
                <div
                  className={`reportes__tarjeta ${
                    resumenAj.neto < 0 ? "reportes__tarjeta--negativa" : "reportes__tarjeta--principal"
                  }`}
                >
                  <span className="reportes__tarjeta-etiqueta">Neto ajustado</span>
                  <span className="reportes__tarjeta-valor">{formatDias(resumenAj.neto)}</span>
                </div>
              </div>

              <div className="reportes__bloque">
                <h3>Neto ajustado por área</h3>
                <GraficoBarras datos={porAreaAj} formato={(v) => formatDias(v)} />
              </div>

              <div className="reportes__tabla-header">
                <h3>Detalle</h3>
                <button
                  type="button"
                  className="reportes__boton-exportar"
                  onClick={() => exportarReporteAjustesAExcel(filasAj, filtrosAj.desde, filtrosAj.hasta)}
                  disabled={filasAj.length === 0}
                >
                  Exportar a Excel
                </button>
              </div>

              {filasAj.length === 0 ? (
                <p className="reportes__vacio">No hay ajustes registrados en ese rango.</p>
              ) : (
                <div className="reportes__tabla-wrap">
                  <table className="reportes__tabla">
                    <thead>
                      <tr>
                        <th>Colaborador</th>
                        <th>Área</th>
                        <th>Fecha</th>
                        <th>Cantidad</th>
                        <th>Motivo</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filasAj.map((f) => (
                        <tr key={f.id}>
                          <td>{f.colaboradorNombre}</td>
                          <td>{f.areaNombre}</td>
                          <td>{new Date(f.fecha).toLocaleDateString("es-NI")}</td>
                          <td className={f.cantidad < 0 ? "reportes__saldo-negativo" : ""}>
                            {formatDias(f.cantidad)}
                          </td>
                          <td>{f.descripcion ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </main>
  );
}