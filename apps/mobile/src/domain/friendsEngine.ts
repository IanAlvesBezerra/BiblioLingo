import type { AvatarType, LessonCompletion, TrailBundle, UserProfile } from './types';
import { getLevelProgress } from './xpEngine';

export type InteractionKind = 'amen' | 'firm_in_word' | 'congrats' | 'gentle_nudge';
export type EncouragementKind = 'amen' | 'firm_in_word' | 'congrats';
export type MilestoneType =
  | 'streak_milestone'
  | 'level_up'
  | 'trail_completed'
  | 'duo_milestone';

export interface FriendDuoInfo {
  id: string;
  status: 'pending' | 'active';
  initiated_by: string;
  current_streak: number;
  longest_streak: number;
  last_both_completed_date: string | null;
}

export interface FriendSummary {
  friendship_id: string;
  user_id: string;
  display_name: string | null;
  avatar_type: AvatarType;
  avatar_value: string | null;
  current_streak: number;
  longest_streak: number;
  total_xp: number;
  unique_lessons_count: number;
  last_completed_local_date: string | null;
  current_trail_title: string | null;
  current_lesson_label: string | null;
  weekly_key: string | null;
  weekly_days_count: number;
  weekly_xp: number;
  completed_dates?: string[];
  earned_badge_ids?: string[];
  duo: FriendDuoInfo | null;
}

export interface FriendRequestSummary {
  friendship_id: string;
  user_id: string;
  display_name: string | null;
  avatar_type: AvatarType;
  avatar_value: string | null;
  created_at: string;
}

export interface FriendMilestoneItem {
  id: string;
  user_id: string;
  milestone_type: MilestoneType;
  payload: Record<string, unknown>;
  created_at: string;
  display_name: string | null;
  avatar_type: AvatarType;
  avatar_value: string | null;
  reaction_counts: Partial<Record<EncouragementKind, number>>;
  my_reactions: EncouragementKind[];
}

export interface FriendInteractionItem {
  id: string;
  sender_id: string;
  recipient_id: string;
  kind: InteractionKind;
  milestone_id: string | null;
  local_date: string;
  read_at: string | null;
  created_at: string;
  sender_name: string | null;
  sender_avatar_type: AvatarType;
  sender_avatar_value: string | null;
  recipient_name: string | null;
}

export interface FriendsOverview {
  authenticated: boolean;
  my_friend_code: string | null;
  friends: FriendSummary[];
  incoming_requests: FriendRequestSummary[];
  outgoing_requests: FriendRequestSummary[];
  milestones: FriendMilestoneItem[];
  interactions: FriendInteractionItem[];
}

export interface ProfileSocialSummary {
  unique_lessons_count: number;
  current_trail_title: string | null;
  current_lesson_label: string | null;
  weekly_key: string;
  weekly_days_count: number;
  weekly_xp: number;
  completed_dates: string[];
}

export interface PendingMilestoneRecord {
  milestone_key: string;
  milestone_type: MilestoneType;
  payload: Record<string, unknown>;
}

export interface WeeklyRankingEntry {
  user_id: string;
  display_name: string;
  avatar_type: AvatarType;
  avatar_value: string | null;
  is_self: boolean;
  weekly_days_count: number;
  weekly_xp: number;
  current_streak: number;
  completed_today: boolean;
  friend?: FriendSummary;
}

export const ENCOURAGEMENT_OPTIONS: Array<{
  kind: EncouragementKind;
  label: string;
  shortLabel: string;
}> = [
  { kind: 'amen', label: 'Amém!', shortLabel: 'Amém' },
  { kind: 'firm_in_word', label: 'Firme na Palavra!', shortLabel: 'Firme!' },
  { kind: 'congrats', label: 'Parabéns!', shortLabel: 'Parabéns' },
];

export const STREAK_MILESTONE_DAYS = [3, 7, 14, 30, 60, 100, 365] as const;

export const FRIEND_INVITE_BASE_URL =
  'https://ianalvesbezerra.github.io/BiblioLingo/convite/';

export function normalizeFriendCodeInput(raw: string): string {
  const clean = (raw || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  if (clean.length === 4) {
    return `BL-${clean}`;
  }
  if (clean.length === 6 && clean.startsWith('BL')) {
    return `BL-${clean.slice(2)}`;
  }
  return raw.trim().toUpperCase();
}

export function buildFriendInviteUrl(friendCode: string): string {
  const normalized = normalizeFriendCodeInput(friendCode);
  return `${FRIEND_INVITE_BASE_URL}?code=${encodeURIComponent(normalized)}`;
}

export function buildFriendShareMessage(friendCode: string): string {
  const normalized = normalizeFriendCodeInput(friendCode);
  const url = buildFriendInviteUrl(normalized);
  return `Vamos ler a Bíblia juntos no BiblioLingo! Toque no link para me adicionar como amigo:\n${url}\n\n(Código: ${normalized})`;
}

/**
 * Calcula a chave da semana ISO (segunda a domingo), ex.: "2026-W52".
 * Funciona de forma determinística a partir de uma data local YYYY-MM-DD.
 */
export function getIsoWeekKey(localDate: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) return '1970-W01';
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);

  const dt = new Date(Date.UTC(year, month - 1, day));
  const dayNum = dt.getUTCDay() || 7; // Segunda=1 ... Domingo=7
  dt.setUTCDate(dt.getUTCDate() + 4 - dayNum);
  const isoYear = dt.getUTCFullYear();
  const yearStart = new Date(Date.UTC(isoYear, 0, 1));
  const weekNo = Math.ceil(((dt.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${isoYear}-W${String(weekNo).padStart(2, '0')}`;
}

export function computeProfileSocialSummary(
  completions: LessonCompletion[],
  trails: TrailBundle[],
  todayLocal: string
): ProfileSocialSummary {
  const uniqueKeys = new Set<string>();
  const allDates = new Set<string>();
  const weeklyKey = getIsoWeekKey(todayLocal);
  const weeklyDates = new Set<string>();
  let weeklyXp = 0;

  let latestComp: LessonCompletion | null = null;
  for (const c of completions) {
    uniqueKeys.add(`${c.trail_id}:${c.lesson_id}`);
    if (/^\d{4}-\d{2}-\d{2}$/.test(c.completed_local_date)) {
      allDates.add(c.completed_local_date);
    }
    if (getIsoWeekKey(c.completed_local_date) === weeklyKey) {
      weeklyDates.add(c.completed_local_date);
      weeklyXp += c.xp_earned;
    }
    if (!latestComp || c.completed_at_utc > latestComp.completed_at_utc) {
      latestComp = c;
    }
  }

  let currentTrailTitle: string | null = null;
  let currentLessonLabel: string | null = null;

  if (latestComp) {
    const trail = trails.find((t) => t.id === latestComp.trail_id);
    if (trail) {
      currentTrailTitle = trail.title;
      const completedSet = new Set(
        completions.filter((c) => c.trail_id === trail.id).map((c) => c.lesson_id)
      );
      const nextLesson =
        trail.lessons.find((l) => !completedSet.has(l.id)) ??
        trail.lessons.find((l) => l.id === latestComp.lesson_id) ??
        trail.lessons[trail.lessons.length - 1];
      if (nextLesson) {
        currentLessonLabel =
          nextLesson.passage.reference_label.split(':')[0] || nextLesson.title;
      }
    }
  }

  return {
    unique_lessons_count: uniqueKeys.size,
    current_trail_title: currentTrailTitle,
    current_lesson_label: currentLessonLabel,
    weekly_key: weeklyKey,
    weekly_days_count: weeklyDates.size,
    weekly_xp: weeklyXp,
    completed_dates: Array.from(allDates).sort(),
  };
}

/**
 * Gera de forma idempotente os marcos atingidos pelo usuário para o mini-feed dos amigos.
 */
export function computeEarnedMilestones(
  profile: UserProfile,
  completions: LessonCompletion[],
  trails: TrailBundle[]
): PendingMilestoneRecord[] {
  const results: PendingMilestoneRecord[] = [];

  const maxStreak = Math.max(profile.current_streak, profile.longest_streak);
  for (const days of STREAK_MILESTONE_DAYS) {
    if (maxStreak >= days) {
      results.push({
        milestone_key: `streak:${days}`,
        milestone_type: 'streak_milestone',
        payload: { days },
      });
    }
  }

  const levelInfo = getLevelProgress(profile.total_xp);
  if (levelInfo.level >= 2) {
    results.push({
      milestone_key: `level:${levelInfo.level}`,
      milestone_type: 'level_up',
      payload: { level: levelInfo.level, level_title: levelInfo.title },
    });
  }

  const completedByTrail = new Map<string, Set<string>>();
  for (const c of completions) {
    let set = completedByTrail.get(c.trail_id);
    if (!set) {
      set = new Set();
      completedByTrail.set(c.trail_id, set);
    }
    set.add(c.lesson_id);
  }

  for (const trail of trails) {
    if (trail.lessons.length === 0) continue;
    const done = completedByTrail.get(trail.id);
    if (done && trail.lessons.every((l) => done.has(l.id))) {
      results.push({
        milestone_key: `trail:${trail.id}`,
        milestone_type: 'trail_completed',
        payload: { trail_id: trail.id, trail_title: trail.title },
      });
    }
  }

  return results;
}

/**
 * Monta o ranking semanal leve entre você e seus amigos, priorizando constância (dias lidos).
 */
export function buildWeeklyRanking(
  selfUserId: string,
  selfProfile: UserProfile,
  selfSummary: ProfileSocialSummary,
  friends: FriendSummary[],
  todayLocal: string
): WeeklyRankingEntry[] {
  const currentWeek = getIsoWeekKey(todayLocal);

  const entries: WeeklyRankingEntry[] = [
    {
      user_id: selfUserId,
      display_name: selfProfile.display_name?.trim() || 'Você',
      avatar_type: selfProfile.avatar_type,
      avatar_value: selfProfile.avatar_value,
      is_self: true,
      weekly_days_count: selfSummary.weekly_days_count,
      weekly_xp: selfSummary.weekly_xp,
      current_streak: selfProfile.current_streak,
      completed_today: selfProfile.last_completed_local_date === todayLocal,
    },
    ...friends.map((f) => {
      const sameWeek = f.weekly_key === currentWeek;
      return {
        user_id: f.user_id,
        display_name: f.display_name?.trim() || 'Amigo',
        avatar_type: f.avatar_type,
        avatar_value: f.avatar_value,
        is_self: false,
        weekly_days_count: sameWeek ? f.weekly_days_count : 0,
        weekly_xp: sameWeek ? f.weekly_xp : 0,
        current_streak: f.current_streak,
        completed_today: f.last_completed_local_date === todayLocal,
        friend: f,
      };
    }),
  ];

  return entries.sort((a, b) => {
    if (b.weekly_days_count !== a.weekly_days_count) {
      return b.weekly_days_count - a.weekly_days_count;
    }
    if (b.weekly_xp !== a.weekly_xp) {
      return b.weekly_xp - a.weekly_xp;
    }
    if (b.current_streak !== a.current_streak) {
      return b.current_streak - a.current_streak;
    }
    return a.display_name.localeCompare(b.display_name, 'pt-BR');
  });
}

export function formatMilestoneText(item: FriendMilestoneItem): string {
  const p = item.payload || {};
  switch (item.milestone_type) {
    case 'streak_milestone': {
      const days = Number(p.days ?? 0);
      return `alcançou ${days} dias seguidos de leitura bíblica`;
    }
    case 'level_up': {
      const level = Number(p.level ?? 2);
      const title = typeof p.level_title === 'string' ? p.level_title : '';
      return title
        ? `chegou ao Nível ${level} (${title})`
        : `chegou ao Nível ${level}`;
    }
    case 'trail_completed': {
      const title = typeof p.trail_title === 'string' ? p.trail_title : 'uma trilha';
      return `concluiu a trilha "${title}"`;
    }
    case 'duo_milestone': {
      const days = Number(p.days ?? 0);
      const partner = typeof p.partner_name === 'string' ? p.partner_name : 'um amigo';
      return `completou ${days} dias em dupla com ${partner}`;
    }
    default:
      return 'alcançou um novo marco de leitura';
  }
}

export function formatInteractionText(kind: InteractionKind): string {
  switch (kind) {
    case 'amen':
      return 'enviou "Amém!" para você';
    case 'firm_in_word':
      return 'enviou "Firme na Palavra!" para você';
    case 'congrats':
      return 'enviou "Parabéns!" pela sua leitura';
    case 'gentle_nudge':
      return 'lembrou você da leitura de hoje';
  }
}

export function countPendingFriendBadges(
  overview: FriendsOverview | null,
  myUserId: string | null
): number {
  if (!overview || !overview.authenticated || !myUserId) return 0;
  const incomingFriendReqs = overview.incoming_requests.length;
  const incomingDuoReqs = overview.friends.filter(
    (f) => f.duo && f.duo.status === 'pending' && f.duo.initiated_by !== myUserId
  ).length;
  const unreadReceivedInteractions = overview.interactions.filter(
    (i) => i.recipient_id === myUserId && !i.read_at
  ).length;
  return incomingFriendReqs + incomingDuoReqs + unreadReceivedInteractions;
}
