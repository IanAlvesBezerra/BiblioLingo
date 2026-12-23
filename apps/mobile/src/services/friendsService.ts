import { toLocalDateString } from '@/src/domain/dateUtils';
import type {
  EncouragementKind,
  FriendsOverview,
} from '@/src/domain/friendsEngine';
import type { AvatarType } from '@/src/domain/types';
import { getSupabaseClient } from '@/src/services/supabaseClient';

export interface FriendLookupResult {
  found: boolean;
  reason?: 'not_authenticated' | 'not_found' | 'self' | 'error';
  user?: {
    user_id: string;
    display_name: string | null;
    avatar_type: AvatarType;
    avatar_value: string | null;
    friend_code: string;
  };
  relationship?: 'none' | 'accepted' | 'outgoing_pending' | 'incoming_pending';
  friendship_id?: string | null;
}

export interface FriendActionResult {
  ok: boolean;
  status?: string;
  reason?: string;
  errorMessage?: string;
  friend?: {
    user_id: string;
    display_name: string | null;
    avatar_type: AvatarType;
    avatar_value: string | null;
    friend_code: string;
  };
}

export async function fetchFriendsOverview(): Promise<FriendsOverview | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData.session?.user) {
      return {
        authenticated: false,
        my_friend_code: null,
        friends: [],
        incoming_requests: [],
        outgoing_requests: [],
        milestones: [],
        interactions: [],
      };
    }

    const { data, error } = await client.rpc('get_my_friends_overview');
    if (error || !data) {
      return null;
    }

    const raw = data as Partial<FriendsOverview>;
    return {
      authenticated: Boolean(raw.authenticated),
      my_friend_code: raw.my_friend_code ?? null,
      friends: Array.isArray(raw.friends) ? raw.friends : [],
      incoming_requests: Array.isArray(raw.incoming_requests) ? raw.incoming_requests : [],
      outgoing_requests: Array.isArray(raw.outgoing_requests) ? raw.outgoing_requests : [],
      milestones: Array.isArray(raw.milestones) ? raw.milestones : [],
      interactions: Array.isArray(raw.interactions) ? raw.interactions : [],
    };
  } catch {
    return null;
  }
}

export async function lookupUserByFriendCode(code: string): Promise<FriendLookupResult> {
  const client = getSupabaseClient();
  if (!client) return { found: false, reason: 'error' };

  try {
    const { data, error } = await client.rpc('lookup_user_by_friend_code', {
      p_code: code,
    });
    if (error || !data) {
      return { found: false, reason: 'error' };
    }
    return data as FriendLookupResult;
  } catch {
    return { found: false, reason: 'error' };
  }
}

export async function sendFriendRequestByCode(code: string): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data, error } = await client.rpc('send_friend_request_by_code', {
      p_code: code,
    });
    if (error || !data) {
      return { ok: false, errorMessage: error?.message || 'Não foi possível enviar o pedido.' };
    }
    const res = data as { ok: boolean; status?: string; error?: string };
    return { ok: res.ok, status: res.status, errorMessage: res.error };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function addFriendFromInviteLink(code: string): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data, error } = await client.rpc('add_friend_from_invite_link', {
      p_code: code,
    });
    if (error || !data) {
      return {
        ok: false,
        errorMessage: error?.message || 'Não foi possível aceitar este convite.',
      };
    }
    const res = data as {
      ok: boolean;
      status?: string;
      reason?: string;
      error?: string;
      friend?: FriendActionResult['friend'];
    };
    return {
      ok: res.ok,
      status: res.status,
      reason: res.reason,
      errorMessage: res.error,
      friend: res.friend,
    };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function respondFriendRequest(
  friendshipId: string,
  accept: boolean
): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data, error } = await client.rpc('respond_friend_request', {
      p_friendship_id: friendshipId,
      p_accept: accept,
    });
    if (error || !data) {
      return { ok: false, errorMessage: error?.message || 'Não foi possível responder.' };
    }
    const res = data as { ok: boolean; status?: string; error?: string };
    return { ok: res.ok, status: res.status, errorMessage: res.error };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function removeOrBlockFriend(
  friendshipId: string,
  block: boolean
): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data, error } = await client.rpc('remove_or_block_friend', {
      p_friendship_id: friendshipId,
      p_block: block,
    });
    if (error || !data) {
      return { ok: false, errorMessage: error?.message || 'Não foi possível concluir.' };
    }
    const res = data as { ok: boolean; status?: string; error?: string };
    return { ok: res.ok, status: res.status, errorMessage: res.error };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function requestDuoStreak(friendshipId: string): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data, error } = await client.rpc('request_duo_streak', {
      p_friendship_id: friendshipId,
    });
    if (error || !data) {
      return { ok: false, errorMessage: error?.message || 'Não foi possível convidar.' };
    }
    const res = data as { ok: boolean; status?: string; error?: string };
    return { ok: res.ok, status: res.status, errorMessage: res.error };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function respondDuoStreak(
  duoId: string,
  accept: boolean
): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data, error } = await client.rpc('respond_duo_streak', {
      p_duo_id: duoId,
      p_accept: accept,
    });
    if (error || !data) {
      return { ok: false, errorMessage: error?.message || 'Não foi possível responder.' };
    }
    const res = data as { ok: boolean; status?: string; error?: string };
    return { ok: res.ok, status: res.status, errorMessage: res.error };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function endDuoStreak(duoId: string): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data, error } = await client.rpc('end_duo_streak', {
      p_duo_id: duoId,
    });
    if (error || !data) {
      return { ok: false, errorMessage: error?.message || 'Não foi possível encerrar a dupla.' };
    }
    const res = data as { ok: boolean; error?: string };
    return { ok: res.ok, errorMessage: res.error };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function sendFriendEncouragement(params: {
  recipientId: string;
  kind: EncouragementKind;
  milestoneId?: string | null;
  todayLocal?: string;
}): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data: sess } = await client.auth.getSession();
    const userId = sess.session?.user?.id;
    if (!userId) return { ok: false, errorMessage: 'Entre na sua conta primeiro.' };

    const { error } = await client.from('friend_interactions').insert({
      sender_id: userId,
      recipient_id: params.recipientId,
      kind: params.kind,
      milestone_id: params.milestoneId ?? null,
      local_date: params.todayLocal ?? toLocalDateString(),
    });

    if (error) {
      if (error.code === '23505') {
        return { ok: true, status: 'already_sent' };
      }
      return { ok: false, errorMessage: 'Não foi possível enviar o encorajamento agora.' };
    }
    return { ok: true, status: 'sent' };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export async function sendGentleNudge(
  recipientId: string,
  todayLocal: string = toLocalDateString()
): Promise<FriendActionResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false, errorMessage: 'Serviço em nuvem indisponível.' };

  try {
    const { data: sess } = await client.auth.getSession();
    const userId = sess.session?.user?.id;
    if (!userId) return { ok: false, errorMessage: 'Entre na sua conta primeiro.' };

    const { error } = await client.from('friend_interactions').insert({
      sender_id: userId,
      recipient_id: recipientId,
      kind: 'gentle_nudge',
      milestone_id: null,
      local_date: todayLocal,
    });

    if (error) {
      if (error.code === '23505') {
        return {
          ok: false,
          status: 'already_nudged_today',
          errorMessage: 'Você já enviou um lembrete gentil para este amigo hoje.',
        };
      }
      return { ok: false, errorMessage: 'Não foi possível enviar o lembrete agora.' };
    }
    return { ok: true, status: 'sent' };
  } catch {
    return { ok: false, errorMessage: 'Sem conexão no momento.' };
  }
}

export interface BlockedUserSummary {
  friendship_id: string;
  user_id: string;
  display_name: string | null;
  avatar_type: AvatarType;
  avatar_value: string | null;
}

export async function fetchBlockedUsers(): Promise<BlockedUserSummary[]> {
  const client = getSupabaseClient();
  if (!client) return [];

  try {
    const { data, error } = await client.rpc('get_my_blocked_users');
    if (error || !Array.isArray(data)) return [];
    return data as BlockedUserSummary[];
  } catch {
    return [];
  }
}

export async function markReceivedInteractionsRead(interactionIds: string[]): Promise<void> {
  if (interactionIds.length === 0) return;
  const client = getSupabaseClient();
  if (!client) return;

  try {
    await client
      .from('friend_interactions')
      .update({ read_at: new Date().toISOString() })
      .in('id', interactionIds)
      .is('read_at', null);
  } catch {
    // Melhor esforço
  }
}
