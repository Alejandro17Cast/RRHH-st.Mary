// src/auth/mfa.ts
// Ayudas delgadas sobre supabase.auth.mfa (TOTP). Fase A de MFA: solo
// inscripción y verificación en el login. La exigencia real (bloquear a
// quien no se haya inscrito, y exigir aal2 en las políticas RLS) es una
// fase aparte, todavía no activada.
import { supabase } from "../lib/supabase";

export type FactorTotp = {
  id: string;
  friendlyName: string | null;
  status: "verified" | "unverified";
};

export async function listarFactoresTotp(): Promise<FactorTotp[]> {
  const { data, error } = await supabase.auth.mfa.listFactors();
  if (error) throw error;
  return (data.totp ?? []).map((f) => ({ id: f.id, friendlyName: f.friendly_name ?? null, status: f.status }));
}

export async function iniciarInscripcionTotp() {
  const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp" });
  if (error) throw error;
  return { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function confirmarInscripcionTotp(factorId: string, codigo: string): Promise<void> {
  const { data: desafio, error: errorDesafio } = await supabase.auth.mfa.challenge({ factorId });
  if (errorDesafio) throw errorDesafio;

  const { error: errorVerificar } = await supabase.auth.mfa.verify({
    factorId,
    challengeId: desafio.id,
    code: codigo,
  });
  if (errorVerificar) throw errorVerificar;
}

export async function cancelarInscripcionTotp(factorId: string): Promise<void> {
  const { error } = await supabase.auth.mfa.unenroll({ factorId });
  if (error) throw error;
}

export type NivelAseguramiento = { currentLevel: string | null; nextLevel: string | null };

export async function obtenerNivelAseguramiento(): Promise<NivelAseguramiento> {
  const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  if (error) throw error;
  return { currentLevel: data.currentLevel, nextLevel: data.nextLevel };
}

export async function verificarDesafioLogin(factorId: string, codigo: string): Promise<void> {
  await confirmarInscripcionTotp(factorId, codigo);
}
