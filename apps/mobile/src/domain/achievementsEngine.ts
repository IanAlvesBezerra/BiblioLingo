import { MAX_STREAK_FREEZES } from './streakEngine';
import type { LessonCompletion, TrailBundle, UserProfile } from './types';

/**
 * Horizonte inicial de medalhas de ofensiva nesta versão (expansível no futuro).
 * Regra permanente: medalhas iniciais (7d, 30d), 6 meses (180d),
 * a cada 100 dias (100, 200, 300...) e a cada ano (365, 730...).
 */
export const INITIAL_STREAK_BADGE_CAP_DAYS = 1000;

export type AchievementCategory = 'streak' | 'reading' | 'trails' | 'community';

export type BadgeVisualKind =
  | 'first_step'
  | 'flame_week'
  | 'flame_month'
  | 'century'
  | 'half_year'
  | 'yearly'
  | 'millennium'
  | 'perfect'
  | 'faithful'
  | 'trail_main'
  | 'trail_seasonal'
  | 'duo';

export interface AchievementDefinition {
  id: string;
  category: AchievementCategory;
  title: string;
  shortLabel: string;
  description: string;
  target: number;
  unitLabel: string;
  visualKind: BadgeVisualKind;
  numericTag?: string;
}

export interface AchievementStatus extends AchievementDefinition {
  current: number;
  unlocked: boolean;
  progressRatio: number;
}

function formatNumberPt(n: number): string {
  return n >= 1000 ? `${Math.floor(n / 1000)}.${String(n % 1000).padStart(3, '0')}` : String(n);
}

/**
 * Gera a lista ordenada de marcos de ofensiva seguindo a regra permanente:
 * - Iniciais: 7 dias e 30 dias
 * - 6 meses: 180 dias
 * - A cada 100 dias: 100, 200, 300, ... até capDays
 * - A cada ano (365 * N): 365, 730, ... até capDays
 */
export function generateStreakBadgeDefinitions(
  capDays: number = INITIAL_STREAK_BADGE_CAP_DAYS
): AchievementDefinition[] {
  const daysSet = new Set<number>([7, 30, 180]);

  for (let d = 100; d <= capDays; d += 100) {
    daysSet.add(d);
  }
  for (let y = 1; y * 365 <= capDays; y += 1) {
    daysSet.add(y * 365);
  }

  const sortedDays = Array.from(daysSet)
    .filter((d) => d <= capDays)
    .sort((a, b) => a - b);

  return sortedDays.map((days) => {
    if (days === 7) {
      return {
        id: 'streak_7',
        category: 'streak',
        title: 'Semana Firme',
        shortLabel: '7 dias',
        description: 'Complete 7 dias seguidos de leitura bíblica.',
        target: 7,
        unitLabel: 'dias',
        visualKind: 'flame_week',
        numericTag: '7',
      };
    }
    if (days === 30) {
      return {
        id: 'streak_30',
        category: 'streak',
        title: 'Mês na Palavra',
        shortLabel: '30 dias',
        description: 'Complete 30 dias seguidos de leitura bíblica.',
        target: 30,
        unitLabel: 'dias',
        visualKind: 'flame_month',
        numericTag: '30',
      };
    }
    if (days === 180) {
      return {
        id: 'streak_180',
        category: 'streak',
        title: '6 Meses na Palavra',
        shortLabel: '6 meses',
        description: 'Complete 180 dias (6 meses) seguidos de leitura bíblica.',
        target: 180,
        unitLabel: 'dias',
        visualKind: 'half_year',
        numericTag: '6M',
      };
    }
    if (days % 365 === 0) {
      const years = days / 365;
      return {
        id: `streak_${days}`,
        category: 'streak',
        title: years === 1 ? '1 Ano na Palavra' : `${years} Anos na Palavra`,
        shortLabel: years === 1 ? '1 ano' : `${years} anos`,
        description:
          years === 1
            ? 'Complete 365 dias (1 ano inteiro) seguidos na Palavra.'
            : `Complete ${formatNumberPt(days)} dias (${years} anos) seguidos na Palavra.`,
        target: days,
        unitLabel: 'dias',
        visualKind: 'yearly',
        numericTag: `${years}A`,
      };
    }
    const isMillennium = days >= 1000 && days % 1000 === 0;
    return {
      id: `streak_${days}`,
      category: 'streak',
      title: `${formatNumberPt(days)} Dias na Palavra`,
      shortLabel: `${formatNumberPt(days)}d`,
      description: `Alcance ${formatNumberPt(days)} dias seguidos de leitura bíblica.`,
      target: days,
      unitLabel: 'dias',
      visualKind: isMillennium ? 'millennium' : 'century',
      numericTag: String(days),
    };
  });
}

export interface EvaluateAchievementsInput {
  profile: UserProfile | null;
  completions: LessonCompletion[];
  trails: TrailBundle[];
  maxDuoStreak?: number;
  streakCapDays?: number;
}

/**
 * Avalia todas as conquistas do usuário (ofensiva, leitura, compreensão, trilhas e comunidade).
 * Cada medalha desbloqueada concede +1 congelamento de ofensiva se o usuário tiver < 2.
 */
export function evaluateAchievements({
  profile,
  completions,
  trails,
  maxDuoStreak = 0,
  streakCapDays = INITIAL_STREAK_BADGE_CAP_DAYS,
}: EvaluateAchievementsInput): AchievementStatus[] {
  const bestStreak = Math.max(profile?.current_streak ?? 0, profile?.longest_streak ?? 0);

  const uniqueLessons = new Set<string>();
  const completedByTrail = new Map<string, Set<string>>();
  const perfectLessonKeys = new Set<string>();

  for (const c of completions) {
    const key = `${c.trail_id}:${c.lesson_id}`;
    uniqueLessons.add(key);

    let set = completedByTrail.get(c.trail_id);
    if (!set) {
      set = new Set();
      completedByTrail.set(c.trail_id, set);
    }
    set.add(c.lesson_id);

    if (c.first_try_correct_count >= 10) {
      perfectLessonKeys.add(key);
    }
  }

  const totalUniqueLessons = uniqueLessons.size;
  const totalPerfectLessons = perfectLessonKeys.size;

  const makeStatus = (def: AchievementDefinition, currentRaw: number): AchievementStatus => {
    const current = Math.max(0, currentRaw);
    const unlocked = current >= def.target;
    return {
      ...def,
      current: Math.min(current, def.target),
      unlocked,
      progressRatio: def.target > 0 ? Math.min(1, current / def.target) : 0,
    };
  };

  // 1. Leitura e Compreensão
  const readingBadges: AchievementStatus[] = [
    makeStatus(
      {
        id: 'first_reading',
        category: 'reading',
        title: 'Primeiro Passo',
        shortLabel: '1ª leitura',
        description: 'Conclua sua primeira leitura bíblica no BiblioLingo.',
        target: 1,
        unitLabel: 'leitura',
        visualKind: 'first_step',
      },
      totalUniqueLessons
    ),
    makeStatus(
      {
        id: 'perfect_quiz',
        category: 'reading',
        title: 'Atenção Plena',
        shortLabel: '10/10',
        description: 'Acerte todas as 10 perguntas de primeira em uma lição.',
        target: 1,
        unitLabel: 'lição perfeita',
        visualKind: 'perfect',
        numericTag: '10',
      },
      totalPerfectLessons
    ),
    makeStatus(
      {
        id: 'perfect_5',
        category: 'reading',
        title: 'Discípulo Atento',
        shortLabel: '5× 10/10',
        description: 'Acerte 10/10 de primeira em 5 lições diferentes.',
        target: 5,
        unitLabel: 'lições perfeitas',
        visualKind: 'perfect',
        numericTag: '5×',
      },
      totalPerfectLessons
    ),
    makeStatus(
      {
        id: 'lessons_25',
        category: 'reading',
        title: 'Caminhante Fiel',
        shortLabel: '25 leituras',
        description: 'Conclua 25 leituras bíblicas diferentes.',
        target: 25,
        unitLabel: 'leituras',
        visualKind: 'faithful',
        numericTag: '25',
      },
      totalUniqueLessons
    ),
  ];

  // 2. Ofensiva (regra: 7d, 30d, 6 meses, a cada 100 dias e a cada ano)
  const streakBadges: AchievementStatus[] = generateStreakBadgeDefinitions(streakCapDays).map(
    (def) => makeStatus(def, bestStreak)
  );

  // 3. Trilhas (dinâmicas a partir do catálogo instalado) + Tempo de Graça (1ª sazonal)
  let completedSeasonalCount = 0;
  const trailBadges: AchievementStatus[] = [];

  for (const trail of trails) {
    if (trail.lessons.length === 0) continue;
    const doneSet = completedByTrail.get(trail.id);
    const doneCount = doneSet
      ? trail.lessons.filter((l) => doneSet.has(l.id)).length
      : 0;
    const isComplete = doneCount >= trail.lessons.length;
    if (trail.category === 'seasonal' && isComplete) {
      completedSeasonalCount += 1;
    }

    trailBadges.push(
      makeStatus(
        {
          id: `trail:${trail.id}`,
          category: 'trails',
          title: trail.title,
          shortLabel: trail.category === 'seasonal' ? 'Sazonal' : 'Trilha',
          description: `Conclua todas as ${trail.lessons.length} lições de "${trail.title}".`,
          target: trail.lessons.length,
          unitLabel: 'lições',
          visualKind: trail.category === 'seasonal' ? 'trail_seasonal' : 'trail_main',
        },
        doneCount
      )
    );
  }

  const seasonalMasterBadge = makeStatus(
    {
      id: 'seasonal_complete',
      category: 'trails',
      title: 'Tempo de Graça',
      shortLabel: 'Sazonal',
      description: 'Conclua qualquer trilha sazonal por completo.',
      target: 1,
      unitLabel: 'trilha sazonal',
      visualKind: 'trail_seasonal',
    },
    completedSeasonalCount
  );

  // 4. Comunidade
  const communityBadges: AchievementStatus[] = [
    makeStatus(
      {
        id: 'duo_7',
        category: 'community',
        title: 'Corda de Duas Dobras',
        shortLabel: '7d dupla',
        description: 'Mantenha 7 dias seguidos em uma Ofensiva em Dupla com um amigo.',
        target: 7,
        unitLabel: 'dias em dupla',
        visualKind: 'duo',
        numericTag: '7',
      },
      maxDuoStreak
    ),
  ];

  return [
    ...readingBadges,
    ...streakBadges,
    seasonalMasterBadge,
    ...trailBadges,
    ...communityBadges,
  ];
}

/**
 * Regra de recompensa: cada nova medalha desbloqueada concede +1 congelamento
 * de ofensiva se o usuário tiver menos de 2 congelamentos.
 */
export function computeBadgeFreezeReward(
  currentFreezes: number,
  newlyUnlockedCount: number
): number {
  if (newlyUnlockedCount <= 0 || currentFreezes >= MAX_STREAK_FREEZES) {
    return 0;
  }
  return Math.min(MAX_STREAK_FREEZES - currentFreezes, newlyUnlockedCount);
}

/**
 * Seleciona uma vitrine enxuta para o card do Perfil (sem poluir com 15 metas futuras):
 * prioriza medalhas já desbloqueadas + os próximos alvos mais próximos.
 */
export function selectProfileShowcaseBadges(
  all: AchievementStatus[],
  maxItems = 6
): AchievementStatus[] {
  const unlocked = all.filter((b) => b.unlocked);
  const locked = all.filter((b) => !b.unlocked);

  const selected: AchievementStatus[] = [];
  const seen = new Set<string>();
  const push = (item: AchievementStatus) => {
    if (seen.has(item.id) || selected.length >= maxItems) return;
    seen.add(item.id);
    selected.push(item);
  };

  // Mostra primeiro as conquistas já desbloqueadas (com destaque para as mais recentes/altas)
  for (const b of unlocked) {
    push(b);
  }

  // Completa com a próxima meta de ofensiva + metas mais próximas em outras categorias
  const nextStreak = locked.find((b) => b.category === 'streak');
  if (nextStreak) push(nextStreak);

  const otherLocked = locked
    .filter((b) => b.category !== 'streak')
    .sort((a, b) => b.progressRatio - a.progressRatio);
  for (const b of otherLocked) {
    push(b);
  }

  for (const b of locked) {
    push(b);
  }

  return selected;
}

/**
 * Resolve metadados visuais de uma medalha pelo ID (usado para renderizar medalhas de amigos).
 */
export function resolveBadgeDefinitionsByIds(
  badgeIds: string[],
  trails: TrailBundle[]
): AchievementDefinition[] {
  if (!badgeIds || badgeIds.length === 0) return [];
  const catalog = evaluateAchievements({
    profile: null,
    completions: [],
    trails,
    maxDuoStreak: 0,
  });
  const byId = new Map<string, AchievementDefinition>(catalog.map((b) => [b.id, b]));
  const result: AchievementDefinition[] = [];

  for (const id of badgeIds) {
    const found = byId.get(id);
    if (found) {
      result.push(found);
    } else if (id.startsWith('trail:')) {
      result.push({
        id,
        category: 'trails',
        title: 'Trilha Concluída',
        shortLabel: 'Trilha',
        description: 'Concluiu uma trilha bíblica completa.',
        target: 1,
        unitLabel: 'trilha',
        visualKind: 'trail_main',
      });
    }
  }
  return result;
}
