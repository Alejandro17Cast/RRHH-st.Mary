// src/features/cuenta/pages/MiCuentaPage.tsx
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useSession } from "../../../auth/AuthProvider";
import { obtenerMiPerfil, actualizarFotoPerfil, cambiarContrasena, type MiPerfil } from "../api";
import { SeccionMfa } from "../components/SeccionMfa";
import "./MiCuentaPage.css";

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

function iniciales(nombre: string): string {
  const partes = nombre.trim().split(/\s+/);
  return (
    partes
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("") || "?"
  );
}

export function MiCuentaPage() {
  const { session, refrescarColaborador } = useSession();
  const inputFotoRef = useRef<HTMLInputElement>(null);

  const [perfil, setPerfil] = useState<MiPerfil | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [subiendoFoto, setSubiendoFoto] = useState(false);
  const [errorFoto, setErrorFoto] = useState("");

  const [nuevaContrasena, setNuevaContrasena] = useState("");
  const [confirmarContrasena, setConfirmarContrasena] = useState("");
  const [cambiandoContrasena, setCambiandoContrasena] = useState(false);
  const [errorContrasena, setErrorContrasena] = useState("");
  const [exitoContrasena, setExitoContrasena] = useState("");

  async function cargar() {
    if (!session?.user.id) return;
    try {
      const data = await obtenerMiPerfil(session.user.id);
      setPerfil(data);
    } catch (err) {
      setError(extraerMensaje(err, "No se pudo cargar tu perfil."));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.user.id]);

  async function handleSeleccionarFoto(event: React.ChangeEvent<HTMLInputElement>) {
    const archivo = event.target.files?.[0];
    event.target.value = "";
    if (!archivo || !session?.user.id) return;

    setSubiendoFoto(true);
    setErrorFoto("");
    try {
      const url = await actualizarFotoPerfil(session.user.id, archivo);
      setPerfil((actual) => (actual ? { ...actual, fotoUrl: url } : actual));
      await refrescarColaborador();
    } catch (err) {
      setErrorFoto(extraerMensaje(err, "No se pudo actualizar la foto."));
    } finally {
      setSubiendoFoto(false);
    }
  }

  async function handleCambiarContrasena(event: FormEvent) {
    event.preventDefault();
    setErrorContrasena("");
    setExitoContrasena("");

    if (nuevaContrasena.length < 10) {
      setErrorContrasena("La contraseña debe tener al menos 10 caracteres.");
      return;
    }
    if (nuevaContrasena !== confirmarContrasena) {
      setErrorContrasena("Las contraseñas no coinciden.");
      return;
    }

    setCambiandoContrasena(true);
    try {
      await cambiarContrasena(nuevaContrasena);
      setNuevaContrasena("");
      setConfirmarContrasena("");
      setExitoContrasena("Contraseña actualizada.");
      setTimeout(() => setExitoContrasena(""), 4000);
    } catch (err) {
      setErrorContrasena(extraerMensaje(err, "No se pudo cambiar la contraseña."));
    } finally {
      setCambiandoContrasena(false);
    }
  }

  if (loading) {
    return <p role="status">Cargando…</p>;
  }

  if (error || !perfil) {
    return (
      <p role="alert" className="cuenta__error">
        {error || "No se pudo cargar tu perfil."}
      </p>
    );
  }

  return (
    <main className="cuenta">
      <header className="cuenta__header">
        <span className="cuenta__eyebrow">Mi cuenta</span>
        <h1 className="cuenta__titulo">{perfil.nombre}</h1>
        <p className="cuenta__subtitulo">
          {perfil.codigo} · {perfil.areaNombre}
          {perfil.cargo ? ` · ${perfil.cargo}` : ""}
        </p>
      </header>

      <section className="cuenta__seccion">
        <h2>Foto de perfil</h2>

        <div className="cuenta__foto-fila">
          <div className="cuenta__avatar">
            {perfil.fotoUrl ? (
              <img src={perfil.fotoUrl} alt={perfil.nombre} />
            ) : (
              <span>{iniciales(perfil.nombre)}</span>
            )}
          </div>

          <div className="cuenta__foto-acciones">
            <button
              type="button"
              className="cuenta__boton-secundario"
              onClick={() => inputFotoRef.current?.click()}
              disabled={subiendoFoto}
            >
              {subiendoFoto ? "Subiendo…" : "Cambiar foto"}
            </button>
            <p className="cuenta__ayuda">JPG, PNG o WEBP · máximo 3 MB</p>
            <input
              ref={inputFotoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={handleSeleccionarFoto}
              hidden
            />
          </div>
        </div>

        {errorFoto && (
          <p role="alert" className="cuenta__error">
            {errorFoto}
          </p>
        )}
      </section>

      <section className="cuenta__seccion">
        <h2>Cambiar contraseña</h2>

        <form className="cuenta__form" onSubmit={handleCambiarContrasena}>
          <label className="cuenta__campo">
            Nueva contraseña
            <input
              type="password"
              value={nuevaContrasena}
              onChange={(e) => setNuevaContrasena(e.target.value)}
              autoComplete="new-password"
              minLength={10}
            />
          </label>
          <p className="cuenta__ayuda">Mínimo 10 caracteres.</p>

          <label className="cuenta__campo">
            Confirmar contraseña
            <input
              type="password"
              value={confirmarContrasena}
              onChange={(e) => setConfirmarContrasena(e.target.value)}
              autoComplete="new-password"
            />
          </label>

          {errorContrasena && (
            <p role="alert" className="cuenta__error">
              {errorContrasena}
            </p>
          )}
          {exitoContrasena && (
            <p role="status" className="cuenta__exito">
              {exitoContrasena}
            </p>
          )}

          <button type="submit" className="cuenta__boton-principal" disabled={cambiandoContrasena}>
            {cambiandoContrasena ? "Guardando…" : "Cambiar contraseña"}
          </button>
        </form>
      </section>

      <SeccionMfa />
    </main>
  );
}