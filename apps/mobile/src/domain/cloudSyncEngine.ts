import { INITIAL_STREAK_FREEZES } from './streakEngine';
import type { AvatarType, LessonCompletion, StreakEvent, UserProfile } from './types';

export interface ProgressComparisonSummary {
  totalXp: number;
  currentStreak: number;
  longestStreak: number;
  uniqueLessonsCount: number;
  lastCompletedDate: string | null;
  hasProgress: boolean;
}

export interface RemoteUserProfileRow {
  user_id: string;
  display_name?: string | null;
  avatar_type?: AvatarType;
  avatar_value?: string | null;
  current_streak: number;
  longest_streak: number;
  streak_freezes: number;
  days_toward_next_freeze: number;
  total_xp: number;
  last_completed_local_date: string | null;
  streak_anchor_local_date: string | null;
  last_completed_at_utc: string | null;
  updated_at: string;
  unique_lessons_count?: number;
  current_trail_title?: string | null;
  current_lesson_label?: string | null;
  weekly_key?: string | null;
  weekly_days_count?: number;
  weekly_xp?: number;
  completed_dates?: string[];
  earned_badge_ids?: string[];
}

export interface RemoteLessonCompletionRow {
  id: string;
  user_id: string;
  trail_id: string;
  trail_category: 'main_path' | 'seasonal';
  lesson_id: string;
  completed_local_date: string;
  completed_at_utc: string;
  first_try_correct_count: number;
  xp_earned: number;
  is_first_completion: boolean;
}

export interface RemoteStreakEventRow {
  id: string;
  user_id: string;
  event_date: string;
  event_type: 'completed' | 'freeze_used' | 'streak_reset';
  source_trail_category: 'main_path' | 'seasonal' | null;
  created_at_utc: string;
}

export interface LocalProgressInput {
  profile: UserProfile;
  completions: LessonCompletion[];
  streakEvents: StreakEvent[];
}

export interface RemoteProgressInput {
  profile: RemoteUserProfileRow | null;
  completions: RemoteLessonCompletionRow[];
  streakEvents: RemoteStreakEventRow[];
}

export interface CloudMergeResult {
  mergedProfile: UserProfile;
  mergedCompletions: LessonCompletion[];
  mergedStreakEvents: StreakEvent[];
  completionsToUpload: RemoteLessonCompletionRow[];
  eventsToUpload: RemoteStreakEventRow[];
  profileToUpload: RemoteUserProfileRow;
}

function compareNullableDate(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (!a) return -1;
  if (!b) return 1;
  return a.localeCompare(b);
}

/**
 * Mescla progresso local (SQLite offline) com progresso remoto (Supabase) sem perder leituras.
 *
 * Regras:
 * - `lesson_completions` e `streak_events`: união por UUID (idempotente).
 * - Se a conta na nuvem é nova (`remote.profile === null`): preserva o progresso local.
 * - Se o aparelho atual está zerado (novo celular) e a nuvem tem dados: restaura a nuvem.
 * - Se ambos possuem progresso: preserva maior recorde (`longest_streak`), maior XP acumulado
 *   (considerando também a soma das conclusões unidas) e adota o estado de ofensiva mais recente.
 */
function normalizeDisplayName(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/\s+/g, ' ').slice(0, 60);
  return trimmed || null;
}

export function hasLocalProgress(local: LocalProgressInput): boolean {
  const lp = local.profile;
  return (
    local.completions.length > 0 ||
    lp.total_xp > 0 ||
    lp.current_streak > 0 ||
    lp.longest_streak > 0 ||
    lp.last_completed_local_date !== null
  );
}

export function hasRemoteProgress(remote: RemoteProgressInput): boolean {
  const rp = remote.profile;
  return (
    remote.completions.length > 0 ||
    (rp?.total_xp ?? 0) > 0 ||
    (rp?.current_streak ?? 0) > 0 ||
    (rp?.longest_streak ?? 0) > 0 ||
    (rp?.last_completed_local_date ?? null) !== null
  );
}

export function summarizeProgressForComparison(
  profile: {
    total_xp: number;
    current_streak: number;
    longest_streak: number;
    last_completed_local_date: string | null;
  } | null,
  completions: Array<{ trail_id: string; lesson_id: string }>
): ProgressComparisonSummary {
  const uniqueKeys = new Set<string>();
  for (const c of completions) {
    uniqueKeys.add(`${c.trail_id}:${c.lesson_id}`);
  }
  const totalXp = profile?.total_xp ?? 0;
  const currentStreak = profile?.current_streak ?? 0;
  const longestStreak = profile?.longest_streak ?? 0;
  const lastCompletedDate = profile?.last_completed_local_date ?? null;
  const uniqueLessonsCount = uniqueKeys.size;
  const hasProgress =
    uniqueLessonsCount > 0 ||
    totalXp > 0 ||
    currentStreak > 0 ||
    longestStreak > 0 ||
    lastCompletedDate !== null;

  return {
    totalXp,
    currentStreak,
    longestStreak,
    uniqueLessonsCount,
    lastCompletedDate,
    hasProgress,
  };
}

/**
 * Verifica se o progresso salvo na conta da nuvem difere do progresso local atual.
 * Retorna `false` quando o progresso local é 0 (aplica a nuvem direto) ou quando a
 * conta na nuvem ainda está zerada (sobe o progresso local direto sem perguntar).
 */
export function isCloudProgressDifferent(
  local: LocalProgressInput,
  remote: RemoteProgressInput
): boolean {
  if (!hasLocalProgress(local) || !hasRemoteProgress(remote)) {
    return false;
  }

  const lp = local.profile;
  const rp = remote.profile;

  if (!rp) {
    // Caso raro: nuvem possui completions sem linha de perfil ainda
    return true;
  }

  if (
    lp.total_xp !== rp.total_xp ||
    lp.current_streak !== rp.current_streak ||
    lp.longest_streak !== rp.longest_streak ||
    (lp.last_completed_local_date ?? null) !== (rp.last_completed_local_date ?? null)
  ) {
    return true;
  }

  const localLessonKeys = new Set(
    local.completions.map((c) => `${c.trail_id}:${c.lesson_id}`)
  );
  const remoteLessonKeys = new Set(
    remote.completions.map((c) => `${c.trail_id}:${c.lesson_id}`)
  );

  if (localLessonKeys.size !== remoteLessonKeys.size) {
    return true;
  }
  for (const key of localLessonKeys) {
    if (!remoteLessonKeys.has(key)) {
      return true;
    }
  }

  return false;
}

/**
 * Constrói o snapshot puro da conta na nuvem (descartando integralmente o progresso local
 * anterior do aparelho) quando o usuário opta por aplicar o progresso salvo na nuvem.
 */
export function buildCloudReplacementSnapshot(
  localProfileId: string,
  remote: RemoteProgressInput,
  remoteUserId: string,
  syncedAtUtc: string,
  fallbackDisplayName?: string | null
): {
  profile: UserProfile;
  completions: LessonCompletion[];
  streakEvents: StreakEvent[];
  profileToUpload: RemoteUserProfileRow;
  shouldUpsertRemoteProfile: boolean;
} {
  const completions: LessonCompletion[] = remote.completions
    .map((r) => ({
      id: r.id,
      trail_id: r.trail_id,
      trail_category: r.trail_category,
      lesson_id: r.lesson_id,
      completed_local_date: r.completed_local_date,
      completed_at_utc: r.completed_at_utc,
      first_try_correct_count: r.first_try_correct_count,
      xp_earned: r.xp_earned,
      is_first_completion: r.is_first_completion,
      synced_at: syncedAtUtc,
    }))
    .sort((a, b) => b.completed_at_utc.localeCompare(a.completed_at_utc));

  const streakEvents: StreakEvent[] = remote.streakEvents
    .map((r) => ({
      id: r.id,
      event_date: r.event_date,
      event_type: r.event_type,
      source_trail_category: r.source_trail_category,
      created_at_utc: r.created_at_utc,
      synced_at: syncedAtUtc,
    }))
    .sort((a, b) => b.created_at_utc.localeCompare(a.created_at_utc));

  const rp = remote.profile;
  const resolvedName =
    normalizeDisplayName(rp?.display_name) || normalizeDisplayName(fallbackDisplayName);

  const profile: UserProfile = rp
    ? {
        id: localProfileId,
        remote_user_id: remoteUserId,
        display_name: resolvedName,
        avatar_type: rp.avatar_type ?? 'initials',
        avatar_value: rp.avatar_value ?? null,
        current_streak: rp.current_streak,
        longest_streak: Math.max(rp.longest_streak, rp.current_streak),
        streak_freezes: rp.streak_freezes,
        days_toward_next_freeze: rp.days_toward_next_freeze,
        total_xp: rp.total_xp,
        last_completed_local_date: rp.last_completed_local_date,
        streak_anchor_local_date: rp.streak_anchor_local_date,
        last_completed_at_utc: rp.last_completed_at_utc,
        updated_at: rp.updated_at || syncedAtUtc,
        synced_at: syncedAtUtc,
      }
    : {
        id: localProfileId,
        remote_user_id: remoteUserId,
        display_name: resolvedName,
        avatar_type: 'initials',
        avatar_value: null,
        current_streak: 0,
        longest_streak: 0,
        streak_freezes: INITIAL_STREAK_FREEZES,
        days_toward_next_freeze: 0,
        total_xp: 0,
        last_completed_local_date: null,
        streak_anchor_local_date: null,
        last_completed_at_utc: null,
        updated_at: syncedAtUtc,
        synced_at: syncedAtUtc,
      };

  const profileToUpload: RemoteUserProfileRow = {
    user_id: remoteUserId,
    display_name: profile.display_name,
    avatar_type: profile.avatar_type,
    avatar_value: profile.avatar_value,
    current_streak: profile.current_streak,
    longest_streak: profile.longest_streak,
    streak_freezes: profile.streak_freezes,
    days_toward_next_freeze: profile.days_toward_next_freeze,
    total_xp: profile.total_xp,
    last_completed_local_date: profile.last_completed_local_date,
    streak_anchor_local_date: profile.streak_anchor_local_date,
    last_completed_at_utc: profile.last_completed_at_utc,
    updated_at: profile.updated_at,
  };

  return {
    profile,
    completions,
    streakEvents,
    profileToUpload,
    shouldUpsertRemoteProfile: !rp,
  };
}

export function mergeCloudAndLocalProgress(
  local: LocalProgressInput,
  remote: RemoteProgressInput,
  remoteUserId: string,
  syncedAtUtc: string,
  fallbackDisplayName?: string | null
): CloudMergeResult {
  const remoteCompletionIds = new Set(remote.completions.map((c) => c.id));
  const remoteEventIds = new Set(remote.streakEvents.map((e) => e.id));

  // 1. União idempotente de lesson_completions por UUID
  const completionsById = new Map<string, LessonCompletion>();
  for (const r of remote.completions) {
    completionsById.set(r.id, {
      id: r.id,
      trail_id: r.trail_id,
      trail_category: r.trail_category,
      lesson_id: r.lesson_id,
      completed_local_date: r.completed_local_date,
      completed_at_utc: r.completed_at_utc,
      first_try_correct_count: r.first_try_correct_count,
      xp_earned: r.xp_earned,
      is_first_completion: r.is_first_completion,
      synced_at: syncedAtUtc,
    });
  }
  for (const l of local.completions) {
    if (!completionsById.has(l.id)) {
      completionsById.set(l.id, {
        ...l,
        synced_at: syncedAtUtc,
      });
    }
  }

  const mergedCompletions = Array.from(completionsById.values()).sort((a, b) =>
    b.completed_at_utc.localeCompare(a.completed_at_utc)
  );

  // 2. União idempotente de streak_events por UUID
  const eventsById = new Map<string, StreakEvent>();
  for (const r of remote.streakEvents) {
    eventsById.set(r.id, {
      id: r.id,
      event_date: r.event_date,
      event_type: r.event_type,
      source_trail_category: r.source_trail_category,
      created_at_utc: r.created_at_utc,
      synced_at: syncedAtUtc,
    });
  }
  for (const l of local.streakEvents) {
    if (!eventsById.has(l.id)) {
      eventsById.set(l.id, {
        ...l,
        synced_at: syncedAtUtc,
      });
    }
  }

  const mergedStreakEvents = Array.from(eventsById.values()).sort((a, b) =>
    b.created_at_utc.localeCompare(a.created_at_utc)
  );

  // 3. Mesclagem de perfil
  const lp = local.profile;
  const rp = remote.profile;
  const localName = normalizeDisplayName(lp.display_name);
  const remoteName = normalizeDisplayName(rp?.display_name);
  const fallbackName = normalizeDisplayName(fallbackDisplayName);
  let mergedDisplayName: string | null;
  if (localName && remoteName) {
    mergedDisplayName = lp.updated_at >= (rp?.updated_at ?? '') ? localName : remoteName;
  } else {
    mergedDisplayName = localName || remoteName || fallbackName;
  }

  const localAvatarType: AvatarType = lp.avatar_type ?? 'initials';
  const localAvatarValue: string | null = lp.avatar_value ?? null;
  const remoteAvatarType: AvatarType = rp?.avatar_type ?? 'initials';
  const remoteAvatarValue: string | null = rp?.avatar_value ?? null;
  const remoteHasCustomAvatar = remoteAvatarType !== 'initials';

  const sumMergedXp = mergedCompletions.reduce((sum, c) => sum + c.xp_earned, 0);
  const localIsFresh =
    local.completions.length === 0 &&
    lp.total_xp === 0 &&
    lp.current_streak === 0 &&
    lp.last_completed_local_date === null;
  const isAlreadyLinkedSameAccount = lp.remote_user_id === remoteUserId;

  let mergedAvatarType: AvatarType;
  let mergedAvatarValue: string | null;
  if (!rp) {
    mergedAvatarType = localAvatarType;
    mergedAvatarValue = localAvatarValue;
  } else if (!isAlreadyLinkedSameAccount) {
    // Primeiro login neste aparelho: restaura avatar remoto se customizado,
    // senão preserva um avatar escolhido localmente antes de logar.
    if (remoteHasCustomAvatar) {
      mergedAvatarType = remoteAvatarType;
      mergedAvatarValue = remoteAvatarValue;
    } else {
      mergedAvatarType = localAvatarType;
      mergedAvatarValue = localAvatarValue;
    }
  } else if (lp.updated_at >= (rp.updated_at || '')) {
    // Aparelho já vinculado à mesma conta: edição local mais recente sempre vence,
    // mesmo quando o usuário ainda tem 0 XP / 0 leituras concluídas.
    mergedAvatarType = localAvatarType;
    mergedAvatarValue = localAvatarValue;
  } else {
    mergedAvatarType = remoteAvatarType;
    mergedAvatarValue = remoteAvatarValue;
  }

  let mergedProfile: UserProfile;

  if (!rp) {
    // Primeira sincronização desta conta na nuvem: mantém o progresso local
    mergedProfile = {
      ...lp,
      remote_user_id: remoteUserId,
      display_name: mergedDisplayName,
      avatar_type: mergedAvatarType,
      avatar_value: mergedAvatarValue,
      total_xp: Math.max(lp.total_xp, sumMergedXp),
      longest_streak: Math.max(lp.longest_streak, lp.current_streak),
      updated_at: syncedAtUtc,
      synced_at: syncedAtUtc,
    };
  } else if (localIsFresh) {
    // Login em um aparelho novo/zerado: restaura integralmente o perfil remoto
    mergedProfile = {
      id: lp.id,
      remote_user_id: remoteUserId,
      display_name: mergedDisplayName,
      avatar_type: mergedAvatarType,
      avatar_value: mergedAvatarValue,
      current_streak: rp.current_streak,
      longest_streak: Math.max(rp.longest_streak, rp.current_streak),
      streak_freezes: rp.streak_freezes,
      days_toward_next_freeze: rp.days_toward_next_freeze,
      total_xp: Math.max(rp.total_xp, sumMergedXp),
      last_completed_local_date: rp.last_completed_local_date,
      streak_anchor_local_date: rp.streak_anchor_local_date,
      last_completed_at_utc: rp.last_completed_at_utc,
      updated_at:
        isAlreadyLinkedSameAccount && lp.updated_at >= (rp.updated_at || '')
          ? syncedAtUtc
          : rp.updated_at || syncedAtUtc,
      synced_at: syncedAtUtc,
    };
  } else {
    // Ambos possuem atividade: escolhe o estado de ofensiva mais recente e preserva máximos
    const dateCmp = compareNullableDate(
      lp.last_completed_local_date,
      rp.last_completed_local_date
    );
    let preferLocal: boolean;
    if (dateCmp !== 0) {
      preferLocal = dateCmp > 0;
    } else if (lp.current_streak !== rp.current_streak) {
      preferLocal = lp.current_streak > rp.current_streak;
    } else {
      preferLocal = lp.updated_at >= rp.updated_at;
    }

    const activeSide = preferLocal ? lp : rp;
    const mergedStreak = activeSide.current_streak;
    const mergedLongest = Math.max(lp.longest_streak, rp.longest_streak, mergedStreak);

    mergedProfile = {
      id: lp.id,
      remote_user_id: remoteUserId,
      display_name: mergedDisplayName,
      avatar_type: mergedAvatarType,
      avatar_value: mergedAvatarValue,
      current_streak: mergedStreak,
      longest_streak: mergedLongest,
      streak_freezes: activeSide.streak_freezes,
      days_toward_next_freeze: activeSide.days_toward_next_freeze,
      total_xp: Math.max(lp.total_xp, rp.total_xp, sumMergedXp),
      last_completed_local_date: activeSide.last_completed_local_date,
      streak_anchor_local_date: activeSide.streak_anchor_local_date,
      last_completed_at_utc: activeSide.last_completed_at_utc,
      updated_at: syncedAtUtc,
      synced_at: syncedAtUtc,
    };
  }

  // 4. Delta a enviar para a nuvem (apenas registros ausentes no servidor)
  const completionsToUpload: RemoteLessonCompletionRow[] = local.completions
    .filter((c) => !remoteCompletionIds.has(c.id))
    .map((c) => ({
      id: c.id,
      user_id: remoteUserId,
      trail_id: c.trail_id,
      trail_category: c.trail_category,
      lesson_id: c.lesson_id,
      completed_local_date: c.completed_local_date,
      completed_at_utc: c.completed_at_utc,
      first_try_correct_count: c.first_try_correct_count,
      xp_earned: c.xp_earned,
      is_first_completion: c.is_first_completion,
    }));

  const eventsToUpload: RemoteStreakEventRow[] = local.streakEvents
    .filter((e) => !remoteEventIds.has(e.id))
    .map((e) => ({
      id: e.id,
      user_id: remoteUserId,
      event_date: e.event_date,
      event_type: e.event_type,
      source_trail_category: e.source_trail_category,
      created_at_utc: e.created_at_utc,
    }));

  const profileToUpload: RemoteUserProfileRow = {
    user_id: remoteUserId,
    display_name: mergedProfile.display_name,
    avatar_type: mergedProfile.avatar_type,
    avatar_value: mergedProfile.avatar_value,
    current_streak: mergedProfile.current_streak,
    longest_streak: mergedProfile.longest_streak,
    streak_freezes: mergedProfile.streak_freezes,
    days_toward_next_freeze: mergedProfile.days_toward_next_freeze,
    total_xp: mergedProfile.total_xp,
    last_completed_local_date: mergedProfile.last_completed_local_date,
    streak_anchor_local_date: mergedProfile.streak_anchor_local_date,
    last_completed_at_utc: mergedProfile.last_completed_at_utc,
    updated_at: mergedProfile.updated_at,
  };

  return {
    mergedProfile,
    mergedCompletions,
    mergedStreakEvents,
    completionsToUpload,
    eventsToUpload,
    profileToUpload,
  };
}
