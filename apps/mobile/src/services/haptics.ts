import * as Haptics from 'expo-haptics';
import { Platform, Vibration } from 'react-native';

/**
 * Feedback háptico curto ao acertar uma pergunta.
 */
export function triggerCorrectHaptic(): void {
  if (Platform.OS === 'web') return;

  if (Platform.OS === 'android') {
    // Vibração rápida e nítida
    Vibration.vibrate(40);
    return;
  }

  Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
}

/**
 * Feedback háptico mais longo ao errar uma pergunta.
 */
export function triggerWrongHaptic(): void {
  if (Platform.OS === 'web') return;

  if (Platform.OS === 'android') {
    // Vibração claramente mais longa que a de acerto
    Vibration.vibrate(280);
    return;
  }

  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
}
