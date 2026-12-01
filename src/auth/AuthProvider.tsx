import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";

type Rol = "RRHH" | "ENCARGADO_AREA" | "PERSONAL";

type Colaborador = {
  nombre: string;
  rol: Rol;
  activo: boolean;
};

type AuthState = {
  session: Session | null;
  colaborador: Colaborador | null;
  loading: boolean;
  error: string | null;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthState | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [colaborador, setColaborador] = useState<Colaborador | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const { data: listener } = supabase.auth.onAuthStateChange((_event, currentSession) => {
      setSession(currentSession);
      setLoading(false);
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    const userId = session?.user.id;
    if (!userId) {
      setColaborador(null);
      return;
    }

    let cancelled = false;

    async function cargarColaborador() {
  try {
    const { data, error } = await supabase
      .from("colaboradores")
      .select("nombre, rol, activo")
      .eq("id", userId)
      .single();

    if (cancelled) return;

    if (error || !data) {
      setColaborador(null);
      setError("No se encontró tu perfil de colaborador.");
    } else {
      setColaborador(data as Colaborador);
      setError(null);
    }
  } catch {
    if (cancelled) return;
    setColaborador(null);
    setError("No se pudo conectar para cargar tu perfil. Revisa tu conexión a internet.");
  }
}

    void cargarColaborador();

    return () => {
      cancelled = true;
    };
  }, [session?.user.id]);

    useEffect(() => {
    if (!session) return;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    function handleVisibilityChange() {
      if (document.hidden) {
        timeoutId = setTimeout(() => {
          void supabase.auth.signOut();
        }, 40_000);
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

  return (
    <AuthContext.Provider value={{ session, colaborador, loading, error, signOut }}>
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