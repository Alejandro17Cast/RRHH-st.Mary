import "./ModalAviso.css";

export type ModalAvisoProps = {
  titulo?: string;
  mensaje: string;
  /** "confirmacion": Cancelar + Aceptar, para una acción que falta por hacer
   *  (ej. eliminar algo). "aviso": solo Aceptar, para algo que ya pasó y solo
   *  hay que leer (ej. por qué se rechazó una acción). */
  variante: "confirmacion" | "aviso";
  textoAceptar?: string;
  textoCancelar?: string;
  onAceptar: () => void;
  onCancelar?: () => void;
  peligroso?: boolean;
};

export function ModalAviso({
  titulo,
  mensaje,
  variante,
  textoAceptar = "Aceptar",
  textoCancelar = "Cancelar",
  onAceptar,
  onCancelar,
  peligroso = false,
}: ModalAvisoProps) {
  function handleFondoClick() {
    if (variante === "confirmacion") onCancelar?.();
  }

  return (
    <div className="modal-aviso__fondo" onClick={handleFondoClick}>
      <div
        className="modal-aviso__caja"
        role="alertdialog"
        aria-modal="true"
        aria-label={titulo ?? mensaje}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-aviso__contenido">
          {titulo && <h2 className="modal-aviso__titulo">{titulo}</h2>}
          <p className="modal-aviso__mensaje">{mensaje}</p>
        </div>

        <div className="modal-aviso__acciones">
          {variante === "confirmacion" && (
            <button type="button" className="modal-aviso__boton" onClick={onCancelar}>
              {textoCancelar}
            </button>
          )}
          <button
            type="button"
            className={`modal-aviso__boton modal-aviso__boton--principal ${
              peligroso ? "modal-aviso__boton--peligro" : ""
            }`}
            onClick={onAceptar}
            autoFocus
          >
            {textoAceptar}
          </button>
        </div>
      </div>
    </div>
  );
}
