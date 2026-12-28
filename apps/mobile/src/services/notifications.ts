import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';
import { toLocalDateString } from '@/src/domain/dateUtils';
import {
  buildNotificationSchedule,
  type NextLessonHint,
} from '@/src/domain/notificationEngine';
import type { AppSettings, LessonCompletion, UserProfile } from '@/src/domain/types';
import { getMainPathTrails } from '@/src/services/contentService';

const CHANNEL_ID = 'daily-reminders';
export const SOCIAL_CHANNEL_ID = 'social-friends';
let handlerConfigured = false;

export function configureNotificationHandler(): void {
  if (Platform.OS === 'web' || handlerConfigured) return;
  handlerConfigured = true;

  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldShowBanner: true,
        shouldShowList: true,
        shouldPlaySound: true,
        shouldSetBadge: false,
      }),
    });
  } catch {
    // Sem-op em ambientes sem suporte
  }
}

export async function ensureAndroidChannels(): Promise<void> {
  if (Platform.OS !== 'android') return;
  try {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Lembretes de leitura diária',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 180, 80, 180],
      lightColor: '#C89B54',
    });
    await Notifications.setNotificationChannelAsync(SOCIAL_CHANNEL_ID, {
      name: 'Amigos e lembretes',
      importance: Notifications.AndroidImportance.HIGH,
      vibrationPattern: [0, 160, 80, 160],
      lightColor: '#6E4730',
    });
  } catch {
    // Ignora caso não suportado
  }
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  configureNotificationHandler();
  await ensureAndroidChannels();

  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

export function findNextMainPathLesson(
  completions: LessonCompletion[]
): NextLessonHint | null {
  const completedKeys = new Set(
    completions.map((c) => `${c.trail_id}:${c.lesson_id}`)
  );
  const trails = getMainPathTrails();
  for (const trail of trails) {
    for (const lesson of trail.lessons) {
      if (!completedKeys.has(`${trail.id}:${lesson.id}`)) {
        return {
          title: lesson.title,
          referenceLabel: lesson.passage.reference_label,
          notifications: lesson.notifications,
        };
      }
    }
  }
  return null;
}

/**
 * Cancela todos os agendamentos anteriores e reagenda a janela limpa dos próximos 7 dias
 * com supressão imediata de hoje caso o usuário já tenha lido.
 */
export async function syncLocalNotifications(
  profile: UserProfile | null,
  completions: LessonCompletion[],
  settings: AppSettings
): Promise<number> {
  if (Platform.OS === 'web' || !profile) return 0;
  configureNotificationHandler();

  try {
    await Notifications.cancelAllScheduledNotificationsAsync();

    if (!settings.reminder_enabled) {
      return 0;
    }

    const perms = await Notifications.getPermissionsAsync();
    if (!perms.granted) {
      return 0;
    }

    await ensureAndroidChannels();

    const now = new Date();
    const todayLocal = toLocalDateString(now);
    const completedToday = profile.last_completed_local_date === todayLocal;
    const nextLesson = findNextMainPathLesson(completions);

    const planned = buildNotificationSchedule({
      now,
      completedToday,
      currentStreak: profile.current_streak,
      streakFreezes: profile.streak_freezes,
      reminderEnabled: settings.reminder_enabled,
      reminderTime: settings.reminder_time,
      riskAlertEnabled: settings.risk_alert_enabled,
      nextLesson,
    });

    for (const item of planned) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: item.title,
          body: item.body,
          sound: true,
          data: { kind: item.kind },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: item.fireAt,
          channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
        },
      });
    }

    return planned.length;
  } catch {
    return 0;
  }
}

/**
 * Envia uma notificação local de demonstração em 3 segundos para teste imediato no celular.
 */
export async function sendTestNotificationIn3s(
  completions: LessonCompletion[]
): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const granted = await requestNotificationPermission();
  if (!granted) return false;

  const nextLesson = findNextMainPathLesson(completions);
  const title =
    nextLesson?.notifications?.daily_title ??
    (nextLesson
      ? `📖 Hoje em ${nextLesson.referenceLabel}`
      : '📖 Hora da sua leitura diária');
  const body =
    nextLesson?.notifications?.daily_body ??
    (nextLesson
      ? `${nextLesson.title} — seus 10 minutinhos na Palavra estão prontos!`
      : 'Reserve alguns minutinhos hoje para sua leitura no BiblioLingo.');

  try {
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: true,
        data: { kind: 'test' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 3,
        channelId: Platform.OS === 'android' ? CHANNEL_ID : undefined,
      },
    });
    return true;
  } catch {
    return false;
  }
}
