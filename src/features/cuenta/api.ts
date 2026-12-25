// src/features/cuenta/api.ts
import { supabase } from "../../lib/supabase";

export type MiPerfil = {
  nombre: string;
  codigo: string;
  cargo: string | null;
  correo: string;
  fotoUrl: string | null;
  areaNombre: string;
};

function unoDeRelacion<T>(valor: T | T[] | null | undefined): T | null {
  if (Array.isArray(valor)) return valor[0] ?? null;
  return valor ?? null;
}

export async function obtenerMiPerfil(colaboradorId: string): Promise<MiPerfil> {
  const { data, error } = await supabase
    .from("colaboradores")
    .select("nombre, codigo, cargo, correo, foto_url, areas(nombre)")
    .eq("id", colaboradorId)
    .single();
  if (error) throw error;

  return {
    nombre: data.nombre,
    codigo: data.codigo,
    cargo: data.cargo,
    correo: data.correo,
    fotoUrl: data.foto_url,
    areaNombre: unoDeRelacion(data.areas as { nombre: string } | { nombre: string }[] | null)?.nombre ?? "—",
  };
}

const TIPOS_PERMITIDOS = ["image/jpeg", "image/png", "image/webp"];
const TAMANO_MAXIMO = 3 * 1024 * 1024; // 3 MB

export async function actualizarFotoPerfil(colaboradorId: string, archivo: File): Promise<string> {
  if (!TIPOS_PERMITIDOS.includes(archivo.type)) {
    throw new Error("La foto debe ser JPG, PNG o WEBP.");
  }
  if (archivo.size > TAMANO_MAXIMO) {
    throw new Error("La foto no puede pesar más de 3 MB.");
  }

  const extension = archivo.name.split(".").pop()?.toLowerCase() || "jpg";
  const ruta = `${colaboradorId}/avatar.${extension}`;

  const { error: errorSubida } = await supabase.storage
    .from("avatars")
    .upload(ruta, archivo, { upsert: true, cacheControl: "3600" });
  if (errorSubida) throw errorSubida;

  const { data: publica } = supabase.storage.from("avatars").getPublicUrl(ruta);
  // Se agrega un parámetro de versión para que el navegador no muestre la
  // foto vieja en caché después de actualizarla.
  const urlConVersion = `${publica.publicUrl}?v=${Date.now()}`;

  const { error: errorUpdate } = await supabase
    .from("colaboradores")
    .update({ foto_url: urlConVersion })
    .eq("id", colaboradorId);
  if (errorUpdate) throw errorUpdate;

  return urlConVersion;
}

export async function cambiarContrasena(nuevaContrasena: string): Promise<void> {
  if (nuevaContrasena.length < 10) {
    throw new Error("La contraseña debe tener al menos 10 caracteres.");
  }
  const { error } = await supabase.auth.updateUser({ password: nuevaContrasena });
  if (error) throw error;
}