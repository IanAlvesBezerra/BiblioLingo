import { Platform } from 'react-native';
import { getSqliteDb } from './database';
import { generateUuid } from './uuid';
import { INITIAL_STREAK_FREEZES, type PendingStreakEvent } from '@/src/domain/streakEngine';
import { isValidTrailBundle } from '@/src/domain/contentSyncEngine';
import { parseToastHistory, type ToastHistoryMap } from '@/src/domain/toastPolicyEngine';
import type {
  AppSettings,
  AvatarType,
  LessonCompletion,
  StreakEvent,
  TrailBundle,
  UserProfile,
} from '@/src/domain/types';

export interface AppSnapshot {
  profile: UserProfile;
  completions: LessonCompletion[];
  streakEvents: StreakEvent[];
  settings: AppSettings;
  toastHistory: ToastHistoryMap;
}

const TOAST_HISTORY_SETTING_KEY = 'toast_history_json';

export const DEFAULT_SETTINGS: AppSettings = {
  onboarding_completed: false,
  font_scale: 1.0,
  theme_mode: 'system',
  translation_id: 'blivre',
  sound_effects_enabled: true,
  reminder_enabled: false,
  reminder_time: '20:30',
  risk_alert_enabled: true,
  social_push_enabled: true,
  notification_prompt_dismissed: false,
  google_avatar_prompt_dismissed: false,
};

function createInitialProfile(nowIso: string): UserProfile {
  return {
    id: generateUuid(),
    remote_user_id: null,
    display_name: null,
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
    updated_at: nowIso,
    synced_at: null,
  };
}

// ---------- Fallback leve em localStorage apenas para preview Web ----------
const WEB_STORAGE_KEY = 'bibliolingo_web_snapshot_v1';
const WEB_BOOKMARKS_KEY = 'bibliolingo_web_bookmarks_v1';
const WEB_CACHED_TRAILS_KEY = 'bibliolingo_web_cached_trails_v1';

function readWebSnapshot(): AppSnapshot {
  const nowIso = new Date().toISOString();
  if (typeof window !== 'undefined' && window.localStorage) {
    const raw = window.localStorage.getItem(WEB_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppSnapshot;
      return {
        profile: {
          ...parsed.profile,
          display_name: parsed.profile.display_name ?? null,
          avatar_type: parsed.profile.avatar_type ?? 'initials',
          avatar_value: parsed.profile.avatar_value ?? null,
        },
        completions: parsed.completions ?? [],
        streakEvents: parsed.streakEvents ?? [],
        settings: { ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}) },
        toastHistory: parsed.toastHistory ?? {},
      };
    }
  }
  const fresh: AppSnapshot = {
    profile: createInitialProfile(nowIso),
    completions: [],
    streakEvents: [],
    settings: { ...DEFAULT_SETTINGS },
    toastHistory: {},
  };
  writeWebSnapshot(fresh);
  return fresh;
}

function writeWebSnapshot(snapshot: AppSnapshot): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    window.localStorage.setItem(WEB_STORAGE_KEY, JSON.stringify(snapshot));
  }
}

// ---------- Implementação SQLite Nativa (iOS / Android) ----------
function parseSettingsRows(rows: Array<{ key: string; value: string }>): AppSettings {
  const settings: AppSettings = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    switch (row.key) {
      case 'onboarding_completed':
        settings.onboarding_completed = row.value === 'true';
        break;
      case 'font_scale': {
        const parsed = Number.parseFloat(row.value);
        if (!Number.isNaN(parsed)) settings.font_scale = parsed;
        break;
      }
      case 'theme_mode':
        if (row.value === 'light' || row.value === 'dark' || row.value === 'system') {
          settings.theme_mode = row.value;
        }
        break;
      case 'translation_id':
        settings.translation_id = row.value;
        break;
      case 'sound_effects_enabled':
        settings.sound_effects_enabled = row.value !== 'false';
        break;
      case 'reminder_enabled':
        settings.reminder_enabled = row.value === 'true';
        break;
      case 'reminder_time':
        settings.reminder_time = row.value || '20:30';
        break;
      case 'risk_alert_enabled':
        settings.risk_alert_enabled = row.value !== 'false';
        break;
      case 'social_push_enabled':
        settings.social_push_enabled = row.value !== 'false';
        break;
      case 'notification_prompt_dismissed':
        settings.notification_prompt_dismissed = row.value === 'true';
        break;
      case 'google_avatar_prompt_dismissed':
        settings.google_avatar_prompt_dismissed = row.value === 'true';
        break;
    }
  }
  return settings;
}

export async function loadAppSnapshot(): Promise<AppSnapshot> {
  if (Platform.OS === 'web') {
    return readWebSnapshot();
  }

  const db = await getSqliteDb();
  let profile = await db.getFirstAsync<UserProfile>('SELECT * FROM user_profile LIMIT 1');

  if (!profile) {
    const nowIso = new Date().toISOString();
    profile = createInitialProfile(nowIso);
    await db.runAsync(
      `INSERT INTO user_profile (
        id, remote_user_id, display_name, avatar_type, avatar_value, current_streak,
        longest_streak, streak_freezes, days_toward_next_freeze, total_xp,
        last_completed_local_date, streak_anchor_local_date, last_completed_at_utc,
        updated_at, synced_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        profile.id,
        profile.remote_user_id,
        profile.display_name,
        profile.avatar_type,
        profile.avatar_value,
        profile.current_streak,
        profile.longest_streak,
        profile.streak_freezes,
        profile.days_toward_next_freeze,
        profile.total_xp,
        profile.last_completed_local_date,
        profile.streak_anchor_local_date,
        profile.last_completed_at_utc,
        profile.updated_at,
        profile.synced_at,
      ]
    );
  } else {
    profile = {
      ...profile,
      display_name: profile.display_name ?? null,
      avatar_type: profile.avatar_type ?? 'initials',
      avatar_value: profile.avatar_value ?? null,
    };
  }

  const rawCompletions = await db.getAllAsync<{
    id: string;
    trail_id: string;
    trail_category: 'main_path' | 'seasonal';
    lesson_id: string;
    completed_local_date: string;
    completed_at_utc: string;
    first_try_correct_count: number;
    xp_earned: number;
    is_first_completion: number;
    synced_at: string | null;
  }>('SELECT * FROM lesson_completions ORDER BY completed_at_utc DESC');

  const completions: LessonCompletion[] = rawCompletions.map((r) => ({
    ...r,
    is_first_completion: r.is_first_completion === 1,
  }));

  const streakEvents = await db.getAllAsync<StreakEvent>(
    'SELECT * FROM streak_events ORDER BY created_at_utc DESC LIMIT 120'
  );

  const settingsRows = await db.getAllAsync<{ key: string; value: string }>(
    'SELECT key, value FROM user_settings'
  );
  const toastHistoryRow = settingsRows.find((r) => r.key === TOAST_HISTORY_SETTING_KEY);

  return {
    profile,
    completions,
    streakEvents,
    settings: parseSettingsRows(settingsRows),
    toastHistory: parseToastHistory(toastHistoryRow?.value),
  };
}

export async function persistProfileAndEvents(
  profile: UserProfile,
  pendingEvents: PendingStreakEvent[],
  nowUtcIso: string,
  newCompletion?: LessonCompletion
): Promise<StreakEvent[]> {
  const createdEvents: StreakEvent[] = pendingEvents.map((e) => ({
    id: generateUuid(),
    event_date: e.event_date,
    event_type: e.event_type,
    source_trail_category: e.source_trail_category,
    created_at_utc: nowUtcIso,
    synced_at: null,
  }));

  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.profile = profile;
    if (newCompletion) {
      snap.completions = [newCompletion, ...snap.completions];
    }
    if (createdEvents.length > 0) {
      snap.streakEvents = [...createdEvents, ...snap.streakEvents];
    }
    writeWebSnapshot(snap);
    return createdEvents;
  }

  const db = await getSqliteDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE user_profile SET
        display_name = ?,
        avatar_type = ?,
        avatar_value = ?,
        current_streak = ?,
        longest_streak = ?,
        streak_freezes = ?,
        days_toward_next_freeze = ?,
        total_xp = ?,
        last_completed_local_date = ?,
        streak_anchor_local_date = ?,
        last_completed_at_utc = ?,
        updated_at = ?,
        synced_at = NULL
      WHERE id = ?`,
      [
        profile.display_name,
        profile.avatar_type,
        profile.avatar_value,
        profile.current_streak,
        profile.longest_streak,
        profile.streak_freezes,
        profile.days_toward_next_freeze,
        profile.total_xp,
        profile.last_completed_local_date,
        profile.streak_anchor_local_date,
        profile.last_completed_at_utc,
        profile.updated_at,
        profile.id,
      ]
    );

    if (newCompletion) {
      await db.runAsync(
        `INSERT INTO lesson_completions (
          id, trail_id, trail_category, lesson_id, completed_local_date,
          completed_at_utc, first_try_correct_count, xp_earned,
          is_first_completion, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          newCompletion.id,
          newCompletion.trail_id,
          newCompletion.trail_category,
          newCompletion.lesson_id,
          newCompletion.completed_local_date,
          newCompletion.completed_at_utc,
          newCompletion.first_try_correct_count,
          newCompletion.xp_earned,
          newCompletion.is_first_completion ? 1 : 0,
        ]
      );
    }

    for (const ev of createdEvents) {
      await db.runAsync(
        `INSERT INTO streak_events (
          id, event_date, event_type, source_trail_category, created_at_utc, synced_at
        ) VALUES (?, ?, ?, ?, ?, NULL)`,
        [
          ev.id,
          ev.event_date,
          ev.event_type,
          ev.source_trail_category,
          ev.created_at_utc,
        ]
      );
    }
  });

  return createdEvents;
}

export async function saveSetting<K extends keyof AppSettings>(
  key: K,
  value: AppSettings[K]
): Promise<void> {
  const nowIso = new Date().toISOString();
  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.settings[key] = value;
    writeWebSnapshot(snap);
    return;
  }

  const db = await getSqliteDb();
  const serialized = value === null ? '' : String(value);
  await db.runAsync(
    `INSERT INTO user_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [key, serialized, nowIso]
  );
}

export async function saveToastHistory(history: ToastHistoryMap): Promise<void> {
  const nowIso = new Date().toISOString();
  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.toastHistory = history;
    writeWebSnapshot(snap);
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync(
    `INSERT INTO user_settings (key, value, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    [TOAST_HISTORY_SETTING_KEY, JSON.stringify(history), nowIso]
  );
}

export async function saveReadingBookmark(lessonId: string, scrollY: number): Promise<void> {
  const nowIso = new Date().toISOString();
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WEB_BOOKMARKS_KEY);
      const map: Record<string, number> = raw ? JSON.parse(raw) : {};
      map[lessonId] = scrollY;
      window.localStorage.setItem(WEB_BOOKMARKS_KEY, JSON.stringify(map));
    }
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync(
    `INSERT INTO reading_bookmarks (lesson_id, scroll_y, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(lesson_id) DO UPDATE SET scroll_y = excluded.scroll_y, updated_at = excluded.updated_at`,
    [lessonId, scrollY, nowIso]
  );
}

export async function getReadingBookmark(lessonId: string): Promise<number> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WEB_BOOKMARKS_KEY);
      const map: Record<string, number> = raw ? JSON.parse(raw) : {};
      return map[lessonId] ?? 0;
    }
    return 0;
  }

  const db = await getSqliteDb();
  const row = await db.getFirstAsync<{ scroll_y: number }>(
    'SELECT scroll_y FROM reading_bookmarks WHERE lesson_id = ?',
    [lessonId]
  );
  return row?.scroll_y ?? 0;
}

export async function loadCachedTrails(): Promise<TrailBundle[]> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WEB_CACHED_TRAILS_KEY);
      if (!raw) return [];
      try {
        const map = JSON.parse(raw) as Record<string, unknown>;
        return Object.values(map).filter(isValidTrailBundle);
      } catch {
        return [];
      }
    }
    return [];
  }

  const db = await getSqliteDb();
  const rows = await db.getAllAsync<{ payload_json: string }>(
    'SELECT payload_json FROM cached_trails'
  );
  const valid: TrailBundle[] = [];
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.payload_json);
      if (isValidTrailBundle(parsed)) {
        valid.push(parsed);
      }
    } catch {
      // Ignora entrada corrompida sem derrubar o app
    }
  }
  return valid;
}

export async function upsertCachedTrail(
  trail: TrailBundle,
  fetchedAtUtc: string
): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      const raw = window.localStorage.getItem(WEB_CACHED_TRAILS_KEY);
      const map: Record<string, TrailBundle> = raw ? JSON.parse(raw) : {};
      map[trail.id] = trail;
      window.localStorage.setItem(WEB_CACHED_TRAILS_KEY, JSON.stringify(map));
    }
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync(
    `INSERT INTO cached_trails (id, version, payload_json, fetched_at_utc)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       version = excluded.version,
       payload_json = excluded.payload_json,
       fetched_at_utc = excluded.fetched_at_utc`,
    [trail.id, trail.version, JSON.stringify(trail), fetchedAtUtc]
  );
}

// ---------- Armazenamento de Sessão Auth (SQLite no mobile, localStorage na web) ----------
export async function authStorageGetItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return null;
  }

  const db = await getSqliteDb();
  const row = await db.getFirstAsync<{ value: string }>(
    'SELECT value FROM auth_storage WHERE key = ?',
    [key]
  );
  return row?.value ?? null;
}

export async function authStorageSetItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, value);
    }
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync(
    `INSERT INTO auth_storage (key, value)
     VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`,
    [key, value]
  );
}

export async function authStorageRemoveItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(key);
    }
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync('DELETE FROM auth_storage WHERE key = ?', [key]);
}

/**
 * Grava atomicamente no SQLite o resultado mesclado da sincronização com o Supabase.
 */
export async function applySyncedSnapshot(
  profile: UserProfile,
  completions: LessonCompletion[],
  streakEvents: StreakEvent[]
): Promise<void> {
  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.profile = profile;
    snap.completions = completions;
    snap.streakEvents = streakEvents;
    writeWebSnapshot(snap);
    return;
  }

  const db = await getSqliteDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync(
      `UPDATE user_profile SET
        remote_user_id = ?,
        display_name = ?,
        avatar_type = ?,
        avatar_value = ?,
        current_streak = ?,
        longest_streak = ?,
        streak_freezes = ?,
        days_toward_next_freeze = ?,
        total_xp = ?,
        last_completed_local_date = ?,
        streak_anchor_local_date = ?,
        last_completed_at_utc = ?,
        updated_at = ?,
        synced_at = ?
      WHERE id = ?`,
      [
        profile.remote_user_id,
        profile.display_name,
        profile.avatar_type,
        profile.avatar_value,
        profile.current_streak,
        profile.longest_streak,
        profile.streak_freezes,
        profile.days_toward_next_freeze,
        profile.total_xp,
        profile.last_completed_local_date,
        profile.streak_anchor_local_date,
        profile.last_completed_at_utc,
        profile.updated_at,
        profile.synced_at,
        profile.id,
      ]
    );

    for (const c of completions) {
      await db.runAsync(
        `INSERT INTO lesson_completions (
          id, trail_id, trail_category, lesson_id, completed_local_date,
          completed_at_utc, first_try_correct_count, xp_earned,
          is_first_completion, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET synced_at = excluded.synced_at`,
        [
          c.id,
          c.trail_id,
          c.trail_category,
          c.lesson_id,
          c.completed_local_date,
          c.completed_at_utc,
          c.first_try_correct_count,
          c.xp_earned,
          c.is_first_completion ? 1 : 0,
          c.synced_at,
        ]
      );
    }

    for (const ev of streakEvents) {
      await db.runAsync(
        `INSERT INTO streak_events (
          id, event_date, event_type, source_trail_category, created_at_utc, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET synced_at = excluded.synced_at`,
        [
          ev.id,
          ev.event_date,
          ev.event_type,
          ev.source_trail_category,
          ev.created_at_utc,
          ev.synced_at,
        ]
      );
    }
  });
}

/**
 * Substitui atomicamente todo o progresso local no SQLite pelo snapshot vindo da nuvem
 * (remove conclusões, eventos de ofensiva e marcadores antigos do aparelho antes de gravar).
 */
export async function replaceLocalWithSyncedSnapshot(
  profile: UserProfile,
  completions: LessonCompletion[],
  streakEvents: StreakEvent[]
): Promise<void> {
  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.profile = profile;
    snap.completions = completions;
    snap.streakEvents = streakEvents;
    writeWebSnapshot(snap);
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(WEB_BOOKMARKS_KEY);
    }
    return;
  }

  const db = await getSqliteDb();
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM lesson_completions');
    await db.runAsync('DELETE FROM streak_events');
    await db.runAsync('DELETE FROM reading_bookmarks');

    await db.runAsync(
      `UPDATE user_profile SET
        remote_user_id = ?,
        display_name = ?,
        avatar_type = ?,
        avatar_value = ?,
        current_streak = ?,
        longest_streak = ?,
        streak_freezes = ?,
        days_toward_next_freeze = ?,
        total_xp = ?,
        last_completed_local_date = ?,
        streak_anchor_local_date = ?,
        last_completed_at_utc = ?,
        updated_at = ?,
        synced_at = ?
      WHERE id = ?`,
      [
        profile.remote_user_id,
        profile.display_name,
        profile.avatar_type,
        profile.avatar_value,
        profile.current_streak,
        profile.longest_streak,
        profile.streak_freezes,
        profile.days_toward_next_freeze,
        profile.total_xp,
        profile.last_completed_local_date,
        profile.streak_anchor_local_date,
        profile.last_completed_at_utc,
        profile.updated_at,
        profile.synced_at,
        profile.id,
      ]
    );

    for (const c of completions) {
      await db.runAsync(
        `INSERT INTO lesson_completions (
          id, trail_id, trail_category, lesson_id, completed_local_date,
          completed_at_utc, first_try_correct_count, xp_earned,
          is_first_completion, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          c.id,
          c.trail_id,
          c.trail_category,
          c.lesson_id,
          c.completed_local_date,
          c.completed_at_utc,
          c.first_try_correct_count,
          c.xp_earned,
          c.is_first_completion ? 1 : 0,
          c.synced_at,
        ]
      );
    }

    for (const ev of streakEvents) {
      await db.runAsync(
        `INSERT INTO streak_events (
          id, event_date, event_type, source_trail_category, created_at_utc, synced_at
        ) VALUES (?, ?, ?, ?, ?, ?)`,
        [
          ev.id,
          ev.event_date,
          ev.event_type,
          ev.source_trail_category,
          ev.created_at_utc,
          ev.synced_at,
        ]
      );
    }
  });
}

export async function updateProfileDisplayName(
  profileId: string,
  displayName: string | null,
  updatedAtIso: string
): Promise<void> {
  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.profile = {
      ...snap.profile,
      display_name: displayName,
      updated_at: updatedAtIso,
      synced_at: null,
    };
    writeWebSnapshot(snap);
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync(
    'UPDATE user_profile SET display_name = ?, updated_at = ?, synced_at = NULL WHERE id = ?',
    [displayName, updatedAtIso, profileId]
  );
}

export async function updateProfileAvatar(
  profileId: string,
  avatarType: AvatarType,
  avatarValue: string | null,
  updatedAtIso: string
): Promise<void> {
  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.profile = {
      ...snap.profile,
      avatar_type: avatarType,
      avatar_value: avatarValue,
      updated_at: updatedAtIso,
      synced_at: null,
    };
    writeWebSnapshot(snap);
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync(
    'UPDATE user_profile SET avatar_type = ?, avatar_value = ?, updated_at = ?, synced_at = NULL WHERE id = ?',
    [avatarType, avatarValue, updatedAtIso, profileId]
  );
}

export async function clearRemoteUserLink(profileId: string): Promise<void> {
  if (Platform.OS === 'web') {
    const snap = readWebSnapshot();
    snap.profile = { ...snap.profile, remote_user_id: null, synced_at: null };
    writeWebSnapshot(snap);
    return;
  }

  const db = await getSqliteDb();
  await db.runAsync(
    'UPDATE user_profile SET remote_user_id = NULL, synced_at = NULL WHERE id = ?',
    [profileId]
  );
}

export async function resetLocalData(): Promise<AppSnapshot> {
  const nowIso = new Date().toISOString();
  if (Platform.OS === 'web') {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(WEB_STORAGE_KEY);
      window.localStorage.removeItem(WEB_BOOKMARKS_KEY);
    }
    return readWebSnapshot();
  }

  const db = await getSqliteDb();
  await db.execAsync(`
    DELETE FROM user_profile;
    DELETE FROM lesson_completions;
    DELETE FROM streak_events;
    DELETE FROM user_settings;
    DELETE FROM reading_bookmarks;
    DELETE FROM auth_storage;
  `);
  return loadAppSnapshot();
}
