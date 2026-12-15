// src/utils/imprimirSolicitud.ts
// Genera la vista del "Formato de Permisos" de St. Mary School llenada con
// los datos de una solicitud, y la manda a imprimir (el usuario elige
// "Guardar como PDF" en el diálogo del navegador). Sin dependencias nuevas.

import type {
  PerfilSolicitud,
  Solicitud,
  DuracionPermiso,
  MotivoPermiso,
} from "../features/formulario/api";
import { leerFecha } from "./format";

const DURACION_LABEL: Record<DuracionPermiso, string> = {
  HORAS: "Horas",
  MEDIO_DIA: "Medio día",
  DIA_COMPLETO: "Día completo",
  VARIOS_DIAS: "Varios días",
};

const MOTIVO_LABEL: Record<MotivoPermiso, string> = {
  CITA_MEDICA: "Cita médica",
  CITA_MEDICA_HIJOS: "Cita médica de hijos(as)",
  TRAMITE_PERSONAL: "Trámite personal",
  EMERGENCIA_FAMILIAR: "Emergencia familiar",
  DUELO: "Duelo",
  ESTUDIOS_O_EXAMEN: "Estudios o examen",
  CITACION_JUDICIAL_O_INSS: "Citación judicial o INSS",
  OTRO: "Otro",
};

function escapeHtml(valor: string) {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** Texto libre (nombre, observaciones, etc.): recorta, escapa HTML y aplica un valor por defecto si viene vacío/undefined/null. */
function texto(valor: string | null | undefined, vacio = "—") {
  const limpio = valor?.trim();
  return limpio ? escapeHtml(limpio) : vacio;
}

/** Fecha: valida que sea parseable antes de formatear; si no, cae al valor por defecto. */
function fecha(valor: string | null | undefined, vacio = "—") {
  if (!valor) return vacio;
  const d = leerFecha(valor);
  if (Number.isNaN(d.getTime())) return vacio;
  return d.toLocaleDateString("es-NI");
}

/** Número de días: evita mostrar "undefined", "null" o "NaN". */
function numero(valor: number | null | undefined, vacio = "—") {
  return typeof valor === "number" && !Number.isNaN(valor) ? String(valor) : vacio;
}

function casilla(marcada: boolean, textoLabel: string) {
  return `
    <span class="casilla">
      <span class="caja ${marcada ? "caja--marcada" : ""}">${marcada ? "✓" : ""}</span>
      ${escapeHtml(textoLabel)}
    </span>`;
}

function construirHtml(solicitud: Solicitud, perfil: PerfilSolicitud | null): string {
  const fechaSolicitud = fecha(solicitud.creado_en);
  const esVacaciones = solicitud.tipo === "VACACIONES";
  const esSubsidio = solicitud.tipo === "SUBSIDIO";
  const esPermiso = !esVacaciones && !esSubsidio;

  // URL absoluta: el documento se imprime dentro de un <iframe> creado al
  // vuelo, así que una ruta relativa podría no resolver igual en todos los
  // navegadores. logo-stmary.png vive en /public, Vite lo sirve desde la raíz.
  const logoUrl = `${window.location.origin}/logo-stmary.png`;

  const motivoOtroTexto =
    solicitud.motivo_permiso === "OTRO" ? texto(solicitud.motivo_otro, "(sin especificar)") : "";

  const seccionVacaciones = esVacaciones
    ? `
    <section class="bloque bloque--verde">
      <h2>Solicitud de vacaciones</h2>
      <table class="tabla-form">
        <tr>
          <th>Período</th>
          <td>
            Del <span class="linea">${fecha(solicitud.fecha_inicio)}</span>
            al <span class="linea">${fecha(solicitud.fecha_fin)}</span>
            Regresa el <span class="linea">${fecha(solicitud.fecha_regreso)}</span>
          </td>
        </tr>
        <tr>
          <th>Total</th>
          <td>
            <span class="linea">${numero(solicitud.dias_solicitados)}</span> días
            &nbsp;&nbsp;<strong>Observaciones:</strong>
            <span class="linea linea--larga">${texto(solicitud.observaciones, "")}</span>
          </td>
        </tr>
      </table>
    </section>`
    : "";

  const seccionSubsidio = esSubsidio
    ? `
    <section class="bloque bloque--navy">
      <h2>Subsidio (reposo médico INSS)</h2>
      <table class="tabla-form">
        <tr>
          <th>Período</th>
          <td>
            Del <span class="linea">${fecha(solicitud.fecha_inicio)}</span>
            al <span class="linea">${fecha(solicitud.fecha_fin)}</span>
          </td>
        </tr>
        <tr>
          <th>Constancia</th>
          <td>${casilla(solicitud.constancia_recibida, "Recibida por RRHH")}</td>
        </tr>
        <tr>
          <th>Observaciones</th>
          <td><span class="linea linea--larga">${texto(solicitud.observaciones, "")}</span></td>
        </tr>
      </table>
    </section>`
    : "";

  const seccionPermiso = esPermiso
    ? `
    <section class="bloque bloque--navy">
      <h2>Solicitud de permiso <small>(citas médicas, permisos extraordinarios, etc.)</small></h2>
      <table class="tabla-form">
        <tr>
          <th>Fecha</th>
          <td>
            <span class="linea">${fecha(solicitud.fecha_permiso)}</span>
            &nbsp;&nbsp;<strong>Horario:</strong> de
            <span class="linea">${texto(solicitud.hora_inicio)}</span>
            a <span class="linea">${texto(solicitud.hora_fin)}</span>
          </td>
        </tr>
        <tr>
          <th>Duración</th>
          <td>
            ${(Object.keys(DURACION_LABEL) as DuracionPermiso[])
              .map((d) => casilla(solicitud.duracion === d, DURACION_LABEL[d]))
              .join("")}
            &nbsp;&nbsp;Regresa el <span class="linea">${fecha(solicitud.fecha_regreso)}</span>
          </td>
        </tr>
        <tr>
          <th>Motivo</th>
          <td>
            ${(Object.keys(MOTIVO_LABEL) as MotivoPermiso[])
              .map((m) =>
                casilla(
                  solicitud.motivo_permiso === m,
                  m === "OTRO" && solicitud.motivo_permiso === "OTRO"
                    ? `Otro: ${motivoOtroTexto}`
                    : MOTIVO_LABEL[m]
                )
              )
              .join("")}
          </td>
        </tr>
        <tr>
          <th>Observaciones</th>
          <td><span class="linea linea--larga">${texto(solicitud.observaciones, "")}</span></td>
        </tr>
      </table>
    </section>`
    : "";

  return `
<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8" />
<title>Solicitud ${escapeHtml(String(solicitud.id))}</title>
<style>
  @page { size: letter; margin: 14mm; }
  * { box-sizing: border-box; }
  body { font-family: "Segoe UI", Arial, sans-serif; color: #1a1f27; margin: 0; padding: 0; }
  .hoja { padding: 6mm; }
  .encabezado { display: flex; align-items: center; justify-content: space-between; border-bottom: 2px solid #1f8a4c; padding-bottom: 10px; margin-bottom: 16px; }
  .encabezado-izq { display: flex; align-items: center; gap: 12px; }
  .logo-escudo { width: 56px; height: 56px; object-fit: contain; flex-shrink: 0; }
  .encabezado h1 { margin: 0; font-size: 15px; letter-spacing: 0.02em; }
  .encabezado p { margin: 2px 0 0; font-size: 12px; color: #123b6d; font-weight: 600; }
  .fecha-caja { border: 1px solid #c7cbd4; border-radius: 6px; padding: 6px 12px; text-align: center; }
  .fecha-caja span { display: block; font-size: 9px; text-transform: uppercase; color: #6b7280; letter-spacing: 0.05em; }
  .fecha-caja strong { font-size: 13px; }
  .seccion-titulo { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: #6b7280; margin: 18px 0 6px; }
  .tabla-datos { width: 100%; border-collapse: collapse; border: 1px solid #d7dae0; font-size: 12.5px; }
  .tabla-datos th { background: #f4f5f7; text-align: left; font-weight: 700; width: 160px; padding: 7px 10px; border: 1px solid #d7dae0; }
  .tabla-datos td { padding: 7px 10px; border: 1px solid #d7dae0; }
  .tipo-caja { border: 1.5px solid #1a1f27; border-radius: 8px; padding: 8px 12px; margin: 14px 0; display: flex; align-items: center; gap: 16px; font-size: 12.5px; flex-wrap: wrap; }
  .tipo-caja strong { font-size: 11px; text-transform: uppercase; letter-spacing: 0.04em; }
  .tipo-caja em { margin-left: auto; color: #6b7280; font-size: 11px; }
  .bloque { border-radius: 8px; overflow: hidden; border: 1px solid #d7dae0; margin-top: 14px; }
  .bloque h2 { margin: 0; color: #fff; font-size: 12px; text-transform: uppercase; letter-spacing: 0.04em; padding: 8px 12px; }
  .bloque h2 small { text-transform: none; font-weight: 400; opacity: 0.9; letter-spacing: 0; }
  .bloque--verde h2 { background: #1f8a4c; }
  .bloque--navy h2 { background: #123b6d; }
  .tabla-form { width: 100%; border-collapse: collapse; font-size: 12.5px; }
  .tabla-form th { text-align: left; width: 110px; padding: 9px 12px; vertical-align: top; font-weight: 700; border-top: 1px solid #e3e6ec; }
  .tabla-form td { padding: 9px 12px; border-top: 1px solid #e3e6ec; }
  .tabla-form tr:first-child th, .tabla-form tr:first-child td { border-top: none; }
  .linea { border-bottom: 1px solid #1a1f27; padding: 0 4px; display: inline-block; min-width: 90px; }
  .linea--larga { min-width: 260px; }
  .casilla { display: inline-flex; align-items: center; gap: 5px; margin-right: 14px; white-space: nowrap; }
  .caja { width: 12px; height: 12px; border: 1.3px solid #1a1f27; border-radius: 2px; display: inline-flex; align-items: center; justify-content: center; font-size: 9px; line-height: 1; }
  .caja--marcada { background: #1a1f27; color: #fff; }
  .firmas { display: flex; justify-content: space-between; margin-top: 46px; gap: 40px; }
  .firma { flex: 1; text-align: center; font-size: 12px; font-weight: 600; }
  .firma span { display: block; border-top: 1px solid #1a1f27; margin-bottom: 6px; height: 1px; }
  .pie { margin-top: 22px; text-align: center; font-size: 10px; color: #6b7280; }
  .pie strong { display: block; color: #1a1f27; margin-top: 2px; }
</style>
</head>
<body>
  <div class="hoja">
    <div class="encabezado">
      <div class="encabezado-izq">
        <img src="${logoUrl}" alt="St. Mary School" class="logo-escudo" />
        <div>
          <h1>SOLICITUD Y AUTORIZACIÓN DE PERSONAL</h1>
          <p>St. Mary School</p>
        </div>
      </div>
      <div class="fecha-caja">
        <span>Fecha de solicitud</span>
        <strong>${fechaSolicitud}</strong>
      </div>
    </div>

    <p class="seccion-titulo">Datos del colaborador</p>
    <table class="tabla-datos">
      <tr><th>Nombre</th><td>${texto(perfil?.nombre)}</td></tr>
      <tr><th>Cargo / área</th><td>${texto(perfil?.cargo)} / ${texto(perfil?.area_nombre)}</td></tr>
      <tr><th>Responsable inmediato</th><td>${texto(perfil?.jefe_nombre, "No asignado")}</td></tr>
    </table>

    <div class="tipo-caja">
      <strong>Tipo de solicitud</strong>
      ${casilla(esVacaciones, "Vacaciones")}
      ${casilla(esPermiso, "Permiso")}
      ${casilla(esSubsidio, "Subsidio")}
      ${casilla(false, "Deducción de salario")}
      <em>${esSubsidio ? "Registrado por Recursos Humanos" : "Generado desde el portal del colaborador"}</em>
    </div>

    ${seccionVacaciones}
    ${seccionPermiso}
    ${seccionSubsidio}

    <div class="firmas">
      <div class="firma"><span></span>Colaborador</div>
      <div class="firma"><span></span>Recursos Humanos</div>
    </div>

    <p class="pie">
      Entregue el soporte a Recursos Humanos a más tardar 48 horas después de reincorporarse.
      Sin soporte, se registra como ausencia injustificada.
      <strong>Recursos Humanos | St. Mary School</strong>
    </p>
  </div>
</body>
</html>`;
}

/**
 * Construye y manda a imprimir el formato lleno de una solicitud.
 * Solo incluye la sección (Vacaciones o Permiso) que corresponda al tipo
 * de la solicitud recibida — igual que el formulario en pantalla.
 *
 * Cualquier fallo (datos corruptos, iframe bloqueado, etc.) se captura y
 * se informa mediante `onError` en vez de romper la página.
 */
export function imprimirSolicitud(
  solicitud: Solicitud,
  perfil: PerfilSolicitud | null,
  onError?: (mensaje: string) => void
): void {
  let iframe: HTMLIFrameElement | null = null;

  try {
    const html = construirHtml(solicitud, perfil);

    iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      throw new Error("No se pudo preparar el documento de impresión.");
    }

    doc.open();
    doc.write(html);
    doc.close();

    const limpiar = () => {
      if (iframe && iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    };

    iframe.onload = () => {
      try {
        iframe?.contentWindow?.focus();
        iframe?.contentWindow?.print();
      } catch (err) {
        console.error("No se pudo abrir el diálogo de impresión:", err);
        onError?.("No se pudo abrir el diálogo de impresión. Intenta de nuevo.");
      } finally {
        setTimeout(limpiar, 1000);
      }
    };
  } catch (err) {
    console.error("No se pudo generar el PDF de la solicitud:", err);
    if (iframe && iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
    onError?.("No se pudo generar el documento. Intenta de nuevo.");
  }
}