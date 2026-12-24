import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  /^https:\/\/ianalvesbezerra\.github\.io$/,
  /^http:\/\/localhost(:\d+)?$/,
  /^http:\/\/127\.0\.0\.1(:\d+)?$/,
];

function buildCorsHeaders(req: Request): Record<string, string> {
  const origin = req.headers.get("Origin") ?? "";
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
  if (origin && ALLOWED_ORIGINS.some((re) => re.test(origin))) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

function jsonResponse(
  body: Record<string, unknown>,
  status: number,
  corsHeaders: Record<string, string>
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Método não permitido." }, 405, corsHeaders);
  }

  try {
    const authHeader = req.headers.get("Authorization") ?? "";
    const token = authHeader.replace(/^Bearer\s+/i, "").trim();
    if (!token) {
      return jsonResponse({ ok: false, error: "Sessão ausente." }, 401, corsHeaders);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceRoleKey) {
      console.error("delete-account: variáveis SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY ausentes");
      return jsonResponse(
        { ok: false, error: "Não foi possível excluir sua conta agora. Tente novamente." },
        500,
        corsHeaders
      );
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userErr } = await adminClient.auth.getUser(token);
    const userId = userData?.user?.id;
    if (userErr || !userId) {
      return jsonResponse(
        { ok: false, error: "Sessão inválida ou expirada. Entre novamente." },
        401,
        corsHeaders
      );
    }

    // 1. Remove eventual foto de perfil no bucket avatars (best-effort)
    try {
      await adminClient.storage.from("avatars").remove([`${userId}/avatar.jpg`]);
    } catch (storageErr) {
      console.warn("delete-account: falha best-effort ao remover avatar", storageErr);
    }

    // 2. Exclui o usuário no Auth (ON DELETE CASCADE remove perfil, progresso, amigos e interações)
    const { error: deleteErr } = await adminClient.auth.admin.deleteUser(userId);
    if (deleteErr) {
      console.error("delete-account: erro ao excluir usuário", deleteErr.message);
      return jsonResponse(
        { ok: false, error: "Não foi possível excluir sua conta agora. Tente novamente." },
        500,
        corsHeaders
      );
    }

    return jsonResponse({ ok: true }, 200, corsHeaders);
  } catch (err) {
    console.error("delete-account: erro inesperado", err);
    return jsonResponse(
      { ok: false, error: "Erro inesperado ao excluir conta. Tente novamente." },
      500,
      corsHeaders
    );
  }
});
