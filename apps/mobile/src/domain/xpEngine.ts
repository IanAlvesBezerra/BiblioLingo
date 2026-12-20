export interface LessonXpInput {
  isFirstCompletion: boolean;
  isFirstLessonToday: boolean;
  firstTryCorrectCount: number;
  totalQuestions: number;
  alreadyReviewedToday: boolean;
}

export interface LessonXpBreakdown {
  baseXp: number;
  dailyHabitBonus: number;
  accuracyBonus: number;
  totalXp: number;
}

export interface LevelProgress {
  level: number;
  title: string;
  currentLevelXp: number;
  xpForNextLevel: number;
  progressRatio: number;
  totalXp: number;
}

const LEVEL_TITLES = [
  'Primeiro Passo',
  'Leitor Curioso',
  'Discípulo Constante',
  'Explorador da Palavra',
  'Peregrino Fiel',
  'Estudioso das Escrituras',
  'Testemunha da Luz',
];

export function calculateLessonXp(input: LessonXpInput): LessonXpBreakdown {
  if (!input.isFirstCompletion) {
    const baseXp = input.alreadyReviewedToday ? 0 : 5;
    return {
      baseXp,
      dailyHabitBonus: 0,
      accuracyBonus: 0,
      totalXp: baseXp,
    };
  }

  const baseXp = 30;
  const dailyHabitBonus = input.isFirstLessonToday ? 10 : 0;

  let accuracyBonus = 0;
  if (input.totalQuestions > 0) {
    if (input.firstTryCorrectCount >= input.totalQuestions) {
      accuracyBonus = 10;
    } else if (input.firstTryCorrectCount >= Math.ceil(input.totalQuestions * 0.8)) {
      accuracyBonus = 5;
    }
  }

  return {
    baseXp,
    dailyHabitBonus,
    accuracyBonus,
    totalXp: baseXp + dailyHabitBonus + accuracyBonus,
  };
}

/**
 * Fórmula da spec: para ir do nível L para L + 1 são necessários 60 * L XP.
 */
export function getLevelProgress(totalXp: number): LevelProgress {
  const safeXp = Math.max(0, Math.floor(totalXp));
  let level = 1;
  let remaining = safeXp;

  while (remaining >= 60 * level) {
    remaining -= 60 * level;
    level += 1;
  }

  const xpForNextLevel = 60 * level;
  const titleIndex = Math.min(level - 1, LEVEL_TITLES.length - 1);

  return {
    level,
    title: LEVEL_TITLES[titleIndex],
    currentLevelXp: remaining,
    xpForNextLevel,
    progressRatio: xpForNextLevel > 0 ? remaining / xpForNextLevel : 0,
    totalXp: safeXp,
  };
}
