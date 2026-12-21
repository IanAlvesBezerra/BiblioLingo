import type { LessonNotifications } from './types';

export type PlannedNotificationKind =
  | 'daily_invite'
  | 'streak_rescue'
  | 'reengage_day2'
  | 'reengage_day4'
  | 'reengage_day7';

export type ReminderPresetIcon = 'morning' | 'lunch' | 'moon';

export interface ReminderPreset {
  time: string;
  emoji: string;
  icon: ReminderPresetIcon;
  label: string;
  subtitle: string;
}

export const DEFAULT_REMINDER_TIME = '20:30';

export const REMINDER_PRESETS: ReminderPreset[] = [
  {
    time: '07:30',
    emoji: '☕',
    icon: 'morning',
    label: 'Manhã',
    subtitle: 'Começar na Palavra',
  },
  {
    time: '12:30',
    emoji: '🍽️',
    icon: 'lunch',
    label: 'Almoço',
    subtitle: 'Pausa no dia',
  },
  {
    time: '20:30',
    emoji: '🌙',
    icon: 'moon',
    label: 'Noite',
    subtitle: 'Encerrar com calma',
  },
];

export interface NextLessonHint {
  title: string;
  referenceLabel: string;
  notifications?: LessonNotifications;
}

export interface NotificationScheduleInput {
  now: Date;
  completedToday: boolean;
  currentStreak: number;
  streakFreezes: number;
  reminderEnabled: boolean;
  reminderTime: string | null;
  riskAlertEnabled: boolean;
  nextLesson: NextLessonHint | null;
}

export interface PlannedNotification {
  id: string;
  kind: PlannedNotificationKind;
  dayOffset: number;
  fireAt: Date;
  title: string;
  body: string;
}

export function parseTimeHHMM(timeStr: string | null | undefined): {
  hour: number;
  minute: number;
} {
  if (!timeStr) return { hour: 20, minute: 30 };
  const match = /^(\d{1,2}):(\d{2})$/.exec(timeStr.trim());
  if (!match) return { hour: 20, minute: 30 };
  const hour = Math.min(23, Math.max(0, Number.parseInt(match[1], 10)));
  const minute = Math.min(59, Math.max(0, Number.parseInt(match[2], 10)));
  return { hour, minute };
}

export function formatTimeHHMM(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

export function shiftTimeMinutes(timeStr: string | null | undefined, deltaMinutes: number): string {
  const { hour, minute } = parseTimeHHMM(timeStr);
  const total = (hour * 60 + minute + deltaMinutes + 24 * 60) % (24 * 60);
  const nextHour = Math.floor(total / 60);
  const nextMinute = total % 60;
  return formatTimeHHMM(nextHour, nextMinute);
}

/**
 * Calcula o horário do alerta de resgate de ofensiva à noite:
 * - Padrão: 21:30
 * - Se o lembrete principal for >= 20:00 e < 21:30: empurra para 22:00
 * - Se o lembrete principal for >= 21:30: retorna null para não colidir
 */
export function getRiskAlertTime(
  reminderHour: number,
  reminderMinute: number
): { hour: number; minute: number } | null {
  const reminderTotal = reminderHour * 60 + reminderMinute;
  if (reminderTotal >= 21 * 60 + 30) {
    return null;
  }
  if (reminderTotal >= 20 * 60) {
    return { hour: 22, minute: 0 };
  }
  return { hour: 21, minute: 30 };
}

function buildLocalDateAt(baseNow: Date, dayOffset: number, hour: number, minute: number): Date {
  return new Date(
    baseNow.getFullYear(),
    baseNow.getMonth(),
    baseNow.getDate() + dayOffset,
    hour,
    minute,
    0,
    0
  );
}

function buildDailyInviteCopy(
  dayOffset: number,
  currentStreak: number,
  nextLesson: NextLessonHint | null
): { title: string; body: string } {
  if (nextLesson?.notifications) {
    return {
      title: nextLesson.notifications.daily_title,
      body: nextLesson.notifications.daily_body,
    };
  }

  if (nextLesson) {
    if (dayOffset === 0) {
      return {
        title: `📖 Hoje em ${nextLesson.referenceLabel}`,
        body: `${nextLesson.title} — reserve alguns minutinhos para sua leitura de hoje.`,
      };
    }
    return {
      title: `📖 Próxima leitura: ${nextLesson.referenceLabel}`,
      body:
        currentStreak >= 2
          ? `Dia ${currentStreak + 1} da sua sequência! Descubra: ${nextLesson.title}.`
          : `${nextLesson.title} está esperando por você hoje.`,
    };
  }

  return {
    title: '📖 Hora da sua leitura diária',
    body:
      currentStreak >= 1
        ? `Continue sua sequência de ${currentStreak} dia(s) na Palavra hoje.`
        : 'Reserve 10 minutinhos hoje para sua leitura bíblica no BiblioLingo.',
  };
}

function buildStreakRescueCopy(
  streak: number,
  streakFreezes: number
): { title: string; body: string } {
  const dayLabel = streak === 1 ? '1 dia' : `${streak} dias`;
  if (streakFreezes > 0) {
    return {
      title: `🔥 Proteja sua ofensiva de ${dayLabel}`,
      body: 'Ainda dá tempo de ler hoje sem precisar gastar seu congelamento!',
    };
  }
  return {
    title: `🔥 Sua ofensiva de ${dayLabel} termina à meia-noite`,
    body: 'Faça sua leitura de hoje agora para não perder sua sequência!',
  };
}

/**
 * Gera a fila determinística dos próximos 7 dias de notificações locais:
 * - Supressão imediata de hoje se `completedToday === true`
 * - Camada 1: Convite diário dinâmico (com a próxima passagem real)
 * - Camada 2: Resgate de ofensiva noturno (21:30 / 22:00) se streak ativa
 * - Reengajamento gentil em Dia +2, +4 e +7 (e silêncio total depois!)
 */
export function buildNotificationSchedule(
  input: NotificationScheduleInput
): PlannedNotification[] {
  if (!input.reminderEnabled) {
    return [];
  }

  const { now, completedToday, currentStreak, streakFreezes, riskAlertEnabled, nextLesson } =
    input;
  const { hour, minute } = parseTimeHHMM(input.reminderTime);
  const riskTime = riskAlertEnabled ? getRiskAlertTime(hour, minute) : null;

  const planned: PlannedNotification[] = [];

  // 1) HOJE (dayOffset = 0): somente se ainda NÃO concluiu hoje
  if (!completedToday) {
    const todayInviteAt = buildLocalDateAt(now, 0, hour, minute);
    if (todayInviteAt.getTime() > now.getTime()) {
      const copy = buildDailyInviteCopy(0, currentStreak, nextLesson);
      planned.push({
        id: 'daily-0',
        kind: 'daily_invite',
        dayOffset: 0,
        fireAt: todayInviteAt,
        title: copy.title,
        body: copy.body,
      });
    }

    if (riskTime && currentStreak >= 1) {
      const todayRiskAt = buildLocalDateAt(now, 0, riskTime.hour, riskTime.minute);
      if (todayRiskAt.getTime() > now.getTime()) {
        const copy = buildStreakRescueCopy(currentStreak, streakFreezes);
        planned.push({
          id: 'rescue-0',
          kind: 'streak_rescue',
          dayOffset: 0,
          fireAt: todayRiskAt,
          title: copy.title,
          body: copy.body,
        });
      }
    }
  }

  // 2) AMANHÃ (dayOffset = 1): convite principal + resgate se houver ofensiva viva amanhã
  const tomorrowStreak =
    completedToday || streakFreezes >= 1 ? currentStreak : 0;
  const tomorrowFreezes = completedToday
    ? streakFreezes
    : Math.max(0, streakFreezes - 1);

  const tomorrowInviteAt = buildLocalDateAt(now, 1, hour, minute);
  const tomorrowCopy = buildDailyInviteCopy(1, tomorrowStreak, nextLesson);
  planned.push({
    id: 'daily-1',
    kind: 'daily_invite',
    dayOffset: 1,
    fireAt: tomorrowInviteAt,
    title: tomorrowCopy.title,
    body: tomorrowCopy.body,
  });

  if (riskTime && tomorrowStreak >= 1) {
    const tomorrowRiskAt = buildLocalDateAt(now, 1, riskTime.hour, riskTime.minute);
    const rescueCopy = buildStreakRescueCopy(tomorrowStreak, tomorrowFreezes);
    planned.push({
      id: 'rescue-1',
      kind: 'streak_rescue',
      dayOffset: 1,
      fireAt: tomorrowRiskAt,
      title: rescueCopy.title,
      body: rescueCopy.body,
    });
  }

  // 3) REENGAJAMENTO GENTIL (caso o usuário não abra o app nos dias seguintes)
  // Dia +2: aviso de congelamento ou convite leve
  const day2At = buildLocalDateAt(now, 2, hour, minute);
  const hadProtectedStreak = completedToday
    ? currentStreak >= 1 && streakFreezes >= 1
    : currentStreak >= 1 && streakFreezes >= 2;
  planned.push({
    id: 'reengage-2',
    kind: 'reengage_day2',
    dayOffset: 2,
    fireAt: day2At,
    title: hadProtectedStreak
      ? '🧊 Seu congelamento protegeu sua ofensiva'
      : '📖 Um capítulo por vez',
    body: hadProtectedStreak
      ? 'Volte hoje para continuar sua sequência na Palavra sem perder o ritmo!'
      : nextLesson
      ? `${nextLesson.referenceLabel} está pronto para quando você tiver alguns minutinhos.`
      : 'Que tal separar 10 minutinhos hoje para sua leitura bíblica?',
  });

  // Dia +4: curiosidade cristocêntrica sobre a próxima passagem (usa copy pré-gerado quando disponível)
  const day4At = buildLocalDateAt(now, 4, hour, minute);
  planned.push({
    id: 'reengage-4',
    kind: 'reengage_day4',
    dayOffset: 4,
    fireAt: day4At,
    title:
      nextLesson?.notifications?.reengage_title ??
      (nextLesson
        ? `✝️ O que ${nextLesson.referenceLabel} revela sobre Jesus?`
        : '✝️ Continue descobrindo Cristo nas Escrituras'),
    body:
      nextLesson?.notifications?.reengage_body ??
      (nextLesson
        ? `${nextLesson.title} — retome sua leitura exatamente de onde parou.`
        : 'Retome sua trilha no BiblioLingo com calma hoje.'),
  });

  // Dia +7: último convite acolhedor (e depois silêncio total até voltar!)
  const day7At = buildLocalDateAt(now, 7, hour, minute);
  planned.push({
    id: 'reengage-7',
    kind: 'reengage_day7',
    dayOffset: 7,
    fireAt: day7At,
    title: '🌿 Sem pressa, sem culpa',
    body: 'Guardamos exatamente onde você parou. Voltaremos a te lembrar quando você abrir o app.',
  });

  return planned;
}
