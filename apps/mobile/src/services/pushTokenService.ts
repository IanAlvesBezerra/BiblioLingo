import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import {
  configureNotificationHandler,
  ensureAndroidChannels,
} from '@/src/services/notifications';
import { getSupabaseClient } from '@/src/services/supabaseClient';

export type RemotePushKind = 'gentle_nudge' | 'friend_request' | 'duo_invite';

let cachedExpoPushToken: string | null = null;
let lastPushSyncMs = 0;
const PUSH_TOKEN_SYNC_THROTTLE_MS = 5 * 60 * 1000;

function getEasProjectId(): string | null {
  const fromExpo = (
    Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined
  )?.eas?.projectId;
  const fromEas = Constants.easConfig?.projectId;
  const id = (fromExpo || fromEas || '').trim();
  return id || null;
}

/**
 * Obtém o Expo Push Token do aparelho (em builds nativos com FCM configurado)
 * e sincroniza na tabela `public.user_push_tokens` (protegida por RLS).
 * Falha silenciosamente em Expo Go, emuladores sem Google Play ou antes da
 * configuração do Firebase (`google-services.json`), sem impactar o uso do app.
 */
export async function syncDevicePushToken(
  enabled: boolean,
  requestPermissionIfNeeded = false,
  force = false
): Promise<{ ok: boolean; token?: string }> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') {
    return { ok: false };
  }
  // Expo Go no Android SDK 53+ não suporta push remoto nativo
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    return { ok: false };
  }

  if (
    !force &&
    !requestPermissionIfNeeded &&
    cachedExpoPushToken &&
    Date.now() - lastPushSyncMs < PUSH_TOKEN_SYNC_THROTTLE_MS
  ) {
    return { ok: true, token: cachedExpoPushToken };
  }

  const client = getSupabaseClient();
  if (!client) return { ok: false };

  try {
    const { data: sess } = await client.auth.getSession();
    const userId = sess.session?.user?.id;
    if (!userId) return { ok: false };

    configureNotificationHandler();
    await ensureAndroidChannels();

    let perms = await Notifications.getPermissionsAsync();
    if (!perms.granted && requestPermissionIfNeeded && enabled) {
      perms = await Notifications.requestPermissionsAsync();
    }
    if (!perms.granted) {
      // Se o usuário desativou e já tínhamos token em cache, marca como desativado no servidor
      if (!enabled && cachedExpoPushToken) {
        await client
          .from('user_push_tokens')
          .update({ enabled: false, updated_at: new Date().toISOString() })
          .eq('user_id', userId)
          .eq('expo_push_token', cachedExpoPushToken);
      }
      return { ok: false };
    }

    const projectId = getEasProjectId();
    if (!projectId) return { ok: false };

    const tokenResponse = await Notifications.getExpoPushTokenAsync({ projectId });
    const expoPushToken = tokenResponse.data?.trim();
    if (!expoPushToken) return { ok: false };

    cachedExpoPushToken = expoPushToken;

    const { error } = await client.from('user_push_tokens').upsert(
      {
        user_id: userId,
        expo_push_token: expoPushToken,
        platform: Platform.OS,
        enabled,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,expo_push_token' }
    );

    if (error) {
      return { ok: false };
    }
    lastPushSyncMs = Date.now();
    return { ok: true, token: expoPushToken };
  } catch {
    // Emulador sem FCM ou build ainda sem google-services.json
    return { ok: false };
  }
}

/**
 * Remove o push token deste aparelho da conta atual ao fazer logout,
 * impedindo que outro usuário no mesmo celular receba avisos da conta anterior.
 */
export async function unregisterDevicePushToken(): Promise<void> {
  if (Platform.OS !== 'android' && Platform.OS !== 'ios') return;
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const { data: sess } = await client.auth.getSession();
    const userId = sess.session?.user?.id;
    if (!userId) return;

    let tokenToRemove = cachedExpoPushToken;
    if (
      !tokenToRemove &&
      Constants.executionEnvironment !== ExecutionEnvironment.StoreClient
    ) {
      const projectId = getEasProjectId();
      if (projectId) {
        const res = await Notifications.getExpoPushTokenAsync({ projectId }).catch(() => null);
        tokenToRemove = res?.data?.trim() || null;
      }
    }

    if (!tokenToRemove) return;

    await client
      .from('user_push_tokens')
      .delete()
      .eq('user_id', userId)
      .eq('expo_push_token', tokenToRemove);

    cachedExpoPushToken = null;
    lastPushSyncMs = 0;
  } catch {
    // Melhor esforço — nunca bloqueia o logout
  }
}

/**
 * Dispara a Edge Function `send-push-notification` após um evento social real no banco.
 * A função valida o JWT e o registro no Postgres antes de enviar (zero risco de spam).
 */
export async function sendRemoteFriendPush(params: {
  kind: RemotePushKind;
  recipientId?: string;
  friendshipId?: string;
}): Promise<void> {
  const client = getSupabaseClient();
  if (!client) return;

  try {
    const { data: sess } = await client.auth.getSession();
    const accessToken = sess.session?.access_token;
    if (!accessToken) return;

    await client.functions.invoke('send-push-notification', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
      body: {
        kind: params.kind,
        recipientId: params.recipientId,
        friendshipId: params.friendshipId,
      },
    });
  } catch {
    // Melhor esforço — falha de rede/push nunca atrapalha a ação social
  }
}
