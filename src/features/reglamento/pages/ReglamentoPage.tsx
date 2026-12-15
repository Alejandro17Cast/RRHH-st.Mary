// src/features/reglamento/pages/ReglamentoPage.tsx
import "./ReglamentoPage.css";

const URL_PDF = "/reglamento-interno-trabajo.pdf";

export function ReglamentoPage() {
  return (
    <main className="reglamento">
      <header className="reglamento__hero">
        <div className="reglamento__hero-icono" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75">
            <path d="M14 3v4a1 1 0 0 0 1 1h4" />
            <path d="M6 21a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h8l5 5v11a2 2 0 0 1-2 2Z" />
            <path d="M8 13h8M8 17h5" />
          </svg>
        </div>

        <div className="reglamento__hero-texto">
          <span className="reglamento__eyebrow">Documentos del Colegio</span>
          <h1 className="reglamento__titulo">Reglamento Interno de Trabajo</h1>
          <p className="reglamento__subtitulo">
            Resolución No. 035-2021 IDTMY · Inspectoría Departamental del Trabajo de Masaya
          </p>
        </div>

        <a
          className="reglamento__boton-descarga"
          href={URL_PDF}
          download="Reglamento Interno de Trabajo - St Mary School.pdf"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 3v12m0 0l-4-4m4 4l4-4" />
            <path d="M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2" />
          </svg>
          Descargar PDF
        </a>
      </header>

      <div className="reglamento__visor-wrap">
        <section className="reglamento__visor">
          <div className="reglamento__visor-franja" aria-hidden="true" />
          <iframe
            src={`${URL_PDF}#toolbar=1&navpanes=0&view=Fit`}
            title="Reglamento Interno de Trabajo"
            className="reglamento__iframe"
          />
        </section>
      </div>
    </main>
  );
}
