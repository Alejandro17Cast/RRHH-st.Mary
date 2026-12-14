// src/features/asistencia/pages/AsistenciaPage.tsx
import { useEffect, useMemo, useState, type ChangeEvent } from "react";
import {
  obtenerReporteDelDia,
  obtenerReportePeriodo,
  registrarJustificacion,
  eliminarJustificacion,
  obtenerRosterParaVinculos,
  obtenerMapaIdDispositivo,
  vincularIdDispositivo,
  obtenerPersonasAsistencia,
  actualizarPersonaAsistencia,
  type ReporteDelDia,
  type ReportePeriodo,
  type ColaboradorParaVinculo,
  type Codigo,
  type PersonaAsistencia,
  type GrupoReporte,
} from "../api";
import {
  parsearInformeCsv,
  resolverColaboradores,
  importarMarcaciones,
  leerArchivoComoTexto,
  type FilaResuelta,
  type PendienteDeVincular,
} from "../importarCsv";
import { construirReporteTexto } from "../reporteTexto";
import { exportarReporteAsistenciaAExcel } from "../export";
import { hoyISO, semanaDe, mesDe, rangoSemana, rangoMes, rangoTrimestre, rangoSemestre, rangoAnio } from "../periodos";
import { GRUPO_LABEL, ORDEN_GRUPOS } from "../reglas";
import "./AsistenciaPage.css";

type Tab = "dia" | "semana" | "mes" | "trimestre" | "semestre" | "anio" | "personas";

const CODIGO_LABEL: Record<Codigo, string> = {
  PUNTUAL: "Puntual",
  T: "Tarde",
  TJ: "Tarde justificada",
  VAC: "Vacaciones",
  AJ: "Ausente justificado",
  J: "Justificado",
  SUB: "Subsidio",
  EXC: "Excluido",
};

function extraerMensaje(err: unknown, fallback: string): string {
  if (err && typeof err === "object" && "message" in err && typeof (err as { message?: unknown }).message === "string") {
    return (err as { message: string }).message;
  }
  return fallback;
}

function formatearPorcentaje(valor: number): string {
  return `${Math.round(valor * 1000) / 10}%`;
}

function formatearFechaCorta(fechaISO: string): string {
  const fecha = new Date(`${fechaISO}T00:00:00`);
  return fecha.toLocaleDateString("es-NI", { day: "2-digit", month: "2-digit" });
}

function GraficoBarras({
  datos,
  formato = (valor: number) => String(valor),
}: {
  datos: { nombre: string; total: number }[];
  formato?: (valor: number) => string;
}) {
  if (datos.length === 0) {
    return <p className="asistencia__vacio">No hay datos para graficar.</p>;
  }
  const valorMax = Math.max(...datos.map((d) => Math.abs(d.total)), 1);

  return (
    <div className="asistencia__grafico">
      {datos.map((d, i) => (
        <div className="asistencia__barra-fila" key={`${d.nombre}-${i}`}>
          <span className="asistencia__barra-etiqueta">{d.nombre}</span>
          <div className="asistencia__barra-pista">
            <div
              className="asistencia__barra"
              style={{ width: `${Math.min(100, (Math.abs(d.total) / valorMax) * 100)}%` }}
            />
          </div>
          <span className="asistencia__barra-valor">{formato(d.total)}</span>
        </div>
      ))}
    </div>
  );
}

const hoy = new Date();
const TRIMESTRE_ACTUAL = Math.floor(hoy.getMonth() / 3) + 1;
const SEMESTRE_ACTUAL = hoy.getMonth() < 6 ? 1 : 2;
const ANIO_ACTUAL = hoy.getFullYear();

export function AsistenciaPage() {
  const [tab, setTab] = useState<Tab>("dia");

  // --- Pestaña Día ---
  const [fecha, setFecha] = useState(hoyISO());
  const [reporte, setReporte] = useState<ReporteDelDia | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function cargar() {
    setLoading(true);
    setError("");
    try {
      setReporte(await obtenerReporteDelDia(fecha));
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar el reporte."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (tab === "dia") void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fecha, tab]);

  // --- Plan B: subir informe CSV del iVMS-4200 ---
  const [roster, setRoster] = useState<ColaboradorParaVinculo[]>([]);
  const [archivoNombre, setArchivoNombre] = useState("");
  const [filasCsv, setFilasCsv] = useState<FilaResuelta[]>([]);
  const [pendientes, setPendientes] = useState<PendienteDeVincular[]>([]);
  const [vinculosElegidos, setVinculosElegidos] = useState<Record<string, string>>({});
  const [importando, setImportando] = useState(false);
  const [mensajeImport, setMensajeImport] = useState("");
  const [errorImport, setErrorImport] = useState("");

  useEffect(() => {
    obtenerRosterParaVinculos()
      .then(setRoster)
      .catch(() => undefined);
  }, []);

  async function manejarArchivo(e: ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setErrorImport("");
    setMensajeImport("");
    try {
      const texto = await leerArchivoComoTexto(archivo);
      const filas = parsearInformeCsv(texto);
      const mapaId = await obtenerMapaIdDispositivo();
      const { resueltas, pendientes } = resolverColaboradores(filas, mapaId, roster);
      setArchivoNombre(archivo.name);
      setFilasCsv(resueltas);
      setPendientes(pendientes);
      setVinculosElegidos({});
    } catch (err) {
      setErrorImport(extraerMensaje(err, "No se pudo leer el archivo. ¿Es el CSV exportado del iVMS-4200?"));
    }
  }

  const filasDelDia = useMemo(() => filasCsv.filter((f) => f.fechaHora.slice(0, 10) === fecha), [filasCsv, fecha]);
  const personasDelDia = useMemo(() => new Set(filasDelDia.map((f) => f.idDispositivo)).size, [filasDelDia]);
  const sinVincularAun = pendientes.filter((p) => !vinculosElegidos[p.idDispositivo]);

  async function confirmarImportacion() {
    setImportando(true);
    setErrorImport("");
    setMensajeImport("");
    try {
      for (const [idDispositivo, colaboradorId] of Object.entries(vinculosElegidos)) {
        if (colaboradorId) await vincularIdDispositivo(colaboradorId, idDispositivo);
      }
      const filasConVinculos = filasCsv.map((f) =>
        f.colaboradorId ? f : { ...f, colaboradorId: vinculosElegidos[f.idDispositivo] ?? null }
      );
      const { insertadas } = await importarMarcaciones(filasConVinculos, fecha);
      setMensajeImport(`${insertadas} marcaciones importadas para el ${fecha}.`);
      setFilasCsv([]);
      setPendientes([]);
      setArchivoNombre("");
      await cargar();
    } catch (err) {
      setErrorImport(extraerMensaje(err, "No se pudo importar el archivo."));
    } finally {
      setImportando(false);
    }
  }

  // --- Justificaciones manuales (AJ/J) ---
  const [justificando, setJustificando] = useState<string | null>(null);
  const [codigoForm, setCodigoForm] = useState<"AJ" | "J">("AJ");
  const [notaForm, setNotaForm] = useState("");

  async function guardarJustificacion(colaboradorId: string) {
    try {
      await registrarJustificacion({ colaboradorId, fecha, codigo: codigoForm, nota: notaForm });
      setJustificando(null);
      setNotaForm("");
      await cargar();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo guardar la justificación."));
    }
  }

  async function quitarJustificacion(colaboradorId: string) {
    try {
      await eliminarJustificacion(colaboradorId, fecha);
      await cargar();
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo quitar la justificación."));
    }
  }

  const [copiado, setCopiado] = useState(false);
  const [exportando, setExportando] = useState(false);

  async function copiarReporte() {
    if (!reporte) return;
    await navigator.clipboard.writeText(construirReporteTexto(reporte));
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  async function exportarReporte() {
    if (!reporte) return;
    setExportando(true);
    try {
      await exportarReporteAsistenciaAExcel(reporte);
    } finally {
      setExportando(false);
    }
  }

  // --- Pestañas por periodo (semana/mes/trimestre/semestre/año) ---
  const [semanaValor, setSemanaValor] = useState(semanaDe(hoyISO()));
  const [mesValor, setMesValor] = useState(mesDe(hoyISO()));
  const [trimestreAnio, setTrimestreAnio] = useState(ANIO_ACTUAL);
  const [trimestreNum, setTrimestreNum] = useState(TRIMESTRE_ACTUAL);
  const [semestreAnio, setSemestreAnio] = useState(ANIO_ACTUAL);
  const [semestreNum, setSemestreNum] = useState(SEMESTRE_ACTUAL);
  const [anioValor, setAnioValor] = useState(ANIO_ACTUAL);

  const [periodo, setPeriodo] = useState<ReportePeriodo | null>(null);
  const [loadingPeriodo, setLoadingPeriodo] = useState(false);
  const [errorPeriodo, setErrorPeriodo] = useState("");

  function rangoActual() {
    if (tab === "semana") return rangoSemana(semanaValor);
    if (tab === "mes") return rangoMes(mesValor);
    if (tab === "trimestre") return rangoTrimestre(trimestreAnio, trimestreNum);
    if (tab === "semestre") return rangoSemestre(semestreAnio, semestreNum);
    if (tab === "anio") return rangoAnio(anioValor);
    return null;
  }

  async function generarReportePeriodo() {
    const rango = rangoActual();
    if (!rango) return;
    setLoadingPeriodo(true);
    setErrorPeriodo("");
    try {
      setPeriodo(await obtenerReportePeriodo(rango.desde, rango.hasta));
    } catch (err) {
      setErrorPeriodo(extraerMensaje(err, "No se pudo generar el reporte del periodo."));
    } finally {
      setLoadingPeriodo(false);
    }
  }

  useEffect(() => {
    if (tab !== "dia" && tab !== "personas") void generarReportePeriodo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const anios = Array.from({ length: 6 }, (_, i) => ANIO_ACTUAL - i);

  // --- Pestaña Personas: grupo de reporte y excepciones por colaborador ---
  const [personas, setPersonas] = useState<PersonaAsistencia[]>([]);
  const [loadingPersonas, setLoadingPersonas] = useState(true);
  const [errorPersonas, setErrorPersonas] = useState("");
  const [exitoPersonas, setExitoPersonas] = useState("");
  const [filtroPersonas, setFiltroPersonas] = useState("");
  const [edicionPersonas, setEdicionPersonas] = useState<Record<string, PersonaAsistencia>>({});
  const [guardandoPersonaId, setGuardandoPersonaId] = useState<string | null>(null);

  async function cargarPersonas() {
    setLoadingPersonas(true);
    setErrorPersonas("");
    try {
      const data = await obtenerPersonasAsistencia();
      setPersonas(data);
      const draft: Record<string, PersonaAsistencia> = {};
      for (const p of data) draft[p.colaboradorId] = p;
      setEdicionPersonas(draft);
    } catch (err) {
      setErrorPersonas(extraerMensaje(err, "No se pudo cargar la lista de personas."));
    } finally {
      setLoadingPersonas(false);
    }
  }

  useEffect(() => {
    void cargarPersonas();
  }, []);

  function actualizarCampoPersona<K extends keyof PersonaAsistencia>(
    colaboradorId: string,
    campo: K,
    valor: PersonaAsistencia[K]
  ) {
    setEdicionPersonas((actual) => ({
      ...actual,
      [colaboradorId]: { ...actual[colaboradorId], [campo]: valor },
    }));
  }

  async function guardarPersona(colaboradorId: string) {
    const draft = edicionPersonas[colaboradorId];
    if (!draft?.grupoReporte) {
      setErrorPersonas("Elige un grupo de reporte antes de guardar.");
      return;
    }

    setGuardandoPersonaId(colaboradorId);
    setErrorPersonas("");
    try {
      await actualizarPersonaAsistencia(colaboradorId, {
        grupoReporte: draft.grupoReporte,
        horaEntradaAutorizada: draft.horaEntradaAutorizada,
        excluidoDeReporte: draft.excluidoDeReporte,
        soloSalidaValida: draft.soloSalidaValida,
        marcajeInvertido: draft.marcajeInvertido,
      });
      setExitoPersonas("Guardado.");
      setTimeout(() => setExitoPersonas(""), 2500);
      await cargarPersonas();
    } catch (err) {
      setErrorPersonas(extraerMensaje(err, "No se pudo guardar la configuración de esta persona."));
    } finally {
      setGuardandoPersonaId(null);
    }
  }

  const personasFiltradas = useMemo(() => {
    const q = filtroPersonas.trim().toLowerCase();
    if (!q) return personas;
    return personas.filter((p) => p.nombre.toLowerCase().includes(q) || p.codigo.toLowerCase().includes(q));
  }, [personas, filtroPersonas]);

  return (
    <main className="asistencia">
      <header className="asistencia__header">
        <span className="asistencia__eyebrow">Recursos Humanos</span>
        <h1 className="asistencia__titulo">Asistencia</h1>
      </header>

      <nav className="asistencia__tabs" role="tablist">
        {(
          [
            ["dia", "Día"],
            ["semana", "Semana"],
            ["mes", "Mes"],
            ["trimestre", "Trimestre"],
            ["semestre", "Semestre"],
            ["anio", "Año"],
            ["personas", "Personas"],
          ] as [Tab, string][]
        ).map(([valor, etiqueta]) => (
          <button
            key={valor}
            type="button"
            role="tab"
            aria-selected={tab === valor}
            className={`asistencia__tab ${tab === valor ? "asistencia__tab--activa" : ""}`}
            onClick={() => setTab(valor)}
          >
            {etiqueta}
          </button>
        ))}
      </nav>

      {tab === "dia" && (
        <>
          <section className="asistencia__seccion">
            <div className="asistencia__filtros">
              <label className="asistencia__campo">
                Fecha
                <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </label>
            </div>
          </section>

          <section className="asistencia__seccion">
            <h2 className="asistencia__titulo-seccion">Subir informe del reloj (CSV)</h2>
            <p className="asistencia__ayuda">
              Plan B: mientras la sincronización en vivo con el iVMS-4200 no esté activa, sube aquí el "Informe
              DDMMYY.csv" exportado a mano. El archivo puede traer varios días — solo se importan las marcaciones del{" "}
              {fecha}.
            </p>

            <label className="asistencia__subir-archivo">
              <input type="file" accept=".csv" onChange={manejarArchivo} />
              {archivoNombre ? `Archivo: ${archivoNombre}` : "Elegir archivo CSV…"}
            </label>

            {errorImport && (
              <p role="alert" className="asistencia__error">
                {errorImport}
              </p>
            )}
            {mensajeImport && <p className="asistencia__exito">{mensajeImport}</p>}

            {filasCsv.length > 0 && (
              <div className="asistencia__preview-csv">
                <p>
                  {filasDelDia.length} marcaciones · {personasDelDia} personas con fecha {fecha} en este archivo.
                  {sinVincularAun.length > 0 && ` ${sinVincularAun.length} persona(s) sin vincular todavía.`}
                </p>

                {pendientes.length > 0 && (
                  <div className="asistencia__pendientes">
                    <h3>Vincular personas nuevas del reloj</h3>
                    <p className="asistencia__ayuda">
                      No se reconoció el ID del dispositivo para estos nombres. Elige a quién corresponde (o déjalo
                      en blanco si no es nadie del roster) — se recuerda para la próxima vez.
                    </p>
                    {pendientes.map((p) => (
                      <div className="asistencia__pendiente-fila" key={p.idDispositivo}>
                        <span>{p.nombre}</span>
                        <select
                          value={vinculosElegidos[p.idDispositivo] ?? ""}
                          onChange={(e) =>
                            setVinculosElegidos({ ...vinculosElegidos, [p.idDispositivo]: e.target.value })
                          }
                        >
                          <option value="">No es nadie del roster</option>
                          {(p.candidatos.length > 0 ? p.candidatos : roster).map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.codigo} — {c.nombre}
                            </option>
                          ))}
                        </select>
                      </div>
                    ))}
                  </div>
                )}

                <button
                  type="button"
                  className="asistencia__boton-primario"
                  onClick={confirmarImportacion}
                  disabled={importando}
                >
                  {importando ? "Importando…" : "Importar"}
                </button>
              </div>
            )}
          </section>

          {error && (
            <p role="alert" className="asistencia__error">
              {error}
            </p>
          )}

          {loading && <p role="status">Cargando…</p>}

          {!loading && reporte && (
            <>
              {reporte.fueraDeRoster.length > 0 && (
                <section className="asistencia__seccion asistencia__alerta">
                  <h2 className="asistencia__titulo-seccion">Marcó pero no está en el roster</h2>
                  <ul>
                    {reporte.fueraDeRoster.map((f) => (
                      <li key={f.colaboradorId}>
                        {f.colaboradorNombre} ({f.codigoColaborador}) — {f.hora}
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="asistencia__seccion">
                <div className="asistencia__tabla-header">
                  <h2 className="asistencia__titulo-seccion">Asistencia de colaborador</h2>
                  <div className="asistencia__acciones-reporte">
                    <button type="button" className="asistencia__boton-secundario" onClick={copiarReporte}>
                      {copiado ? "¡Copiado!" : "Copiar reporte"}
                    </button>
                    <button
                      type="button"
                      className="asistencia__boton-secundario"
                      onClick={exportarReporte}
                      disabled={exportando}
                    >
                      {exportando ? "Generando…" : "Exportar a Excel"}
                    </button>
                  </div>
                </div>

                <div className="asistencia__tabla-wrap">
                  <table className="asistencia__tabla asistencia__tabla--resumen">
                    <thead>
                      <tr>
                        <th></th>
                        <th># colaboradores</th>
                        <th>Presentes en tiempo / Justificados</th>
                        <th>Ausentes / Tarde</th>
                        <th>% de asistencia puntual</th>
                      </tr>
                    </thead>
                    <tbody>
                      {reporte.grupos.map((g) => (
                        <tr key={g.grupo}>
                          <td data-label="Grupo">{g.etiqueta}</td>
                          <td data-label="# colaboradores">{g.totalColaboradores}</td>
                          <td data-label="Presentes/Justificados">{g.presentesOJustificados}</td>
                          <td data-label="Ausentes/Tarde">{g.tarde}</td>
                          <td data-label="% puntual">
                            {g.totalColaboradores > 0
                              ? formatearPorcentaje(g.presentesOJustificados / g.totalColaboradores)
                              : "—"}
                          </td>
                        </tr>
                      ))}
                      <tr className="asistencia__tabla-totales">
                        <td data-label="Grupo">Totales</td>
                        <td data-label="# colaboradores">{reporte.totales.colaboradores}</td>
                        <td data-label="Presentes/Justificados">{reporte.totales.presentesOJustificados}</td>
                        <td data-label="Ausentes/Tarde">{reporte.totales.tarde}</td>
                        <td data-label="% puntual">
                          {reporte.totales.colaboradores > 0
                            ? formatearPorcentaje(reporte.totales.presentesOJustificados / reporte.totales.colaboradores)
                            : "—"}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="asistencia__seccion">
                <h2 className="asistencia__titulo-seccion">Detalle por grupo</h2>

                {reporte.grupos.map((g) => (
                  <div className="asistencia__grupo" key={g.grupo}>
                    <div className="asistencia__grupo-header">
                      <h3>{g.etiqueta}</h3>
                      <span className="asistencia__grupo-resumen">
                        {g.totalColaboradores} colaboradores · {g.presentesOJustificados} presentes/justificados ·{" "}
                        {g.tarde} tarde
                      </span>
                    </div>

                    {g.personas.length === 0 ? (
                      <p className="asistencia__vacio">Sin colaboradores en este grupo.</p>
                    ) : (
                      <div className="asistencia__tabla-wrap">
                        <table className="asistencia__tabla">
                          <thead>
                            <tr>
                              <th>Colaborador</th>
                              <th>Código</th>
                              <th>Hora</th>
                              <th>Observación</th>
                              <th>Acciones</th>
                            </tr>
                          </thead>
                          <tbody>
                            {g.personas.map((p) => (
                              <tr key={p.colaboradorId}>
                                <td data-label="Colaborador">
                                  {p.colaboradorNombre}{" "}
                                  <span className="asistencia__codigo-pill">{p.codigoColaborador}</span>
                                </td>
                                <td data-label="Código">
                                  <span className={`asistencia__badge asistencia__badge--${p.codigo.toLowerCase()}`}>
                                    {CODIGO_LABEL[p.codigo]}
                                  </span>
                                </td>
                                <td data-label="Hora">{p.horaMostrada ?? (p.codigo === "T" ? "No marcó" : "—")}</td>
                                <td data-label="Observación">{p.observacion ?? "—"}</td>
                                <td data-label="Acciones">
                                  {p.codigo === "AJ" || p.codigo === "J" ? (
                                    <button
                                      type="button"
                                      className="asistencia__boton-enlace"
                                      onClick={() => quitarJustificacion(p.colaboradorId)}
                                    >
                                      Quitar justificación
                                    </button>
                                  ) : justificando === p.colaboradorId ? (
                                    <div className="asistencia__form-justificar">
                                      <select
                                        value={codigoForm}
                                        onChange={(e) => setCodigoForm(e.target.value as "AJ" | "J")}
                                      >
                                        <option value="AJ">Ausente justificado (AJ)</option>
                                        <option value="J">Justificado (J)</option>
                                      </select>
                                      <input
                                        type="text"
                                        placeholder="Nota (opcional)"
                                        value={notaForm}
                                        onChange={(e) => setNotaForm(e.target.value)}
                                      />
                                      <button
                                        type="button"
                                        className="asistencia__boton-enlace"
                                        onClick={() => guardarJustificacion(p.colaboradorId)}
                                      >
                                        Guardar
                                      </button>
                                      <button
                                        type="button"
                                        className="asistencia__boton-enlace"
                                        onClick={() => setJustificando(null)}
                                      >
                                        Cancelar
                                      </button>
                                    </div>
                                  ) : (
                                    p.codigo !== "VAC" &&
                                    p.codigo !== "SUB" &&
                                    p.codigo !== "TJ" &&
                                    p.codigo !== "EXC" && (
                                      <button
                                        type="button"
                                        className="asistencia__boton-enlace"
                                        onClick={() => {
                                          setJustificando(p.colaboradorId);
                                          setCodigoForm("AJ");
                                          setNotaForm("");
                                        }}
                                      >
                                        Justificar
                                      </button>
                                    )
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                ))}
              </section>
            </>
          )}
        </>
      )}

      {tab !== "dia" && tab !== "personas" && (
        <section className="asistencia__seccion">
          <h2 className="asistencia__titulo-seccion">
            Reporte por {tab === "semana" ? "semana" : tab === "mes" ? "mes" : tab}
          </h2>

          <div className="asistencia__filtros">
            {tab === "semana" && (
              <label className="asistencia__campo">
                Semana
                <input type="week" value={semanaValor} onChange={(e) => setSemanaValor(e.target.value)} />
              </label>
            )}
            {tab === "mes" && (
              <label className="asistencia__campo">
                Mes
                <input type="month" value={mesValor} onChange={(e) => setMesValor(e.target.value)} />
              </label>
            )}
            {tab === "trimestre" && (
              <>
                <label className="asistencia__campo">
                  Año
                  <select value={trimestreAnio} onChange={(e) => setTrimestreAnio(Number(e.target.value))}>
                    {anios.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="asistencia__campo">
                  Trimestre
                  <select value={trimestreNum} onChange={(e) => setTrimestreNum(Number(e.target.value))}>
                    <option value={1}>T1 (Ene–Mar)</option>
                    <option value={2}>T2 (Abr–Jun)</option>
                    <option value={3}>T3 (Jul–Sep)</option>
                    <option value={4}>T4 (Oct–Dic)</option>
                  </select>
                </label>
              </>
            )}
            {tab === "semestre" && (
              <>
                <label className="asistencia__campo">
                  Año
                  <select value={semestreAnio} onChange={(e) => setSemestreAnio(Number(e.target.value))}>
                    {anios.map((a) => (
                      <option key={a} value={a}>
                        {a}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="asistencia__campo">
                  Semestre
                  <select value={semestreNum} onChange={(e) => setSemestreNum(Number(e.target.value))}>
                    <option value={1}>S1 (Ene–Jun)</option>
                    <option value={2}>S2 (Jul–Dic)</option>
                  </select>
                </label>
              </>
            )}
            {tab === "anio" && (
              <label className="asistencia__campo">
                Año
                <select value={anioValor} onChange={(e) => setAnioValor(Number(e.target.value))}>
                  {anios.map((a) => (
                    <option key={a} value={a}>
                      {a}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              className="asistencia__boton-generar"
              onClick={generarReportePeriodo}
              disabled={loadingPeriodo}
            >
              {loadingPeriodo ? "Generando…" : "Generar reporte"}
            </button>
          </div>

          {errorPeriodo && (
            <p role="alert" className="asistencia__error">
              {errorPeriodo}
            </p>
          )}

          {!loadingPeriodo && periodo && (
            <>
              {periodo.diasEvaluados.length === 0 ? (
                <p className="asistencia__vacio">
                  No hay marcaciones cargadas entre {periodo.desde} y {periodo.hasta}. Sube el CSV del reloj en la
                  pestaña "Día" para esos días y vuelve a generar el reporte.
                </p>
              ) : (
                <>
                  <div className="asistencia__tarjetas">
                    <div className="asistencia__tarjeta">
                      <span className="asistencia__tarjeta-etiqueta">Días evaluados</span>
                      <span className="asistencia__tarjeta-valor">{periodo.diasEvaluados.length}</span>
                    </div>
                    <div className="asistencia__tarjeta asistencia__tarjeta--principal">
                      <span className="asistencia__tarjeta-etiqueta">% puntualidad</span>
                      <span className="asistencia__tarjeta-valor">
                        {formatearPorcentaje(periodo.totales.porcentajePuntualidad)}
                      </span>
                    </div>
                    <div className="asistencia__tarjeta asistencia__tarjeta--negativa">
                      <span className="asistencia__tarjeta-etiqueta">Tardanzas (T)</span>
                      <span className="asistencia__tarjeta-valor">{periodo.totales.tarde}</span>
                    </div>
                  </div>

                  <div className="asistencia__bloque">
                    <h3>Tardanzas por grupo</h3>
                    <GraficoBarras datos={periodo.grupos.map((g) => ({ nombre: g.etiqueta, total: g.tarde }))} />
                  </div>

                  <div className="asistencia__bloque">
                    <h3>Tardanzas por día</h3>
                    <GraficoBarras
                      datos={periodo.porDia.map((d) => ({ nombre: formatearFechaCorta(d.fecha), total: d.tarde }))}
                    />
                  </div>

                  <div className="asistencia__tabla-wrap">
                    <table className="asistencia__tabla asistencia__tabla--resumen">
                      <thead>
                        <tr>
                          <th></th>
                          <th># colaboradores</th>
                          <th>Días evaluados</th>
                          <th>Tardanzas</th>
                          <th>% puntualidad</th>
                        </tr>
                      </thead>
                      <tbody>
                        {periodo.grupos.map((g) => (
                          <tr key={g.grupo}>
                            <td data-label="Grupo">{g.etiqueta}</td>
                            <td data-label="# colaboradores">{g.colaboradores}</td>
                            <td data-label="Días evaluados">{g.personaDias}</td>
                            <td data-label="Tardanzas">{g.tarde}</td>
                            <td data-label="% puntualidad">{formatearPorcentaje(g.porcentajePuntualidad)}</td>
                          </tr>
                        ))}
                        <tr className="asistencia__tabla-totales">
                          <td data-label="Grupo">Totales</td>
                          <td data-label="# colaboradores">—</td>
                          <td data-label="Días evaluados">{periodo.totales.personaDias}</td>
                          <td data-label="Tardanzas">{periodo.totales.tarde}</td>
                          <td data-label="% puntualidad">{formatearPorcentaje(periodo.totales.porcentajePuntualidad)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {periodo.rankingTarde.length > 0 && (
                    <div className="asistencia__bloque">
                      <h3>Más tardanzas en el periodo</h3>
                      <div className="asistencia__tabla-wrap">
                        <table className="asistencia__tabla">
                          <thead>
                            <tr>
                              <th>Colaborador</th>
                              <th>Grupo</th>
                              <th>Tardanzas</th>
                              <th>Días evaluados</th>
                            </tr>
                          </thead>
                          <tbody>
                            {periodo.rankingTarde.map((f) => (
                              <tr key={f.colaboradorId}>
                                <td data-label="Colaborador">
                                  {f.colaboradorNombre} <span className="asistencia__codigo-pill">{f.codigoColaborador}</span>
                                </td>
                                <td data-label="Grupo">{GRUPO_LABEL[f.grupoReporte]}</td>
                                <td data-label="Tardanzas">{f.tarde}</td>
                                <td data-label="Días evaluados">{f.diasEvaluados}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </section>
      )}

      {tab === "personas" && (
        <section className="asistencia__seccion">
          <h2 className="asistencia__titulo-seccion">Personas</h2>
          <p className="asistencia__ayuda">
            Grupo de reporte y excepciones de cada colaborador. La hora de entrada especial reemplaza el límite
            general del grupo para esa persona en el cálculo de tardanzas; dejarla vacía vuelve a usar el límite
            general.
          </p>

          <div className="asistencia__filtros">
            <label className="asistencia__campo">
              Buscar
              <input
                type="text"
                placeholder="Nombre o código…"
                value={filtroPersonas}
                onChange={(e) => setFiltroPersonas(e.target.value)}
              />
            </label>
          </div>

          {errorPersonas && (
            <p role="alert" className="asistencia__error">
              {errorPersonas}
            </p>
          )}
          {exitoPersonas && <p className="asistencia__exito">{exitoPersonas}</p>}

          {loadingPersonas ? (
            <p role="status">Cargando…</p>
          ) : (
            <div className="asistencia__tabla-wrap">
              <table className="asistencia__tabla">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Grupo de reporte</th>
                    <th>Hora de entrada especial</th>
                    <th>Excluido</th>
                    <th>Solo salida</th>
                    <th>Marcaje invertido</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {personasFiltradas.map((p) => {
                    const draft = edicionPersonas[p.colaboradorId] ?? p;
                    return (
                      <tr key={p.colaboradorId}>
                        <td data-label="Colaborador">
                          {p.nombre} <span className="asistencia__codigo-pill">{p.codigo}</span>
                        </td>
                        <td data-label="Grupo de reporte">
                          <select
                            value={draft.grupoReporte ?? ""}
                            onChange={(e) =>
                              actualizarCampoPersona(
                                p.colaboradorId,
                                "grupoReporte",
                                (e.target.value || null) as GrupoReporte | null
                              )
                            }
                          >
                            <option value="">— Sin asignar —</option>
                            {ORDEN_GRUPOS.map((g) => (
                              <option key={g} value={g}>
                                {GRUPO_LABEL[g]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td data-label="Hora de entrada especial">
                          <input
                            type="time"
                            value={draft.horaEntradaAutorizada?.slice(0, 5) ?? ""}
                            onChange={(e) =>
                              actualizarCampoPersona(
                                p.colaboradorId,
                                "horaEntradaAutorizada",
                                e.target.value || null
                              )
                            }
                          />
                        </td>
                        <td data-label="Excluido">
                          <input
                            type="checkbox"
                            checked={draft.excluidoDeReporte}
                            onChange={(e) =>
                              actualizarCampoPersona(p.colaboradorId, "excluidoDeReporte", e.target.checked)
                            }
                          />
                        </td>
                        <td data-label="Solo salida">
                          <input
                            type="checkbox"
                            checked={draft.soloSalidaValida}
                            onChange={(e) =>
                              actualizarCampoPersona(p.colaboradorId, "soloSalidaValida", e.target.checked)
                            }
                          />
                        </td>
                        <td data-label="Marcaje invertido">
                          <input
                            type="checkbox"
                            checked={draft.marcajeInvertido}
                            onChange={(e) =>
                              actualizarCampoPersona(p.colaboradorId, "marcajeInvertido", e.target.checked)
                            }
                          />
                        </td>
                        <td data-label="Acción">
                          <button
                            type="button"
                            className="asistencia__boton-enlace"
                            disabled={guardandoPersonaId === p.colaboradorId}
                            onClick={() => guardarPersona(p.colaboradorId)}
                          >
                            {guardandoPersonaId === p.colaboradorId ? "Guardando…" : "Guardar"}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
