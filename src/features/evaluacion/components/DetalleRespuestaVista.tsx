// src/features/evaluacion/components/DetalleRespuestaVista.tsx
import type { DetalleRespuesta } from "../api";

/** Vista de solo lectura de una respuesta ya enviada -- la usan tanto el propio colaborador (ver mi respuesta) como RRHH (revisión por área). */
export function DetalleRespuestaVista({ titulo, detalle }: { titulo: string; detalle: DetalleRespuesta }) {
  const etiquetaPorValor = new Map(detalle.formulario.escala.map((o) => [o.valor, o.etiqueta]));
  const preguntas = detalle.formulario.secciones.flatMap((s) => s.preguntas);
  const suma = preguntas.reduce((acc, p) => acc + (detalle.valores[p.id]?.valorEscala ?? 0), 0);
  const cantidadEscala = preguntas.filter((p) => p.tipoRespuesta === "ESCALA").length;
  const promedio = cantidadEscala > 0 ? suma / cantidadEscala : 0;

  return (
    <div className="evaluacion__formulario">
      <h2>{titulo}</h2>
      <p className="evaluacion__evaluado">
        {detalle.evaluadorNombre} evaluó a {detalle.evaluadoNombre} — {new Date(detalle.enviadoEn).toLocaleString("es-NI")}
      </p>
      {cantidadEscala > 0 && (
        <p className="evaluacion__puntaje">
          Puntaje: {suma} · Promedio: {promedio.toFixed(2)} / 4
        </p>
      )}

      {detalle.formulario.secciones.map((seccion) => (
        <fieldset className="evaluacion__seccion" key={seccion.id}>
          <legend>{seccion.nombre}</legend>
          {seccion.preguntas.map((pregunta) => {
            const valor = detalle.valores[pregunta.id];
            return (
              <div className="evaluacion__pregunta" key={pregunta.id}>
                <p>{pregunta.texto}</p>
                <p className="evaluacion__respuesta-fija">
                  {pregunta.tipoRespuesta === "SI_NO"
                    ? valor?.valorSiNo
                      ? "Sí"
                      : "No"
                    : (valor?.valorEscala && etiquetaPorValor.get(valor.valorEscala)) ?? "—"}
                </p>
              </div>
            );
          })}
        </fieldset>
      ))}

      {detalle.comentario && (
        <div className="evaluacion__comentario-final">
          <strong>Comentarios:</strong>
          <p>{detalle.comentario}</p>
        </div>
      )}
    </div>
  );
}
