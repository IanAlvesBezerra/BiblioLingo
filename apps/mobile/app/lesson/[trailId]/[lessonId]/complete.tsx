import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppIcon } from '@/src/components/AppIcon';
import { BadgeMedal } from '@/src/components/BadgeMedal';
import { TactileButton } from '@/src/components/TactileButton';
import {
  DEFAULT_REMINDER_TIME,
  REMINDER_PRESETS,
} from '@/src/domain/notificationEngine';
import { getLevelProgress } from '@/src/domain/xpEngine';
import { getLessonByIds } from '@/src/services/contentService';
import { requestNotificationPermission } from '@/src/services/notifications';
import { playBubbleSound, playCompleteJingle } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export default function CompleteLessonScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const { trailId, lessonId } = useLocalSearchParams<{
    trailId: string;
    lessonId: string;
  }>();

  const summary = useAppStore((s) => s.lastCompletionSummary);
  const profile = useAppStore((s) => s.profile);
  const settings = useAppStore((s) => s.settings);
  const trails = useAppStore((s) => s.trails);
  const updateSetting = useAppStore((s) => s.updateSetting);

  const [chosenTime, setChosenTime] = useState(
    settings.reminder_time || DEFAULT_REMINDER_TIME
  );
  const [activatedTime, setActivatedTime] = useState<string | null>(null);

  const data = useMemo(
    () => (trailId && lessonId ? getLessonByIds(trailId, lessonId, trails) : undefined),
    [trailId, lessonId, trails]
  );

  const levelInfo = getLevelProgress(profile?.total_xp ?? 0);
  const showReminderPrompt =
    !settings.reminder_enabled &&
    !settings.notification_prompt_dismissed &&
    !activatedTime;

  useEffect(() => {
    playCompleteJingle();
  }, []);

  const handleEnableReminders = async () => {
    const granted = await requestNotificationPermission();
    if (!granted) {
      Alert.alert(
        'Permissão de notificação',
        'Você pode ativar as notificações quando quiser nas configurações do aparelho ou no seu Perfil.'
      );
      return;
    }
    playBubbleSound();
    await updateSetting('reminder_time', chosenTime);
    await updateSetting('reminder_enabled', true);
    await updateSetting('notification_prompt_dismissed', true);
    setActivatedTime(chosenTime);
  };

  const handleDismissPrompt = () => {
    updateSetting('notification_prompt_dismissed', true);
  };

  const goHome = () => {
    if (data?.trail.category === 'seasonal') {
      router.replace('/(tabs)/seasonal');
    } else {
      router.replace('/(tabs)');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Animated.View entering={FadeInUp.duration(260)} style={styles.hero}>
          <View
            style={[
              styles.heroHalo,
              {
                backgroundColor: palette.nodeCurrentRing,
                borderColor: palette.gold,
                borderWidth: 1,
              },
            ]}
          >
            <AppIcon name="olive" size={58} />
          </View>
          <Text
            style={[
              styles.heroTitle,
              { color: palette.text, fontFamily: theme.fonts.headingBold },
            ]}
          >
            Leitura concluída!
          </Text>
          {data && (
            <Text
              style={[
                styles.heroSub,
                { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
              ]}
            >
              {data.lesson.passage.reference_label} · {data.lesson.title}
            </Text>
          )}
        </Animated.View>

        {/* Nota Cristocêntrica */}
        {data && (
          <Animated.View
            entering={FadeInUp.delay(80).duration(260)}
            style={[
              styles.christCard,
              {
                borderRadius: 16,
                backgroundColor: palette.surface,
                borderColor: palette.gold,
                borderWidth: 1.5,
              },
            ]}
          >
            <View style={styles.christKickerRow}>
              <AppIcon name="cross" size={18} />
              <Text
                style={[
                  styles.christKicker,
                  {
                    color: palette.christAccent,
                    fontFamily: theme.fonts.uiBold,
                  },
                ]}
              >
                CRISTO NESTA LEITURA
              </Text>
            </View>
            <Text
              style={[
                styles.christBody,
                {
                  color: palette.text,
                  fontFamily: theme.fonts.readingItalic,
                  fontSize: 16.5,
                  textAlign: 'center',
                },
              ]}
            >
              {data.lesson.christ_connection}
            </Text>
          </Animated.View>
        )}

        {/* Métricas da Conclusão */}
        {summary && (
          <Animated.View
            entering={FadeInUp.delay(140).duration(260)}
            style={styles.statsRow}
          >
            <View
              style={[
                styles.statCard,
                {
                  borderRadius: 16,
                  backgroundColor: palette.streakSoft,
                  borderColor: palette.streak,
                },
              ]}
            >
              <AppIcon name="flame" size={34} />
              <Text
                style={[
                  styles.statValue,
                  { color: palette.streak, fontFamily: theme.fonts.uiBold },
                ]}
              >
                {summary.newStreak} {summary.newStreak === 1 ? 'dia' : 'dias'}
              </Text>
              <Text
                style={[
                  styles.statLabel,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                {summary.streakIncremented ? '+1 na ofensiva!' : 'Ofensiva ativa'}
              </Text>
            </View>

            <View
              style={[
                styles.statCard,
                {
                  borderRadius: 16,
                  backgroundColor: palette.xpSoft,
                  borderColor: palette.xpBar,
                },
              ]}
            >
              <AppIcon name="xp" size={34} />
              <Text
                style={[
                  styles.statValue,
                  { color: palette.xp, fontFamily: theme.fonts.uiBold },
                ]}
              >
                +{summary.xpBreakdown.totalXp} XP
              </Text>
              <Text
                style={[
                  styles.statLabel,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Precisão {summary.firstTryCorrectCount}/{summary.totalQuestions}
              </Text>
            </View>
          </Animated.View>
        )}

        {/* Medalhas desbloqueadas nesta leitura */}
        {summary && summary.newlyUnlockedBadges.length > 0 && (
          <Animated.View
            entering={FadeInUp.delay(170).duration(260)}
            style={[
              styles.badgeUnlockCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.gold,
              },
            ]}
          >
            <Text
              style={[
                styles.badgeUnlockTitle,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              {summary.newlyUnlockedBadges.length === 1
                ? 'Nova conquista desbloqueada!'
                : `${summary.newlyUnlockedBadges.length} novas conquistas desbloqueadas!`}
            </Text>
            <View style={styles.badgeUnlockRow}>
              {summary.newlyUnlockedBadges.map((badge) => (
                <View key={badge.id} style={styles.badgeUnlockItem}>
                  <BadgeMedal
                    visualKind={badge.visualKind}
                    unlocked
                    numericTag={badge.numericTag}
                    size={62}
                  />
                  <Text
                    style={[
                      styles.badgeUnlockName,
                      { color: palette.text, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    {badge.title}
                  </Text>
                </View>
              ))}
            </View>
          </Animated.View>
        )}

        {summary?.earnedNewFreeze && (
          <View
            style={[
              styles.freezeReward,
              { backgroundColor: palette.freezeSoft, borderColor: palette.freeze },
            ]}
          >
            <AppIcon name="freeze" size={28} />
            <Text
              style={[
                styles.freezeRewardText,
                { color: palette.freeze, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              {summary.freezesGrantedByBadges > 0
                ? `Bônus de conquista! Você ganhou +${summary.freezesGrantedByBadges} Congelamento de Ofensiva!`
                : 'Parabéns! Você completou 7 dias seguidos e ganhou +1 Congelamento de Ofensiva!'}
            </Text>
          </View>
        )}

        {/* Barra de Nível */}
        <View
          style={[
            styles.levelCard,
            {
              borderRadius: 16,
              borderWidth: 1,
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <View style={styles.levelRow}>
            <Text
              style={[
                styles.levelTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              Nível {levelInfo.level} · {levelInfo.title}
            </Text>
            <Text
              style={[
                styles.levelXp,
                { color: palette.xp, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {levelInfo.currentLevelXp}/{levelInfo.xpForNextLevel} XP
            </Text>
          </View>
          <View style={[styles.track, { backgroundColor: palette.surfaceMuted }]}>
            <View
              style={[
                styles.fill,
                {
                  backgroundColor: palette.xpBar,
                  width: `${Math.round(levelInfo.progressRatio * 100)}%`,
                },
              ]}
            />
          </View>
        </View>

        {/* Convite de Notificação Diária (após a 1ª leitura) */}
        {showReminderPrompt && (
          <Animated.View
            entering={FadeInUp.delay(200).duration(260)}
            style={[
              styles.reminderCard,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={styles.reminderTitleRow}>
              <AppIcon name="bell" size={23} />
              <Text
                style={[
                  styles.reminderTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Proteja sua ofensiva
              </Text>
            </View>
            <Text
              style={[
                styles.reminderSub,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Escolha o melhor momento do seu dia para um lembrete gentil (se você já tiver
              lido, ele não dispara):
            </Text>

            <View style={styles.presetRow}>
              {REMINDER_PRESETS.map((p) => {
                const active = chosenTime === p.time;
                return (
                  <Pressable
                    key={p.time}
                    onPress={() => {
                      playBubbleSound();
                      setChosenTime(p.time);
                    }}
                    style={[
                      styles.presetChip,
                      {
                        backgroundColor: active
                          ? palette.primarySoft
                          : palette.surfaceMuted,
                        borderColor: active ? palette.primary : palette.border,
                      },
                    ]}
                  >
                    <AppIcon name={p.icon} size={28} />
                    <Text
                      style={[
                        styles.presetTime,
                        {
                          color: active ? palette.primary : palette.text,
                          fontFamily: theme.fonts.uiBold,
                        },
                      ]}
                    >
                      {p.time}
                    </Text>
                    <Text
                      style={[
                        styles.presetLabel,
                        { color: palette.textMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      {p.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <TactileButton
              label={`Ativar lembrete às ${chosenTime}`}
              variant="primary"
              onPress={handleEnableReminders}
            />
            <Pressable onPress={handleDismissPrompt} style={styles.laterBtn}>
              <Text
                style={[
                  styles.laterText,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Agora não
              </Text>
            </Pressable>
          </Animated.View>
        )}

        {activatedTime && (
          <View
            style={[
              styles.activatedBanner,
              { backgroundColor: palette.successSoft, borderColor: palette.success },
            ]}
          >
            <Text
              style={[
                styles.activatedText,
                { color: palette.success, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              ✓ Lembrete diário ativado para às {activatedTime}! Você pode ajustar no Perfil
              quando quiser.
            </Text>
          </View>
        )}

        <View style={styles.ctaWrap}>
          <TactileButton label="Voltar ao mapa" variant="success" onPress={goHome} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    flexGrow: 1,
    padding: 22,
    justifyContent: 'center',
    gap: 18,
  },
  hero: { alignItems: 'center', gap: 8 },
  heroHalo: {
    width: 88,
    height: 88,
    borderRadius: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroEmoji: { fontSize: 48 },
  heroTitle: { fontSize: 28, fontWeight: '900' },
  heroSub: { fontSize: 14, textAlign: 'center' },
  christCard: {
    padding: 18,
    gap: 8,
  },
  christKickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  christKicker: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  christBody: { lineHeight: 25 },
  statsRow: { flexDirection: 'row', gap: 12 },
  statCard: {
    flex: 1,
    borderWidth: 1.5,
    padding: 16,
    alignItems: 'center',
    gap: 4,
  },
  statEmoji: { fontSize: 26 },
  statValue: { fontSize: 22, fontWeight: '900', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 12, fontWeight: '600', textAlign: 'center', fontVariant: ['tabular-nums'] },
  freezeReward: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 14,
  },
  freezeRewardText: { flex: 1, fontSize: 14, fontWeight: '700' },
  badgeUnlockCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    alignItems: 'center',
    gap: 12,
  },
  badgeUnlockTitle: {
    fontSize: 16,
    fontWeight: '800',
    textAlign: 'center',
  },
  badgeUnlockRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
  },
  badgeUnlockItem: {
    alignItems: 'center',
    gap: 8,
    maxWidth: 120,
  },
  badgeUnlockName: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  levelCard: {
    padding: 16,
    gap: 10,
  },
  levelRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  levelTitle: { fontSize: 15, fontWeight: '800' },
  levelXp: { fontSize: 13, fontWeight: '800', fontVariant: ['tabular-nums'] },
  track: { height: 10, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  reminderCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  reminderTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  reminderTitle: { fontSize: 17, fontWeight: '800', textAlign: 'center' },
  reminderSub: { fontSize: 13, lineHeight: 19, textAlign: 'center' },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetChip: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 2,
  },
  presetEmoji: { fontSize: 18 },
  presetTime: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  presetLabel: { fontSize: 11 },
  laterBtn: { paddingVertical: 4, alignItems: 'center' },
  laterText: { fontSize: 13 },
  activatedBanner: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
  },
  activatedText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  ctaWrap: { marginTop: 6 },
});
