import test from 'node:test';
import assert from 'node:assert/strict';

import {
  computeBadgeFreezeReward,
  evaluateAchievements,
  generateStreakBadgeDefinitions,
} from '../achievementsEngine';
import {
  buildCloudReplacementSnapshot,
  hasLocalProgress,
  hasRemoteProgress,
  isCloudProgressDifferent,
  mergeCloudAndLocalProgress,
} from '../cloudSyncEngine';
import {
  buildFriendInviteUrl,
  buildFriendShareMessage,
  buildWeeklyRanking,
  computeEarnedMilestones,
  computeProfileSocialSummary,
  getIsoWeekKey,
  normalizeFriendCodeInput,
} from '../friendsEngine';
import {
  cleanVerseDisplayText,
  diffLocalDates,
  formatSeasonEndDatePtBR,
  isSeasonActive,
  isTrailAvailableOnDate,
} from '../dateUtils';
import {
  INITIAL_STREAK_FREEZES,
  MAX_STREAK_FREEZES,
  reconcileStreakOnOpen,
  recordLessonCompletionForStreak,
} from '../streakEngine';
import { calculateLessonXp, getLevelProgress } from '../xpEngine';
import {
  advanceQuizSession,
  createQuizSession,
  getCurrentQuestionId,
  getFirstTryCorrectCount,
  submitQuizAnswer,
} from '../quizEngine';
import {
  buildNotificationSchedule,
  getRiskAlertTime,
  shiftTimeMinutes,
} from '../notificationEngine';
import {
  compareSemver,
  computeTrailsToDownload,
  extractCloudFlagsFromManifest,
  isCompatibleWithApp,
  isValidTrailBundle,
  mergeTrailCatalogs,
} from '../contentSyncEngine';
import {
  DEFAULT_TOAST_COOLDOWN_MS,
  isSeasonalToastFulfilled,
  parseToastHistory,
  pickPendingSeasonalTrail,
  recordToastShown,
  shouldShowToast,
} from '../toastPolicyEngine';
import type { LessonCompletion, Question, TrailBundle, UserProfile } from '../types';

function makeProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'profile-1',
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
    updated_at: '2026-12-01T10:00:00.000Z',
    synced_at: null,
    ...overrides,
  };
}

test('streakEngine: primeira lição inicia ofensiva em 1 e 2ª lição no mesmo dia não duplica', () => {
  const initial = makeProfile();

  const first = recordLessonCompletionForStreak(
    initial,
    '2026-12-01',
    '2026-12-01T12:00:00.000Z',
    'main_path'
  );
  assert.equal(first.streakIncremented, true);
  assert.equal(first.profile.current_streak, 1);
  assert.equal(first.profile.longest_streak, 1);
  assert.equal(first.profile.days_toward_next_freeze, 1);

  // Conclui uma trilha sazonal no mesmo dia: não soma +1 novamente
  const sameDay = recordLessonCompletionForStreak(
    first.profile,
    '2026-12-01',
    '2026-12-01T18:00:00.000Z',
    'seasonal'
  );
  assert.equal(sameDay.streakIncremented, false);
  assert.equal(sameDay.profile.current_streak, 1);
});

test('streakEngine: trilha sazonal no dia seguinte conta normalmente (+1 dia)', () => {
  const day1 = recordLessonCompletionForStreak(
    makeProfile(),
    '2026-12-01',
    '2026-12-01T12:00:00.000Z',
    'main_path'
  );
  const day2 = recordLessonCompletionForStreak(
    day1.profile,
    '2026-12-02',
    '2026-12-02T12:00:00.000Z',
    'seasonal'
  );

  assert.equal(day2.streakIncremented, true);
  assert.equal(day2.profile.current_streak, 2);
  assert.equal(day2.profile.longest_streak, 2);
  assert.equal(day2.events[0]?.source_trail_category, 'seasonal');
});

test('streakEngine: pular 1 dia consome freeze automaticamente e reabrir no mesmo dia não quebra a ofensiva', () => {
  const day1 = recordLessonCompletionForStreak(
    makeProfile({ streak_freezes: 1 }),
    '2026-12-10',
    '2026-12-10T12:00:00.000Z',
    'main_path'
  );

  // Pulou 2026-12-11, abriu app na manhã de 2026-12-12
  const morningOpen = reconcileStreakOnOpen(
    day1.profile,
    '2026-12-12',
    '2026-12-12T09:00:00.000Z'
  );
  assert.equal(morningOpen.status, 'freeze_used');
  assert.equal(morningOpen.freezesConsumed, 1);
  assert.equal(morningOpen.profile.current_streak, 1);
  assert.equal(morningOpen.profile.streak_freezes, 0);
  assert.equal(morningOpen.profile.streak_anchor_local_date, '2026-12-11');

  // Reabriu à tarde no mesmo dia 2026-12-12 antes de concluir -> NÃO deve resetar!
  const afternoonOpen = reconcileStreakOnOpen(
    morningOpen.profile,
    '2026-12-12',
    '2026-12-12T15:00:00.000Z'
  );
  assert.equal(afternoonOpen.status, 'unchanged');
  assert.equal(afternoonOpen.profile.current_streak, 1);

  // Concluiu a leitura em 2026-12-12 -> ofensiva sobe para 2
  const completedDec12 = recordLessonCompletionForStreak(
    afternoonOpen.profile,
    '2026-12-12',
    '2026-12-12T20:00:00.000Z',
    'main_path'
  );
  assert.equal(completedDec12.streakIncremented, true);
  assert.equal(completedDec12.profile.current_streak, 2);
});

test('streakEngine: falhar mais dias que congelamentos disponíveis reinicia ofensiva preservando recorde', () => {
  const profile = makeProfile({
    current_streak: 5,
    longest_streak: 5,
    streak_freezes: 1,
    last_completed_local_date: '2026-12-01',
    streak_anchor_local_date: '2026-12-01',
    last_completed_at_utc: '2026-12-01T12:00:00.000Z',
  });

  // Pulou 02 e 03 (2 dias) tendo apenas 1 freeze -> reset
  const opened = reconcileStreakOnOpen(
    profile,
    '2026-12-04',
    '2026-12-04T10:00:00.000Z'
  );
  assert.equal(opened.status, 'streak_reset');
  assert.equal(opened.profile.current_streak, 0);
  assert.equal(opened.profile.longest_streak, 5);
  assert.equal(opened.profile.streak_freezes, 1); // não desperdiça freeze se não cobre tudo
});

test('streakEngine: 7 dias consecutivos reais concedem +1 freeze até o máximo de 2', () => {
  let profile = makeProfile({ streak_freezes: 1 });
  let earnedOnDay7 = false;

  for (let d = 1; d <= 7; d++) {
    const dateStr = `2026-12-0${d}`;
    const res = recordLessonCompletionForStreak(
      profile,
      dateStr,
      `${dateStr}T12:00:00.000Z`,
      'main_path'
    );
    profile = res.profile;
    if (d === 7) earnedOnDay7 = res.earnedNewFreeze;
  }

  assert.equal(earnedOnDay7, true);
  assert.equal(profile.current_streak, 7);
  assert.equal(profile.streak_freezes, MAX_STREAK_FREEZES);
  assert.equal(profile.days_toward_next_freeze, 0);
});

test('streakEngine: bloqueia retrocesso manual do relógio sem corromper ofensiva', () => {
  const day5 = makeProfile({
    current_streak: 4,
    longest_streak: 4,
    last_completed_local_date: '2026-12-05',
    streak_anchor_local_date: '2026-12-05',
    last_completed_at_utc: '2026-12-05T15:00:00.000Z',
  });

  const rollback = recordLessonCompletionForStreak(
    day5,
    '2026-12-04',
    '2026-12-04T15:00:00.000Z',
    'main_path'
  );
  assert.equal(rollback.clockRollbackBlocked, true);
  assert.equal(rollback.streakIncremented, false);
  assert.equal(rollback.profile.current_streak, 4);
});

test('xpEngine: calcula XP de lição nova, precisão, revisão e progressão de níveis', () => {
  const perfectFirst = calculateLessonXp({
    isFirstCompletion: true,
    isFirstLessonToday: true,
    firstTryCorrectCount: 10,
    totalQuestions: 10,
    alreadyReviewedToday: false,
  });
  assert.equal(perfectFirst.totalXp, 50); // 30 base + 10 diário + 10 precisão

  const secondSameDay = calculateLessonXp({
    isFirstCompletion: true,
    isFirstLessonToday: false,
    firstTryCorrectCount: 8,
    totalQuestions: 10,
    alreadyReviewedToday: false,
  });
  assert.equal(secondSameDay.totalXp, 35); // 30 base + 5 precisão

  const reviewFirst = calculateLessonXp({
    isFirstCompletion: false,
    isFirstLessonToday: false,
    firstTryCorrectCount: 10,
    totalQuestions: 10,
    alreadyReviewedToday: false,
  });
  assert.equal(reviewFirst.totalXp, 5);

  const reviewAgain = calculateLessonXp({
    isFirstCompletion: false,
    isFirstLessonToday: false,
    firstTryCorrectCount: 10,
    totalQuestions: 10,
    alreadyReviewedToday: true,
  });
  assert.equal(reviewAgain.totalXp, 0);

  // Níveis: L1->L2 = 60, L2->L3 = 120 (total 180)
  const lvl1 = getLevelProgress(50);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.xpForNextLevel, 60);

  const lvl2 = getLevelProgress(60);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.currentLevelXp, 0);
  assert.equal(lvl2.xpForNextLevel, 120);

  const lvl3 = getLevelProgress(185);
  assert.equal(lvl3.level, 3);
  assert.equal(lvl3.currentLevelXp, 5);
});

test('quizEngine: 10 perguntas sem vidas, repete apenas os erros na rodada 2 e calcula acertos de 1ª', () => {
  const questions: Question[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `q${idx + 1}`,
    type: idx < 7 ? 'multiple_choice' : 'true_false',
    prompt: `Pergunta ${idx + 1}?`,
    options:
      idx < 7 ? ['A', 'B', 'C', 'D'] : (['Verdadeiro', 'Falso'] as ['Verdadeiro', 'Falso']),
    correct_index: 0,
    verse_reference: `João 1:${idx + 1}`,
    explanation: 'Explicação baseada no texto.',
  }));

  const byId = Object.fromEntries(questions.map((q) => [q.id, q]));
  let session = createQuizSession(questions);

  // Rodada 1: erra q2 e q9, acerta as outras 8
  for (let i = 0; i < 10; i++) {
    const qId = getCurrentQuestionId(session);
    assert.ok(qId);
    const chooseWrong = qId === 'q2' || qId === 'q9';
    const res = submitQuizAnswer(session, chooseWrong ? 1 : 0, byId);
    assert.equal(res.isCorrect, !chooseWrong);
    assert.equal(res.willRepeatLater, chooseWrong);
    session = advanceQuizSession(res.nextState);
  }

  // Deve entrar na rodada 2 apenas com q2 e q9
  assert.equal(session.isFinished, false);
  assert.equal(session.roundNumber, 2);
  assert.deepEqual(session.activeQueue, ['q2', 'q9']);
  assert.equal(session.resolvedIds.length, 8);

  // Acerta q2 e q9 na revisão
  for (let i = 0; i < 2; i++) {
    const res = submitQuizAnswer(session, 0, byId);
    assert.equal(res.isCorrect, true);
    session = advanceQuizSession(res.nextState);
  }

  assert.equal(session.isFinished, true);
  assert.equal(session.resolvedIds.length, 10);
  assert.equal(getFirstTryCorrectCount(session), 8);
});

test('dateUtils: temporadas com virada de ano e limpeza de colchetes BLIVRE', () => {
  assert.equal(diffLocalDates('2026-12-17', '2026-12-15'), 2);
  assert.equal(isSeasonActive('11-25', '12-31', '2026-12-17'), true);
  assert.equal(isSeasonActive('11-25', '01-06', '2027-01-02'), true);
  assert.equal(isSeasonActive('03-15', '04-30', '2026-12-17'), false);
  assert.equal(formatSeasonEndDatePtBR('11-25', '12-31', '2026-12-21'), '31/12/2026');
  assert.equal(formatSeasonEndDatePtBR('11-25', '01-06', '2026-12-21'), '06/01/2027');
  assert.equal(formatSeasonEndDatePtBR('11-25', '01-06', '2027-01-02'), '06/01/2027');
  assert.equal(formatSeasonEndDatePtBR(null, null, '2026-12-21'), null);
  assert.equal(isTrailAvailableOnDate(null, '2026-12-21'), true);
  assert.equal(isTrailAvailableOnDate('2027-01-01', '2026-12-21'), false);
  assert.equal(isTrailAvailableOnDate('2027-01-01', '2027-01-01'), true);
  assert.equal(
    cleanVerseDisplayText('Ele não era a Luz; mas [veio ] para dar testemunho [da Luz ] .'),
    'Ele não era a Luz; mas veio para dar testemunho da Luz.'
  );
});

test('notificationEngine: suprime imediatamente notificações de hoje se já leu e agenda até Dia +7', () => {
  const now = new Date(2026, 11, 17, 10, 0, 0); // 17/12/2026 10:00
  const schedule = buildNotificationSchedule({
    now,
    completedToday: true,
    currentStreak: 4,
    streakFreezes: 1,
    reminderEnabled: true,
    reminderTime: '20:30',
    riskAlertEnabled: true,
    nextLesson: { title: 'O primeiro sinal', referenceLabel: 'João 2:1-25' },
  });

  // Nenhuma notificação para hoje (dayOffset 0)
  assert.equal(schedule.some((n) => n.dayOffset === 0), false);
  // Amanhã: convite (20:30) + resgate (22:00 porque lembrete >= 20:00)
  const day1 = schedule.filter((n) => n.dayOffset === 1);
  assert.equal(day1.length, 2);
  assert.equal(day1[0].fireAt.getHours(), 20);
  assert.equal(day1[0].fireAt.getMinutes(), 30);
  assert.equal(day1[1].kind, 'streak_rescue');
  assert.equal(day1[1].fireAt.getHours(), 22);
  assert.equal(day1[1].fireAt.getMinutes(), 0);
  // Reengajamento gentil em +2, +4 e +7 (nada após +7!)
  assert.deepEqual(
    schedule.filter((n) => n.dayOffset >= 2).map((n) => n.dayOffset),
    [2, 4, 7]
  );
  assert.ok(schedule[0].title.includes('João 2:1-25'));
});

test('notificationEngine: agenda convite e resgate de hoje se ainda não leu e tem ofensiva ativa', () => {
  const now = new Date(2026, 11, 17, 7, 0, 0); // 07:00
  const schedule = buildNotificationSchedule({
    now,
    completedToday: false,
    currentStreak: 3,
    streakFreezes: 0,
    reminderEnabled: true,
    reminderTime: '07:30',
    riskAlertEnabled: true,
    nextLesson: { title: 'Nascer de novo', referenceLabel: 'João 3:1-36' },
  });

  const today = schedule.filter((n) => n.dayOffset === 0);
  assert.equal(today.length, 2);
  assert.equal(today[0].kind, 'daily_invite');
  assert.equal(today[1].kind, 'streak_rescue');
  assert.equal(today[1].fireAt.getHours(), 21);
  assert.equal(today[1].fireAt.getMinutes(), 30);
  assert.ok(today[1].title.includes('meia-noite'));
});

test('notificationEngine: desabilitado retorna lista vazia e horários de resgate/shift funcionam', () => {
  const empty = buildNotificationSchedule({
    now: new Date(2026, 11, 17, 9, 0, 0),
    completedToday: false,
    currentStreak: 5,
    streakFreezes: 1,
    reminderEnabled: false,
    reminderTime: '07:30',
    riskAlertEnabled: true,
    nextLesson: null,
  });
  assert.equal(empty.length, 0);
  assert.deepEqual(getRiskAlertTime(7, 30), { hour: 21, minute: 30 });
  assert.deepEqual(getRiskAlertTime(20, 30), { hour: 22, minute: 0 });
  assert.equal(getRiskAlertTime(21, 30), null);
  assert.equal(shiftTimeMinutes('20:30', 30), '21:00');
  assert.equal(shiftTimeMinutes('00:00', -30), '23:30');
});

test('notificationEngine: usa mensagens pré-geradas sob medida da lição quando presentes', () => {
  const schedule = buildNotificationSchedule({
    now: new Date(2026, 11, 17, 10, 0, 0),
    completedToday: false,
    currentStreak: 2,
    streakFreezes: 1,
    reminderEnabled: true,
    reminderTime: '20:30',
    riskAlertEnabled: true,
    nextLesson: {
      title: 'O primeiro sinal e o verdadeiro Templo',
      referenceLabel: 'João 2:1-25',
      notifications: {
        daily_title: '📖 Água transformada em Caná',
        daily_body: 'Descubra o primeiro sinal de Jesus em João 2.',
        reengage_title: '✝️ O que é o verdadeiro Templo?',
        reengage_body: 'Volte para João 2 em 10 minutinhos.',
      },
    },
  });

  const todayInvite = schedule.find((n) => n.id === 'daily-0');
  const day4 = schedule.find((n) => n.id === 'reengage-4');
  assert.equal(todayInvite?.title, '📖 Água transformada em Caná');
  assert.equal(todayInvite?.body, 'Descubra o primeiro sinal de Jesus em João 2.');
  assert.equal(day4?.title, '✝️ O que é o verdadeiro Templo?');
  assert.equal(day4?.body, 'Volte para João 2 em 10 minutinhos.');
});

test('contentSyncEngine: compara semver e filtra trilhas por versão e min_app_version', () => {
  assert.ok(compareSemver('1.2.0', '1.0.0') > 0);
  assert.equal(compareSemver('1.0.0', '1.0.0'), 0);
  assert.ok(compareSemver('1.0.0', '2.0.0') < 0);

  assert.equal(isCompatibleWithApp('1.0.0', '1.0.0'), true);
  assert.equal(isCompatibleWithApp('1.1.0', '1.0.0'), false);

  const toDownload = computeTrailsToDownload(
    [
      {
        id: 'quem-e-jesus-joao',
        version: 1,
        min_app_version: '1.0.0',
        file: 'quem-e-jesus-joao.json',
        category: 'main_path',
        order_in_main_path: 1,
        title: 'Quem é Jesus?',
        subtitle: 'João 1-7',
        season_start_mmdd: null,
        season_end_mmdd: null,
        theme_color: '#6E4730',
        lesson_count: 7,
      },
      {
        id: 'quem-e-jesus-joao-p2',
        version: 1,
        min_app_version: '1.0.0',
        file: 'quem-e-jesus-joao-p2.json',
        category: 'main_path',
        order_in_main_path: 2,
        title: 'Quem é Jesus? (Parte 2)',
        subtitle: 'João 8-14',
        season_start_mmdd: null,
        season_end_mmdd: null,
        theme_color: '#6E4730',
        lesson_count: 7,
      },
      {
        id: 'trilha-futura-v2',
        version: 1,
        min_app_version: '2.0.0',
        file: 'trilha-futura-v2.json',
        category: 'seasonal',
        order_in_main_path: null,
        title: 'Só no app v2',
        subtitle: 'Requer recursos v2',
        season_start_mmdd: null,
        season_end_mmdd: null,
        theme_color: '#6E4730',
        lesson_count: 5,
      },
    ],
    { 'quem-e-jesus-joao': 1 },
    '1.0.0'
  );

  // Ignora quem-e-jesus-joao (já v1) e trilha-futura-v2 (min_app_version 2.0.0)
  assert.deepEqual(
    toDownload.map((t) => t.id),
    ['quem-e-jesus-joao-p2']
  );
});

test('contentSyncEngine: mergeTrailCatalogs prioriza versão maior e rejeita bundle draft/inválido', () => {
  const makeTrail = (id: string, version: number, order: number): TrailBundle => ({
    id,
    version,
    category: 'main_path',
    order_in_main_path: order,
    title: `Trilha ${id} v${version}`,
    subtitle: 'Subtítulo',
    season_start_mmdd: null,
    season_end_mmdd: null,
    theme_color: '#6E4730',
    review_status: 'approved',
    lessons: [
      {
        id: `${id}-d1`,
        day_number: 1,
        title: 'Dia 1',
        estimated_minutes: 10,
        context_intro: 'Introdução',
        christ_connection: 'Conexão com Cristo',
        passage: {
          translation_id: 'blivre',
          reference_label: 'João 1:1-1',
          book_code: 'JHN',
          chapter: 1,
          verse_start: 1,
          verse_end: 1,
          verses: [{ number: 1, text: 'No princípio era a Palavra.' }],
        },
        questions: [
          {
            id: `${id}-d1-q1`,
            type: 'true_false',
            prompt: 'Teste?',
            options: ['Verdadeiro', 'Falso'],
            correct_index: 0,
            verse_reference: 'João 1:1',
            explanation: 'Explicação',
          },
        ],
      },
    ],
  });

  const bundled = [makeTrail('t1', 1, 1)];
  const cached = [makeTrail('t1', 2, 1), makeTrail('t2', 1, 2)];

  const merged = mergeTrailCatalogs(bundled, cached);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].id, 't1');
  assert.equal(merged[0].version, 2);
  assert.equal(merged[1].id, 't2');

  assert.equal(isValidTrailBundle(merged[0]), true);
  assert.equal(isValidTrailBundle({ ...merged[0], review_status: 'draft' }), false);
  assert.equal(isValidTrailBundle({ id: 'quebrado' }), false);
});

test('cloudSyncEngine: primeira sincronização sobe progresso local sem perder nada', () => {
  const localProfile = makeProfile({
    current_streak: 4,
    longest_streak: 4,
    total_xp: 175,
    last_completed_local_date: '2026-12-22',
    streak_anchor_local_date: '2026-12-22',
  });
  const localComp = {
    id: 'comp-1',
    trail_id: 'quem-e-jesus-joao',
    trail_category: 'main_path' as const,
    lesson_id: 'joao-d1',
    completed_local_date: '2026-12-22',
    completed_at_utc: '2026-12-22T12:00:00.000Z',
    first_try_correct_count: 10,
    xp_earned: 50,
    is_first_completion: true,
    synced_at: null,
  };

  const res = mergeCloudAndLocalProgress(
    { profile: localProfile, completions: [localComp], streakEvents: [] },
    { profile: null, completions: [], streakEvents: [] },
    'remote-uid-1',
    '2026-12-22T15:00:00.000Z',
    'Ian Bezerra'
  );

  assert.equal(res.mergedProfile.remote_user_id, 'remote-uid-1');
  assert.equal(res.mergedProfile.display_name, 'Ian Bezerra');
  assert.equal(res.mergedProfile.avatar_type, 'initials');
  assert.equal(res.mergedProfile.avatar_value, null);
  assert.equal(res.mergedProfile.current_streak, 4);
  assert.equal(res.mergedProfile.total_xp, 175);
  assert.equal(res.completionsToUpload.length, 1);
  assert.equal(res.completionsToUpload[0].user_id, 'remote-uid-1');
  assert.equal(res.profileToUpload.user_id, 'remote-uid-1');
  assert.equal(res.profileToUpload.display_name, 'Ian Bezerra');
});

test('cloudSyncEngine: restaura progresso remoto em celular novo e mescla dois aparelhos offline', () => {
  const freshLocal = makeProfile({
    current_streak: 0,
    longest_streak: 0,
    total_xp: 0,
    last_completed_local_date: null,
  });

  const remoteProfile = {
    user_id: 'remote-uid-2',
    display_name: 'Ian',
    avatar_type: 'preset' as const,
    avatar_value: 'flame',
    current_streak: 9,
    longest_streak: 14,
    streak_freezes: 2,
    days_toward_next_freeze: 3,
    total_xp: 480,
    last_completed_local_date: '2026-12-21',
    streak_anchor_local_date: '2026-12-21',
    last_completed_at_utc: '2026-12-21T20:00:00.000Z',
    updated_at: '2026-12-21T20:00:00.000Z',
  };

  const remoteComp = {
    id: 'comp-remote-1',
    user_id: 'remote-uid-2',
    trail_id: 'quem-e-jesus-joao',
    trail_category: 'main_path' as const,
    lesson_id: 'joao-d1',
    completed_local_date: '2026-12-21',
    completed_at_utc: '2026-12-21T20:00:00.000Z',
    first_try_correct_count: 9,
    xp_earned: 45,
    is_first_completion: true,
  };

  // Caso 1: celular novo restaura tudo da nuvem
  const restored = mergeCloudAndLocalProgress(
    { profile: freshLocal, completions: [], streakEvents: [] },
    { profile: remoteProfile, completions: [remoteComp], streakEvents: [] },
    'remote-uid-2',
    '2026-12-22T10:00:00.000Z'
  );
  assert.equal(restored.mergedProfile.current_streak, 9);
  assert.equal(restored.mergedProfile.longest_streak, 14);
  assert.equal(restored.mergedProfile.total_xp, 480);
  assert.equal(restored.mergedProfile.avatar_type, 'preset');
  assert.equal(restored.mergedProfile.avatar_value, 'flame');
  assert.equal(restored.mergedCompletions.length, 1);
  assert.equal(restored.completionsToUpload.length, 0);

  // Caso 2: dois aparelhos com leituras offline -> une lições e mantém maior recorde e data mais recente
  const activeLocal = makeProfile({
    current_streak: 10,
    longest_streak: 10,
    total_xp: 530,
    last_completed_local_date: '2026-12-22',
    streak_anchor_local_date: '2026-12-22',
  });
  const localNewComp = {
    id: 'comp-local-2',
    trail_id: 'quem-e-jesus-joao',
    trail_category: 'main_path' as const,
    lesson_id: 'joao-d2',
    completed_local_date: '2026-12-22',
    completed_at_utc: '2026-12-22T09:00:00.000Z',
    first_try_correct_count: 10,
    xp_earned: 50,
    is_first_completion: true,
    synced_at: null,
  };
  const both = mergeCloudAndLocalProgress(
    { profile: activeLocal, completions: [localNewComp], streakEvents: [] },
    { profile: remoteProfile, completions: [remoteComp], streakEvents: [] },
    'remote-uid-2',
    '2026-12-22T10:00:00.000Z'
  );
  assert.equal(both.mergedCompletions.length, 2);
  assert.equal(both.completionsToUpload.length, 1);
  assert.equal(both.completionsToUpload[0].id, 'comp-local-2');
  assert.equal(both.mergedProfile.current_streak, 10);
  assert.equal(both.mergedProfile.longest_streak, 14); // preserva o recorde maior da nuvem!
  assert.equal(both.mergedProfile.total_xp, 530);

  // Caso 3: conta recém-logada com 0 leituras/0 XP altera avatar de iniciais para preset/foto
  const linkedZeroXpLocal = makeProfile({
    remote_user_id: 'remote-uid-new',
    avatar_type: 'preset',
    avatar_value: 'dove',
    updated_at: '2026-12-24T14:25:00.000Z',
  });
  const remoteInitialsOnly = {
    user_id: 'remote-uid-new',
    display_name: 'Maria',
    avatar_type: 'initials' as const,
    avatar_value: null,
    current_streak: 0,
    longest_streak: 0,
    streak_freezes: 1,
    days_toward_next_freeze: 0,
    total_xp: 0,
    last_completed_local_date: null,
    streak_anchor_local_date: null,
    last_completed_at_utc: null,
    updated_at: '2026-12-24T14:20:00.000Z',
  };
  const updatedZeroXp = mergeCloudAndLocalProgress(
    { profile: linkedZeroXpLocal, completions: [], streakEvents: [] },
    { profile: remoteInitialsOnly, completions: [], streakEvents: [] },
    'remote-uid-new',
    '2026-12-24T14:25:01.000Z'
  );
  assert.equal(updatedZeroXp.mergedProfile.avatar_type, 'preset');
  assert.equal(updatedZeroXp.mergedProfile.avatar_value, 'dove');
  assert.equal(updatedZeroXp.profileToUpload.avatar_type, 'preset');
  assert.equal(updatedZeroXp.profileToUpload.avatar_value, 'dove');
  assert.equal(updatedZeroXp.mergedProfile.updated_at, '2026-12-24T14:25:01.000Z');
});

test('cloudSyncEngine: detecta divergência ao logar (exceto quando local é 0) e aplica progresso puro da nuvem', () => {
  const zeroLocal = makeProfile();
  const remoteWithProgress = {
    user_id: 'uid-cloud',
    display_name: 'Ana',
    avatar_type: 'preset' as const,
    avatar_value: 'olive',
    current_streak: 5,
    longest_streak: 8,
    streak_freezes: 2,
    days_toward_next_freeze: 1,
    total_xp: 250,
    last_completed_local_date: '2026-12-23',
    streak_anchor_local_date: '2026-12-23',
    last_completed_at_utc: '2026-12-23T18:00:00.000Z',
    updated_at: '2026-12-23T18:00:00.000Z',
  };
  const remoteComp = {
    id: 'r-c1',
    user_id: 'uid-cloud',
    trail_id: 'quem-e-jesus-joao',
    trail_category: 'main_path' as const,
    lesson_id: 'joao-d1',
    completed_local_date: '2026-12-23',
    completed_at_utc: '2026-12-23T18:00:00.000Z',
    first_try_correct_count: 10,
    xp_earned: 50,
    is_first_completion: true,
  };

  // 1. Progresso local zerado -> NÃO pergunta conflito (aplica nuvem direto)
  assert.equal(hasLocalProgress({ profile: zeroLocal, completions: [], streakEvents: [] }), false);
  assert.equal(
    isCloudProgressDifferent(
      { profile: zeroLocal, completions: [], streakEvents: [] },
      { profile: remoteWithProgress, completions: [remoteComp], streakEvents: [] }
    ),
    false
  );

  // 2. Progresso local idêntico ao da nuvem -> NÃO pergunta conflito
  const matchingLocal = makeProfile({
    current_streak: 5,
    longest_streak: 8,
    total_xp: 250,
    last_completed_local_date: '2026-12-23',
  });
  const matchingComp = { ...remoteComp, synced_at: null };
  assert.equal(
    isCloudProgressDifferent(
      { profile: matchingLocal, completions: [matchingComp], streakEvents: [] },
      { profile: remoteWithProgress, completions: [remoteComp], streakEvents: [] }
    ),
    false
  );

  // 3. Progresso local > 0 e nuvem diferente -> DETECTA conflito
  const otherLocal = makeProfile({
    current_streak: 2,
    longest_streak: 2,
    total_xp: 100,
    last_completed_local_date: '2026-12-24',
  });
  assert.equal(
    isCloudProgressDifferent(
      { profile: otherLocal, completions: [], streakEvents: [] },
      { profile: remoteWithProgress, completions: [remoteComp], streakEvents: [] }
    ),
    true
  );

  // 4. Progresso local > 0 e nuvem zerada (conta nova ou perfil sem leituras) -> NÃO pergunta conflito (sobe local direto)
  assert.equal(hasRemoteProgress({ profile: null, completions: [], streakEvents: [] }), false);
  assert.equal(
    isCloudProgressDifferent(
      { profile: otherLocal, completions: [], streakEvents: [] },
      { profile: null, completions: [], streakEvents: [] }
    ),
    false
  );
  const emptyRemoteProfile = {
    ...remoteWithProgress,
    current_streak: 0,
    longest_streak: 0,
    total_xp: 0,
    last_completed_local_date: null,
    streak_anchor_local_date: null,
    last_completed_at_utc: null,
  };
  assert.equal(
    hasRemoteProgress({ profile: emptyRemoteProfile, completions: [], streakEvents: [] }),
    false
  );
  assert.equal(
    isCloudProgressDifferent(
      { profile: otherLocal, completions: [], streakEvents: [] },
      { profile: emptyRemoteProfile, completions: [], streakEvents: [] }
    ),
    false
  );

  // 5. Aplicar progresso puro da nuvem substitui totalmente os dados locais
  const replaced = buildCloudReplacementSnapshot(
    'local-id-1',
    { profile: remoteWithProgress, completions: [remoteComp], streakEvents: [] },
    'uid-cloud',
    '2026-12-24T15:00:00.000Z'
  );
  assert.equal(replaced.profile.total_xp, 250);
  assert.equal(replaced.profile.current_streak, 5);
  assert.equal(replaced.profile.avatar_type, 'preset');
  assert.equal(replaced.completions.length, 1);
  assert.equal(replaced.shouldUpsertRemoteProfile, false);

  // 6. Aplicar conta zerada da nuvem zera o progresso local sem subir lixo antigo
  const replacedZero = buildCloudReplacementSnapshot(
    'local-id-1',
    { profile: null, completions: [], streakEvents: [] },
    'uid-empty',
    '2026-12-24T15:00:00.000Z',
    'Maria'
  );
  assert.equal(replacedZero.profile.total_xp, 0);
  assert.equal(replacedZero.profile.current_streak, 0);
  assert.equal(replacedZero.profile.display_name, 'Maria');
  assert.equal(replacedZero.completions.length, 0);
  assert.equal(replacedZero.shouldUpsertRemoteProfile, true);
});

test('friendsEngine: normaliza código, calcula semana ISO, marcos e ordena ranking semanal por constância', () => {
  assert.equal(normalizeFriendCodeInput('7k4m'), 'BL-7K4M');
  assert.equal(normalizeFriendCodeInput('bl-7k4m'), 'BL-7K4M');
  assert.equal(normalizeFriendCodeInput(' BL7K4M '), 'BL-7K4M');
  assert.equal(
    buildFriendInviteUrl('7k4m'),
    'https://bibliolingo.com.br/convite/?code=BL-7K4M'
  );
  assert.ok(buildFriendShareMessage('7k4m').includes('https://bibliolingo.com.br/convite/?code=BL-7K4M'));

  // 2026-12-21 (segunda) e 2026-12-23 (quarta) estão na mesma semana ISO
  const weekMon = getIsoWeekKey('2026-12-21');
  const weekWed = getIsoWeekKey('2026-12-23');
  const weekPrevSun = getIsoWeekKey('2026-12-20');
  assert.equal(weekMon, weekWed);
  assert.notEqual(weekMon, weekPrevSun);

  const sampleTrail: TrailBundle = {
    id: 'quem-e-jesus-joao',
    version: 2,
    category: 'main_path',
    order_in_main_path: 1,
    title: 'Quem é Jesus?',
    subtitle: 'João',
    season_start_mmdd: null,
    season_end_mmdd: null,
    theme_color: '#6E4730',
    review_status: 'approved',
    lessons: [
      {
        id: 'joao-d1',
        day_number: 1,
        title: 'No princípio',
        estimated_minutes: 8,
        context_intro: 'Intro',
        christ_connection: 'Conexão',
        passage: {
          translation_id: 'blivre',
          reference_label: 'João 1:1-18',
          book_code: 'JHN',
          chapter: 1,
          verse_start: 1,
          verse_end: 18,
          verses: [{ number: 1, text: 'No princípio era a Palavra.' }],
        },
        questions: [],
      },
    ],
  };

  const completions = [
    {
      id: 'c1',
      trail_id: 'quem-e-jesus-joao',
      trail_category: 'main_path' as const,
      lesson_id: 'joao-d1',
      completed_local_date: '2026-12-21',
      completed_at_utc: '2026-12-21T12:00:00.000Z',
      first_try_correct_count: 10,
      xp_earned: 50,
      is_first_completion: true,
      synced_at: null,
    },
    {
      id: 'c2',
      trail_id: 'quem-e-jesus-joao',
      trail_category: 'main_path' as const,
      lesson_id: 'joao-d1',
      completed_local_date: '2026-12-23',
      completed_at_utc: '2026-12-23T12:00:00.000Z',
      first_try_correct_count: 9,
      xp_earned: 15,
      is_first_completion: false,
      synced_at: null,
    },
  ];

  const summary = computeProfileSocialSummary(completions, [sampleTrail], '2026-12-23');
  assert.equal(summary.unique_lessons_count, 1);
  assert.equal(summary.weekly_days_count, 2);
  assert.equal(summary.weekly_xp, 65);
  assert.deepEqual(summary.completed_dates, ['2026-12-21', '2026-12-23']);
  assert.equal(summary.current_trail_title, 'Quem é Jesus?');
  assert.equal(summary.current_lesson_label, 'João 1');

  const selfProfile = makeProfile({
    display_name: 'Ian',
    current_streak: 7,
    longest_streak: 7,
    total_xp: 220,
    last_completed_local_date: '2026-12-23',
  });
  const milestones = computeEarnedMilestones(selfProfile, completions, [sampleTrail]);
  assert.ok(milestones.some((m) => m.milestone_key === 'streak:3'));
  assert.ok(milestones.some((m) => m.milestone_key === 'streak:7'));
  assert.ok(milestones.some((m) => m.milestone_key === 'trail:quem-e-jesus-joao'));

  // Ranking prioriza dias lidos na semana (constância), mesmo com menos XP
  const ranking = buildWeeklyRanking(
    'me',
    selfProfile,
    summary,
    [
      {
        friendship_id: 'f1',
        user_id: 'u-ana',
        display_name: 'Ana',
        avatar_type: 'preset',
        avatar_value: 'olive',
        current_streak: 4,
        longest_streak: 10,
        total_xp: 300,
        unique_lessons_count: 6,
        last_completed_local_date: '2026-12-23',
        current_trail_title: 'Quem é Jesus?',
        current_lesson_label: 'João 6',
        weekly_key: weekWed,
        weekly_days_count: 3,
        weekly_xp: 45,
        duo: null,
      },
      {
        friendship_id: 'f2',
        user_id: 'u-lucas',
        display_name: 'Lucas',
        avatar_type: 'initials',
        avatar_value: null,
        current_streak: 1,
        longest_streak: 5,
        total_xp: 500,
        unique_lessons_count: 10,
        last_completed_local_date: '2026-12-20',
        current_trail_title: 'Atos',
        current_lesson_label: 'Atos 1',
        weekly_key: weekPrevSun, // semana passada -> zera na semana atual!
        weekly_days_count: 6,
        weekly_xp: 300,
        duo: null,
      },
    ],
    '2026-12-23'
  );

  assert.equal(ranking[0].display_name, 'Ana'); // 3 dias > 2 dias
  assert.equal(ranking[1].display_name, 'Ian'); // 2 dias
  assert.equal(ranking[2].display_name, 'Lucas'); // semana antiga zerada -> 0 dias
  assert.equal(ranking[2].weekly_days_count, 0);
});

test('achievementsEngine: segue regra de múltiplos de 100, 6 meses e anuais + concede freeze se < 2', () => {
  const streakDefs = generateStreakBadgeDefinitions(1000);
  const targetDays = streakDefs.map((d) => d.target);
  assert.deepEqual(targetDays, [
    7, 30, 100, 180, 200, 300, 365, 400, 500, 600, 700, 730, 800, 900, 1000,
  ]);

  // Verifica extensibilidade futura mantendo a mesma regra
  const expandedDays = generateStreakBadgeDefinitions(1200).map((d) => d.target);
  assert.ok(expandedDays.includes(1095)); // 3 anos
  assert.ok(expandedDays.includes(1100));
  assert.ok(expandedDays.includes(1200));

  // Regra de congelamento: concede +1 por medalha nova apenas se tiver < 2
  assert.equal(computeBadgeFreezeReward(0, 1), 1);
  assert.equal(computeBadgeFreezeReward(0, 3), 2);
  assert.equal(computeBadgeFreezeReward(1, 2), 1);
  assert.equal(computeBadgeFreezeReward(2, 2), 0);

  const badges = evaluateAchievements({
    profile: makeProfile({ current_streak: 180, longest_streak: 180, total_xp: 500 }),
    completions: [
      {
        id: 'c1',
        trail_id: 't1',
        trail_category: 'main_path',
        lesson_id: 'l1',
        completed_local_date: '2026-12-23',
        completed_at_utc: '2026-12-23T12:00:00.000Z',
        first_try_correct_count: 10,
        xp_earned: 50,
        is_first_completion: true,
        synced_at: null,
      },
    ],
    trails: [],
    maxDuoStreak: 7,
  });

  const unlockedIds = new Set(badges.filter((b) => b.unlocked).map((b) => b.id));
  assert.ok(unlockedIds.has('first_reading'));
  assert.ok(unlockedIds.has('perfect_quiz'));
  assert.ok(unlockedIds.has('streak_7'));
  assert.ok(unlockedIds.has('streak_30'));
  assert.ok(unlockedIds.has('streak_100'));
  assert.ok(unlockedIds.has('streak_180'));
  assert.ok(!unlockedIds.has('streak_200'));
  assert.ok(unlockedIds.has('duo_7'));
});

test('contentSyncEngine: extractCloudFlagsFromManifest aplica defaults e respeita botão de pânico', () => {
  const defaultFlags = extractCloudFlagsFromManifest({
    schema_version: 1,
    generated_at: '2026-12-24T00:00:00Z',
    trails: [],
  });
  assert.equal(defaultFlags.sync_enabled, true);
  assert.equal(defaultFlags.signup_enabled, true);
  assert.equal(defaultFlags.maintenance_message, null);

  const pausedFlags = extractCloudFlagsFromManifest({
    schema_version: 1,
    generated_at: '2026-12-24T00:00:00Z',
    cloud: {
      sync_enabled: false,
      signup_enabled: false,
      maintenance_message: '  Em manutenção programada  ',
    },
    trails: [],
  });
  assert.equal(pausedFlags.sync_enabled, false);
  assert.equal(pausedFlags.signup_enabled, false);
  assert.equal(pausedFlags.maintenance_message, 'Em manutenção programada');
});

test('toastPolicyEngine: limita a 2x/dia, aplica cooldown entre reaberturas e reseta no dia seguinte', () => {
  const day1 = '2026-12-28';
  const day2 = '2026-12-29';
  const t0800 = Date.parse('2026-12-28T11:00:00Z');
  const t0810 = t0800 + 10 * 60 * 1000;
  const t1159 = t0800 + DEFAULT_TOAST_COOLDOWN_MS - 60 * 1000;
  const t1205 = t0800 + DEFAULT_TOAST_COOLDOWN_MS + 5 * 60 * 1000;
  const t1800 = t1205 + DEFAULT_TOAST_COOLDOWN_MS + 60 * 60 * 1000;
  const tNextDay = Date.parse('2026-12-29T11:00:00Z');

  let history = parseToastHistory(null);
  assert.deepEqual(history, {});
  assert.deepEqual(parseToastHistory('{invalido'), {});

  // 1ª exibição do dia: liberada
  assert.equal(shouldShowToast(history, 'daily_reading', day1, t0800), true);
  history = recordToastShown(history, 'daily_reading', day1, t0800);

  // Fechou e reabriu 10min ou 3h59 depois: bloqueado pelo cooldown
  assert.equal(shouldShowToast(history, 'daily_reading', day1, t0810), false);
  assert.equal(shouldShowToast(history, 'daily_reading', day1, t1159), false);

  // Passou o cooldown (>4h): 2ª exibição liberada
  assert.equal(shouldShowToast(history, 'daily_reading', day1, t1205), true);
  history = recordToastShown(history, 'daily_reading', day1, t1205);

  // Mesmo passando mais de 4h depois da 2ª vez: bloqueado pelo limite máximo de 2x/dia
  assert.equal(shouldShowToast(history, 'daily_reading', day1, t1800), false);

  // Outro dia: volta a permitir e prune remove o registro antigo
  assert.equal(shouldShowToast(history, 'daily_reading', day2, tNextDay), true);
  history = recordToastShown(history, 'friend_activity', day2, tNextDay);
  assert.equal(history.daily_reading, undefined);
  assert.equal(history.friend_activity.countToday, 1);

  // Serialização e restauração do SQLite preservam contagem e cooldown
  const roundTripped = parseToastHistory(JSON.stringify(history));
  assert.equal(shouldShowToast(roundTripped, 'friend_activity', day2, tNextDay + 5000), false);

  // Se o objetivo já foi cumprido, nunca exibe mesmo na 1ª vez do dia
  assert.equal(
    shouldShowToast({}, 'daily_reading', day2, tNextDay, { isFulfilled: true }),
    false
  );
});

test('toastPolicyEngine: suprime toast sazonal se trilha foi concluída ou já lida hoje', () => {
  const seasonalTrail: TrailBundle = {
    id: 'advento',
    version: 1,
    min_app_version: '1.0.0',
    category: 'seasonal',
    title: 'Advento',
    subtitle: 'Promessa',
    theme_color: '#6E4730',
    season_start_mmdd: '12-01',
    season_end_mmdd: '12-31',
    lessons: [
      {
        id: 'adv-1',
        day_number: 1,
        title: 'Dia 1',
        estimated_minutes: 3,
        passage: {
          translation_id: 'blivre',
          book: 'Isaías',
          chapter: 9,
          verses_range: '1-7',
          reference_label: 'Isaías 9:1-7',
          verses: [{ number: 1, text: 'Texto' }],
        },
        questions: [],
      },
      {
        id: 'adv-2',
        day_number: 2,
        title: 'Dia 2',
        estimated_minutes: 3,
        passage: {
          translation_id: 'blivre',
          book: 'Lucas',
          chapter: 1,
          verses_range: '26-38',
          reference_label: 'Lucas 1:26-38',
          verses: [{ number: 26, text: 'Texto' }],
        },
        questions: [],
      },
    ],
  };

  const makeComp = (lessonId: string, localDate: string): LessonCompletion => ({
    id: `c-${lessonId}`,
    trail_id: 'advento',
    trail_category: 'seasonal',
    lesson_id: lessonId,
    completed_local_date: localDate,
    completed_at_utc: `${localDate}T12:00:00Z`,
    first_try_correct_count: 10,
    xp_earned: 50,
    is_first_completion: true,
    synced_at: null,
  });

  // Nenhuma conclusão: pendente e não cumprido
  assert.equal(pickPendingSeasonalTrail([seasonalTrail], [])?.id, 'advento');
  assert.equal(isSeasonalToastFulfilled(seasonalTrail, [], '2026-12-28'), false);

  // Leu dia 1 hoje: objetivo sazonal do dia já cumprido
  const readToday = [makeComp('adv-1', '2026-12-28')];
  assert.equal(isSeasonalToastFulfilled(seasonalTrail, readToday, '2026-12-28'), true);

  // Leu dia 1 ontem, mas falta dia 2: hoje volta a lembrar
  const readYesterday = [makeComp('adv-1', '2026-12-27')];
  assert.equal(pickPendingSeasonalTrail([seasonalTrail], readYesterday)?.id, 'advento');
  assert.equal(isSeasonalToastFulfilled(seasonalTrail, readYesterday, '2026-12-28'), false);

  // Concluiu todas as lições da sazonal: nunca mais aparece
  const allDone = [makeComp('adv-1', '2026-12-26'), makeComp('adv-2', '2026-12-27')];
  assert.equal(pickPendingSeasonalTrail([seasonalTrail], allDone), null);
  assert.equal(isSeasonalToastFulfilled(seasonalTrail, allDone, '2026-12-28'), true);
});
