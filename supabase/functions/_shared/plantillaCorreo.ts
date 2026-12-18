// Plantilla HTML para los correos de notificación de solicitudes. Usa solo
// estilos en línea y maquetado con tablas porque los clientes de correo (en
// especial Outlook) ignoran <style> y muchas reglas modernas de CSS.

const AZUL_STM = "#123b6d";
const VERDE_STM = "#1f8a4c";
const GRIS_TEXTO = "#374151";
const GRIS_SUAVE = "#6b7280";
const GRIS_BORDE = "#e3e6ec";

function escapeHtml(valor: string): string {
  return valor
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function fila(etiqueta: string, valor: string): string {
  return `
    <tr>
      <td style="padding:8px 0;border-top:1px solid ${GRIS_BORDE};color:${GRIS_SUAVE};font-size:12.5px;font-weight:700;text-transform:uppercase;letter-spacing:0.03em;width:150px;vertical-align:top;">
        ${escapeHtml(etiqueta)}
      </td>
      <td style="padding:8px 0;border-top:1px solid ${GRIS_BORDE};color:${GRIS_TEXTO};font-size:14px;vertical-align:top;">
        ${valor}
      </td>
    </tr>`;
}

function envoltorio(logoUrl: string, tituloBarra: string, colorBarra: string, contenidoInterno: string): string {
  return `
<!doctype html>
<html lang="es">
<body style="margin:0;padding:0;background:#f4f5f7;font-family:Arial, Helvetica, sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f4f5f7;padding:24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:10px;overflow:hidden;box-shadow:0 4px 16px rgba(20,24,31,0.08);">
          <tr>
            <td style="background:${colorBarra};padding:18px 28px;" align="left">
              <table role="presentation" cellpadding="0" cellspacing="0">
                <tr>
                  <td style="padding-right:12px;">
                    <img src="${logoUrl}" alt="St. Mary School" width="36" height="36" style="display:block;border-radius:6px;background:#fff;" />
                  </td>
                  <td>
                    <span style="color:#ffffff;font-size:13px;font-weight:700;letter-spacing:0.03em;text-transform:uppercase;">
                      St. Mary School · Recursos Humanos
                    </span>
                    <br />
                    <span style="color:rgba(255,255,255,0.85);font-size:12px;">${escapeHtml(tituloBarra)}</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:24px 28px 8px;">
              ${contenidoInterno}
            </td>
          </tr>
          <tr>
            <td style="padding:16px 28px 24px;">
              <p style="margin:0;color:${GRIS_SUAVE};font-size:11.5px;text-align:center;">
                Correo generado automáticamente por el sistema de Recursos Humanos de St. Mary School.
              </p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export type DetalleNuevaSolicitud = {
  logoUrl: string;
  nombreSolicitante: string;
  areaNombre: string;
  tipo: "VACACIONES" | "PERMISO" | "SUBSIDIO";
  // Vacaciones y Subsidio
  fechaInicio?: string | null;
  fechaFin?: string | null;
  diasSolicitados?: number | null;
  // Permiso
  fechaPermiso?: string | null;
  horaInicio?: string | null;
  horaFin?: string | null;
  duracionLabel?: string | null;
  motivoLabel?: string | null;
  // Subsidio
  constanciaUrl?: string | null;
  observaciones?: string | null;
};

const TIPO_LABEL = { VACACIONES: "vacaciones", PERMISO: "permiso", SUBSIDIO: "subsidio" } as const;

function formatearFecha(iso: string | null | undefined): string {
  if (!iso) return "—";
  // Se formatea a partir de las partes del string (no new Date) para evitar
  // el corrimiento de un día por zona horaria que ya tiene el resto de la app.
  const [anio, mes, dia] = iso.split("-");
  if (!anio || !mes || !dia) return iso;
  return `${dia}/${mes}/${anio}`;
}

export function plantillaNuevaSolicitud(d: DetalleNuevaSolicitud): string {
  const filas =
    d.tipo === "VACACIONES"
      ? [
          fila("Colaborador", escapeHtml(d.nombreSolicitante)),
          fila("Área", escapeHtml(d.areaNombre)),
          fila("Tipo", "Vacaciones"),
          fila("Período", `Del ${formatearFecha(d.fechaInicio)} al ${formatearFecha(d.fechaFin)}`),
          fila("Días", d.diasSolicitados != null ? `${d.diasSolicitados} días` : "—"),
        ]
      : d.tipo === "SUBSIDIO"
        ? [
            fila("Colaborador", escapeHtml(d.nombreSolicitante)),
            fila("Área", escapeHtml(d.areaNombre)),
            fila("Tipo", "Subsidio (reposo médico INSS)"),
            fila("Período", `Del ${formatearFecha(d.fechaInicio)} al ${formatearFecha(d.fechaFin)}`),
            fila(
              "Constancia",
              d.constanciaUrl
                ? `<a href="${escapeHtml(d.constanciaUrl)}" style="color:${AZUL_STM};">Ver constancia adjunta</a>`
                : "No adjunta"
            ),
            ...(d.observaciones ? [fila("Observaciones", escapeHtml(d.observaciones))] : []),
          ]
        : [
            fila("Colaborador", escapeHtml(d.nombreSolicitante)),
            fila("Área", escapeHtml(d.areaNombre)),
            fila("Tipo", "Permiso"),
            fila("Fecha", formatearFecha(d.fechaPermiso)),
            fila(
              "Horario",
              d.horaInicio || d.horaFin ? `De ${d.horaInicio ?? "—"} a ${d.horaFin ?? "—"}` : "No especificado"
            ),
            fila("Duración", escapeHtml(d.duracionLabel ?? "—")),
            fila("Motivo", escapeHtml(d.motivoLabel ?? "—")),
            ...(d.observaciones ? [fila("Observaciones", escapeHtml(d.observaciones))] : []),
          ];

  const etiquetaTipo = TIPO_LABEL[d.tipo];

  const contenido = `
    <h1 style="margin:0 0 4px;color:${AZUL_STM};font-size:18px;">Nueva solicitud de ${etiquetaTipo}</h1>
    <p style="margin:0 0 16px;color:${GRIS_TEXTO};font-size:14px;line-height:1.5;">
      <strong>${escapeHtml(d.nombreSolicitante)}</strong> envió una solicitud y llenó el formato
      correspondiente. Necesita tu revisión.
    </p>
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${filas.join("")}
    </table>
    <p style="margin:18px 0 0;color:${GRIS_SUAVE};font-size:12.5px;line-height:1.5;">
      Revisa y responde desde el sistema de RRHH. Si apruebas o rechazas desde ahí, la persona
      solicitante y los demás destinatarios de este correo recibirán la decisión como respuesta en
      este mismo hilo.
    </p>`;

  return envoltorio(d.logoUrl, `Solicitud de ${etiquetaTipo}`, AZUL_STM, contenido);
}

export type DetalleDecision = {
  logoUrl: string;
  aprobada: boolean;
  quienDecide: "ENCARGADO DE ÁREA" | "RECURSOS HUMANOS" | "DIRECCIÓN";
  nombreQuienDecide: string;
  motivoRechazo?: string | null;
  esFinal: boolean;
};

export function plantillaDecision(d: DetalleDecision): string {
  const colorBarra = d.aprobada ? VERDE_STM : "#b42318";
  const tituloBarra = d.aprobada ? "Solicitud aprobada" : "Solicitud rechazada";

  const contenido = `
    <h1 style="margin:0 0 4px;color:${AZUL_STM};font-size:18px;">
      ${d.aprobada ? "✅ Aprobada" : "✕ Rechazada"} por ${escapeHtml(d.quienDecide.toLowerCase())}
    </h1>
    <p style="margin:0 0 16px;color:${GRIS_TEXTO};font-size:14px;line-height:1.5;">
      <strong>${escapeHtml(d.nombreQuienDecide)}</strong> ${d.aprobada ? "aprobó" : "rechazó"} esta solicitud${
    d.esFinal ? " (autorización final de Recursos Humanos)" : ""
  }.
    </p>
    ${
      !d.aprobada && d.motivoRechazo
        ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0">${fila(
            "Motivo",
            escapeHtml(d.motivoRechazo)
          )}</table>`
        : ""
    }`;

  return envoltorio(d.logoUrl, tituloBarra, colorBarra, contenido);
}
