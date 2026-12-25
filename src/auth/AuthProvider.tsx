// src/auth/AuthProvider.tsx
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { obtenerNivelAseguramiento, type NivelAseguramiento } from "./mfa";

type Rol = "RRHH" | "ENCARGADO_AREA" | "PERSONAL";

type Colaborador = {
  nombre: string;
  rol: Rol;
  activo: boolean;
  fotoUrl: string | null;
  esDirector: boolean;
};

type AuthState = {
  session: Session | null;
  colaborador: Colaborador | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
  refrescarColaborador: () => Promise<void>;
  aal: NivelAseguramiento | null;
  refrescarAal: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [colaborador, setColaborador] = useState<Colaborador | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [aal, setAal] = useState<NivelAseguramiento | null>(null);

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      setLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  async function cargarColaborador(userId: string) {
    try {
      const { data, error } = await supabase
        .from("colaboradores")
        .select("nombre, rol, activo, foto_url, es_director")
        .eq("id", userId)
        .single();

      if (error || !data) {
        setColaborador(null);
        setError("No se encontró tu perfil de colaborador.");
      } else {
        setColaborador({
          nombre: data.nombre,
          rol: data.rol,
          activo: data.activo,
          fotoUrl: data.foto_url,
          esDirector: data.es_director,
        });
        setError(null);
      }
    } catch {
      setColaborador(null);
      setError("No se pudo conectar para cargar tu perfil. Revisa tu conexión a internet.");
    }
  }

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) {
      setColaborador(null);
      return;
    }

    let cancelled = false;

    async function cargar() {
      if (cancelled) return;
      await cargarColaborador(userId!);
    }

    void cargar();

    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

  async function cargarAal() {
    try {
      setAal(await obtenerNivelAseguramiento());
    } catch {
      setAal(null);
    }
  }

  useEffect(() => {
    if (!session) {
      setAal(null);
      return;
    }
    void cargarAal();
  }, [session?.user.id]);

  useEffect(() => {
    if (!session) return;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    const TIEMPO_INACTIVIDAD_MS = 5 * 60_000; // 5 minutos con la pestaña fuera de foco

    function handleVisibilityChange() {
      if (document.hidden) {
        timeoutId = setTimeout(() => {
          void supabase.auth.signOut();
        }, TIEMPO_INACTIVIDAD_MS);
      } else if (timeoutId) {
        clearTimeout(timeoutId);
        timeoutId = undefined;
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, [session]);

  async function signOut() {
    await supabase.auth.signOut();
    setColaborador(null);
  }

  async function refrescarColaborador() {
    const userId = session?.user.id;
    if (!userId) return;
    await cargarColaborador(userId);
  }

  return (
    <AuthContext.Provider
      value={{ session, colaborador, loading, error, signOut, refrescarColaborador, aal, refrescarAal: cargarAal }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useSession() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useSession debe usarse dentro de <AuthProvider>");
  }
  return context;
}