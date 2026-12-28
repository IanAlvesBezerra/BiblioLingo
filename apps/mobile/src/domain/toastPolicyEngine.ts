import type { LessonCompletion, TrailBundle } from './types';

export const DEFAULT_TOAST_MAX_PER_DAY = 2;
export const DEFAULT_TOAST_COOLDOWN_MS = 4 * 60 * 60 * 1000; // 4 horas

export interface ToastDisplayRecord {
  localDate: string; // YYYY-MM-DD
  countToday: number;
  lastShownAtMs: number;
}

export type ToastHistoryMap = Record<string, ToastDisplayRecord>;

export interface ToastEligibilityOptions {
  /** Se o objetivo/ação do toast já foi cumprido pelo usuário, nunca exibe. */
  isFulfilled?: boolean;
  /** Máximo de exibições permitidas no mesmo dia local (padrão: 2). */
  maxPerDay?: number;
  /** Intervalo mínimo em ms entre duas exibições no mesmo dia (padrão: 4h). */
  cooldownMs?: number;
}

/**
 * Faz parse defensivo do histórico de toasts salvo em JSON no SQLite/localStorage.
 */
export function parseToastHistory(raw: string | null | undefined): ToastHistoryMap {
  if (!raw || typeof raw !== 'string') return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: ToastHistoryMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (!value || typeof value !== 'object') continue;
      const rec = value as Record<string, unknown>;
      if (
        typeof rec.localDate === 'string' &&
        typeof rec.countToday === 'number' &&
        Number.isFinite(rec.countToday) &&
        typeof rec.lastShownAtMs === 'number' &&
        Number.isFinite(rec.lastShownAtMs)
      ) {
        result[key] = {
          localDate: rec.localDate,
          countToday: Math.max(0, Math.floor(rec.countToday)),
          lastShownAtMs: rec.lastShownAtMs,
        };
      }
    }
    return result;
  } catch {
    return {};
  }
}

/**
 * Decide se um toast pode ser exibido agora, garantindo:
 * 1. Nunca exibir se o objetivo do toast já foi cumprido (`isFulfilled`).
 * 2. Nunca exceder `maxPerDay` (padrão 2x) no mesmo dia local.
 * 3. Respeitar o intervalo mínimo (`cooldownMs`, padrão 4h) mesmo se o usuário
 *    fechar e reabrir o aplicativo repetidas vezes.
 */
export function shouldShowToast(
  history: ToastHistoryMap,
  toastKey: string,
  todayLocal: string,
  nowMs: number,
  options: ToastEligibilityOptions = {}
): boolean {
  if (options.isFulfilled) {
    return false;
  }

  const maxPerDay = Math.max(1, options.maxPerDay ?? DEFAULT_TOAST_MAX_PER_DAY);
  const cooldownMs = Math.max(0, options.cooldownMs ?? DEFAULT_TOAST_COOLDOWN_MS);

  const record = history[toastKey];
  if (!record || record.localDate !== todayLocal) {
    return true;
  }

  if (record.countToday >= maxPerDay) {
    return false;
  }

  const elapsedMs = nowMs - record.lastShownAtMs;
  if (elapsedMs >= 0 && elapsedMs < cooldownMs) {
    return false;
  }

  return true;
}

/**
 * Registra uma exibição de toast no dia local atual e remove registros de dias anteriores
 * para manter o payload salvo no SQLite sempre enxuto.
 */
export function recordToastShown(
  history: ToastHistoryMap,
  toastKey: string,
  todayLocal: string,
  nowMs: number
): ToastHistoryMap {
  const next: ToastHistoryMap = {};
  for (const [key, rec] of Object.entries(history)) {
    if (rec.localDate === todayLocal) {
      next[key] = rec;
    }
  }

  const prev = next[toastKey];
  next[toastKey] = {
    localDate: todayLocal,
    countToday: prev ? prev.countToday + 1 : 1,
    lastShownAtMs: nowMs,
  };

  return next;
}

/**
 * Retorna a primeira trilha sazonal ativa que ainda tem lições pendentes,
 * ou null se todas as lições de todas as trilhas sazonais ativas já foram concluídas.
 */
export function pickPendingSeasonalTrail(
  activeSeasonalTrails: TrailBundle[],
  completions: LessonCompletion[]
): TrailBundle | null {
  if (activeSeasonalTrails.length === 0) return null;

  const completedKeys = new Set<string>();
  for (const c of completions) {
    completedKeys.add(`${c.trail_id}:${c.lesson_id}`);
  }

  for (const trail of activeSeasonalTrails) {
    if (trail.lessons.length === 0) continue;
    const allCompleted = trail.lessons.every((lesson) =>
      completedKeys.has(`${trail.id}:${lesson.id}`)
    );
    if (!allCompleted) {
      return trail;
    }
  }

  return null;
}

/**
 * Indica se o usuário já cumpriu a leitura de uma trilha sazonal hoje
 * (ou concluiu 100% dela), dispensando o toast de lembrete sazonal.
 */
export function isSeasonalToastFulfilled(
  trail: TrailBundle | null,
  completions: LessonCompletion[],
  todayLocal: string
): boolean {
  if (!trail || trail.lessons.length === 0) return true;

  const completedLessonIds = new Set<string>();
  let completedThisTrailToday = false;

  for (const c of completions) {
    if (c.trail_id !== trail.id) continue;
    completedLessonIds.add(c.lesson_id);
    if (c.completed_local_date === todayLocal) {
      completedThisTrailToday = true;
    }
  }

  if (completedThisTrailToday) {
    return true;
  }

  return trail.lessons.every((lesson) => completedLessonIds.has(lesson.id));
}
