import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const ALLOWED_ORIGINS = [
  /^https:\/\/bibliolingo\.com\.br$/,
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

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type PushKind = "gentle_nudge" | "friend_request" | "duo_invite";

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

function sanitizeDisplayName(raw: string | null | undefined): string {
  const cleaned = (raw ?? "").replace(/[\r\n\t]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40);
  return cleaned || "Um amigo";
}

function buildMessage(kind: PushKind, senderName: string): { title: string; body: string } {
  switch (kind) {
    case "gentle_nudge":
      return {
        title: `${senderName} lembrou da sua leitura`,
        body: "Separe uns minutinhos para o capítulo de hoje no BiblioLingo.",
      };
    case "friend_request":
      return {
        title: "Novo pedido de amizade",
        body: `${senderName} quer acompanhar a leitura bíblica com você.`,
      };
    case "duo_invite":
      return {
        title: "Convite de ofensiva em dupla",
        body: `${senderName} convidou você para manter uma chama compartilhada.`,
      };
  }
}

Deno.serve(async (req: Request) => {
  const corsHeaders = buildCorsHeaders(req);

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return jsonResponse({ ok: false, error: "Method not allowed" }, 405, corsHeaders);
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
      return jsonResponse({ ok: false, error: "Configuração do servidor incompleta." }, 500, corsHeaders);
    }

    const admin = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: userData, error: userErr } = await admin.auth.getUser(token);
    const senderId = userData?.user?.id;
    if (userErr || !senderId) {
      return jsonResponse({ ok: false, error: "Sessão inválida ou expirada." }, 401, corsHeaders);
    }

    const payload = (await req.json().catch(() => null)) as {
      kind?: string;
      recipientId?: string;
      friendshipId?: string;
    } | null;

    const kind = payload?.kind;
    if (kind !== "gentle_nudge" && kind !== "friend_request" && kind !== "duo_invite") {
      return jsonResponse({ ok: false, error: "Tipo de notificação inválido." }, 400, corsHeaders);
    }

    const tenMinAgoIso = new Date(Date.now() - 10 * 60 * 1000).toISOString();
    let targetRecipientId: string | null = null;
    let eventKey: string | null = null;

    if (kind === "gentle_nudge") {
      const recipientId = payload?.recipientId ?? "";
      if (!UUID_RE.test(recipientId) || recipientId === senderId) {
        return jsonResponse({ ok: false, error: "Destinatário inválido." }, 400, corsHeaders);
      }

      const { data: interaction } = await admin
        .from("friend_interactions")
        .select("id")
        .eq("sender_id", senderId)
        .eq("recipient_id", recipientId)
        .eq("kind", "gentle_nudge")
        .gte("created_at", tenMinAgoIso)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle<{ id: string }>();

      if (!interaction) {
        return jsonResponse({ ok: true, skipped: "no_recent_event" }, 200, corsHeaders);
      }
      targetRecipientId = recipientId;
      eventKey = `nudge:${interaction.id}`;
    } else if (kind === "friend_request") {
      const recipientId = payload?.recipientId ?? "";
      if (!UUID_RE.test(recipientId) || recipientId === senderId) {
        return jsonResponse({ ok: false, error: "Destinatário inválido." }, 400, corsHeaders);
      }

      const [lowId, highId] =
        senderId < recipientId ? [senderId, recipientId] : [recipientId, senderId];

      const { data: friendship } = await admin
        .from("friendships")
        .select("id")
        .eq("user_low_id", lowId)
        .eq("user_high_id", highId)
        .eq("requester_id", senderId)
        .eq("status", "pending")
        .gte("created_at", tenMinAgoIso)
        .maybeSingle<{ id: string }>();

      if (!friendship) {
        return jsonResponse({ ok: true, skipped: "no_recent_event" }, 200, corsHeaders);
      }
      targetRecipientId = recipientId;
      eventKey = `req:${friendship.id}`;
    } else if (kind === "duo_invite") {
      const friendshipId = payload?.friendshipId ?? "";
      if (!UUID_RE.test(friendshipId)) {
        return jsonResponse({ ok: false, error: "Amizade inválida." }, 400, corsHeaders);
      }

      const { data: friendship } = await admin
        .from("friendships")
        .select("id, user_low_id, user_high_id, status")
        .eq("id", friendshipId)
        .eq("status", "accepted")
        .maybeSingle<{
          id: string;
          user_low_id: string;
          user_high_id: string;
          status: string;
        }>();

      if (
        !friendship ||
        (friendship.user_low_id !== senderId && friendship.user_high_id !== senderId)
      ) {
        return jsonResponse({ ok: true, skipped: "no_recent_event" }, 200, corsHeaders);
      }

      const { data: duo } = await admin
        .from("duo_streaks")
        .select("id")
        .eq("friendship_id", friendship.id)
        .eq("initiated_by", senderId)
        .eq("status", "pending")
        .gte("updated_at", tenMinAgoIso)
        .maybeSingle<{ id: string }>();

      if (!duo) {
        return jsonResponse({ ok: true, skipped: "no_recent_event" }, 200, corsHeaders);
      }

      targetRecipientId =
        friendship.user_low_id === senderId
          ? friendship.user_high_id
          : friendship.user_low_id;
      eventKey = `duo:${duo.id}`;
    }

    if (!targetRecipientId || !eventKey) {
      return jsonResponse({ ok: true, skipped: "invalid_state" }, 200, corsHeaders);
    }

    // Garante entrega idempotente (no máximo 1 push por evento real no banco)
    // via RPC exclusiva para service_role.
    const { data: claimed, error: claimErr } = await admin.rpc(
      "claim_push_delivery_event",
      { p_event_key: eventKey }
    );

    if (claimErr) {
      return jsonResponse({ ok: false, error: "Falha ao registrar entrega." }, 500, corsHeaders);
    }

    if (claimed !== true) {
      return jsonResponse({ ok: true, skipped: "already_sent" }, 200, corsHeaders);
    }

    const [{ data: senderProfile }, { data: tokenRows }] = await Promise.all([
      admin
        .from("user_profiles")
        .select("display_name")
        .eq("user_id", senderId)
        .maybeSingle<{ display_name: string | null }>(),
      admin
        .from("user_push_tokens")
        .select("id, expo_push_token")
        .eq("user_id", targetRecipientId)
        .eq("enabled", true)
        .order("updated_at", { ascending: false })
        .limit(5)
        .returns<Array<{ id: string; expo_push_token: string }>>(),
    ]);

    const tokens = tokenRows ?? [];
    if (tokens.length === 0) {
      return jsonResponse({ ok: true, sent: 0 }, 200, corsHeaders);
    }

    const senderName = sanitizeDisplayName(senderProfile?.display_name);
    const msg = buildMessage(kind, senderName);

    const expoMessages = tokens.map((t) => ({
      to: t.expo_push_token,
      title: msg.title,
      body: msg.body,
      sound: "default",
      priority: "high",
      channelId: "social-friends",
      data: {
        kind,
        screen: "friends",
      },
    }));

    const expoRes = await fetch("https://exp.host/--/api/v2/push/send", {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Accept-Encoding": "gzip, deflate",
        "Content-Type": "application/json",
      },
      body: JSON.stringify(expoMessages),
    });

    if (!expoRes.ok) {
      return jsonResponse({ ok: true, sent: 0, upstreamStatus: expoRes.status }, 200, corsHeaders);
    }

    const expoJson = (await expoRes.json().catch(() => null)) as {
      data?: Array<{
        status?: string;
        details?: { error?: string };
      }>;
    } | null;

    // Remove automaticamente tokens expirados ou desinstalados (DeviceNotRegistered)
    const staleIds: string[] = [];
    if (Array.isArray(expoJson?.data)) {
      expoJson.data.forEach((ticket, idx) => {
        if (
          ticket?.status === "error" &&
          ticket?.details?.error === "DeviceNotRegistered" &&
          tokens[idx]
        ) {
          staleIds.push(tokens[idx].id);
        }
      });
    }

    if (staleIds.length > 0) {
      await admin.from("user_push_tokens").delete().in("id", staleIds);
    }

    return jsonResponse(
      {
        ok: true,
        sent: tokens.length - staleIds.length,
      },
      200,
      corsHeaders
    );
  } catch {
    return jsonResponse({ ok: false, error: "Erro ao processar notificação." }, 500, corsHeaders);
  }
});
