import { useEffect, useMemo, useState } from "react";
import {
  obtenerPanelGeneral,
  obtenerTodosLosColaboradores,
  obtenerSolicitudesParaRRHH,
  aprobarSolicitudFinal,
  rechazarSolicitudFinal,
  type PanelGeneral,
  type ColaboradorConSaldo,
  type SolicitudParaRRHH,
} from "../api";
import { formatDias } from "../../../utils/format";
import "./RRHHPage.css";

type Orden = "nombre" | "saldo";

const DURACION_LABEL: Record<string, string> = {
  HORAS: "Horas",
  MEDIO_DIA: "Medio día",
  DIA_COMPLETO: "Día completo",
  VARIOS_DIAS: "Varios días",
};

const ESTADO_ORIGEN_LABEL: Record<string, string> = {
  PENDIENTE: "Sin pasar por encargado de área",
  APROBADA_AREA: "Aprobada por encargado de área",
};

export function RRHHPage() {
  const [panel, setPanel] = useState<PanelGeneral | null>(null);
  const [colaboradores, setColaboradores] = useState<ColaboradorConSaldo[]>([]);
  const [pendientesFinal, setPendientesFinal] = useState<SolicitudParaRRHH[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [procesando, setProcesando] = useState<string | null>(null);
  const [rechazoAbiertoId, setRechazoAbiertoId] = useState<string | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");

  const [filtroArea, setFiltroArea] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<Orden>("nombre");

  async function cargarTodo() {
    try {
      const [miPanel, misColaboradores, misPendientesFinal] = await Promise.all([
        obtenerPanelGeneral(),
        obtenerTodosLosColaboradores(),
        obtenerSolicitudesParaRRHH(),
      ]);
      setPanel(miPanel);
      setColaboradores(misColaboradores);
      setPendientesFinal(misPendientesFinal);
    } catch (err) {
      console.error("Error cargando panel de RRHH:", err);
      setError("No se pudo cargar la información.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargarTodo();
  }, []);

  async function handleAprobar(id: string) {
    setProcesando(id);
    try {
      await aprobarSolicitudFinal(id);
      await cargarTodo();
    } catch {
      setError("No se pudo aprobar la solicitud.");
    } finally {
      setProcesando(null);
    }
  }

  async function handleRechazar(id: string) {
    if (!motivoRechazo.trim()) {
      setError("Escribe el motivo del rechazo.");
      return;
    }

    setProcesando(id);
    try {
      await rechazarSolicitudFinal(id, motivoRechazo);
      setRechazoAbiertoId(null);
      setMotivoRechazo("");
      await cargarTodo();
    } catch {
      setError("No se pudo rechazar la solicitud.");
    } finally {
      setProcesando(null);
    }
  }

  const areas = useMemo(
    () => Array.from(new Set(colaboradores.map((c) => c.areaNombre))).sort(),
    [colaboradores]
  );
  const tipos = useMemo(
    () => Array.from(new Set(colaboradores.map((c) => c.tipoPersonalNombre))).sort(),
    [colaboradores]
  );

  const colaboradoresFiltrados = useMemo(() => {
    let lista = colaboradores;

    if (filtroArea) lista = lista.filter((c) => c.areaNombre === filtroArea);
    if (filtroTipo) lista = lista.filter((c) => c.tipoPersonalNombre === filtroTipo);
    if (busqueda.trim()) {
      const texto = busqueda.trim().toLowerCase();
      lista = lista.filter(
        (c) =>
          c.nombre.toLowerCase().includes(texto) ||
          c.codigo.toLowerCase().includes(texto) ||
          (c.cargo ?? "").toLowerCase().includes(texto)
      );
    }

    lista = [...lista].sort((a, b) =>
      orden === "saldo" ? a.saldo - b.saldo : a.nombre.localeCompare(b.nombre)
    );

    return lista;
  }, [colaboradores, filtroArea, filtroTipo, busqueda, orden]);

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  return (
    <main className="rrhh">
      <h1 className="rrhh__titulo">Panel de Recursos Humanos</h1>

      {panel && (
        <>
          <div className="rrhh__panel">
            <div className="rrhh__tarjeta rrhh__tarjeta--principal">
              <span className="rrhh__tarjeta-etiqueta">Días acumulados (colegio)</span>
              <span className="rrhh__tarjeta-valor">{formatDias(panel.totalDiasAcumulados)}</span>
            </div>
            <div className="rrhh__tarjeta">
              <span className="rrhh__tarjeta-etiqueta">De vacaciones hoy</span>
              <span className="rrhh__tarjeta-valor">{panel.personasFueraHoy}</span>
            </div>
            <div className="rrhh__tarjeta">
              <span className="rrhh__tarjeta-etiqueta">Solicitudes pendientes</span>
              <span className="rrhh__tarjeta-valor">{panel.solicitudesPendientes}</span>
            </div>
          </div>

          <div className="rrhh__desglose">
            <div className="rrhh__desglose-bloque">
              <h3>Días acumulados por tipo de personal</h3>
              {panel.porTipoPersonal.map((t) => (
                <div className="rrhh__desglose-fila" key={t.nombre}>
                  <span>{t.nombre}</span>
                  <span>{formatDias(t.total)}</span>
                </div>
              ))}
            </div>

            <div className="rrhh__desglose-bloque">
              <h3>Días acumulados por área</h3>
              {panel.porArea.map((a) => (
                <div className="rrhh__desglose-fila" key={a.nombre}>
                  <span>{a.nombre}</span>
                  <span>{formatDias(a.total)}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <section className="rrhh__seccion">
        <h2 className="rrhh__titulo">Aprobación final</h2>

        {pendientesFinal.length === 0 ? (
          <p className="rrhh__vacio">No hay solicitudes esperando tu aprobación final.</p>
        ) : (
          <div className="rrhh__lista">
            {pendientesFinal.map((s) => (
              <div key={s.id} className="rrhh__solicitud">
                <div className="rrhh__solicitud-info">
                  <p className="rrhh__solicitud-nombre">
                    {s.colaboradorNombre} <span className="rrhh__solicitud-area">· {s.areaNombre}</span>
                  </p>
                  <p className="rrhh__solicitud-detalle">
                    {s.tipo === "VACACIONES"
                      ? `Vacaciones: ${new Date(s.fechaInicio!).toLocaleDateString("es-NI")} al ${new Date(
                          s.fechaFin!
                        ).toLocaleDateString("es-NI")} (${formatDias(s.diasSolicitados ?? 0)} días)`
                      : `Permiso: ${new Date(s.fechaPermiso!).toLocaleDateString("es-NI")} · ${
                          DURACION_LABEL[s.duracion ?? ""] ?? s.duracion
                        }`}
                  </p>
                  <p className="rrhh__solicitud-origen">{ESTADO_ORIGEN_LABEL[s.estado]}</p>
                  {s.observaciones && <p className="rrhh__solicitud-obs">{s.observaciones}</p>}
                </div>

                <div className="rrhh__solicitud-acciones">
                  <button
                    type="button"
                    className="rrhh__boton-aprobar"
                    disabled={procesando === s.id}
                    onClick={() => handleAprobar(s.id)}
                  >
                    Aprobar
                  </button>
                  <button
                    type="button"
                    className="rrhh__boton-rechazar"
                    disabled={procesando === s.id}
                    onClick={() => setRechazoAbiertoId(rechazoAbiertoId === s.id ? null : s.id)}
                  >
                    Rechazar
                  </button>
                </div>

                {rechazoAbiertoId === s.id && (
                  <div className="rrhh__rechazo">
                    <textarea
                      placeholder="Motivo del rechazo (obligatorio)"
                      value={motivoRechazo}
                      onChange={(e) => setMotivoRechazo(e.target.value)}
                      rows={2}
                    />
                    <button
                      type="button"
                      className="rrhh__boton-confirmar-rechazo"
                      disabled={procesando === s.id}
                      onClick={() => handleRechazar(s.id)}
                    >
                      Confirmar rechazo
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      <section className="rrhh__seccion">
        <h2 className="rrhh__titulo">Colaboradores</h2>

        <div className="rrhh__filtros">
          <select value={filtroArea} onChange={(e) => setFiltroArea(e.target.value)}>
            <option value="">Todas las áreas</option>
            {areas.map((a) => (
              <option key={a} value={a}>
                {a}
              </option>
            ))}
          </select>

          <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
            <option value="">Todos los tipos</option>
            {tipos.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>

          <input
            type="text"
            placeholder="Buscar por nombre, código o cargo"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
          />
        </div>

        <div className="rrhh__tabla-wrap">
          <table className="rrhh__tabla">
            <thead>
              <tr>
                <th>Código</th>
                <th onClick={() => setOrden("nombre")}>Nombre</th>
                <th>Cargo</th>
                <th>Área</th>
                <th>Tipo de personal</th>
                <th>Responsable</th>
                <th onClick={() => setOrden("saldo")}>Saldo</th>
              </tr>
            </thead>
            <tbody>
              {colaboradoresFiltrados.map((c) => (
                <tr key={c.id}>
                  <td>{c.codigo}</td>
                  <td>{c.nombre}</td>
                  <td>{c.cargo ?? "—"}</td>
                  <td>{c.areaNombre}</td>
                  <td>{c.tipoPersonalNombre}</td>
                  <td>{c.encargadoNombre ?? "—"}</td>
                  <td className={c.saldo < 0 ? "rrhh__saldo--negativo" : ""}>{formatDias(c.saldo)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}