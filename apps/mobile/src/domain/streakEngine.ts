import { addDaysToLocalDate, diffLocalDates } from './dateUtils';
import type { StreakEventType, TrailCategory, UserProfile } from './types';

export const INITIAL_STREAK_FREEZES = 1;
export const MAX_STREAK_FREEZES = 2;
export const DAYS_PER_NEW_FREEZE = 7;

export interface PendingStreakEvent {
  event_date: string;
  event_type: StreakEventType;
  source_trail_category: TrailCategory | null;
}

export interface ReconcileStreakResult {
  profile: UserProfile;
  events: PendingStreakEvent[];
  status: 'unchanged' | 'freeze_used' | 'streak_reset' | 'clock_rollback';
  freezesConsumed: number;
  previousStreak: number;
}

export interface CompleteLessonStreakResult {
  profile: UserProfile;
  events: PendingStreakEvent[];
  streakIncremented: boolean;
  earnedNewFreeze: boolean;
  freezesConsumedBeforeCompletion: number;
  streakWasResetBeforeCompletion: boolean;
  clockRollbackBlocked: boolean;
}

/**
 * Avalia dias perdidos ao abrir o app (ou antes de registrar uma nova conclusão).
 * Consome Streak Freeze automaticamente se houver estoque suficiente para os dias pulados,
 * ou reinicia a ofensiva para 0 mantendo longest_streak intacto.
 */
export function reconcileStreakOnOpen(
  profile: UserProfile,
  todayLocalDate: string,
  nowUtcIso: string
): ReconcileStreakResult {
  const anchor = profile.streak_anchor_local_date ?? profile.last_completed_local_date;
  const previousStreak = profile.current_streak;

  if (!anchor || profile.current_streak === 0) {
    return {
      profile,
      events: [],
      status: 'unchanged',
      freezesConsumed: 0,
      previousStreak,
    };
  }

  // Proteção básica contra retrocesso manual de relógio do dispositivo
  if (
    diffLocalDates(todayLocalDate, anchor) < 0 ||
    (profile.last_completed_at_utc && nowUtcIso < profile.last_completed_at_utc)
  ) {
    return {
      profile,
      events: [],
      status: 'clock_rollback',
      freezesConsumed: 0,
      previousStreak,
    };
  }

  const gapDays = diffLocalDates(todayLocalDate, anchor);
  const missedDays = gapDays - 1;

  if (missedDays <= 0) {
    return {
      profile,
      events: [],
      status: 'unchanged',
      freezesConsumed: 0,
      previousStreak,
    };
  }

  // Caso 1: há congelamentos suficientes para cobrir todos os dias pulados
  if (profile.streak_freezes >= missedDays) {
    const events: PendingStreakEvent[] = [];
    for (let i = 1; i <= missedDays; i++) {
      events.push({
        event_date: addDaysToLocalDate(anchor, i),
        event_type: 'freeze_used',
        source_trail_category: null,
      });
    }

    const lastCoveredDate = addDaysToLocalDate(anchor, missedDays);
    const updatedProfile: UserProfile = {
      ...profile,
      streak_freezes: profile.streak_freezes - missedDays,
      streak_anchor_local_date: lastCoveredDate,
      updated_at: nowUtcIso,
    };

    return {
      profile: updatedProfile,
      events,
      status: 'freeze_used',
      freezesConsumed: missedDays,
      previousStreak,
    };
  }

  // Caso 2: faltaram congelamentos -> ofensiva reinicia para 0 (longest_streak preservado)
  const updatedProfile: UserProfile = {
    ...profile,
    current_streak: 0,
    days_toward_next_freeze: 0,
    streak_anchor_local_date: null,
    updated_at: nowUtcIso,
  };

  return {
    profile: updatedProfile,
    events: [
      {
        event_date: todayLocalDate,
        event_type: 'streak_reset',
        source_trail_category: null,
      },
    ],
    status: 'streak_reset',
    freezesConsumed: 0,
    previousStreak,
  };
}

/**
 * Registra conclusão de uma lição (do mapa principal OU de uma trilha sazonal)
 * e atualiza a ofensiva diária de forma unificada.
 */
export function recordLessonCompletionForStreak(
  profile: UserProfile,
  todayLocalDate: string,
  nowUtcIso: string,
  trailCategory: TrailCategory
): CompleteLessonStreakResult {
  // Primeiro reconcilia eventuais dias perdidos até ontem
  const reconciled = reconcileStreakOnOpen(profile, todayLocalDate, nowUtcIso);

  if (reconciled.status === 'clock_rollback') {
    return {
      profile: reconciled.profile,
      events: [],
      streakIncremented: false,
      earnedNewFreeze: false,
      freezesConsumedBeforeCompletion: 0,
      streakWasResetBeforeCompletion: false,
      clockRollbackBlocked: true,
    };
  }

  const current = reconciled.profile;
  const allEvents: PendingStreakEvent[] = [...reconciled.events];

  // Se já concluiu uma lição hoje, a ofensiva não aumenta novamente no mesmo dia
  if (current.last_completed_local_date === todayLocalDate) {
    return {
      profile: current,
      events: allEvents,
      streakIncremented: false,
      earnedNewFreeze: false,
      freezesConsumedBeforeCompletion: reconciled.freezesConsumed,
      streakWasResetBeforeCompletion: reconciled.status === 'streak_reset',
      clockRollbackBlocked: false,
    };
  }

  const nextStreak = current.current_streak + 1;
  const nextLongest = Math.max(current.longest_streak, nextStreak);

  let nextDaysTowardFreeze = current.days_toward_next_freeze + 1;
  let nextFreezes = current.streak_freezes;
  let earnedNewFreeze = false;

  if (nextDaysTowardFreeze >= DAYS_PER_NEW_FREEZE) {
    nextDaysTowardFreeze = 0;
    if (nextFreezes < MAX_STREAK_FREEZES) {
      nextFreezes += 1;
      earnedNewFreeze = true;
    }
  }

  allEvents.push({
    event_date: todayLocalDate,
    event_type: 'completed',
    source_trail_category: trailCategory,
  });

  const updatedProfile: UserProfile = {
    ...current,
    current_streak: nextStreak,
    longest_streak: nextLongest,
    streak_freezes: nextFreezes,
    days_toward_next_freeze: nextDaysTowardFreeze,
    last_completed_local_date: todayLocalDate,
    streak_anchor_local_date: todayLocalDate,
    last_completed_at_utc: nowUtcIso,
    updated_at: nowUtcIso,
  };

  return {
    profile: updatedProfile,
    events: allEvents,
    streakIncremented: true,
    earnedNewFreeze,
    freezesConsumedBeforeCompletion: reconciled.freezesConsumed,
    streakWasResetBeforeCompletion: reconciled.status === 'streak_reset',
    clockRollbackBlocked: false,
  };
}
