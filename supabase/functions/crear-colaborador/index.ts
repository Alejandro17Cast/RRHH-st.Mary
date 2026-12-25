import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const ORIGENES_PERMITIDOS = ["https://rrhh-st-mary.pages.dev", "http://localhost:5173"];

function construirCorsHeaders(origin: string | null) {
  return {
    "Access-Control-Allow-Origin": origin && ORIGENES_PERMITIDOS.includes(origin) ? origin : ORIGENES_PERMITIDOS[0],
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    Vary: "Origin",
  };
}

Deno.serve(async (req) => {
  const corsHeaders = construirCorsHeaders(req.headers.get("origin"));

  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseUsuario = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } }
    );

    const { data: { user } } = await supabaseUsuario.auth.getUser();
    if (!user) {
      return new Response(JSON.stringify({ error: "No autorizado" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { data: miPerfil } = await supabaseUsuario
      .from("colaboradores")
      .select("rol")
      .eq("id", user.id)
      .single();

    if (miPerfil?.rol !== "RRHH") {
      return new Response(JSON.stringify({ error: "Solo RRHH puede crear colaboradores" }), {
        status: 403,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const { email, password, nombre, codigo, cargo, tipoPersonalId, areaId, rol, jefeInmediatoId } = body;

    if (!email || !password || !nombre || !codigo || !tipoPersonalId || !areaId) {
      return new Response(JSON.stringify({ error: "Faltan campos obligatorios" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    );

    const { data: nuevoUsuario, error: errorAuth } = await supabaseAdmin.auth.admin.createUser({
      email,
      password,
      email_confirm: true,
    });

    if (errorAuth || !nuevoUsuario.user) {
      return new Response(JSON.stringify({ error: errorAuth?.message ?? "No se pudo crear la cuenta" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const { error: errorColaborador } = await supabaseAdmin.from("colaboradores").insert({
      id: nuevoUsuario.user.id,
      nombre,
      codigo,
      cargo: cargo ?? null,
      tipo_personal_id: tipoPersonalId,
      area_id: areaId,
      rol: rol ?? "PERSONAL",
      jefe_inmediato_id: jefeInmediatoId ?? null,
      correo: email,
    });

    if (errorColaborador) {
      await supabaseAdmin.auth.admin.deleteUser(nuevoUsuario.user.id);
      return new Response(JSON.stringify({ error: errorColaborador.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({ id: nuevoUsuario.user.id }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});