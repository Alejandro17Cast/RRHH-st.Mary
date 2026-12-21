import { useEffect, useMemo, useState, Fragment, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { useSession } from "../../../auth/AuthProvider";
import {
  obtenerPanelGeneral,
  obtenerSolicitudesParaRRHH,
  obtenerTodasLasSolicitudes,
  aprobarSolicitudFinal,
  rechazarSolicitudFinal,
  registrarAjusteSaldo,
  deducirPermiso,
  crearSolicitudSubsidio,
  eliminarSolicitudSubsidio,
  restaurarSolicitudSubsidio,
  actualizarConstanciaRecibida,
  diasSubsidio,
  estaVigenteSubsidio,
  revertirDecisionFinal,
  marcarSolicitudEspecial,
  eliminarMovimientosVacaciones,
  obtenerRevisionEvaluaciones,
  obtenerEvaluacionesDeColaborador,
  type PanelGeneral,
  type SolicitudParaRRHH,
  type SolicitudCompleta,
  type FilaRevisionEvaluacion,
  type FilaEvaluacionColaborador,
} from "../api";
import { obtenerPeriodosEvaluacion, type PeriodoEvaluacion } from "../../configuracion/api";
import { obtenerDetalleRespuesta, type DetalleRespuesta } from "../../evaluacion/api";
import { DetalleRespuestaVista } from "../../evaluacion/components/DetalleRespuestaVista";
import { cancelarSolicitud, esMotivoCitaMedica } from "../../formulario/api";
import {
  obtenerTodosLosColaboradores,
  obtenerOpcionesEdicion,
  obtenerSiguienteCodigo,
  actualizarColaborador,
  crearColaborador,
  type ColaboradorConSaldo,
  type OpcionSimple,
  type OpcionTipoPersonal,
  type RolColaborador,
} from "../../colaboradores/api";
import { exportarColaboradoresAExcel } from "../export";
import type { PerfilSolicitud } from "../../formulario/api";
import { obtenerConfiguracionGeneral } from "../../../lib/configuracion";
import { formatDias, formatFecha } from "../../../utils/format";
import { imprimirSolicitud } from "../../../utils/imprimirSolicitud";
import {
  IconoAprobacion,
  IconoSolicitudes,
  IconoAjuste,
  IconoSubsidio,
  IconoColaboradores,
  IconoEvaluaciones,
  IconoAdvertencia,
  IconoCheck,
  IconoVacio,
  IconoOrden,
  IconoCalendario,
  IconoAusente,
  IconoFlechaIzquierda,
  IconoCerrar,
} from "../../../components/iconos";
import { ModalAviso } from "../../../components/ModalAviso";
import "./RRHHPage.css";

const DURACION_LABEL: Record<string, string> = {
  HORAS: "Horas",
  MEDIO_DIA: "Medio día",
  DIA_COMPLETO: "Día completo",
  VARIOS_DIAS: "Varios días",
};

const MOTIVO_LABEL: Record<string, string> = {
  CITA_MEDICA: "Cita médica",
  CITA_MEDICA_HIJOS: "Cita médica de hijos(as)",
  TRAMITE_PERSONAL: "Trámite personal",
  EMERGENCIA_FAMILIAR: "Emergencia familiar",
  DUELO: "Duelo",
  ESTUDIOS_O_EXAMEN: "Estudios o examen",
  CITACION_JUDICIAL_O_INSS: "Citación judicial o INSS",
  OTRO: "Otro",
};

const ESTADO_ORIGEN_LABEL: Record<string, string> = {
  PENDIENTE: "Sin pasar por encargado de área",
  APROBADA_AREA: "Aprobada por encargado de área",
};

const ESTADO_LABEL: Record<string, string> = {
  PENDIENTE: "Pendiente",
  APROBADA_AREA: "Aprobada por área",
  APROBADA: "Aprobada",
  RECHAZADA: "Rechazada",
  CANCELADA: "Cancelada",
  DISFRUTADA: "Disfrutada",
  ESPECIAL: "En espera de Dirección",
};

const ROL_OPCIONES: { valor: RolColaborador; etiqueta: string }[] = [
  { valor: "PERSONAL", etiqueta: "Trabajador" },
  { valor: "ENCARGADO_AREA", etiqueta: "Encargado de área" },
  { valor: "RRHH", etiqueta: "Encargado de RRHH" },
];

type Tab = "resumen" | "aprobacion" | "solicitudes" | "ajuste" | "subsidios" | "colaboradores" | "evaluaciones";
type OrdenColaboradores = "nombre" | "saldo";
type AjusteModo = "colaborador" | "area" | "areas";

type FormularioEdicion = {
  nombre: string;
  cargo: string;
  codigo: string;
  tipoPersonalId: string;
  areaId: string;
  rol: RolColaborador;
  jefeInmediatoId: string;
  activo: boolean;
  categoriaEvaluacionId: string;
  esDirector: boolean;
  fechaIngreso: string;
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

const AVISO_AUTOAPROBACION = "No puedes aprobar ni rechazar tu propia solicitud. Pide a otra persona de RRHH que la revise.";

function esErrorDeAutoaprobacion(err: unknown): boolean {
  const mensaje = extraerMensaje(err, "");
  return mensaje.toLowerCase().includes("row-level security");
}

export function RRHHPage() {
  const { session } = useSession();
  const miId = session?.user.id;

  const [tab, setTab] = useState<Tab>("resumen");

  const [panel, setPanel] = useState<PanelGeneral | null>(null);
  const [colaboradores, setColaboradores] = useState<ColaboradorConSaldo[]>([]);
  const [opciones, setOpciones] = useState<{
    tipos: OpcionTipoPersonal[];
    areas: OpcionSimple[];
    categoriasEvaluacion: OpcionSimple[];
  }>({
    tipos: [],
    areas: [],
    categoriasEvaluacion: [],
  });
  const [pendientesFinal, setPendientesFinal] = useState<SolicitudParaRRHH[]>([]);
  const [todasSolicitudes, setTodasSolicitudes] = useState<SolicitudCompleta[]>([]);
  const [diasEscalamiento, setDiasEscalamiento] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [procesando, setProcesando] = useState<string | null>(null);
  const [rechazoAbiertoId, setRechazoAbiertoId] = useState<string | null>(null);
  const [motivoRechazo, setMotivoRechazo] = useState("");
  const [errorAccion, setErrorAccion] = useState("");
  const [errorPdfId, setErrorPdfId] = useState<string | null>(null);
  const [deduciendoPermisoId, setDeduciendoPermisoId] = useState<string | null>(null);

  // --- Deshacer la última operación (cierre mensual, ajuste, aprobación) ---
  const [deshacer, setDeshacer] = useState<{ texto: string; accion: () => Promise<void> } | null>(null);
  const [deshaciendo, setDeshaciendo] = useState(false);

  const [busquedaNombre, setBusquedaNombre] = useState("");
  const [areaFiltro, setAreaFiltro] = useState("");

  const [ajusteModo, setAjusteModo] = useState<AjusteModo>("colaborador");
  const [ajusteColaboradorId, setAjusteColaboradorId] = useState("");
  const [ajusteAreaId, setAjusteAreaId] = useState("");
  const [ajusteAreaIds, setAjusteAreaIds] = useState<string[]>([]);
  const [ajusteCantidad, setAjusteCantidad] = useState("");
  const [ajusteMotivo, setAjusteMotivo] = useState("");
  const [enviandoAjuste, setEnviandoAjuste] = useState(false);

  // --- Pestaña Subsidios ---
  const [subsidioColaboradorId, setSubsidioColaboradorId] = useState("");
  const [subsidioFechaInicio, setSubsidioFechaInicio] = useState("");
  const [subsidioFechaFin, setSubsidioFechaFin] = useState("");
  const [subsidioConstanciaRecibida, setSubsidioConstanciaRecibida] = useState(false);
  const [subsidioObservaciones, setSubsidioObservaciones] = useState("");
  const [enviandoSubsidio, setEnviandoSubsidio] = useState(false);
  const [cancelandoSubsidioId, setCancelandoSubsidioId] = useState<string | null>(null);
  const [eliminandoSubsidioId, setEliminandoSubsidioId] = useState<string | null>(null);
  const [confirmarEliminarSubsidio, setConfirmarEliminarSubsidio] = useState<SolicitudCompleta | null>(null);
  const [actualizandoConstanciaId, setActualizandoConstanciaId] = useState<string | null>(null);

  // --- Pestaña Colaboradores ---
  const [errorColaboradores, setErrorColaboradores] = useState("");
  const [mensajeExitoColaboradores, setMensajeExitoColaboradores] = useState("");
  const [filtroArea, setFiltroArea] = useState("");
  const [filtroTipo, setFiltroTipo] = useState("");
  const [busqueda, setBusqueda] = useState("");
  const [orden, setOrden] = useState<OrdenColaboradores>("nombre");
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<FormularioEdicion | null>(null);
  const [guardandoEdicion, setGuardandoEdicion] = useState(false);
  const [nuevo, setNuevo] = useState({
    email: "",
    password: "",
    nombre: "",
    codigo: "",
    cargo: "",
    tipoPersonalId: "",
    areaId: "",
    rol: "PERSONAL" as RolColaborador,
    jefeInmediatoId: "",
  });
  const [creando, setCreando] = useState(false);
  const [generandoCodigo, setGenerandoCodigo] = useState(false);

  // --- Pestaña Evaluaciones ---
  const [periodosEvaluacion, setPeriodosEvaluacion] = useState<PeriodoEvaluacion[]>([]);
  const [periodoEvaluacionId, setPeriodoEvaluacionId] = useState("");
  const [areaEvaluacionId, setAreaEvaluacionId] = useState("");
  const [filasEvaluacion, setFilasEvaluacion] = useState<FilaRevisionEvaluacion[]>([]);
  const [cargandoEvaluaciones, setCargandoEvaluaciones] = useState(false);
  const [errorEvaluaciones, setErrorEvaluaciones] = useState("");
  const [detalleEvaluacion, setDetalleEvaluacion] = useState<{ titulo: string; detalle: DetalleRespuesta } | null>(
    null
  );
  const [historialEvaluacion, setHistorialEvaluacion] = useState<{
    colaboradorId: string;
    nombre: string;
    filas: FilaEvaluacionColaborador[];
  } | null>(null);
  const [cargandoHistorialEvaluacion, setCargandoHistorialEvaluacion] = useState(false);

  async function handleCambioTipoPersonal(tipoPersonalId: string) {
    setNuevo((actual) => ({ ...actual, tipoPersonalId }));

    const tipo = opciones.tipos.find((t) => t.id === tipoPersonalId);
    if (!tipo?.prefijoCodigo) return;

    setGenerandoCodigo(true);
    try {
      const codigo = await obtenerSiguienteCodigo(tipo.prefijoCodigo);
      setNuevo((actual) => (actual.tipoPersonalId === tipoPersonalId ? { ...actual, codigo } : actual));
    } catch {
      // Autogenerar el código es solo una ayuda; si falla, RRHH puede escribirlo a mano.
    } finally {
      setGenerandoCodigo(false);
    }
  }

  async function cargarTodo() {
    try {
      const [miPanel, misColaboradores, misOpciones, misPendientesFinal, misSolicitudes, miConfig, misPeriodos] =
        await Promise.all([
          obtenerPanelGeneral(),
          obtenerTodosLosColaboradores(),
          obtenerOpcionesEdicion(),
          obtenerSolicitudesParaRRHH(),
          obtenerTodasLasSolicitudes(),
          obtenerConfiguracionGeneral(),
          obtenerPeriodosEvaluacion(),
        ]);
      setPanel(miPanel);
      setColaboradores(misColaboradores);
      setOpciones(misOpciones);
      setPendientesFinal(misPendientesFinal);
      setTodasSolicitudes(misSolicitudes);
      setDiasEscalamiento(miConfig.diasEscalamiento);
      setPeriodosEvaluacion(misPeriodos);
      setPeriodoEvaluacionId((actual) => actual || misPeriodos[0]?.id || "");
    } catch (err) {
      console.error("Error cargando panel de RRHH:", err);
      setError("No se pudo cargar la información.");
    } finally {
      setLoading(false);
    }
  }

  async function ejecutarDeshacer() {
    if (!deshacer) return;
    setDeshaciendo(true);
    try {
      await deshacer.accion();
      setDeshacer(null);
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo deshacer la operación."));
    } finally {
      setDeshaciendo(false);
    }
  }

  useEffect(() => {
    void cargarTodo();
  }, []);

  useEffect(() => {
    if (!periodoEvaluacionId) return;
    setCargandoEvaluaciones(true);
    setErrorEvaluaciones("");
    obtenerRevisionEvaluaciones(periodoEvaluacionId, areaEvaluacionId)
      .then(setFilasEvaluacion)
      .catch((err) => setErrorEvaluaciones(extraerMensaje(err, "No se pudo cargar la revisión de evaluaciones.")))
      .finally(() => setCargandoEvaluaciones(false));
  }, [periodoEvaluacionId, areaEvaluacionId]);

  async function abrirDetalleEvaluacion(titulo: string, respuestaId: string) {
    setErrorEvaluaciones("");
    try {
      const detalle = await obtenerDetalleRespuesta(respuestaId);
      setDetalleEvaluacion({ titulo, detalle });
    } catch (err) {
      setErrorEvaluaciones(extraerMensaje(err, "No se pudo cargar la respuesta."));
    }
  }

  async function abrirHistorialEvaluacion(colaboradorId: string, nombre: string) {
    setErrorEvaluaciones("");
    setCargandoHistorialEvaluacion(true);
    try {
      const filas = await obtenerEvaluacionesDeColaborador(colaboradorId);
      setHistorialEvaluacion({ colaboradorId, nombre, filas });
    } catch (err) {
      setErrorEvaluaciones(extraerMensaje(err, "No se pudo cargar el historial de evaluaciones."));
    } finally {
      setCargandoHistorialEvaluacion(false);
    }
  }

  async function handleAprobar(
    id: string,
    colaboradorId: string,
    colaboradorNombre: string,
    estadoAnterior: "PENDIENTE" | "APROBADA_AREA"
  ) {
    if (colaboradorId === miId) {
      setErrorAccion(AVISO_AUTOAPROBACION);
      return;
    }

    setProcesando(id);
    try {
      await aprobarSolicitudFinal(id);
      setDeshacer({
        texto: `Solicitud de ${colaboradorNombre} aprobada.`,
        accion: () => revertirDecisionFinal(id, estadoAnterior),
      });
      await cargarTodo();
    } catch (err) {
      setErrorAccion(esErrorDeAutoaprobacion(err) ? AVISO_AUTOAPROBACION : extraerMensaje(err, "No se pudo aprobar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleRechazar(
    id: string,
    colaboradorId: string,
    colaboradorNombre: string,
    estadoAnterior: "PENDIENTE" | "APROBADA_AREA"
  ) {
    if (colaboradorId === miId) {
      setErrorAccion(AVISO_AUTOAPROBACION);
      return;
    }

    if (!motivoRechazo.trim()) {
      setErrorAccion("Escribe el motivo del rechazo.");
      return;
    }

    setProcesando(id);
    try {
      await rechazarSolicitudFinal(id, motivoRechazo);
      setRechazoAbiertoId(null);
      setMotivoRechazo("");
      setErrorAccion("");
      setDeshacer({
        texto: `Solicitud de ${colaboradorNombre} rechazada.`,
        accion: () => revertirDecisionFinal(id, estadoAnterior),
      });
      await cargarTodo();
    } catch (err) {
      setErrorAccion(esErrorDeAutoaprobacion(err) ? AVISO_AUTOAPROBACION : extraerMensaje(err, "No se pudo rechazar la solicitud."));
    } finally {
      setProcesando(null);
    }
  }

  async function handleMarcarEspecial(
    id: string,
    colaboradorNombre: string,
    estadoAnterior: "PENDIENTE" | "APROBADA_AREA"
  ) {
    setProcesando(id);
    try {
      await marcarSolicitudEspecial(id);
      setDeshacer({
        texto: `Solicitud de ${colaboradorNombre} derivada a Dirección.`,
        accion: () => revertirDecisionFinal(id, estadoAnterior),
      });
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo derivar la solicitud a Dirección."));
    } finally {
      setProcesando(null);
    }
  }

  const colaboradoresObjetivoAjuste = useMemo(() => {
    if (ajusteModo === "colaborador") {
      return colaboradores.filter((c) => c.id === ajusteColaboradorId);
    }
    if (ajusteModo === "area") {
      return colaboradores.filter((c) => c.areaId === ajusteAreaId);
    }
    return colaboradores.filter((c) => ajusteAreaIds.includes(c.areaId));
  }, [colaboradores, ajusteModo, ajusteColaboradorId, ajusteAreaId, ajusteAreaIds]);

  const subsidiosRegistrados = useMemo(
    () => todasSolicitudes.filter((s) => s.tipo === "SUBSIDIO"),
    [todasSolicitudes]
  );

  async function handleAjuste(event: FormEvent) {
    event.preventDefault();

    const cantidadNumero = Number(ajusteCantidad.replace(",", "."));

    if (Number.isNaN(cantidadNumero) || cantidadNumero === 0 || !ajusteMotivo.trim()) {
      setErrorAccion("Escribe una cantidad de días distinta de cero y el motivo.");
      return;
    }

    if (ajusteModo === "colaborador" && !ajusteColaboradorId) {
      setErrorAccion("Selecciona un colaborador.");
      return;
    }
    if (ajusteModo === "area" && !ajusteAreaId) {
      setErrorAccion("Selecciona un área.");
      return;
    }
    if (ajusteModo === "areas" && ajusteAreaIds.length === 0) {
      setErrorAccion("Selecciona al menos un área.");
      return;
    }

    const objetivo = colaboradoresObjetivoAjuste;
    if (objetivo.length === 0) {
      setErrorAccion("No hay colaboradores en la selección.");
      return;
    }

    setEnviandoAjuste(true);
    try {
      const ids = await Promise.all(objetivo.map((c) => registrarAjusteSaldo(c.id, cantidadNumero, ajusteMotivo)));
      setAjusteColaboradorId("");
      setAjusteAreaId("");
      setAjusteAreaIds([]);
      setAjusteCantidad("");
      setAjusteMotivo("");
      setErrorAccion("");
      setDeshacer({
        texto:
          objetivo.length === 1
            ? `Ajuste de ${formatDias(cantidadNumero)} días registrado para ${objetivo[0].nombre}.`
            : `Ajuste de ${formatDias(cantidadNumero)} días registrado para ${objetivo.length} colaborador(es).`,
        accion: () => eliminarMovimientosVacaciones(ids),
      });
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo registrar el ajuste."));
    } finally {
      setEnviandoAjuste(false);
    }
  }

  async function handleRegistrarSubsidio(event: FormEvent) {
    event.preventDefault();

    if (!subsidioColaboradorId || !subsidioFechaInicio || !subsidioFechaFin) {
      setErrorAccion("Selecciona el colaborador y el período del subsidio.");
      return;
    }

    setEnviandoSubsidio(true);
    try {
      await crearSolicitudSubsidio({
        colaboradorId: subsidioColaboradorId,
        fechaInicio: subsidioFechaInicio,
        fechaFin: subsidioFechaFin,
        constanciaRecibida: subsidioConstanciaRecibida,
        observaciones: subsidioObservaciones,
      });
      setSubsidioColaboradorId("");
      setSubsidioFechaInicio("");
      setSubsidioFechaFin("");
      setSubsidioConstanciaRecibida(false);
      setSubsidioObservaciones("");
      setErrorAccion("");
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo registrar el subsidio."));
    } finally {
      setEnviandoSubsidio(false);
    }
  }

  async function handleCancelarSubsidio(id: string) {
    setCancelandoSubsidioId(id);
    try {
      await cancelarSolicitud(id);
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo cancelar el subsidio."));
    } finally {
      setCancelandoSubsidioId(null);
    }
  }

  function handleEliminarSubsidio(s: SolicitudCompleta) {
    setConfirmarEliminarSubsidio(s);
  }

  async function confirmarEliminarSubsidioAhora() {
    const s = confirmarEliminarSubsidio;
    if (!s) return;
    setConfirmarEliminarSubsidio(null);
    setEliminandoSubsidioId(s.id);
    try {
      await eliminarSolicitudSubsidio(s.id);
      setDeshacer({
        texto: `Subsidio de ${s.colaboradorNombre} eliminado.`,
        accion: () =>
          restaurarSolicitudSubsidio({
            colaboradorId: s.colaborador_id,
            estado: s.estado,
            fechaInicio: s.fecha_inicio,
            fechaFin: s.fecha_fin,
            constanciaRecibida: s.constancia_recibida ?? false,
            observaciones: s.observaciones,
          }),
      });
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo eliminar el subsidio."));
    } finally {
      setEliminandoSubsidioId(null);
    }
  }

  // El colaborador puede entregar la constancia del INSS después de
  // registrado el subsidio; esto permite marcarla como recibida en ese
  // momento (o revertir el marcado si fue un clic por error) sin recrear
  // el subsidio.
  async function handleToggleConstancia(id: string, constanciaRecibida: boolean) {
    setActualizandoConstanciaId(id);
    try {
      await actualizarConstanciaRecibida(id, constanciaRecibida);
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo actualizar la constancia."));
    } finally {
      setActualizandoConstanciaId(null);
    }
  }

  function handleDescargarPdf(solicitud: SolicitudCompleta) {
    const perfil: PerfilSolicitud = {
      nombre: solicitud.colaboradorNombre,
      cargo: solicitud.cargo,
      area_nombre: solicitud.areaNombre,
      jefe_nombre: solicitud.jefeNombre,
    };
    setErrorPdfId(null);
    imprimirSolicitud(solicitud, perfil, (mensaje) => {
      setErrorPdfId(solicitud.id);
      setErrorAccion(mensaje);
    });
  }

  async function handleDeducirPermiso(solicitud: SolicitudCompleta) {
    setErrorAccion("");
    setDeduciendoPermisoId(solicitud.id);
    try {
      const movimientoId = await deducirPermiso(solicitud.id);
      setDeshacer({
        texto: `Permiso de ${solicitud.colaboradorNombre} deducido del saldo.`,
        accion: () => eliminarMovimientosVacaciones([movimientoId]),
      });
      await cargarTodo();
    } catch (err) {
      setErrorAccion(extraerMensaje(err, "No se pudo deducir el permiso."));
    } finally {
      setDeduciendoPermisoId(null);
    }
  }

  function mostrarExitoColaboradores(texto: string) {
    setMensajeExitoColaboradores(texto);
    setErrorColaboradores("");
    setTimeout(() => setMensajeExitoColaboradores(""), 4000);
  }

  async function handleCrearColaborador(event: FormEvent) {
    event.preventDefault();

    if (
      !nuevo.email ||
      !nuevo.password ||
      !nuevo.nombre ||
      !nuevo.codigo ||
      !nuevo.tipoPersonalId ||
      !nuevo.areaId
    ) {
      setErrorColaboradores("Completa correo, contraseña, nombre, código, tipo de personal y área.");
      return;
    }

    setCreando(true);
    try {
      await crearColaborador(nuevo);
      setNuevo({
        email: "",
        password: "",
        nombre: "",
        codigo: "",
        cargo: "",
        tipoPersonalId: "",
        areaId: "",
        rol: "PERSONAL",
        jefeInmediatoId: "",
      });
      mostrarExitoColaboradores(
        "Colaborador creado. Comunícale su correo y contraseña por un medio seguro — todavía no hay envío automático de correo."
      );
      await cargarTodo();
    } catch (err) {
      setErrorColaboradores(extraerMensaje(err, "No se pudo crear el colaborador."));
    } finally {
      setCreando(false);
    }
  }

  function abrirEdicion(c: ColaboradorConSaldo) {
    setEditandoId(c.id);
    setEditForm({
      nombre: c.nombre,
      cargo: c.cargo ?? "",
      codigo: c.codigo,
      tipoPersonalId: c.tipoPersonalId,
      areaId: c.areaId,
      rol: c.rol,
      jefeInmediatoId: c.jefeInmediatoId ?? "",
      activo: c.activo,
      categoriaEvaluacionId: c.categoriaEvaluacionId ?? "",
      esDirector: c.esDirector,
      fechaIngreso: c.fechaIngreso ?? "",
    });
  }

  function cerrarEdicion() {
    setEditandoId(null);
    setEditForm(null);
  }

  async function handleGuardarEdicion() {
    if (!editandoId || !editForm) return;

    setGuardandoEdicion(true);
    try {
      await actualizarColaborador(editandoId, editForm);
      cerrarEdicion();
      mostrarExitoColaboradores("Colaborador actualizado.");
      await cargarTodo();
    } catch (err) {
      setErrorColaboradores(extraerMensaje(err, "No se pudo guardar los cambios."));
    } finally {
      setGuardandoEdicion(false);
    }
  }

  const colaboradoresOrdenados = useMemo(
    () => [...colaboradores].sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [colaboradores]
  );

  const areasDisponibles = useMemo(
    () =>
      Array.from(new Set(todasSolicitudes.map((s) => s.areaNombre)))
        .filter((a) => a !== "—")
        .sort((a, b) => a.localeCompare(b)),
    [todasSolicitudes]
  );

  const solicitudesFiltradas = useMemo(() => {
    const termino = busquedaNombre.trim().toLowerCase();
    return todasSolicitudes.filter((s) => {
      const coincideArea = !areaFiltro || s.areaNombre === areaFiltro;
      const coincideNombre = !termino || s.colaboradorNombre.toLowerCase().includes(termino);
      return coincideArea && coincideNombre;
    });
  }, [todasSolicitudes, busquedaNombre, areaFiltro]);

  const areasColaboradores = useMemo(
    () => Array.from(new Set(colaboradores.map((c) => c.areaNombre))).sort(),
    [colaboradores]
  );
  const tiposColaboradores = useMemo(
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
    return [...lista].sort((a, b) =>
      orden === "saldo" ? a.saldo - b.saldo : a.nombre.localeCompare(b.nombre)
    );
  }, [colaboradores, filtroArea, filtroTipo, busqueda, orden]);

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error) {
    return <p role="alert">{error}</p>;
  }

  return (
    <main className="rrhh">
      <header className="rrhh__header">
        <h1 className="rrhh__titulo-principal">Panel de Recursos Humanos</h1>
      </header>

      {errorAccion && <p role="alert" className="rrhh__error-accion">{errorAccion}</p>}

      {deshacer && (
        <div className="rrhh__deshacer" role="status">
          <span>{deshacer.texto}</span>
          <div className="rrhh__deshacer-acciones">
            <button type="button" className="rrhh__deshacer-boton" disabled={deshaciendo} onClick={ejecutarDeshacer}>
              {deshaciendo ? "Deshaciendo…" : "Deshacer"}
            </button>
            <button
              type="button"
              className="rrhh__deshacer-cerrar"
              onClick={() => setDeshacer(null)}
              aria-label="Descartar aviso"
            >
              <IconoCerrar />
            </button>
          </div>
        </div>
      )}

      <div className="rrhh__tabs-wrap">
        <nav className="rrhh__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "resumen"}
            className={`rrhh__tab ${tab === "resumen" ? "rrhh__tab--activa" : ""}`}
            onClick={() => setTab("resumen")}
          >
            Resumen
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "aprobacion"}
            className={`rrhh__tab ${tab === "aprobacion" ? "rrhh__tab--activa" : ""}`}
            onClick={() => setTab("aprobacion")}
          >
            Aprobación final
            {pendientesFinal.length > 0 && <span className="rrhh__tab-contador">{pendientesFinal.length}</span>}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "solicitudes"}
            className={`rrhh__tab ${tab === "solicitudes" ? "rrhh__tab--activa" : ""}`}
            onClick={() => setTab("solicitudes")}
          >
            Solicitudes
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "ajuste"}
            className={`rrhh__tab ${tab === "ajuste" ? "rrhh__tab--activa" : ""}`}
            onClick={() => setTab("ajuste")}
          >
            Ajuste de saldo
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "subsidios"}
            className={`rrhh__tab ${tab === "subsidios" ? "rrhh__tab--activa" : ""}`}
            onClick={() => setTab("subsidios")}
          >
            Subsidios
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "colaboradores"}
            className={`rrhh__tab ${tab === "colaboradores" ? "rrhh__tab--activa" : ""}`}
            onClick={() => setTab("colaboradores")}
          >
            Colaboradores
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "evaluaciones"}
            className={`rrhh__tab ${tab === "evaluaciones" ? "rrhh__tab--activa" : ""}`}
            onClick={() => setTab("evaluaciones")}
          >
            Evaluaciones
          </button>
        </nav>
      </div>

      {tab === "resumen" && (
        <div className="rrhh__panel-tab">
          {panel && (
            <>
              <div className="rrhh__panel">
                <div className="rrhh__tarjeta rrhh__tarjeta--principal">
                  <span className="rrhh__tarjeta-icono"><IconoCalendario /></span>
                  <span className="rrhh__tarjeta-etiqueta">Días acumulados (colegio)</span>
                  <span className="rrhh__tarjeta-valor">{formatDias(panel.totalDiasAcumulados)}</span>
                </div>
                <div className="rrhh__tarjeta">
                  <span className="rrhh__tarjeta-icono"><IconoAusente /></span>
                  <span className="rrhh__tarjeta-etiqueta">De vacaciones hoy</span>
                  <span className="rrhh__tarjeta-valor">{panel.personasFueraHoy}</span>
                </div>
                <div className="rrhh__tarjeta">
                  <span className="rrhh__tarjeta-icono"><IconoSolicitudes /></span>
                  <span className="rrhh__tarjeta-etiqueta">Solicitudes pendientes</span>
                  <span className="rrhh__tarjeta-valor">{panel.solicitudesPendientes}</span>
                </div>
              </div>

              <div className="rrhh__desglose">
                <div className="rrhh__desglose-bloque">
                  <h3>Días acumulados por tipo de personal</h3>
                  {(() => {
                    const maximo = Math.max(1, ...panel.porTipoPersonal.map((t) => Math.abs(t.total)));
                    return panel.porTipoPersonal.map((t) => (
                      <div className="rrhh__desglose-fila" key={t.nombre}>
                        <span className="rrhh__desglose-etiqueta">{t.nombre}</span>
                        <span className="rrhh__desglose-barra">
                          <span
                            className={`rrhh__desglose-barra-fill ${t.total < 0 ? "rrhh__desglose-barra-fill--negativo" : ""}`}
                            style={{ width: `${(Math.abs(t.total) / maximo) * 100}%` }}
                          />
                        </span>
                        <span className={t.total < 0 ? "rrhh__saldo--negativo" : ""}>{formatDias(t.total)}</span>
                      </div>
                    ));
                  })()}
                </div>

                <div className="rrhh__desglose-bloque">
                  <h3>Días acumulados por área</h3>
                  {(() => {
                    const maximo = Math.max(1, ...panel.porArea.map((a) => Math.abs(a.total)));
                    return panel.porArea.map((a) => (
                      <div className="rrhh__desglose-fila" key={a.nombre}>
                        <span className="rrhh__desglose-etiqueta">{a.nombre}</span>
                        <span className="rrhh__desglose-barra">
                          <span
                            className={`rrhh__desglose-barra-fill ${a.total < 0 ? "rrhh__desglose-barra-fill--negativo" : ""}`}
                            style={{ width: `${(Math.abs(a.total) / maximo) * 100}%` }}
                          />
                        </span>
                        <span className={a.total < 0 ? "rrhh__saldo--negativo" : ""}>{formatDias(a.total)}</span>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {tab === "aprobacion" && (
        <section className="rrhh__seccion">
          <div className="rrhh__seccion-encabezado">
            <span className="rrhh__seccion-icono"><IconoAprobacion /></span>
            <h2 className="rrhh__titulo">Aprobación final</h2>
          </div>

          {pendientesFinal.length === 0 ? (
            <div className="rrhh__vacio">
              <IconoVacio />
              <p>No hay solicitudes esperando tu aprobación final.</p>
            </div>
          ) : (
            <div className="rrhh__lista">
              {pendientesFinal.map((s) => {
                const diasEspera = Math.floor((Date.now() - new Date(s.creadoEn).getTime()) / (1000 * 60 * 60 * 24));
                const estaEscalada =
                  s.estado === "PENDIENTE" && diasEscalamiento !== null && diasEspera >= diasEscalamiento;

                return (
                  <div key={s.id} className="rrhh__solicitud">
                    <div className="rrhh__solicitud-info">
                      <p className="rrhh__solicitud-nombre">
                        {s.colaboradorNombre} <span className="rrhh__solicitud-area">· {s.areaNombre}</span>
                      </p>
                      <p className="rrhh__solicitud-detalle">
                        {s.tipo === "VACACIONES" ? (
                          `Vacaciones: ${formatFecha(s.fechaInicio!)} al ${formatFecha(s.fechaFin!)} (${formatDias(s.diasSolicitados ?? 0)} días)`
                        ) : s.tipo === "SUBSIDIO" ? (
                          <>
                            {`Subsidio (reposo médico INSS): ${formatFecha(s.fechaInicio!)} al ${formatFecha(s.fechaFin!)}`}
                            {" · "}
                            {s.constanciaUrl ? (
                              <a href={s.constanciaUrl} target="_blank" rel="noreferrer">
                                Ver constancia
                              </a>
                            ) : (
                              "sin constancia adjunta"
                            )}
                          </>
                        ) : (
                          <>
                            {`Permiso: ${formatFecha(s.fechaPermiso!)} · ${
                              DURACION_LABEL[s.duracion ?? ""] ?? s.duracion
                            }`}
                            {esMotivoCitaMedica(s.motivoPermiso) && (
                              <>
                                {" · "}
                                {s.constanciaUrl ? (
                                  <a href={s.constanciaUrl} target="_blank" rel="noreferrer">
                                    Ver constancia
                                  </a>
                                ) : (
                                  "constancia pendiente"
                                )}
                              </>
                            )}
                          </>
                        )}
                      </p>
                      <p className="rrhh__solicitud-origen">{ESTADO_ORIGEN_LABEL[s.estado]}</p>
                      {s.observaciones && <p className="rrhh__solicitud-obs">{s.observaciones}</p>}
                      {s.directorRecibido && (
                        <span className="rrhh__badge rrhh__badge--especial">Visto por Dirección</span>
                      )}
                      {estaEscalada && (
                        <p className="rrhh__escalada">
                          <IconoAdvertencia />
                          Escalada: lleva {diasEspera} días sin que el encargado de área la revise.
                        </p>
                      )}
                    </div>

                    {s.colaboradorId === miId ? (
                      <p className="rrhh__aviso-autoaprobacion" role="alert">
                        <IconoAdvertencia />
                        {AVISO_AUTOAPROBACION}
                      </p>
                    ) : (
                      <>
                        <div className="rrhh__solicitud-acciones">
                          <button
                            type="button"
                            className="rrhh__boton-aprobar"
                            disabled={procesando === s.id}
                            onClick={() => handleAprobar(s.id, s.colaboradorId, s.colaboradorNombre, s.estado)}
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
                          <button
                            type="button"
                            className="rrhh__boton-especial"
                            disabled={procesando === s.id}
                            onClick={() => void handleMarcarEspecial(s.id, s.colaboradorNombre, s.estado)}
                          >
                            Solicitud especial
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
                              onClick={() => handleRechazar(s.id, s.colaboradorId, s.colaboradorNombre, s.estado)}
                            >
                              Confirmar rechazo
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === "solicitudes" && (
        <section className="rrhh__seccion">
          <div className="rrhh__seccion-encabezado">
            <span className="rrhh__seccion-icono"><IconoSolicitudes /></span>
            <h2 className="rrhh__titulo">Todas las solicitudes</h2>
          </div>

          <div className="rrhh__filtros">
            <input
              type="text"
              placeholder="Buscar por nombre…"
              value={busquedaNombre}
              onChange={(e) => setBusquedaNombre(e.target.value)}
            />
            <select value={areaFiltro} onChange={(e) => setAreaFiltro(e.target.value)}>
              <option value="">Todas las áreas</option>
              {areasDisponibles.map((a) => (
                <option key={a} value={a}>
                  {a}
                </option>
              ))}
            </select>
          </div>

          {solicitudesFiltradas.length === 0 ? (
            <div className="rrhh__vacio">
              <IconoVacio />
              <p>No hay solicitudes que coincidan con el filtro.</p>
            </div>
          ) : (
            <div className="rrhh__tabla-wrap">
              <table className="rrhh__tabla">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Área</th>
                    <th>Tipo</th>
                    <th>Detalle</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {solicitudesFiltradas.map((s) => (
                    <tr key={s.id}>
                      <td data-label="Colaborador">{s.colaboradorNombre}</td>
                      <td data-label="Área">{s.areaNombre}</td>
                      <td data-label="Tipo">
                        {s.tipo === "VACACIONES" ? "Vacaciones" : s.tipo === "SUBSIDIO" ? "Subsidio" : "Permiso"}
                      </td>
                      <td data-label="Detalle">
                        {s.tipo === "VACACIONES" ? (
                          `${formatFecha(s.fecha_inicio!)} - ${formatFecha(s.fecha_fin!)} (${formatDias(s.dias_solicitados ?? 0)} días)`
                        ) : s.tipo === "SUBSIDIO" ? (
                          `${formatFecha(s.fecha_inicio!)} - ${formatFecha(s.fecha_fin!)} (${formatDias(diasSubsidio(s.fecha_inicio, s.fecha_fin))} días)`
                        ) : (
                          <>
                            {`${formatFecha(s.fecha_permiso!)} · ${
                              DURACION_LABEL[s.duracion ?? ""] ?? s.duracion
                            } · ${
                              s.motivo_permiso === "OTRO" ? s.motivo_otro : MOTIVO_LABEL[s.motivo_permiso ?? ""] ?? s.motivo_permiso
                            }`}
                            {esMotivoCitaMedica(s.motivo_permiso) && (
                              <>
                                {" · "}
                                {s.constancia_url ? (
                                  <a href={s.constancia_url} target="_blank" rel="noreferrer">
                                    Ver constancia
                                  </a>
                                ) : (
                                  "constancia pendiente"
                                )}
                              </>
                            )}
                          </>
                        )}
                      </td>
                      <td data-label="Estado">
                        <span className={`rrhh__badge rrhh__badge--${s.estado.toLowerCase()}`}>
                          {ESTADO_LABEL[s.estado] ?? s.estado}
                        </span>
                        {s.director_recibido && (
                          <span className="rrhh__badge rrhh__badge--especial rrhh__badge--secundario">
                            Visto por Dirección
                          </span>
                        )}
                      </td>
                      <td data-label="Acciones">
                        <button
                          type="button"
                          className="rrhh__boton-pdf"
                          onClick={() => handleDescargarPdf(s)}
                        >
                          {errorPdfId === s.id ? "Reintentar" : "Descargar PDF"}
                        </button>
                        {s.tipo === "PERMISO" && esMotivoCitaMedica(s.motivo_permiso) && (
                          <button
                            type="button"
                            className={`rrhh__constancia-boton ${
                              s.constancia_recibida
                                ? "rrhh__constancia-boton--recibida"
                                : "rrhh__constancia-boton--pendiente"
                            }`}
                            disabled={actualizandoConstanciaId === s.id}
                            onClick={() => handleToggleConstancia(s.id, !s.constancia_recibida)}
                            title={s.constancia_recibida ? "Marcar como pendiente" : "Registrar que ya la entregó"}
                          >
                            {actualizandoConstanciaId === s.id ? (
                              "Guardando…"
                            ) : s.constancia_recibida ? (
                              <>
                                <IconoCheck /> Recibida
                              </>
                            ) : (
                              "Marcar entregada"
                            )}
                          </button>
                        )}
                        {s.tipo === "PERMISO" && s.estado === "APROBADA" && s.duracion !== "HORAS" && (
                          s.permisoDeducido ? (
                            <span className="rrhh__badge rrhh__badge--aprobada">Deducido</span>
                          ) : (
                            <button
                              type="button"
                              className="rrhh__boton-aprobar"
                              disabled={deduciendoPermisoId === s.id}
                              onClick={() => handleDeducirPermiso(s)}
                            >
                              {deduciendoPermisoId === s.id ? "Deduciendo…" : "Deducir"}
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
        </section>
      )}

      {tab === "ajuste" && (
        <section className="rrhh__seccion">
          <div className="rrhh__seccion-encabezado">
            <span className="rrhh__seccion-icono"><IconoAjuste /></span>
            <h2 className="rrhh__titulo">Ajuste manual de saldo</h2>
          </div>

          <form className="rrhh__ajuste-form" onSubmit={handleAjuste}>
            <div className="rrhh__ajuste-modo">
              <label>
                <input
                  type="radio"
                  name="ajuste-modo"
                  checked={ajusteModo === "colaborador"}
                  onChange={() => setAjusteModo("colaborador")}
                />
                Un colaborador
              </label>
              <label>
                <input
                  type="radio"
                  name="ajuste-modo"
                  checked={ajusteModo === "area"}
                  onChange={() => setAjusteModo("area")}
                />
                Un área completa
              </label>
              <label>
                <input
                  type="radio"
                  name="ajuste-modo"
                  checked={ajusteModo === "areas"}
                  onChange={() => setAjusteModo("areas")}
                />
                Varias áreas
              </label>
            </div>

            {ajusteModo === "colaborador" && (
              <label className="rrhh__campo">
                Colaborador
                <select value={ajusteColaboradorId} onChange={(e) => setAjusteColaboradorId(e.target.value)} required>
                  <option value="">Selecciona un colaborador</option>
                  {colaboradoresOrdenados.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.codigo} — {c.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {ajusteModo === "area" && (
              <label className="rrhh__campo">
                Área
                <select value={ajusteAreaId} onChange={(e) => setAjusteAreaId(e.target.value)} required>
                  <option value="">Selecciona un área</option>
                  {opciones.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {ajusteModo === "areas" && (
              <div className="rrhh__campo rrhh__campo--ancho">
                Áreas
                <div className="rrhh__ajuste-areas">
                  {opciones.areas.map((a) => (
                    <label key={a.id} className="rrhh__ajuste-area-chip">
                      <input
                        type="checkbox"
                        checked={ajusteAreaIds.includes(a.id)}
                        onChange={() =>
                          setAjusteAreaIds((actuales) =>
                            actuales.includes(a.id)
                              ? actuales.filter((id) => id !== a.id)
                              : [...actuales, a.id]
                          )
                        }
                      />
                      {a.nombre}
                    </label>
                  ))}
                </div>
              </div>
            )}

            {ajusteModo !== "colaborador" && (
              <p className="rrhh__ayuda-ajuste">
                Esto aplicará el ajuste a {colaboradoresObjetivoAjuste.length} colaborador(es).
              </p>
            )}

            <label className="rrhh__campo">
              Cantidad de días (negativo para restar)
              <input
                type="text"
                inputMode="decimal"
                placeholder="Ej: 2 o -1,5"
                value={ajusteCantidad}
                onChange={(e) => setAjusteCantidad(e.target.value)}
                required
              />
            </label>

            <label className="rrhh__campo rrhh__campo--ancho">
              Motivo (obligatorio)
              <textarea value={ajusteMotivo} onChange={(e) => setAjusteMotivo(e.target.value)} rows={2} required />
            </label>

            <button type="submit" className="rrhh__boton-aprobar" disabled={enviandoAjuste}>
              {enviandoAjuste ? "Guardando…" : "Registrar ajuste"}
            </button>
          </form>
        </section>
      )}

      {tab === "subsidios" && (
        <section className="rrhh__seccion">
          <div className="rrhh__seccion-encabezado">
            <span className="rrhh__seccion-icono"><IconoSubsidio /></span>
            <h2 className="rrhh__titulo">Registrar subsidio (reposo médico INSS)</h2>
          </div>

          <form className="rrhh__ajuste-form" onSubmit={handleRegistrarSubsidio}>
            <label className="rrhh__campo">
              Colaborador
              <select
                value={subsidioColaboradorId}
                onChange={(e) => setSubsidioColaboradorId(e.target.value)}
                required
              >
                <option value="">Selecciona un colaborador</option>
                {colaboradoresOrdenados.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.codigo} — {c.nombre}
                  </option>
                ))}
              </select>
            </label>

            <label className="rrhh__campo">
              Del
              <input
                type="date"
                value={subsidioFechaInicio}
                onChange={(e) => setSubsidioFechaInicio(e.target.value)}
                required
              />
            </label>

            <label className="rrhh__campo">
              Al
              <input
                type="date"
                value={subsidioFechaFin}
                onChange={(e) => setSubsidioFechaFin(e.target.value)}
                required
              />
            </label>

            <label className="rrhh__campo rrhh__campo--checkbox">
              <input
                type="checkbox"
                checked={subsidioConstanciaRecibida}
                onChange={(e) => setSubsidioConstanciaRecibida(e.target.checked)}
              />
              Constancia INSS recibida
            </label>

            <label className="rrhh__campo rrhh__campo--ancho">
              Observaciones (motivo, p. ej. "Subsidio", "Riesgo laboral")
              <textarea
                value={subsidioObservaciones}
                onChange={(e) => setSubsidioObservaciones(e.target.value)}
                rows={2}
              />
            </label>

            <button type="submit" className="rrhh__boton-aprobar" disabled={enviandoSubsidio}>
              {enviandoSubsidio ? "Guardando…" : "Registrar subsidio"}
            </button>
          </form>

          <h3 className="rrhh__subtitulo">Subsidios registrados</h3>
          {subsidiosRegistrados.length === 0 ? (
            <div className="rrhh__vacio">
              <IconoVacio />
              <p>Todavía no se ha registrado ningún subsidio.</p>
            </div>
          ) : (
            <div className="rrhh__tabla-wrap">
              <table className="rrhh__tabla">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Área</th>
                    <th>Período</th>
                    <th>Días</th>
                    <th>Constancia</th>
                    <th>Estado</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {subsidiosRegistrados.map((s) => (
                    <tr key={s.id}>
                      <td data-label="Colaborador">{s.colaboradorNombre}</td>
                      <td data-label="Área">{s.areaNombre}</td>
                      <td data-label="Período">
                        {formatFecha(s.fecha_inicio!)} -{" "}
                        {formatFecha(s.fecha_fin!)}
                      </td>
                      <td data-label="Días">{diasSubsidio(s.fecha_inicio, s.fecha_fin)}</td>
                      <td data-label="Constancia">
                        <button
                          type="button"
                          className={`rrhh__constancia-boton ${
                            s.constancia_recibida
                              ? "rrhh__constancia-boton--recibida"
                              : "rrhh__constancia-boton--pendiente"
                          }`}
                          disabled={actualizandoConstanciaId === s.id}
                          onClick={() => handleToggleConstancia(s.id, !s.constancia_recibida)}
                          title={
                            s.constancia_recibida
                              ? "Marcar como pendiente"
                              : "Registrar que ya la entregó"
                          }
                        >
                          {actualizandoConstanciaId === s.id ? (
                            "Guardando…"
                          ) : s.constancia_recibida ? (
                            <>
                              <IconoCheck /> Recibida
                            </>
                          ) : (
                            "Marcar entregada"
                          )}
                        </button>
                      </td>
                      <td data-label="Estado">
                        <span className={`rrhh__badge rrhh__badge--${s.estado.toLowerCase()}`}>
                          {s.estado === "APROBADA"
                            ? estaVigenteSubsidio(s.fecha_fin)
                              ? "Vigente"
                              : "Culminado"
                            : ESTADO_LABEL[s.estado]}
                        </span>
                      </td>
                      <td data-label="Acciones">
                        <div className="rrhh__acciones-fila">
                          {s.estado === "APROBADA" && (
                            <button
                              type="button"
                              className="rrhh__boton-rechazar"
                              disabled={cancelandoSubsidioId === s.id}
                              onClick={() => handleCancelarSubsidio(s.id)}
                            >
                              {cancelandoSubsidioId === s.id ? "Cancelando…" : "Cancelar"}
                            </button>
                          )}
                          <button
                            type="button"
                            className="rrhh__boton-eliminar"
                            disabled={eliminandoSubsidioId === s.id}
                            onClick={() => handleEliminarSubsidio(s)}
                          >
                            {eliminandoSubsidioId === s.id ? "Eliminando…" : "Eliminar"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {tab === "colaboradores" && (
        <>
          {errorColaboradores && <p role="alert" className="rrhh__error-accion">{errorColaboradores}</p>}
          {mensajeExitoColaboradores && (
            <p role="status" className="rrhh__colab-exito">{mensajeExitoColaboradores}</p>
          )}

          <section className="rrhh__seccion">
            <div className="rrhh__seccion-encabezado">
              <span className="rrhh__seccion-icono"><IconoColaboradores /></span>
              <h2 className="rrhh__titulo">Nuevo colaborador</h2>
            </div>
            <p className="rrhh__colab-nota">
              Esto crea su cuenta de acceso y su registro de RRHH al mismo tiempo. Todavía no hay envío automático de
              correo de bienvenida — tendrás que comunicarle sus credenciales por tu cuenta.
            </p>

            <form className="rrhh__colab-form" onSubmit={handleCrearColaborador}>
              <label className="rrhh__campo">
                Correo institucional
                <input
                  type="email"
                  value={nuevo.email}
                  onChange={(e) => setNuevo({ ...nuevo, email: e.target.value })}
                />
              </label>

              <label className="rrhh__campo">
                Contraseña temporal
                <input
                  type="text"
                  value={nuevo.password}
                  onChange={(e) => setNuevo({ ...nuevo, password: e.target.value })}
                />
              </label>

              <label className="rrhh__campo">
                Nombre completo
                <input
                  type="text"
                  value={nuevo.nombre}
                  onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })}
                />
              </label>

              <label className="rrhh__campo">
                Código (AC### / AD###)
                <input
                  type="text"
                  value={nuevo.codigo}
                  placeholder={generandoCodigo ? "Generando…" : ""}
                  onChange={(e) => setNuevo({ ...nuevo, codigo: e.target.value })}
                />
              </label>

              <label className="rrhh__campo">
                Cargo
                <input
                  type="text"
                  value={nuevo.cargo}
                  onChange={(e) => setNuevo({ ...nuevo, cargo: e.target.value })}
                />
              </label>

              <label className="rrhh__campo">
                Tipo de personal
                <select value={nuevo.tipoPersonalId} onChange={(e) => void handleCambioTipoPersonal(e.target.value)}>
                  <option value="">Selecciona</option>
                  {opciones.tipos.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="rrhh__campo">
                Área
                <select value={nuevo.areaId} onChange={(e) => setNuevo({ ...nuevo, areaId: e.target.value })}>
                  <option value="">Selecciona</option>
                  {opciones.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <label className="rrhh__campo">
                Rol
                <select
                  value={nuevo.rol}
                  onChange={(e) => setNuevo({ ...nuevo, rol: e.target.value as RolColaborador })}
                >
                  {ROL_OPCIONES.map((r) => (
                    <option key={r.valor} value={r.valor}>
                      {r.etiqueta}
                    </option>
                  ))}
                </select>
              </label>

              <label className="rrhh__campo">
                Responsable inmediato (opcional)
                <select
                  value={nuevo.jefeInmediatoId}
                  onChange={(e) => setNuevo({ ...nuevo, jefeInmediatoId: e.target.value })}
                >
                  <option value="">Sin asignar</option>
                  {colaboradores.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </label>

              <button type="submit" className="rrhh__boton-aprobar rrhh__campo--ancho" disabled={creando}>
                {creando ? "Creando…" : "Crear colaborador"}
              </button>
            </form>
          </section>

          <section className="rrhh__seccion">
            <div className="rrhh__seccion-encabezado">
              <span className="rrhh__seccion-icono"><IconoColaboradores /></span>
              <h2 className="rrhh__titulo">Todos los colaboradores</h2>
            </div>

            <div className="rrhh__filtros">
              <select value={filtroArea} onChange={(e) => setFiltroArea(e.target.value)}>
                <option value="">Todas las áreas</option>
                {areasColaboradores.map((a) => (
                  <option key={a} value={a}>
                    {a}
                  </option>
                ))}
              </select>

              <select value={filtroTipo} onChange={(e) => setFiltroTipo(e.target.value)}>
                <option value="">Todos los tipos</option>
                {tiposColaboradores.map((t) => (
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

              <button
                type="button"
                className="rrhh__boton-exportar"
                onClick={() => exportarColaboradoresAExcel(colaboradoresFiltrados, filtroArea || "todas-las-areas")}
              >
                Exportar a Excel
              </button>
            </div>

            <div className="rrhh__tabla-wrap">
              <table className="rrhh__tabla">
                <thead>
                  <tr>
                    <th>Código</th>
                    <th className="rrhh__th-ordenable" onClick={() => setOrden("nombre")}>
                      Nombre <IconoOrden activo={orden === "nombre"} direccion="asc" />
                    </th>
                    <th>Cargo</th>
                    <th>Área</th>
                    <th>Tipo de personal</th>
                    <th>Rol</th>
                    <th>Responsable</th>
                    <th className="rrhh__th-ordenable" onClick={() => setOrden("saldo")}>
                      Saldo <IconoOrden activo={orden === "saldo"} direccion="asc" />
                    </th>
                    <th>Activo</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {colaboradoresFiltrados.map((c) => (
                    <Fragment key={c.id}>
                      <tr className={!c.activo ? "rrhh__fila-inactiva" : ""}>
                        <td data-label="Código">{c.codigo}</td>
                        <td data-label="Nombre">{c.nombre}</td>
                        <td data-label="Cargo">{c.cargo ?? "—"}</td>
                        <td data-label="Área">{c.areaNombre}</td>
                        <td data-label="Tipo de personal">{c.tipoPersonalNombre}</td>
                        <td data-label="Rol">{ROL_OPCIONES.find((r) => r.valor === c.rol)?.etiqueta ?? c.rol}</td>
                        <td data-label="Responsable">{c.encargadoNombre ?? "—"}</td>
                        <td data-label="Saldo" className={c.saldo < 0 ? "rrhh__saldo--negativo" : ""}>
                          {formatDias(c.saldo)}
                        </td>
                        <td data-label="Activo">{c.activo ? "Sí" : "No"}</td>
                        <td data-label="Acciones">
                          <Link to={`/colaboradores/${c.id}`} className="rrhh__boton-editar">
                            Detalle
                          </Link>{" "}
                          <button
                            type="button"
                            className="rrhh__boton-editar"
                            onClick={() => (editandoId === c.id ? cerrarEdicion() : abrirEdicion(c))}
                          >
                            {editandoId === c.id ? "Cerrar" : "Editar"}
                          </button>
                        </td>
                      </tr>

                      {editandoId === c.id && editForm && (
                        <tr>
                          <td colSpan={10}>
                            <div className="rrhh__edicion">
                              <label className="rrhh__campo">
                                Nombre
                                <input
                                  type="text"
                                  value={editForm.nombre}
                                  onChange={(e) => setEditForm({ ...editForm, nombre: e.target.value })}
                                />
                              </label>
                              <label className="rrhh__campo">
                                Código
                                <input
                                  type="text"
                                  value={editForm.codigo}
                                  onChange={(e) => setEditForm({ ...editForm, codigo: e.target.value })}
                                />
                              </label>
                              <label className="rrhh__campo">
                                Cargo
                                <input
                                  type="text"
                                  value={editForm.cargo}
                                  onChange={(e) => setEditForm({ ...editForm, cargo: e.target.value })}
                                />
                              </label>
                              <label className="rrhh__campo">
                                Tipo de personal
                                <select
                                  value={editForm.tipoPersonalId}
                                  onChange={(e) => setEditForm({ ...editForm, tipoPersonalId: e.target.value })}
                                >
                                  {opciones.tipos.map((t) => (
                                    <option key={t.id} value={t.id}>
                                      {t.nombre}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="rrhh__campo">
                                Puesto de evaluación
                                <select
                                  value={editForm.categoriaEvaluacionId}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, categoriaEvaluacionId: e.target.value })
                                  }
                                >
                                  <option value="">Sin asignar</option>
                                  {opciones.categoriasEvaluacion.map((cat) => (
                                    <option key={cat.id} value={cat.id}>
                                      {cat.nombre}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="rrhh__campo">
                                Área
                                <select
                                  value={editForm.areaId}
                                  onChange={(e) => setEditForm({ ...editForm, areaId: e.target.value })}
                                >
                                  {opciones.areas.map((a) => (
                                    <option key={a.id} value={a.id}>
                                      {a.nombre}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="rrhh__campo">
                                Rol
                                <select
                                  value={editForm.rol}
                                  onChange={(e) =>
                                    setEditForm({ ...editForm, rol: e.target.value as RolColaborador })
                                  }
                                >
                                  {ROL_OPCIONES.map((r) => (
                                    <option key={r.valor} value={r.valor}>
                                      {r.etiqueta}
                                    </option>
                                  ))}
                                </select>
                              </label>
                              <label className="rrhh__campo">
                                Responsable inmediato
                                <select
                                  value={editForm.jefeInmediatoId}
                                  onChange={(e) => setEditForm({ ...editForm, jefeInmediatoId: e.target.value })}
                                >
                                  <option value="">Sin asignar</option>
                                  {colaboradores
                                    .filter((otro) => otro.id !== c.id)
                                    .map((otro) => (
                                      <option key={otro.id} value={otro.id}>
                                        {otro.nombre}
                                      </option>
                                    ))}
                                </select>
                              </label>
                              <label className="rrhh__campo">
                                Fecha de ingreso
                                <input
                                  type="date"
                                  value={editForm.fechaIngreso}
                                  onChange={(e) => setEditForm({ ...editForm, fechaIngreso: e.target.value })}
                                />
                              </label>
                              <label className="rrhh__campo rrhh__campo--checkbox">
                                <input
                                  type="checkbox"
                                  checked={editForm.activo}
                                  onChange={(e) => setEditForm({ ...editForm, activo: e.target.checked })}
                                />
                                Activo
                              </label>
                              <label className="rrhh__campo rrhh__campo--checkbox">
                                <input
                                  type="checkbox"
                                  checked={editForm.esDirector}
                                  onChange={(e) => setEditForm({ ...editForm, esDirector: e.target.checked })}
                                />
                                Es Director (ve y decide las solicitudes especiales de todo el colegio)
                              </label>

                              <button
                                type="button"
                                className="rrhh__boton-aprobar"
                                disabled={guardandoEdicion}
                                onClick={handleGuardarEdicion}
                              >
                                {guardandoEdicion ? "Guardando…" : "Guardar cambios"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}

      {tab === "evaluaciones" && (
        <section className="rrhh__seccion">
          <div className="rrhh__seccion-encabezado">
            <span className="rrhh__seccion-icono"><IconoEvaluaciones /></span>
            <h2 className="rrhh__titulo">Evaluaciones de desempeño</h2>
          </div>

          {errorEvaluaciones && (
            <p role="alert" className="rrhh__error">
              {errorEvaluaciones}
            </p>
          )}

          {!detalleEvaluacion && !historialEvaluacion && (
            <div className="rrhh__filtros">
              <label className="rrhh__campo">
                Periodo
                <select value={periodoEvaluacionId} onChange={(e) => setPeriodoEvaluacionId(e.target.value)}>
                  {periodosEvaluacion.length === 0 && <option value="">Sin periodos registrados</option>}
                  {periodosEvaluacion.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre}
                    </option>
                  ))}
                </select>
              </label>
              <label className="rrhh__campo">
                Área
                <select value={areaEvaluacionId} onChange={(e) => setAreaEvaluacionId(e.target.value)}>
                  <option value="">Todas las áreas</option>
                  {opciones.areas.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.nombre}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          )}

          {detalleEvaluacion ? (
            <>
              <button
                type="button"
                className="rrhh__boton-enlace rrhh__boton-enlace--volver"
                onClick={() => setDetalleEvaluacion(null)}
              >
                <IconoFlechaIzquierda />{" "}
                {historialEvaluacion ? `Volver a las evaluaciones de ${historialEvaluacion.nombre}` : "Volver a la lista"}
              </button>
              <DetalleRespuestaVista titulo={detalleEvaluacion.titulo} detalle={detalleEvaluacion.detalle} />
            </>
          ) : historialEvaluacion ? (
            <>
              <button
                type="button"
                className="rrhh__boton-enlace rrhh__boton-enlace--volver"
                onClick={() => setHistorialEvaluacion(null)}
              >
                <IconoFlechaIzquierda /> Volver a la lista
              </button>

              <h3 className="rrhh__subtitulo">Evaluaciones de {historialEvaluacion.nombre}</h3>

              {historialEvaluacion.filas.length === 0 ? (
                <div className="rrhh__vacio">
                  <IconoVacio />
                  <p>Todavía no tiene evaluaciones registradas en ningún periodo.</p>
                </div>
              ) : (
                <div className="rrhh__tabla-wrap">
                  <table className="rrhh__tabla">
                    <thead>
                      <tr>
                        <th>Periodo</th>
                        <th>Autoevaluación</th>
                        <th>Evaluación del encargado</th>
                        <th>Evaluación de su jefe</th>
                      </tr>
                    </thead>
                    <tbody>
                      {historialEvaluacion.filas.map((ev) => (
                        <tr key={ev.periodoId}>
                          <td data-label="Periodo">{ev.periodoNombre}</td>
                          <td data-label="Autoevaluación">
                            {ev.autoevaluacionId ? (
                              <button
                                type="button"
                                className="rrhh__boton-enlace"
                                onClick={() => void abrirDetalleEvaluacion("Autoevaluación", ev.autoevaluacionId!)}
                              >
                                Ver
                              </button>
                            ) : (
                              <span className="rrhh__badge rrhh__badge--pendiente">Pendiente</span>
                            )}
                          </td>
                          <td data-label="Evaluación del encargado">
                            {ev.evaluacionEncargadoId ? (
                              <button
                                type="button"
                                className="rrhh__boton-enlace"
                                onClick={() =>
                                  void abrirDetalleEvaluacion("Evaluación del encargado", ev.evaluacionEncargadoId!)
                                }
                              >
                                Ver
                              </button>
                            ) : (
                              <span className="rrhh__badge rrhh__badge--pendiente">Pendiente</span>
                            )}
                          </td>
                          <td data-label="Evaluación de su jefe">
                            {ev.evaluacionJefeId ? (
                              <button
                                type="button"
                                className="rrhh__boton-enlace"
                                onClick={() =>
                                  void abrirDetalleEvaluacion(
                                    "Evaluación de su responsable inmediato",
                                    ev.evaluacionJefeId!
                                  )
                                }
                              >
                                Ver
                              </button>
                            ) : (
                              "—"
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          ) : cargandoEvaluaciones ? (
            <p role="status">Cargando…</p>
          ) : !periodoEvaluacionId ? (
            <div className="rrhh__vacio">
              <IconoVacio />
              <p>Todavía no hay ningún periodo de evaluación creado en Configuración.</p>
            </div>
          ) : filasEvaluacion.length === 0 ? (
            <div className="rrhh__vacio">
              <IconoVacio />
              <p>No hay colaboradores activos para esta área.</p>
            </div>
          ) : (
            <div className="rrhh__tabla-wrap">
              <table className="rrhh__tabla">
                <thead>
                  <tr>
                    <th>Colaborador</th>
                    <th>Puesto de evaluación</th>
                    <th>Autoevaluación</th>
                    <th>Evaluación del encargado</th>
                    <th>Evaluación de su jefe</th>
                    <th>Acciones</th>
                  </tr>
                </thead>
                <tbody>
                  {filasEvaluacion.map((fila) => (
                    <tr key={fila.colaboradorId}>
                      <td data-label="Colaborador">
                        {fila.nombre} <span className="rrhh__codigo-pill">{fila.codigo}</span>
                      </td>
                      <td data-label="Puesto de evaluación">
                        {fila.categoriaEvaluacionNombre ?? (
                          <span className="rrhh__dato-faltante">Sin asignar</span>
                        )}
                      </td>
                      <td data-label="Autoevaluación">
                        {fila.autoevaluacionId ? (
                          <button
                            type="button"
                            className="rrhh__boton-enlace"
                            onClick={() => void abrirDetalleEvaluacion("Autoevaluación", fila.autoevaluacionId!)}
                          >
                            Ver
                          </button>
                        ) : (
                          <span className="rrhh__badge rrhh__badge--pendiente">Pendiente</span>
                        )}
                      </td>
                      <td data-label="Evaluación del encargado">
                        {fila.evaluacionEncargadoId ? (
                          <button
                            type="button"
                            className="rrhh__boton-enlace"
                            onClick={() =>
                              void abrirDetalleEvaluacion("Evaluación del encargado", fila.evaluacionEncargadoId!)
                            }
                          >
                            Ver
                          </button>
                        ) : (
                          <span className="rrhh__badge rrhh__badge--pendiente">Pendiente</span>
                        )}
                      </td>
                      <td data-label="Evaluación de su jefe">
                        {fila.evaluacionJefeId ? (
                          <button
                            type="button"
                            className="rrhh__boton-enlace"
                            onClick={() =>
                              void abrirDetalleEvaluacion("Evaluación de su responsable inmediato", fila.evaluacionJefeId!)
                            }
                          >
                            Ver
                          </button>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td data-label="Acciones">
                        <button
                          type="button"
                          className="rrhh__boton-editar"
                          disabled={cargandoHistorialEvaluacion}
                          onClick={() => void abrirHistorialEvaluacion(fila.colaboradorId, fila.nombre)}
                        >
                          Detalle
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {confirmarEliminarSubsidio && (
        <ModalAviso
          variante="confirmacion"
          titulo="Eliminar subsidio"
          mensaje={`¿Eliminar el subsidio de ${confirmarEliminarSubsidio.colaboradorNombre}? Esta acción borra el registro por completo.`}
          textoAceptar="Eliminar"
          peligroso
          onAceptar={() => void confirmarEliminarSubsidioAhora()}
          onCancelar={() => setConfirmarEliminarSubsidio(null)}
        />
      )}
    </main>
  );
}