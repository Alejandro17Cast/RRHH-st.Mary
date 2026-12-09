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
  obtenerConfiguracionGeneral,
  actualizarConfiguracionGeneral,
  type TipoPersonal,
  type Area,
  type Feriado,
} from "../api";
import "./ConfiguracionPage.css";

type Tab = "tipos" | "areas" | "feriados" | "general";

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

  const [limiteAcumulacion, setLimiteAcumulacion] = useState("");
  const [diasEscalamiento, setDiasEscalamiento] = useState("");
  const [guardandoGeneral, setGuardandoGeneral] = useState(false);

  async function cargarTodo() {
    try {
      const [misTipos, misAreas, misFeriados, miConfigGeneral] = await Promise.all([
        obtenerTiposPersonal(),
        obtenerAreas(),
        obtenerFeriados(),
        obtenerConfiguracionGeneral(),
      ]);
      setTipos(misTipos);
      setAreas(misAreas);
      setFeriados(misFeriados);
      setLimiteAcumulacion(miConfigGeneral.limiteAcumulacionDias?.toString() ?? "");
      setDiasEscalamiento(miConfigGeneral.diasEscalamiento?.toString() ?? "");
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

  async function handleEliminarFeriado(id: string) {
    setEliminandoFeriadoId(id);
    try {
      await eliminarFeriado(id);
      mostrarExito("Feriado eliminado.");
      await cargarTodo();
    } catch (err) {
      setError(mensajeAmigable(err, "No se pudo eliminar el feriado."));
    } finally {
      setEliminandoFeriadoId(null);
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
      </header>

      {error && <p role="alert" className="configuracion__error">{error}</p>}
      {mensajeExito && <p role="status" className="configuracion__exito">{mensajeExito}</p>}

      <nav className="configuracion__tabs" role="tablist">
        <button
          type="button"
          role="tab"
          data-icon="☰"
          aria-selected={tab === "tipos"}
          className={`configuracion__tab ${tab === "tipos" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("tipos")}
        >
          Tipos de personal
        </button>
        <button
          type="button"
          role="tab"
          data-icon="▦"
          aria-selected={tab === "areas"}
          className={`configuracion__tab ${tab === "areas" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("areas")}
        >
          Áreas
        </button>
        <button
          type="button"
          role="tab"
          data-icon="✦"
          aria-selected={tab === "feriados"}
          className={`configuracion__tab ${tab === "feriados" ? "configuracion__tab--activa" : ""}`}
          onClick={() => setTab("feriados")}
        >
          Feriados
        </button>
        <button
          type="button"
          role="tab"
          data-icon="±"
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
                    <td>
                      <input
                        type="text"
                        value={t.nombre}
                        onChange={(e) => actualizarCampoTipo(t.id, "nombre", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="number"
                        step="0.5"
                        value={t.diasPorAnio}
                        onChange={(e) => actualizarCampoTipo(t.id, "diasPorAnio", Number(e.target.value))}
                      />
                    </td>
                    <td>
                      <input
                        type="text"
                        value={t.prefijoCodigo ?? ""}
                        onChange={(e) => actualizarCampoTipo(t.id, "prefijoCodigo", e.target.value)}
                      />
                    </td>
                    <td>
                      <input
                        type="checkbox"
                        checked={t.activo}
                        onChange={(e) => actualizarCampoTipo(t.id, "activo", e.target.checked)}
                      />
                    </td>
                    <td>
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
                    <td>
                      <input
                        type="text"
                        value={a.nombre}
                        onChange={(e) => actualizarCampoArea(a.id, "nombre", e.target.value)}
                      />
                    </td>
                    <td>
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
                    <td>
                      <input
                        type="checkbox"
                        checked={a.activo}
                        onChange={(e) => actualizarCampoArea(a.id, "activo", e.target.checked)}
                      />
                    </td>
                    <td>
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
                      <td>{new Date(f.fecha).toLocaleDateString("es-NI")}</td>
                      <td>{f.nombre}</td>
                      <td>
                        <button
                          type="button"
                          className="configuracion__boton-eliminar"
                          disabled={eliminandoFeriadoId === f.id}
                          onClick={() => handleEliminarFeriado(f.id)}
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
    </main>
  );
}