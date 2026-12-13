// src/features/asistencia/importarCsv.ts
//
// Plan B de ingesta: el "Informe DDMMYY.csv" que se exporta a mano desde el
// software iVMS-4200 cuando la sincronización en vivo con el reloj (Plan A)
// no está disponible. Formato real confirmado con un export de muestra:
// columnas "ID de persona, Nombre, Departamento, Hora, Estado de asistencia,
// ...", codificado en ISO-8859-1, con "Estado de asistencia" como texto
// literal ("Registro de entrada" / "Registro de salida") — a diferencia del
// ISAPI del dispositivo, aquí no hay que adivinar códigos.
import { supabase } from "../../lib/supabase";
import type { TipoMarcacion } from "./reglas";
import type { ColaboradorParaVinculo } from "./api";

export type FilaCsv = {
  idDispositivo: string;
  nombre: string;
  departamento: string;
  /** "YYYY-MM-DD HH:MM:SS" tal cual viene en la columna "Hora". */
  fechaHora: string;
  tipo: TipoMarcacion;
};

export type FilaResuelta = FilaCsv & { colaboradorId: string | null };

export type PendienteDeVincular = {
  idDispositivo: string;
  nombre: string;
  candidatos: ColaboradorParaVinculo[];
};

export type ResultadoResolucion = {
  resueltas: FilaResuelta[];
  pendientes: PendienteDeVincular[];
};

const ESTADO_A_TIPO: Record<string, TipoMarcacion> = {
  "Registro de entrada": "ENTRADA",
  "Registro de salida": "SALIDA",
};

/** El export del iVMS-4200 viene en ISO-8859-1; leerlo como UTF-8 rompe los acentos. */
export async function leerArchivoComoTexto(archivo: File): Promise<string> {
  const buffer = await archivo.arrayBuffer();
  return new TextDecoder("iso-8859-1").decode(buffer);
}

function parsearLineasCsv(texto: string): string[][] {
  const filas: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let dentroDeComillas = false;

  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (dentroDeComillas) {
      if (c === '"') {
        if (texto[i + 1] === '"') {
          campo += '"';
          i++;
        } else {
          dentroDeComillas = false;
        }
      } else {
        campo += c;
      }
    } else if (c === '"') {
      dentroDeComillas = true;
    } else if (c === ",") {
      fila.push(campo);
      campo = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && texto[i + 1] === "\n") i++;
      fila.push(campo);
      filas.push(fila);
      fila = [];
      campo = "";
    } else {
      campo += c;
    }
  }
  if (campo.length > 0 || fila.length > 0) {
    fila.push(campo);
    filas.push(fila);
  }
  return filas.filter((f) => f.some((c) => c.trim() !== ""));
}

/** Parsea el "Informe DDMMYY.csv" exportado del iVMS-4200. */
export function parsearInformeCsv(texto: string): FilaCsv[] {
  const lineas = parsearLineasCsv(texto);
  if (lineas.length === 0) return [];

  const encabezado = lineas[0].map((h) => h.trim());
  const colId = encabezado.indexOf("ID de persona");
  const colNombre = encabezado.indexOf("Nombre");
  const colDepto = encabezado.indexOf("Departamento");
  const colHora = encabezado.indexOf("Hora");
  const colEstado = encabezado.indexOf("Estado de asistencia");

  if (colId === -1 || colHora === -1 || colEstado === -1) {
    throw new Error("El archivo no tiene el formato esperado del informe de iVMS-4200.");
  }

  const filas: FilaCsv[] = [];
  for (const fila of lineas.slice(1)) {
    const tipo = ESTADO_A_TIPO[fila[colEstado]?.trim() ?? ""];
    const idDispositivo = fila[colId]?.trim().replace(/^'/, "");
    const fechaHora = fila[colHora]?.trim();
    if (!tipo || !idDispositivo || !fechaHora) continue;

    filas.push({
      idDispositivo,
      nombre: fila[colNombre]?.trim() ?? "",
      departamento: fila[colDepto]?.trim() ?? "",
      fechaHora,
      tipo,
    });
  }
  return filas;
}

function normalizarNombre(s: string): string {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\s+/g, " ");
}

/**
 * Cruza cada fila contra `configuracion_asistencia.id_dispositivo`; lo que no
 * cruce se intenta por nombre (todas las palabras del nombre del reloj deben
 * estar en el nombre del roster — tolera nombres acortados). Lo ambiguo o sin
 * match queda en `pendientes` para que RRHH lo resuelva una vez.
 */
export function resolverColaboradores(
  filas: FilaCsv[],
  idDispositivoAColaborador: Map<string, string>,
  roster: ColaboradorParaVinculo[]
): ResultadoResolucion {
  const pendientesPorId = new Map<string, PendienteDeVincular>();
  const resueltas: FilaResuelta[] = [];

  for (const fila of filas) {
    let colaboradorId = idDispositivoAColaborador.get(fila.idDispositivo) ?? null;

    if (!colaboradorId) {
      const tokensDispositivo = [...new Set(normalizarNombre(fila.nombre).split(" "))].filter(Boolean);
      const candidatos = roster.filter((r) => {
        const tokensRoster = new Set(normalizarNombre(r.nombre).split(" "));
        return tokensDispositivo.every((t) => tokensRoster.has(t));
      });

      if (candidatos.length === 1) {
        colaboradorId = candidatos[0].id;
      } else if (!pendientesPorId.has(fila.idDispositivo)) {
        pendientesPorId.set(fila.idDispositivo, {
          idDispositivo: fila.idDispositivo,
          nombre: fila.nombre,
          candidatos,
        });
      }
    }

    resueltas.push({ ...fila, colaboradorId });
  }

  return { resueltas, pendientes: [...pendientesPorId.values()] };
}

/**
 * Inserta en `marcaciones` las filas ya resueltas que caen en `fecha` (el
 * export trae varios días). El id de evento es determinístico para que
 * subir el mismo archivo dos veces no duplique filas.
 */
export async function importarMarcaciones(filas: FilaResuelta[], fecha: string): Promise<{ insertadas: number }> {
  const delDia = filas.filter((f) => f.colaboradorId && f.fechaHora.slice(0, 10) === fecha);
  if (delDia.length === 0) return { insertadas: 0 };

  const registros = delDia.map((f) => ({
    colaborador_id: f.colaboradorId,
    fecha,
    hora: f.fechaHora.slice(11, 19),
    tipo: f.tipo,
    origen: "CSV",
    evento_id_dispositivo: `CSV-${f.idDispositivo}-${f.fechaHora}-${f.tipo}`,
  }));

  // ignoreDuplicates => ON CONFLICT DO NOTHING: no reescribe marcaciones ya
  // guardadas (el registro histórico es de solo-inserción) y no necesita
  // permiso de UPDATE sobre la tabla, que RRHH no tiene a propósito.
  const { error } = await supabase
    .from("marcaciones")
    .upsert(registros, { onConflict: "evento_id_dispositivo", ignoreDuplicates: true });
  if (error) throw error;
  return { insertadas: registros.length };
}
