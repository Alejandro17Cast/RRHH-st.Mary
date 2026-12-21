import { useEffect, useState } from "react";
import {
  obtenerTiposPersonal,
  actualizarTipoPersonal,
  crearTipoPersonal,
  obtenerAreas,
  actualizarArea,
  crearArea,
  obtenerFeriados,
  crearFeriado,
  eliminarFeriado,
  obtenerHorariosArea,
  cambiarHorarioArea,
  obtenerCierresArea,
  crearCierreArea,
  eliminarCierreArea,
  obtenerConfiguracionGeneral,
  actualizarConfiguracionGeneral,
  obtenerCategoriasEvaluacion,
  actualizarCategoriaEvaluacion,
  crearCategoriaEvaluacion,
  obtenerPeriodosEvaluacion,
  actualizarPeriodoEvaluacion,
  crearPeriodoEvaluacion,
  type TipoPersonal,
  type Area,
  type Feriado,
  type HorarioArea,
  type CierreArea,
  type CategoriaEvaluacion,
  type PeriodoEvaluacion,
} from "../api";
import { ModalAviso } from "../../../components/ModalAviso";
import "./ConfiguracionPage.css";

type Tab = "tipos" | "areas" | "feriados" | "horarios" | "evaluaciones" | "general";

type EdicionHorario = { horaEntrada: string; horaSalida: string; vigenciaDesde: string };

/** Formatea una fecha "YYYY-MM-DD" sin pasar por Date/UTC, para no correr un día por la zona horaria del navegador. */
function formatFecha(fecha: string): string {
  const [anio, mes, dia] = fecha.split("-");
  return `${dia}/${mes}/${anio}`;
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

/** Traduce códigos de error comunes de Postgres a un mensaje legible. */
function mensajeAmigable(err: unknown, fallback: string): string {
  console.error(err);
  const codigo =
    err && typeof err === "object" && "code" in err ? (err as { code?: string }).code : undefined;

  if (codigo === "23505") return "Ya existe un registro con ese nombre o fecha.";
  if (codigo === "23514") return "Uno de los valores no cumple el formato esperado.";
  return extraerMensaje(err, fallback);
}

export function ConfiguracionPage() {
  const [tab, setTab] = useState<Tab>("tipos");

  const [tipos, setTipos] = useState<TipoPersonal[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [feriados, setFeriados] = useState<Feriado[]>([]);
  const [horarios, setHorarios] = useState<HorarioArea[]>([]);
  const [cierres, setCierres] = useState<CierreArea[]>([]);
  const [categoriasEvaluacion, setCategoriasEvaluacion] = useState<CategoriaEvaluacion[]>([]);
  const [periodosEvaluacion, setPeriodosEvaluacion] = useState<PeriodoEvaluacion[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [mensajeExito, setMensajeExito] = useState("");

  const [nuevoTipoNombre, setNuevoTipoNombre] = useState("");
  const [nuevoTipoDias, setNuevoTipoDias] = useState("");
  const [nuevoTipoPrefijo, setNuevoTipoPrefijo] = useState("");
  const [creandoTipo, setCreandoTipo] = useState(false);
  const [guardandoTipoId, setGuardandoTipoId] = useState<string | null>(null);

  const [nuevaAreaNombre, setNuevaAreaNombre] = useState("");
  const [creandoArea, setCreandoArea] = useState(false);
  const [guardandoAreaId, setGuardandoAreaId] = useState<string | null>(null);

  const [nuevoFeriadoFecha, setNuevoFeriadoFecha] = useState("");
  const [nuevoFeriadoNombre, setNuevoFeriadoNombre] = useState("");
  const [creandoFeriado, setCreandoFeriado] = useState(false);
  const [eliminandoFeriadoId, setEliminandoFeriadoId] = useState<string | null>(null);
  const [confirmarEliminarFeriado, setConfirmarEliminarFeriado] = useState<Feriado | null>(null);

  const [limiteAcumulacion, setLimiteAcumulacion] = useState("");
  const [diasEscalamiento, setDiasEscalamiento] = useState("");
  const [guardandoGeneral, setGuardandoGeneral] = useState(false);

  const [edicionHorario, setEdicionHorario] = useState<Record<string, EdicionHorario>>({});
  const [guardandoHorarioAreaId, setGuardandoHorarioAreaId] = useState<string | null>(null);

  const [nuevoCierreAreaId, setNuevoCierreAreaId] = useState("");
  const [nuevoCierreInicio, setNuevoCierreInicio] = useState("");
  const [nuevoCierreFin, setNuevoCierreFin] = useState("");
  const [nuevoCierreMotivo, setNuevoCierreMotivo] = useState("");
  const [creandoCierre, setCreandoCierre] = useState(false);
  const [eliminandoCierreId, setEliminandoCierreId] = useState<string | null>(null);
  const [confirmarEliminarCierre, setConfirmarEliminarCierre] = useState<CierreArea | null>(null);

  const [nuevaCategoriaNombre, setNuevaCategoriaNombre] = useState("");
  const [creandoCategoria, setCreandoCategoria] = useState(false);
  const [guardandoCategoriaId, setGuardandoCategoriaId] = useState<string | null>(null);

  const [nuevoPeriodoNombre, setNuevoPeriodoNombre] = useState("");
  const [nuevoPeriodoInicio, setNuevoPeriodoInicio] = useState("");
  const [nuevoPeriodoFin, setNuevoPeriodoFin] = useState("");
  const [creandoPeriodo, setCreandoPeriodo] = useState(false);
  const [guardandoPeriodoId, setGuardandoPeriodoId] = useState<string | null>(null);

  async function cargarTodo() {
    try {
      const [misTipos, misAreas, misFeriados, misHorarios, misCierres, miConfigGeneral, misCategorias, misPeriodos] =
        await Promise.all([
          obtenerTiposPersonal(),
          obtenerAreas(),
          obtenerFeriados(),
          obtenerHorariosArea(),
          obtenerCierresArea(),
          obtenerConfiguracionGeneral(),
          obtenerCategoriasEvaluacion(),
          obtenerPeriodosEvaluacion(),
        ]);
      setTipos(misTipos);
      setAreas(misAreas);
      setFeriados(misFeriados);
      setHorarios(misHorarios);
      setCierres(misCierres);
      setCategoriasEvaluacion(misCategorias);
      setPeriodosEvaluacion(misPeriodos);
      setLimiteAcumulacion(miConfigGeneral.limiteAcumulacionDias?.toString() ?? "");
      setDiasEscalamiento(miConfigGeneral.diasEscalamiento?.toString() ?? "");

      const draftInicial: Record<string, EdicionHorario> = {};
      for (const h of misHorarios) {
        draftInicial[h.areaId] = {
          horaEntrada: h.horaEntrada?.slice(0, 5) ?? "",
          horaSalida: h.horaSalida?.slice(0, 5) ?? "",
          vigenciaDesde: "",
        };
      }
      setEdicionHorario(draftInicial);
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo cargar la configuración."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargarTodo();
  }, []);

  function mostrarExito(texto: string) {
    setMensajeExito(texto);
    setError("");
    setTimeout(() => setMensajeExito(""), 3000);
  }

  function actualizarCampoTipo(id: string, campo: keyof TipoPersonal, valor: string | number | boolean) {
    setTipos((actuales) => actuales.map((t) => (t.id === id ? { ...t, [campo]: valor } : t)));
  }

  async function guardarTipo(tipo: TipoPersonal) {
    const nombre = tipo.nombre.trim();

    if (!nombre) {
      setError("El nombre del tipo de personal no puede quedar vacío.");
      return;
    }
    if (!Number.isFinite(tipo.diasPorAnio) || tipo.diasPorAnio <= 0) {
      setError("Los días por año deben ser un número mayor que cero.");
      return;
    }

    setGuardandoTipoId(tipo.id);
    try {
      await actualizarTipoPersonal(tipo.id, {
        nombre,
        diasPorAnio: tipo.diasPorAnio,
        prefijoCodigo: tipo.prefijoCodigo ?? "",
        activo: tipo.activo,
      });
      mostrarExito("Tipo de personal actualizado.");
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo guardar el tipo de personal."));
    } finally {
      setGuardandoTipoId(null);
    }
  }

  async function handleCrearTipo() {
    const nombre = nuevoTipoNombre.trim();
    const dias = Number(nuevoTipoDias.replace(",", "."));
    const prefijo = nuevoTipoPrefijo.trim();

    if (!nombre) {
      setError("Escribe el nombre del tipo de personal.");
      return;
    }
    if (Number.isNaN(dias) || dias <= 0) {
      setError("Escribe una cantidad de días por año mayor que cero.");
      return;
    }

    setCreandoTipo(true);
    try {
      await crearTipoPersonal({ nombre, diasPorAnio: dias, prefijoCodigo: prefijo });
      setNuevoTipoNombre("");
      setNuevoTipoDias("");
      setNuevoTipoPrefijo("");
      mostrarExito("Tipo de personal creado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo crear el tipo de personal."));
    } finally {
      setCreandoTipo(false);
    }
  }

  function actualizarCampoArea(id: string, campo: keyof Area, valor: string | number | boolean | null) {
    setAreas((actuales) => actuales.map((a) => (a.id === id ? { ...a, [campo]: valor } : a)));
  }

  async function guardarArea(area: Area) {
    const nombre = area.nombre.trim();

    if (!nombre) {
      setError("El nombre del área no puede quedar vacío.");
      return;
    }
    if (area.minimoPersonal !== null && (!Number.isInteger(area.minimoPersonal) || area.minimoPersonal < 0)) {
      setError("El mínimo de personal debe ser un número entero de 0 o más (o déjalo vacío).");
      return;
    }

    setGuardandoAreaId(area.id);
    try {
      await actualizarArea(area.id, {
        nombre,
        minimoPersonal: area.minimoPersonal,
        activo: area.activo,
      });
      mostrarExito("Área actualizada.");
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo guardar el área."));
    } finally {
      setGuardandoAreaId(null);
    }
  }

  async function handleCrearArea() {
    const nombre = nuevaAreaNombre.trim();

    if (!nombre) {
      setError("Escribe el nombre del área.");
      return;
    }

    setCreandoArea(true);
    try {
      await crearArea(nombre);
      setNuevaAreaNombre("");
      mostrarExito("Área creada.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo crear el área."));
    } finally {
      setCreandoArea(false);
    }
  }

  async function handleCrearFeriado() {
    const nombre = nuevoFeriadoNombre.trim();

    if (!nuevoFeriadoFecha || !nombre) {
      setError("Completa la fecha y el nombre del feriado.");
      return;
    }

    setCreandoFeriado(true);
    try {
      await crearFeriado(nuevoFeriadoFecha, nombre);
      setNuevoFeriadoFecha("");
      setNuevoFeriadoNombre("");
      mostrarExito("Feriado agregado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo crear el feriado."));
    } finally {
      setCreandoFeriado(false);
    }
  }

  function handleEliminarFeriado(feriado: Feriado) {
    setConfirmarEliminarFeriado(feriado);
  }

  async function confirmarEliminarFeriadoAhora() {
    const feriado = confirmarEliminarFeriado;
    if (!feriado) return;
    setConfirmarEliminarFeriado(null);
    setEliminandoFeriadoId(feriado.id);
    try {
      await eliminarFeriado(feriado.id);
      mostrarExito("Feriado eliminado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo eliminar el feriado."));
    } finally {
      setEliminandoFeriadoId(null);
    }
  }

  function actualizarCampoEdicionHorario(areaId: string, campo: keyof EdicionHorario, valor: string) {
    setEdicionHorario((actual) => ({
      ...actual,
      [areaId]: { ...actual[areaId], [campo]: valor },
    }));
  }

  async function handleGuardarHorarioArea(areaId: string) {
    const draft = edicionHorario[areaId];
    if (!draft?.horaEntrada || !draft?.horaSalida || !draft?.vigenciaDesde) {
      setError("Completa la hora de entrada, la hora de salida y la fecha desde la que aplica.");
      return;
    }

    setGuardandoHorarioAreaId(areaId);
    try {
      await cambiarHorarioArea(areaId, {
        horaEntrada: draft.horaEntrada,
        horaSalida: draft.horaSalida,
        vigenciaDesde: draft.vigenciaDesde,
      });
      mostrarExito("Horario del área actualizado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo guardar el horario del área."));
    } finally {
      setGuardandoHorarioAreaId(null);
    }
  }

  async function handleCrearCierre() {
    if (!nuevoCierreAreaId || !nuevoCierreInicio || !nuevoCierreFin) {
      setError("Selecciona el área y completa las fechas de inicio y fin del cierre.");
      return;
    }
    if (nuevoCierreFin < nuevoCierreInicio) {
      setError("La fecha de fin no puede ser anterior a la fecha de inicio.");
      return;
    }

    setCreandoCierre(true);
    try {
      await crearCierreArea({
        areaId: nuevoCierreAreaId,
        fechaInicio: nuevoCierreInicio,
        fechaFin: nuevoCierreFin,
        motivo: nuevoCierreMotivo.trim(),
      });
      setNuevoCierreAreaId("");
      setNuevoCierreInicio("");
      setNuevoCierreFin("");
      setNuevoCierreMotivo("");
      mostrarExito("Cierre de área agregado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo crear el cierre de área."));
    } finally {
      setCreandoCierre(false);
    }
  }

  function handleEliminarCierre(cierre: CierreArea) {
    setConfirmarEliminarCierre(cierre);
  }

  async function confirmarEliminarCierreAhora() {
    const cierre = confirmarEliminarCierre;
    if (!cierre) return;
    setConfirmarEliminarCierre(null);
    setEliminandoCierreId(cierre.id);
    try {
      await eliminarCierreArea(cierre.id);
      mostrarExito("Cierre de área eliminado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo eliminar el cierre de área."));
    } finally {
      setEliminandoCierreId(null);
    }
  }

  function actualizarCampoCategoria(id: string, campo: keyof CategoriaEvaluacion, valor: string | boolean) {
    setCategoriasEvaluacion((actuales) => actuales.map((c) => (c.id === id ? { ...c, [campo]: valor } : c)));
  }

  async function guardarCategoria(categoria: CategoriaEvaluacion) {
    const nombre = categoria.nombre.trim();
    if (!nombre) {
      setError("El nombre del puesto de evaluación no puede quedar vacío.");
      return;
    }

    setGuardandoCategoriaId(categoria.id);
    try {
      await actualizarCategoriaEvaluacion(categoria.id, { nombre, activo: categoria.activo });
      mostrarExito("Puesto de evaluación actualizado.");
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo guardar el puesto de evaluación."));
    } finally {
      setGuardandoCategoriaId(null);
    }
  }

  async function handleCrearCategoria() {
    const nombre = nuevaCategoriaNombre.trim();
    if (!nombre) {
      setError("Escribe el nombre del puesto de evaluación.");
      return;
    }

    setCreandoCategoria(true);
    try {
      await crearCategoriaEvaluacion(nombre);
      setNuevaCategoriaNombre("");
      mostrarExito("Puesto de evaluación creado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo crear el puesto de evaluación."));
    } finally {
      setCreandoCategoria(false);
    }
  }

  function actualizarCampoPeriodo(id: string, activo: boolean) {
    setPeriodosEvaluacion((actuales) => actuales.map((p) => (p.id === id ? { ...p, activo } : p)));
  }

  async function guardarPeriodo(periodo: PeriodoEvaluacion) {
    setGuardandoPeriodoId(periodo.id);
    try {
      await actualizarPeriodoEvaluacion(periodo.id, { activo: periodo.activo });
      mostrarExito("Periodo de evaluación actualizado.");
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo guardar el periodo de evaluación."));
    } finally {
      setGuardandoPeriodoId(null);
    }
  }

  async function handleCrearPeriodo() {
    const nombre = nuevoPeriodoNombre.trim();
    if (!nombre || !nuevoPeriodoInicio || !nuevoPeriodoFin) {
      setError("Completa el nombre y las fechas de inicio y fin del periodo.");
      return;
    }
    if (nuevoPeriodoFin < nuevoPeriodoInicio) {
      setError("La fecha de fin no puede ser anterior a la fecha de inicio.");
      return;
    }

    setCreandoPeriodo(true);
    try {
      await crearPeriodoEvaluacion({ nombre, fechaInicio: nuevoPeriodoInicio, fechaFin: nuevoPeriodoFin });
      setNuevoPeriodoNombre("");
      setNuevoPeriodoInicio("");
      setNuevoPeriodoFin("");
      mostrarExito("Periodo de evaluación creado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo crear el periodo de evaluación."));
    } finally {
      setCreandoPeriodo(false);
    }
  }

  async function handleGuardarGeneral() {
    const limite = limiteAcumulacion.trim() === "" ? null : Number(limiteAcumulacion.replace(",", "."));
    const escalamiento = diasEscalamiento.trim() === "" ? null : Number(diasEscalamiento);

    if (limite !== null && (Number.isNaN(limite) || limite < 0)) {
      setError("El límite de acumulación debe ser un número de 0 o más (o déjalo vacío).");
      return;
    }
    if (
      escalamiento !== null &&
      (Number.isNaN(escalamiento) || !Number.isInteger(escalamiento) || escalamiento < 0)
    ) {
      setError("Los días de escalamiento deben ser un número entero de 0 o más (o déjalo vacío).");
      return;
    }

    setGuardandoGeneral(true);
    try {
      await actualizarConfiguracionGeneral({ limiteAcumulacionDias: limite, diasEscalamiento: escalamiento });
      mostrarExito("Configuración general guardada.");
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo guardar la configuración general."));
    } finally {
      setGuardandoGeneral(false);
    }
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  return (
    <main className="configuracion">
      <header className="configuracion__header">
        <span className="configuracion__eyebrow">Recursos Humanos</span>
        <h1 className="configuracion__titulo">Configuración</h1>
        <p className="configuracion__subtitulo">
          Personal, áreas, feriados, horarios y los parámetros generales del sistema.
        </p>
      </header>

      {error && <p role="alert" className="configuracion__error">{error}</p>}
      {mensajeExito && <p role="status" className="configuracion__exito">{mensajeExito}</p>}

      <nav className="configuracion__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "tipos"}
          className={`configuracion__tab ${tab === "tipos" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("tipos")}
        >
          Tipos de personal
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "areas"}
          className={`configuracion__tab ${tab === "areas" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("areas")}
        >
          Áreas
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "feriados"}
          className={`configuracion__tab ${tab === "feriados" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("feriados")}
        >
          Feriados
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "horarios"}
          className={`configuracion__tab ${tab === "horarios" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("horarios")}
        >
          Horarios y cierres
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "evaluaciones"}
          className={`configuracion__tab ${tab === "evaluaciones" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("evaluaciones")}
        >
          Evaluaciones
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "general"}
          className={`configuracion__tab ${tab === "general" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("general")}
        >
          Configuración general
        </button>
      </nav>

      {tab === "tipos" && (
        <section className="configuracion__seccion">
          <h2>Tipos de personal</h2>
          <p className="configuracion__ayuda">
            Define cuántos días de vacaciones al año acumula cada tipo de personal y el prefijo de su código
            (por ejemplo, AC para Académico).
          </p>
          <div className="configuracion__tabla-wrap">
            <table className="configuracion__tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Días/año</th>
                  <th>Prefijo código</th>
                  <th>Activo</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {tipos.map((t) => (
                  <tr key={t.id}>
                    <td data-label="Nombre">
                      <input
                        type="text"
                        value={t.nombre}
                        onChange={(e) => actualizarCampoTipo(t.id, "nombre", e.target.value)}
                      />
                    </td>
                    <td data-label="Días/año">
                      <input
                        type="number"
                        step="0.5"
                        value={t.diasPorAnio}
                        onChange={(e) => actualizarCampoTipo(t.id, "diasPorAnio", Number(e.target.value))}
                      />
                    </td>
                    <td data-label="Prefijo código">
                      <input
                        type="text"
                        value={t.prefijoCodigo ?? ""}
                        onChange={(e) => actualizarCampoTipo(t.id, "prefijoCodigo", e.target.value)}
                      />
                    </td>
                    <td data-label="Activo">
                      <input
                        type="checkbox"
                        checked={t.activo}
                        onChange={(e) => actualizarCampoTipo(t.id, "activo", e.target.checked)}
                      />
                    </td>
                    <td data-label="Acción">
                      <button
                        type="button"
                        className="configuracion__boton-guardar"
                        disabled={guardandoTipoId === t.id}
                        onClick={() => guardarTipo(t)}
                      >
                        {guardandoTipoId === t.id ? "Guardando…" : "Guardar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="configuracion__nuevo">
            <label>
              Nombre
              <input type="text" value={nuevoTipoNombre} onChange={(e) => setNuevoTipoNombre(e.target.value)} />
            </label>
            <label>
              Días/año
              <input
                type="text"
                inputMode="decimal"
                value={nuevoTipoDias}
                onChange={(e) => setNuevoTipoDias(e.target.value)}
              />
            </label>
            <label>
              Prefijo código (opcional)
              <input
                type="text"
                placeholder="AC / AD"
                value={nuevoTipoPrefijo}
                onChange={(e) => setNuevoTipoPrefijo(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="configuracion__boton-agregar"
              onClick={handleCrearTipo}
              disabled={creandoTipo}
            >
              {creandoTipo ? "Agregando…" : "Agregar tipo"}
            </button>
          </div>
        </section>
      )}

      {tab === "areas" && (
        <section className="configuracion__seccion">
          <h2>Áreas</h2>
          <p className="configuracion__ayuda">
            El mínimo de personal se usa para avisar si una solicitud dejaría al área por debajo de ese número.
          </p>
          <div className="configuracion__tabla-wrap">
            <table className="configuracion__tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Mínimo de personal</th>
                  <th>Activo</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {areas.map((a) => (
                  <tr key={a.id}>
                    <td data-label="Nombre">
                      <input
                        type="text"
                        value={a.nombre}
                        onChange={(e) => actualizarCampoArea(a.id, "nombre", e.target.value)}
                      />
                    </td>
                    <td data-label="Mínimo de personal">
                      <input
                        type="number"
                        value={a.minimoPersonal ?? ""}
                        onChange={(e) =>
                          actualizarCampoArea(
                            a.id,
                            "minimoPersonal",
                            e.target.value === "" ? null : Number(e.target.value)
                          )
                        }
                      />
                    </td>
                    <td data-label="Activo">
                      <input
                        type="checkbox"
                        checked={a.activo}
                        onChange={(e) => actualizarCampoArea(a.id, "activo", e.target.checked)}
                      />
                    </td>
                    <td data-label="Acción">
                      <button
                        type="button"
                        className="configuracion__boton-guardar"
                        disabled={guardandoAreaId === a.id}
                        onClick={() => guardarArea(a)}
                      >
                        {guardandoAreaId === a.id ? "Guardando…" : "Guardar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="configuracion__nuevo">
            <label>
              Nombre del área nueva
              <input type="text" value={nuevaAreaNombre} onChange={(e) => setNuevaAreaNombre(e.target.value)} />
            </label>
            <button
              type="button"
              className="configuracion__boton-agregar"
              onClick={handleCrearArea}
              disabled={creandoArea}
            >
              {creandoArea ? "Agregando…" : "Agregar área"}
            </button>
          </div>
        </section>
      )}

      {tab === "feriados" && (
        <section className="configuracion__seccion">
          <h2>Feriados</h2>

          {feriados.length === 0 ? (
            <p className="configuracion__vacio">No hay feriados registrados todavía.</p>
          ) : (
            <div className="configuracion__tabla-wrap">
              <table className="configuracion__tabla">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Nombre</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {feriados.map((f) => (
                    <tr key={f.id}>
                      <td data-label="Fecha">{formatFecha(f.fecha)}</td>
                      <td data-label="Nombre">{f.nombre}</td>
                      <td data-label="Acción">
                        <button
                          type="button"
                          className="configuracion__boton-eliminar"
                          disabled={eliminandoFeriadoId === f.id}
                          onClick={() => handleEliminarFeriado(f)}
                        >
                          {eliminandoFeriadoId === f.id ? "Eliminando…" : "Eliminar"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="configuracion__nuevo">
            <label>
              Fecha
              <input type="date" value={nuevoFeriadoFecha} onChange={(e) => setNuevoFeriadoFecha(e.target.value)} />
            </label>
            <label>
              Nombre del feriado
              <input type="text" value={nuevoFeriadoNombre} onChange={(e) => setNuevoFeriadoNombre(e.target.value)} />
            </label>
            <button
              type="button"
              className="configuracion__boton-agregar"
              onClick={handleCrearFeriado}
              disabled={creandoFeriado}
            >
              {creandoFeriado ? "Agregando…" : "Agregar feriado"}
            </button>
          </div>
        </section>
      )}

      {tab === "horarios" && (
        <>
        <section className="configuracion__seccion">
          <h2>Horario por área</h2>
          <p className="configuracion__ayuda">
            Al guardar un horario nuevo, el anterior queda cerrado desde el día previo a la fecha que elijas —
            la asistencia de fechas pasadas se sigue evaluando con el horario que estaba vigente ese día.
          </p>

          <div className="configuracion__tabla-wrap">
            <table className="configuracion__tabla">
              <thead>
                <tr>
                  <th>Área</th>
                  <th>Horario vigente</th>
                  <th>Entrada</th>
                  <th>Salida</th>
                  <th>Vigente desde</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {horarios.map((h) => {
                  const draft = edicionHorario[h.areaId] ?? { horaEntrada: "", horaSalida: "", vigenciaDesde: "" };
                  return (
                    <tr key={h.areaId}>
                      <td data-label="Área">{h.areaNombre}</td>
                      <td data-label="Horario vigente">
                        {h.horaEntrada && h.horaSalida ? (
                          <span className="configuracion__horario-estado configuracion__horario-estado--definido">
                            {h.horaEntrada.slice(0, 5)} – {h.horaSalida.slice(0, 5)}
                            <span className="configuracion__horario-desde">desde {formatFecha(h.vigenciaDesde!)}</span>
                          </span>
                        ) : (
                          <span className="configuracion__horario-estado configuracion__horario-estado--vacio">
                            Sin horario definido
                          </span>
                        )}
                      </td>
                      <td data-label="Entrada">
                        <input
                          type="time"
                          value={draft.horaEntrada}
                          onChange={(e) => actualizarCampoEdicionHorario(h.areaId, "horaEntrada", e.target.value)}
                        />
                      </td>
                      <td data-label="Salida">
                        <input
                          type="time"
                          value={draft.horaSalida}
                          onChange={(e) => actualizarCampoEdicionHorario(h.areaId, "horaSalida", e.target.value)}
                        />
                      </td>
                      <td data-label="Vigente desde">
                        <input
                          type="date"
                          value={draft.vigenciaDesde}
                          onChange={(e) => actualizarCampoEdicionHorario(h.areaId, "vigenciaDesde", e.target.value)}
                        />
                      </td>
                      <td data-label="Acción">
                        <button
                          type="button"
                          className="configuracion__boton-guardar"
                          disabled={guardandoHorarioAreaId === h.areaId}
                          onClick={() => handleGuardarHorarioArea(h.areaId)}
                        >
                          {guardandoHorarioAreaId === h.areaId ? "Guardando…" : "Guardar"}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        <section className="configuracion__seccion">
          <h2>Cierres de área</h2>
          <p className="configuracion__ayuda">
            Marca un área completa como no laborable en un rango de fechas (por ejemplo, vacaciones de todo el
            personal de Primaria). Es independiente de las solicitudes de vacaciones individuales.
          </p>

          {cierres.length === 0 ? (
            <p className="configuracion__vacio">No hay cierres de área registrados todavía.</p>
          ) : (
            <div className="configuracion__tabla-wrap">
              <table className="configuracion__tabla">
                <thead>
                  <tr>
                    <th>Área</th>
                    <th>Desde</th>
                    <th>Hasta</th>
                    <th>Motivo</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {cierres.map((c) => (
                    <tr key={c.id}>
                      <td data-label="Área">{c.areaNombre}</td>
                      <td data-label="Desde">{formatFecha(c.fechaInicio)}</td>
                      <td data-label="Hasta">{formatFecha(c.fechaFin)}</td>
                      <td data-label="Motivo">{c.motivo ?? "—"}</td>
                      <td data-label="Acción">
                        <button
                          type="button"
                          className="configuracion__boton-eliminar"
                          disabled={eliminandoCierreId === c.id}
                          onClick={() => handleEliminarCierre(c)}
                        >
                          {eliminandoCierreId === c.id ? "Eliminando…" : "Eliminar"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="configuracion__nuevo">
            <label>
              Área
              <select value={nuevoCierreAreaId} onChange={(e) => setNuevoCierreAreaId(e.target.value)}>
                <option value="">Selecciona un área</option>
                {areas
                  .filter((a) => a.activo)
                  .map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Desde
              <input type="date" value={nuevoCierreInicio} onChange={(e) => setNuevoCierreInicio(e.target.value)} />
            </label>
            <label>
              Hasta
              <input type="date" value={nuevoCierreFin} onChange={(e) => setNuevoCierreFin(e.target.value)} />
            </label>
            <label>
              Motivo (opcional)
              <input type="text" value={nuevoCierreMotivo} onChange={(e) => setNuevoCierreMotivo(e.target.value)} />
            </label>
            <button
              type="button"
              className="configuracion__boton-agregar"
              onClick={handleCrearCierre}
              disabled={creandoCierre}
            >
              {creandoCierre ? "Agregando…" : "Agregar cierre"}
            </button>
          </div>
        </section>
        </>
      )}

      {tab === "evaluaciones" && (
        <>
        <section className="configuracion__seccion">
          <h2>Periodos de evaluación</h2>
          <p className="configuracion__ayuda">
            Mientras un periodo esté activo y la fecha de hoy esté dentro de su rango, todos pueden responder su
            autoevaluación (y la evaluación de su responsable inmediato) y los encargados pueden evaluar a su
            equipo. Desactívalo para cerrarlo antes de tiempo.
          </p>

          {periodosEvaluacion.length === 0 ? (
            <p className="configuracion__vacio">No hay periodos de evaluación registrados todavía.</p>
          ) : (
            <div className="configuracion__tabla-wrap">
              <table className="configuracion__tabla">
                <thead>
                  <tr>
                    <th>Nombre</th>
                    <th>Desde</th>
                    <th>Hasta</th>
                    <th>Activo</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {periodosEvaluacion.map((p) => (
                    <tr key={p.id}>
                      <td data-label="Nombre">{p.nombre}</td>
                      <td data-label="Desde">{formatFecha(p.fechaInicio)}</td>
                      <td data-label="Hasta">{formatFecha(p.fechaFin)}</td>
                      <td data-label="Activo">
                        <input
                          type="checkbox"
                          checked={p.activo}
                          onChange={(e) => actualizarCampoPeriodo(p.id, e.target.checked)}
                        />
                      </td>
                      <td data-label="Acción">
                        <button
                          type="button"
                          className="configuracion__boton-guardar"
                          disabled={guardandoPeriodoId === p.id}
                          onClick={() => guardarPeriodo(p)}
                        >
                          {guardandoPeriodoId === p.id ? "Guardando…" : "Guardar"}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="configuracion__nuevo">
            <label>
              Nombre
              <input
                type="text"
                placeholder="Ej: Semestre 1 2026"
                value={nuevoPeriodoNombre}
                onChange={(e) => setNuevoPeriodoNombre(e.target.value)}
              />
            </label>
            <label>
              Desde
              <input type="date" value={nuevoPeriodoInicio} onChange={(e) => setNuevoPeriodoInicio(e.target.value)} />
            </label>
            <label>
              Hasta
              <input type="date" value={nuevoPeriodoFin} onChange={(e) => setNuevoPeriodoFin(e.target.value)} />
            </label>
            <button
              type="button"
              className="configuracion__boton-agregar"
              onClick={handleCrearPeriodo}
              disabled={creandoPeriodo}
            >
              {creandoPeriodo ? "Creando…" : "Crear periodo"}
            </button>
          </div>
        </section>

        <section className="configuracion__seccion">
          <h2>Puestos de evaluación</h2>
          <p className="configuracion__ayuda">
            Cada colaborador tiene asignado uno de estos puestos (en su ficha, en Colaboradores) para saber qué
            formulario de autoevaluación y evaluación le corresponde.
          </p>

          <div className="configuracion__tabla-wrap">
            <table className="configuracion__tabla">
              <thead>
                <tr>
                  <th>Nombre</th>
                  <th>Activo</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {categoriasEvaluacion.map((c) => (
                  <tr key={c.id}>
                    <td data-label="Nombre">
                      <input
                        type="text"
                        value={c.nombre}
                        onChange={(e) => actualizarCampoCategoria(c.id, "nombre", e.target.value)}
                      />
                    </td>
                    <td data-label="Activo">
                      <input
                        type="checkbox"
                        checked={c.activo}
                        onChange={(e) => actualizarCampoCategoria(c.id, "activo", e.target.checked)}
                      />
                    </td>
                    <td data-label="Acción">
                      <button
                        type="button"
                        className="configuracion__boton-guardar"
                        disabled={guardandoCategoriaId === c.id}
                        onClick={() => guardarCategoria(c)}
                      >
                        {guardandoCategoriaId === c.id ? "Guardando…" : "Guardar"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="configuracion__nuevo">
            <label>
              Nombre del puesto
              <input
                type="text"
                placeholder="Ej: Conserjería"
                value={nuevaCategoriaNombre}
                onChange={(e) => setNuevaCategoriaNombre(e.target.value)}
              />
            </label>
            <button
              type="button"
              className="configuracion__boton-agregar"
              onClick={handleCrearCategoria}
              disabled={creandoCategoria}
            >
              {creandoCategoria ? "Agregando…" : "Agregar puesto"}
            </button>
          </div>
        </section>
        </>
      )}

      {tab === "general" && (
        <section className="configuracion__seccion">
          <h2>Configuración general</h2>

          <div className="configuracion__nuevo">
            <label>
              Límite de acumulación (días)
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ej: 45"
                value={limiteAcumulacion}
                onChange={(e) => setLimiteAcumulacion(e.target.value)}
              />
            </label>

            <label>
              Días de escalamiento
              <input
                type="text"
                inputMode="numeric"
                placeholder="Ej: 3"
                value={diasEscalamiento}
                onChange={(e) => setDiasEscalamiento(e.target.value)}
              />
            </label>

            <button
              type="button"
              className="configuracion__boton-agregar"
              onClick={handleGuardarGeneral}
              disabled={guardandoGeneral}
            >
              {guardandoGeneral ? "Guardando…" : "Guardar"}
            </button>
          </div>

          <p className="configuracion__ayuda">
            El límite de acumulación dispara una alerta cuando el saldo de alguien lo supera. Los días de
            escalamiento marcan una solicitud como "atrasada" si nadie la revisa en ese tiempo. Deja un campo
            vacío para desactivar esa alerta específica.
          </p>
        </section>
      )}

      {confirmarEliminarFeriado && (
        <ModalAviso
          variante="confirmacion"
          titulo="Eliminar feriado"
          mensaje={`¿Eliminar el feriado "${confirmarEliminarFeriado.nombre}" del ${formatFecha(
            confirmarEliminarFeriado.fecha
          )}?`}
          textoAceptar="Eliminar"
          peligroso
          onAceptar={() => void confirmarEliminarFeriadoAhora()}
          onCancelar={() => setConfirmarEliminarFeriado(null)}
        />
      )}

      {confirmarEliminarCierre && (
        <ModalAviso
          variante="confirmacion"
          titulo="Eliminar cierre de área"
          mensaje={`¿Eliminar el cierre de ${confirmarEliminarCierre.areaNombre} del ${formatFecha(
            confirmarEliminarCierre.fechaInicio
          )} al ${formatFecha(confirmarEliminarCierre.fechaFin)}?`}
          textoAceptar="Eliminar"
          peligroso
          onAceptar={() => void confirmarEliminarCierreAhora()}
          onCancelar={() => setConfirmarEliminarCierre(null)}
        />
      )}
    </main>
  );
}