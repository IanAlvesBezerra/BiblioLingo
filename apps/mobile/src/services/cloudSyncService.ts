import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';
import {
  applySyncedSnapshot,
  clearRemoteUserLink,
  replaceLocalWithSyncedSnapshot,
} from '@/src/db/repository';
import { evaluateAchievements } from '@/src/domain/achievementsEngine';
import {
  buildCloudReplacementSnapshot,
  mergeCloudAndLocalProgress,
  type LocalProgressInput,
  type RemoteLessonCompletionRow,
  type RemoteProgressInput,
  type RemoteStreakEventRow,
  type RemoteUserProfileRow,
} from '@/src/domain/cloudSyncEngine';
import { toLocalDateString } from '@/src/domain/dateUtils';
import {
  computeEarnedMilestones,
  computeProfileSocialSummary,
} from '@/src/domain/friendsEngine';
import type {
  LessonCompletion,
  StreakEvent,
  TrailBundle,
  UserProfile,
} from '@/src/domain/types';
import { getSupabaseClient } from '@/src/services/supabaseClient';

WebBrowser.maybeCompleteAuthSession();

export const PRIVACY_POLICY_URL =
  'https://bibliolingo.com.br/privacidade/';

export interface AuthAccount {
  id: string;
  email: string | null;
  provider: string | null;
  displayName?: string | null;
  googlePhotoUrl?: string | null;
}

function extractUserGooglePhotoUrl(user: {
  user_metadata?: Record<string, unknown>;
} | null | undefined): string | null {
  const meta = user?.user_metadata;
  const candidate =
    (typeof meta?.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta?.picture === 'string' && meta.picture) ||
    null;
  const trimmed = candidate?.trim() || '';
  return /^https?:\/\//i.test(trimmed) ? trimmed : null;
}

function extractUserDisplayName(user: {
  user_metadata?: Record<string, unknown>;
} | null | undefined): string | null {
  const meta = user?.user_metadata;
  const candidate =
    (typeof meta?.full_name === 'string' && meta.full_name) ||
    (typeof meta?.name === 'string' && meta.name) ||
    (typeof meta?.given_name === 'string' && meta.given_name) ||
    null;
  const trimmed = candidate?.trim().replace(/\s+/g, ' ').slice(0, 60) || '';
  return trimmed || null;
}

export interface AuthActionResult {
  ok: boolean;
  account?: AuthAccount;
  needsEmailConfirmation?: boolean;
  conflictPending?: boolean;
  cancelled?: boolean;
  errorMessage?: string;
}

export type CloudSyncStatus =
  | 'synced'
  | 'not_configured'
  | 'not_signed_in'
  | 'paused'
  | 'throttled'
  | 'conflict_pending'
  | 'offline_or_error';

export interface RemoteProgressFetchResult {
  status: 'ok' | 'not_configured' | 'not_signed_in' | 'offline_or_error';
  userId?: string;
  fallbackDisplayName?: string | null;
  remote?: RemoteProgressInput;
  errorMessage?: string;
}

export interface CloudSyncResult {
  status: CloudSyncStatus;
  profile?: UserProfile;
  completions?: LessonCompletion[];
  streakEvents?: StreakEvent[];
  syncedAtUtc?: string;
  errorMessage?: string;
}

function mapSupabaseErrorPtBR(rawMsg: string | undefined): string {
  const msg = (rawMsg || '').toLowerCase();
  if (msg.includes('invalid login credentials') || msg.includes('email not confirmed')) {
    return 'E-mail ou senha incorretos, ou conta aguardando confirmação por e-mail.';
  }
  if (msg.includes('user already registered')) {
    return 'Não foi possível concluir o cadastro com este e-mail. Se já tiver conta, tente entrar ou recuperar sua senha.';
  }
  if (msg.includes('password should be at least')) {
    return 'A senha precisa ter pelo menos 8 caracteres.';
  }
  if (msg.includes('new password should be different')) {
    return 'Escolha uma nova senha diferente da anterior.';
  }
  if (msg.includes('rate limit') || msg.includes('over_email_send_rate_limit')) {
    return 'Aguarde alguns instantes antes de solicitar outro e-mail.';
  }
  if (msg.includes('unable to validate email') || msg.includes('invalid email')) {
    return 'Digite um endereço de e-mail válido.';
  }
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider')) {
    return 'O login com Google ainda precisa ser ativado no painel do Supabase.';
  }
  if (msg.includes('nonce')) {
    return 'Ative a opção "Skip nonce checks" no provedor Google do Supabase para usar o login nativo.';
  }
  if (msg.includes('unacceptable audience') || msg.includes('bad_id_token')) {
    return 'O Web Client ID configurado no app não corresponde ao Client ID do provedor Google no Supabase.';
  }
  if (msg.includes('captcha')) {
    return 'Confirme a verificação de segurança (CAPTCHA) antes de continuar.';
  }
  if (msg.includes('network') || msg.includes('fetch')) {
    return 'Sem conexão com a internet no momento.';
  }
  return rawMsg || 'Não foi possível concluir a autenticação. Tente novamente.';
}

type GoogleSignInModule = typeof import('@react-native-google-signin/google-signin');

let cachedGoogleSignInModule: GoogleSignInModule | null | undefined;
let googleSignInConfiguredForClientId: string | null = null;

export function getTurnstileSiteKey(): string | null {
  const envKey = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY;
  const extraKey = (Constants.expoConfig?.extra as Record<string, unknown> | undefined)
    ?.turnstileSiteKey;
  const raw = (envKey || (typeof extraKey === 'string' ? extraKey : '')).trim();
  return raw || null;
}

function getGoogleWebClientId(): string | null {
  const envId = process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID;
  const extraId = (Constants.expoConfig?.extra as Record<string, unknown> | undefined)
    ?.googleWebClientId;
  const raw = (envId || (typeof extraId === 'string' ? extraId : '')).trim();
  return raw || null;
}

function loadNativeGoogleSignInModule(): GoogleSignInModule | null {
  if (cachedGoogleSignInModule !== undefined) {
    return cachedGoogleSignInModule;
  }
  if (Platform.OS === 'web') {
    cachedGoogleSignInModule = null;
    return null;
  }
  // Expo Go não embarca o módulo nativo; usa fallback via navegador
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    cachedGoogleSignInModule = null;
    return null;
  }
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('@react-native-google-signin/google-signin') as GoogleSignInModule;
    cachedGoogleSignInModule = mod?.GoogleSignin ? mod : null;
  } catch {
    cachedGoogleSignInModule = null;
  }
  return cachedGoogleSignInModule;
}

async function tryNativeGoogleSignIn(
  captchaToken?: string | null
): Promise<AuthActionResult | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  const webClientId = getGoogleWebClientId();
  if (!webClientId) return null;

  const nativeMod = loadNativeGoogleSignInModule();
  if (!nativeMod) return null;

  const { GoogleSignin, statusCodes } = nativeMod;

  try {
    if (googleSignInConfiguredForClientId !== webClientId) {
      GoogleSignin.configure({
        webClientId,
      });
      googleSignInConfiguredForClientId = webClientId;
    }

    if (Platform.OS === 'android') {
      await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
    }

    const response = await GoogleSignin.signIn();
    if (response.type === 'cancelled') {
      return { ok: false, cancelled: true };
    }

    const idToken = response.data?.idToken;
    if (!idToken) {
      return {
        ok: false,
        errorMessage:
          'O Google não retornou o token de identificação. Verifique o Web Client ID configurado.',
      };
    }

    const { data, error } = await client.auth.signInWithIdToken({
      provider: 'google',
      token: idToken,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    });
    if (error || !data.user) {
      return { ok: false, errorMessage: mapSupabaseErrorPtBR(error?.message) };
    }

    return {
      ok: true,
      account: {
        id: data.user.id,
        email: data.user.email ?? null,
        provider: 'google',
        displayName: extractUserDisplayName(data.user) || response.data?.user?.name || null,
        googlePhotoUrl:
          extractUserGooglePhotoUrl(data.user) || response.data?.user?.photo || null,
      },
    };
  } catch (err) {
    const code = String((err as { code?: string | number })?.code ?? '');
    const rawMsg = err instanceof Error ? err.message : String(err ?? '');

    if (code === statusCodes.SIGN_IN_CANCELLED) {
      return { ok: false, cancelled: true };
    }
    if (code === statusCodes.IN_PROGRESS) {
      return { ok: false, errorMessage: 'O login com Google já está em andamento.' };
    }
    if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return {
        ok: false,
        errorMessage: 'Google Play Services indisponível ou desatualizado neste aparelho.',
      };
    }
    if (code === '10' || rawMsg.includes('DEVELOPER_ERROR')) {
      return {
        ok: false,
        errorMessage:
          'Configuração nativa do Google incompleta (verifique o SHA-1 e o Android Client ID no Google Cloud).',
      };
    }
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(rawMsg),
    };
  }
}

export const AUTH_CALLBACK_HTTPS_URL = 'https://bibliolingo.com.br/auth-callback';

export function getAuthRedirectUrl(preferCustomSchemeForWebAuth = false): string {
  // No Expo Go, usar o prefixo exp:// para o retorno do OAuth voltar ao Expo Go
  // em vez de disparar o scheme bibliolingo:// (que abriria um APK antigo instalado).
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) {
    const linkingUri = Constants.linkingUri?.replace(/\/+$/, '');
    if (linkingUri && /^exps?:\/\//i.test(linkingUri)) {
      return `${linkingUri}/auth-callback`;
    }
    const hostUri = Constants.expoConfig?.hostUri;
    if (hostUri) {
      return `exp://${hostUri}/--/auth-callback`;
    }
  }
  if (Platform.OS === 'web') {
    return Linking.createURL('auth-callback');
  }
  // No iOS sem Universal Links, ASWebAuthenticationSession requer custom scheme no fallback OAuth web.
  if (preferCustomSchemeForWebAuth && Platform.OS === 'ios') {
    return Linking.createURL('auth-callback');
  }
  // Em builds nativos, usa HTTPS verificado (Android App Links) para mitigar scheme hijacking.
  return AUTH_CALLBACK_HTTPS_URL;
}

/**
 * Conclui uma sessão OAuth ou de recuperação de senha caso o deep link chegue em /auth-callback.
 */
export async function completeAuthFromCode(
  code: string
): Promise<{ ok: boolean; isPasswordRecovery: boolean }> {
  const client = getSupabaseClient();
  if (!client || !code) return { ok: false, isPasswordRecovery: false };

  let detectedRecovery = false;
  const { data: sub } = client.auth.onAuthStateChange((event) => {
    if (event === 'PASSWORD_RECOVERY') {
      detectedRecovery = true;
    }
  });

  try {
    const { data, error } = await client.auth.exchangeCodeForSession(code);
    if (!error && data.session) {
      return { ok: true, isPasswordRecovery: detectedRecovery };
    }
    return { ok: false, isPasswordRecovery: false };
  } catch {
    return { ok: false, isPasswordRecovery: false };
  } finally {
    sub.subscription.unsubscribe();
  }
}

export async function requestPasswordReset(
  email: string,
  captchaToken?: string | null
): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Serviço em nuvem não configurado.' };
  }
  const trimmed = email.trim();
  if (!trimmed || !trimmed.includes('@')) {
    return { ok: false, errorMessage: 'Digite um endereço de e-mail válido.' };
  }

  try {
    const { error } = await client.auth.resetPasswordForEmail(trimmed, {
      redirectTo: getAuthRedirectUrl(),
      ...(captchaToken ? { captchaToken } : {}),
    });
    if (error) {
      return { ok: false, errorMessage: mapSupabaseErrorPtBR(error.message) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(err instanceof Error ? err.message : undefined),
    };
  }
}

export async function updateAccountPassword(
  newPassword: string
): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Serviço em nuvem não configurado.' };
  }
  if (newPassword.length < 8) {
    return { ok: false, errorMessage: 'A nova senha precisa ter pelo menos 8 caracteres.' };
  }

  try {
    const { data, error } = await client.auth.updateUser({ password: newPassword });
    if (error || !data.user) {
      return { ok: false, errorMessage: mapSupabaseErrorPtBR(error?.message) };
    }
    // Revoga imediatamente sessões/refresh_tokens ativos em outros dispositivos
    await client.auth.signOut({ scope: 'others' }).catch(() => {});
    return {
      ok: true,
      account: {
        id: data.user.id,
        email: data.user.email ?? null,
        provider: (data.user.app_metadata?.provider as string | undefined) ?? 'email',
        displayName: extractUserDisplayName(data.user),
        googlePhotoUrl: extractUserGooglePhotoUrl(data.user),
      },
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(err instanceof Error ? err.message : undefined),
    };
  }
}

export async function signOutOtherDevices(): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Serviço em nuvem não configurado.' };
  }

  try {
    const { error } = await client.auth.signOut({ scope: 'others' });
    if (error) {
      return { ok: false, errorMessage: mapSupabaseErrorPtBR(error.message) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(err instanceof Error ? err.message : undefined),
    };
  }
}

export async function deleteRemoteAccount(): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Serviço em nuvem não configurado.' };
  }

  try {
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    const accessToken = sessionData.session?.access_token;
    if (sessionErr || !accessToken) {
      return {
        ok: false,
        errorMessage: 'Sua sessão expirou. Entre novamente para excluir a conta.',
      };
    }

    const { data, error } = await client.functions.invoke('delete-account', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    });

    if (error) {
      return {
        ok: false,
        errorMessage:
          error.message || 'Não foi possível excluir sua conta agora. Tente novamente.',
      };
    }

    const body = data as { ok?: boolean; error?: string } | null;
    if (!body?.ok) {
      return {
        ok: false,
        errorMessage: body?.error || 'Não foi possível excluir sua conta agora.',
      };
    }

    await signOutAccount();
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(err instanceof Error ? err.message : undefined),
    };
  }
}

export async function getCurrentAuthAccount(): Promise<AuthAccount | null> {
  const client = getSupabaseClient();
  if (!client) return null;

  try {
    const { data } = await client.auth.getSession();
    const user = data.session?.user;
    if (!user) return null;
    return {
      id: user.id,
      email: user.email ?? null,
      provider: (user.app_metadata?.provider as string | undefined) ?? 'email',
      displayName: extractUserDisplayName(user),
      googlePhotoUrl: extractUserGooglePhotoUrl(user),
    };
  } catch {
    return null;
  }
}

export async function signInWithEmailPassword(
  email: string,
  password: string,
  captchaToken?: string | null
): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Sincronização em nuvem não configurada.' };
  }

  try {
    const { data, error } = await client.auth.signInWithPassword({
      email: email.trim(),
      password,
      ...(captchaToken ? { options: { captchaToken } } : {}),
    });
    if (error || !data.user) {
      return { ok: false, errorMessage: mapSupabaseErrorPtBR(error?.message) };
    }
    return {
      ok: true,
      account: {
        id: data.user.id,
        email: data.user.email ?? null,
        provider: (data.user.app_metadata?.provider as string | undefined) ?? 'email',
        displayName: extractUserDisplayName(data.user),
      },
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(err instanceof Error ? err.message : undefined),
    };
  }
}

export async function signUpWithEmailPassword(
  email: string,
  password: string,
  displayName?: string | null,
  captchaToken?: string | null
): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Sincronização em nuvem não configurada.' };
  }

  const normalizedName = displayName?.trim().replace(/\s+/g, ' ').slice(0, 60) || null;

  try {
    const { data, error } = await client.auth.signUp({
      email: email.trim(),
      password,
      options: {
        emailRedirectTo: getAuthRedirectUrl(),
        data: normalizedName ? { full_name: normalizedName } : undefined,
        ...(captchaToken ? { captchaToken } : {}),
      },
    });
    if (error) {
      return { ok: false, errorMessage: mapSupabaseErrorPtBR(error.message) };
    }
    if (!data.session && data.user) {
      return {
        ok: true,
        needsEmailConfirmation: true,
      };
    }
    if (!data.user) {
      return { ok: false, errorMessage: 'Não foi possível criar a conta.' };
    }
    return {
      ok: true,
      account: {
        id: data.user.id,
        email: data.user.email ?? null,
        provider: 'email',
        displayName: normalizedName || extractUserDisplayName(data.user),
      },
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(err instanceof Error ? err.message : undefined),
    };
  }
}

function parseAuthParamsFromCallbackUrl(url: string): {
  code: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  errorDescription: string | null;
} {
  try {
    const parsed = new URL(url);
    const queryParams = parsed.searchParams;
    const hashParams = new URLSearchParams(parsed.hash.replace(/^#/, ''));

    return {
      code: queryParams.get('code') || hashParams.get('code'),
      accessToken: hashParams.get('access_token') || queryParams.get('access_token'),
      refreshToken: hashParams.get('refresh_token') || queryParams.get('refresh_token'),
      errorDescription:
        queryParams.get('error_description') ||
        hashParams.get('error_description') ||
        queryParams.get('error') ||
        hashParams.get('error'),
    };
  } catch {
    return { code: null, accessToken: null, refreshToken: null, errorDescription: null };
  }
}

export async function signInWithGoogleOAuth(
  captchaToken?: string | null
): Promise<AuthActionResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { ok: false, errorMessage: 'Sincronização em nuvem não configurada.' };
  }

  // Em builds nativos com googleWebClientId configurado, abre a janela nativa do Google
  // (sem exibir navegador ou domínio *.supabase.co). No Expo Go / Web, usa fallback OAuth.
  const nativeResult = await tryNativeGoogleSignIn(captchaToken);
  if (nativeResult !== null) {
    return nativeResult;
  }

  try {
    const redirectTo = getAuthRedirectUrl(true);
    const { data, error } = await client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo,
        skipBrowserRedirect: Platform.OS !== 'web',
        queryParams: {
          prompt: 'select_account',
        },
      },
    });

    if (error || !data?.url) {
      return { ok: false, errorMessage: mapSupabaseErrorPtBR(error?.message) };
    }

    if (Platform.OS === 'web') {
      return { ok: true };
    }

    const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo, {
      showInRecents: true,
    });

    if (result.type !== 'success' || !result.url) {
      return { ok: false, cancelled: true };
    }

    const params = parseAuthParamsFromCallbackUrl(result.url);
    if (params.errorDescription) {
      return {
        ok: false,
        errorMessage: mapSupabaseErrorPtBR(params.errorDescription),
      };
    }

    if (params.code) {
      const { data: exch, error: exchErr } = await client.auth.exchangeCodeForSession(
        params.code
      );
      if (exchErr || !exch.user) {
        return { ok: false, errorMessage: mapSupabaseErrorPtBR(exchErr?.message) };
      }
      return {
        ok: true,
        account: {
          id: exch.user.id,
          email: exch.user.email ?? null,
          provider: 'google',
          displayName: extractUserDisplayName(exch.user),
          googlePhotoUrl: extractUserGooglePhotoUrl(exch.user),
        },
      };
    }

    if (params.accessToken && params.refreshToken) {
      const { data: sess, error: sessErr } = await client.auth.setSession({
        access_token: params.accessToken,
        refresh_token: params.refreshToken,
      });
      if (sessErr || !sess.user) {
        return { ok: false, errorMessage: mapSupabaseErrorPtBR(sessErr?.message) };
      }
      return {
        ok: true,
        account: {
          id: sess.user.id,
          email: sess.user.email ?? null,
          provider: 'google',
          displayName: extractUserDisplayName(sess.user),
          googlePhotoUrl: extractUserGooglePhotoUrl(sess.user),
        },
      };
    }

    return {
      ok: false,
      errorMessage: 'Não foi possível concluir o retorno do Google. Verifique a Redirect URL no Supabase.',
    };
  } catch (err) {
    return {
      ok: false,
      errorMessage: mapSupabaseErrorPtBR(err instanceof Error ? err.message : undefined),
    };
  }
}

export async function signOutAccount(localProfileId?: string): Promise<void> {
  const client = getSupabaseClient();
  try {
    if (client) {
      await client.auth.signOut();
    }
  } catch {
    // Mesmo offline, limpa a vinculação local
  }
  try {
    const nativeMod = loadNativeGoogleSignInModule();
    const webClientId = getGoogleWebClientId();
    if (nativeMod && webClientId) {
      if (googleSignInConfiguredForClientId !== webClientId) {
        nativeMod.GoogleSignin.configure({ webClientId });
        googleSignInConfiguredForClientId = webClientId;
      }
      await nativeMod.GoogleSignin.signOut();
    }
  } catch {
    // Ignora caso o usuário não tenha entrado via Google nativo
  }
  if (localProfileId) {
    await clearRemoteUserLink(localProfileId);
  }
}

/**
 * Lê o snapshot atual da conta logada na nuvem sem alterar nada local ou remotamente.
 * Usado logo após o login para detectar divergência entre progresso local e progresso da conta.
 */
export async function fetchRemoteProgressSnapshot(): Promise<RemoteProgressFetchResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { status: 'not_configured' };
  }

  try {
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    const user = sessionData.session?.user;
    if (sessionErr || !user) {
      return { status: 'not_signed_in' };
    }

    const userId = user.id;
    const [profileRes, completionsRes, eventsRes] = await Promise.all([
      client
        .from('user_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle<RemoteUserProfileRow>(),
      client
        .from('lesson_completions')
        .select('*')
        .eq('user_id', userId)
        .order('completed_at_utc', { ascending: false })
        .returns<RemoteLessonCompletionRow[]>(),
      client
        .from('streak_events')
        .select('*')
        .eq('user_id', userId)
        .order('created_at_utc', { ascending: false })
        .limit(200)
        .returns<RemoteStreakEventRow[]>(),
    ]);

    if (profileRes.error || completionsRes.error || eventsRes.error) {
      const errMsg =
        profileRes.error?.message ||
        completionsRes.error?.message ||
        eventsRes.error?.message;
      return { status: 'offline_or_error', errorMessage: errMsg };
    }

    return {
      status: 'ok',
      userId,
      fallbackDisplayName: extractUserDisplayName(user),
      remote: {
        profile: profileRes.data ?? null,
        completions: completionsRes.data ?? [],
        streakEvents: eventsRes.data ?? [],
      },
    };
  } catch (err) {
    return {
      status: 'offline_or_error',
      errorMessage: err instanceof Error ? err.message : 'Erro de conexão.',
    };
  }
}

/**
 * Aplica exclusivamente o progresso salvo na nuvem para a conta logada,
 * substituindo integralmente os dados locais do aparelho (sem mesclar leituras locais).
 */
export async function applyRemoteCloudProgressOnly(
  localProfileId: string,
  remote: RemoteProgressInput,
  trails: TrailBundle[] = [],
  todayLocal: string = toLocalDateString(),
  maxDuoStreak = 0
): Promise<CloudSyncResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { status: 'not_configured' };
  }

  try {
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    const user = sessionData.session?.user;
    if (sessionErr || !user) {
      return { status: 'not_signed_in' };
    }

    const userId = user.id;
    const syncedAtUtc = new Date().toISOString();
    const fallbackDisplayName = extractUserDisplayName(user);

    const replacement = buildCloudReplacementSnapshot(
      localProfileId,
      remote,
      userId,
      syncedAtUtc,
      fallbackDisplayName
    );

    // Se a conta ainda não tinha linha em user_profiles (conta nova zerada), inicializa zerada na nuvem
    if (replacement.shouldUpsertRemoteProfile) {
      const socialSummary = computeProfileSocialSummary(
        replacement.completions,
        trails,
        todayLocal
      );
      const earnedBadgeIds = evaluateAchievements({
        profile: replacement.profile,
        completions: replacement.completions,
        trails,
        maxDuoStreak,
      })
        .filter((b) => b.unlocked)
        .map((b) => b.id);

      const { error: upsertErr } = await client.from('user_profiles').upsert(
        {
          ...replacement.profileToUpload,
          unique_lessons_count: socialSummary.unique_lessons_count,
          current_trail_title: socialSummary.current_trail_title,
          current_lesson_label: socialSummary.current_lesson_label,
          weekly_key: socialSummary.weekly_key,
          weekly_days_count: socialSummary.weekly_days_count,
          weekly_xp: socialSummary.weekly_xp,
          completed_dates: socialSummary.completed_dates,
          earned_badge_ids: earnedBadgeIds,
        },
        { onConflict: 'user_id' }
      );
      if (upsertErr) {
        return { status: 'offline_or_error', errorMessage: upsertErr.message };
      }
    }

    await client
      .rpc('reconcile_my_duo_streaks', { p_today_date: todayLocal })
      .then(() => {});

    await replaceLocalWithSyncedSnapshot(
      replacement.profile,
      replacement.completions,
      replacement.streakEvents
    );

    return {
      status: 'synced',
      profile: replacement.profile,
      completions: replacement.completions,
      streakEvents: replacement.streakEvents,
      syncedAtUtc,
    };
  } catch (err) {
    return {
      status: 'offline_or_error',
      errorMessage: err instanceof Error ? err.message : 'Erro de conexão.',
    };
  }
}

/**
 * Sincroniza bidirecionalmente o progresso local (SQLite) com o Supabase:
 * 1) Lê perfil, lições concluídas e eventos de ofensiva remotos (protegidos por RLS);
 * 2) Mescla sem perder progresso local nem remoto;
 * 3) Envia deltas para o Supabase e persiste o snapshot unificado no SQLite.
 */
export async function syncUserProgressWithCloud(
  local: LocalProgressInput,
  trails: TrailBundle[] = [],
  todayLocal: string = toLocalDateString(),
  maxDuoStreak = 0
): Promise<CloudSyncResult> {
  const client = getSupabaseClient();
  if (!client) {
    return { status: 'not_configured' };
  }

  try {
    const { data: sessionData, error: sessionErr } = await client.auth.getSession();
    const user = sessionData.session?.user;
    if (sessionErr || !user) {
      return { status: 'not_signed_in' };
    }

    const userId = user.id;
    const syncedAtUtc = new Date().toISOString();

    const [profileRes, completionsRes, eventsRes] = await Promise.all([
      client
        .from('user_profiles')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle<RemoteUserProfileRow>(),
      client
        .from('lesson_completions')
        .select('*')
        .eq('user_id', userId)
        .order('completed_at_utc', { ascending: false })
        .returns<RemoteLessonCompletionRow[]>(),
      client
        .from('streak_events')
        .select('*')
        .eq('user_id', userId)
        .order('created_at_utc', { ascending: false })
        .limit(200)
        .returns<RemoteStreakEventRow[]>(),
    ]);

    if (profileRes.error || completionsRes.error || eventsRes.error) {
      const errMsg =
        profileRes.error?.message ||
        completionsRes.error?.message ||
        eventsRes.error?.message;
      return { status: 'offline_or_error', errorMessage: errMsg };
    }

    const fallbackDisplayName = extractUserDisplayName(user);
    const merged = mergeCloudAndLocalProgress(
      local,
      {
        profile: profileRes.data ?? null,
        completions: completionsRes.data ?? [],
        streakEvents: eventsRes.data ?? [],
      },
      userId,
      syncedAtUtc,
      fallbackDisplayName
    );

    if (merged.completionsToUpload.length > 0) {
      const { error } = await client
        .from('lesson_completions')
        .upsert(merged.completionsToUpload, { onConflict: 'id', ignoreDuplicates: true });
      if (error) {
        return { status: 'offline_or_error', errorMessage: error.message };
      }
    }

    if (merged.eventsToUpload.length > 0) {
      const { error } = await client
        .from('streak_events')
        .upsert(merged.eventsToUpload, { onConflict: 'id', ignoreDuplicates: true });
      if (error) {
        return { status: 'offline_or_error', errorMessage: error.message };
      }
    }

    const socialSummary = computeProfileSocialSummary(
      merged.mergedCompletions,
      trails,
      todayLocal
    );
    const earnedBadgeIds = evaluateAchievements({
      profile: merged.mergedProfile,
      completions: merged.mergedCompletions,
      trails,
      maxDuoStreak,
    })
      .filter((b) => b.unlocked)
      .map((b) => b.id);

    const enrichedProfileUpload: RemoteUserProfileRow = {
      ...merged.profileToUpload,
      unique_lessons_count: socialSummary.unique_lessons_count,
      current_trail_title: socialSummary.current_trail_title,
      current_lesson_label: socialSummary.current_lesson_label,
      weekly_key: socialSummary.weekly_key,
      weekly_days_count: socialSummary.weekly_days_count,
      weekly_xp: socialSummary.weekly_xp,
      completed_dates: socialSummary.completed_dates,
      earned_badge_ids: earnedBadgeIds,
    };

    const { error: upsertProfileErr } = await client
      .from('user_profiles')
      .upsert(enrichedProfileUpload, { onConflict: 'user_id' });
    if (upsertProfileErr) {
      return { status: 'offline_or_error', errorMessage: upsertProfileErr.message };
    }

    // Publicação idempotente de marcos recentes e reconciliação de ofensivas em dupla (best-effort)
    const milestones = computeEarnedMilestones(
      merged.mergedProfile,
      merged.mergedCompletions,
      trails
    );
    if (milestones.length > 0) {
      await client
        .from('friend_milestones')
        .upsert(
          milestones.map((m) => ({
            user_id: userId,
            milestone_key: m.milestone_key,
            milestone_type: m.milestone_type,
            payload: m.payload,
          })),
          { onConflict: 'user_id,milestone_key', ignoreDuplicates: true }
        )
        .then(() => {});
    }

    await client
      .rpc('reconcile_my_duo_streaks', { p_today_date: todayLocal })
      .then(() => {});

    await applySyncedSnapshot(
      merged.mergedProfile,
      merged.mergedCompletions,
      merged.mergedStreakEvents
    );

    return {
      status: 'synced',
      profile: merged.mergedProfile,
      completions: merged.mergedCompletions,
      streakEvents: merged.mergedStreakEvents,
      syncedAtUtc,
    };
  } catch (err) {
    return {
      status: 'offline_or_error',
      errorMessage: err instanceof Error ? err.message : 'Erro de conexão.',
    };
  }
}
