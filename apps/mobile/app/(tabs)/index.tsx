import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AppIcon } from '@/src/components/AppIcon';
import { FootprintPathConnector } from '@/src/components/FootprintPathConnector';
import { SwipeableToast } from '@/src/components/SwipeableToast';
import { TactileButton } from '@/src/components/TactileButton';
import { TopStatsBar } from '@/src/components/TopStatsBar';
import { formatSeasonEndDatePtBR } from '@/src/domain/dateUtils';
import type { Lesson } from '@/src/domain/types';
import {
  filterActiveSeasonalTrails,
  filterMainPathTrails,
} from '@/src/services/contentService';
import {
  playBubbleSound,
  playStartReadingSound,
} from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

// Deslocamento horizontal formando um caminho fluido em S
const NODE_OFFSETS = [0, -60, -16, 56, 20, -54, 0];

// Exibe os toasts de boas-vindas apenas uma vez por dia/abertura (e permite aparecer se sync baixar sazonal ativa)
let lastDailyToastDate: string | null = null;
let lastSeasonalToastDate: string | null = null;

export default function MainMapScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();

  const profile = useAppStore((s) => s.profile);
  const completions = useAppStore((s) => s.completions);
  const trails = useAppStore((s) => s.trails);
  const todayLocal = useAppStore((s) => s.todayLocal);
  const streakNotice = useAppStore((s) => s.streakNotice);
  const dismissStreakNotice = useAppStore((s) => s.dismissStreakNotice);
  const contentUpdateBanner = useAppStore((s) => s.contentUpdateBanner);
  const dismissContentUpdateBanner = useAppStore((s) => s.dismissContentUpdateBanner);

  const mainTrails = useMemo(() => filterMainPathTrails(trails), [trails]);
  const activeSeasonal = useMemo(
    () => filterActiveSeasonalTrails(trails, todayLocal),
    [trails, todayLocal]
  );

  const completedLessonKeys = useMemo(() => {
    const set = new Set<string>();
    for (const c of completions) {
      set.add(`${c.trail_id}:${c.lesson_id}`);
    }
    return set;
  }, [completions]);

  // Sequência global do mapa principal para desbloqueio contínuo entre Trilha 1, Trilha 2, ...
  const { globalLessonIndexByKey, activeGlobalIndex } = useMemo(() => {
    const indexByKey = new Map<string, number>();
    let cursor = 0;
    let firstIncomplete = -1;

    for (const trail of mainTrails) {
      for (const lesson of trail.lessons) {
        const key = `${trail.id}:${lesson.id}`;
        indexByKey.set(key, cursor);
        if (firstIncomplete === -1 && !completedLessonKeys.has(key)) {
          firstIncomplete = cursor;
        }
        cursor += 1;
      }
    }

    return {
      globalLessonIndexByKey: indexByKey,
      activeGlobalIndex: firstIncomplete === -1 ? Math.max(0, cursor - 1) : firstIncomplete,
    };
  }, [mainTrails, completedLessonKeys]);

  const [openLessonKey, setOpenLessonKey] = useState<string | null>(null);
  const [showDailyToast, setShowDailyToast] = useState(false);
  const [showSeasonalToast, setShowSeasonalToast] = useState(false);
  const completedToday = profile?.last_completed_local_date === todayLocal;

  const primarySeasonal = activeSeasonal[0] ?? null;
  const seasonalEndDate = useMemo(
    () =>
      primarySeasonal
        ? formatSeasonEndDatePtBR(
            primarySeasonal.season_start_mmdd,
            primarySeasonal.season_end_mmdd,
            todayLocal
          )
        : null,
    [primarySeasonal, todayLocal]
  );

  useEffect(() => {
    if (mainTrails.length === 0) return;
    if (lastDailyToastDate !== todayLocal) {
      lastDailyToastDate = todayLocal;
      setShowDailyToast(true);
    }
  }, [mainTrails.length, todayLocal]);

  useEffect(() => {
    if (!primarySeasonal) return;
    if (lastSeasonalToastDate !== todayLocal) {
      lastSeasonalToastDate = todayLocal;
      setShowSeasonalToast(true);
    }
  }, [primarySeasonal, todayLocal]);

  const toggleNodePopover = (lessonKey: string) => {
    playBubbleSound();
    setOpenLessonKey((prev) => (prev === lessonKey ? null : lessonKey));
  };

  const openLesson = (trailId: string, lesson: Lesson) => {
    playStartReadingSound();
    setOpenLessonKey(null);
    router.push({
      pathname: '/lesson/[trailId]/[lessonId]/read',
      params: { trailId, lessonId: lesson.id },
    });
  };

  if (mainTrails.length === 0) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
        <Text style={{ color: palette.text, padding: 24 }}>
          Nenhuma trilha principal carregada.
        </Text>
      </SafeAreaView>
    );
  }

  const trailHeaderText = theme.isDark ? '#1A1512' : '#FBF8F2';
  const trailHeaderSub = theme.isDark
    ? 'rgba(26, 21, 18, 0.82)'
    : 'rgba(251, 248, 242, 0.88)';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <TopStatsBar />

      <View style={styles.bodyWrap}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {/* Aviso de novas trilhas baixadas em segundo plano */}
          {contentUpdateBanner && (
            <View
              style={[
                styles.noticeCard,
                {
                  borderRadius: 16,
                  backgroundColor: palette.successSoft,
                  borderColor: palette.success,
                },
              ]}
            >
              <View style={{ flex: 1, gap: 2 }}>
                <View style={styles.inlineTitleRow}>
                  <AppIcon name="sparkles" size={22} />
                  <Text
                    style={[
                      styles.noticeTitle,
                      { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                    ]}
                  >
                    Novidades no catálogo
                  </Text>
                </View>
                <Text
                  style={[
                    styles.noticeBody,
                    { color: palette.textMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {contentUpdateBanner}
                </Text>
              </View>
              <Pressable onPress={dismissContentUpdateBanner} style={styles.dismissBtn}>
                <Text
                  style={[
                    styles.dismissText,
                    { color: palette.text, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  OK
                </Text>
              </Pressable>
            </View>
          )}

          {/* Aviso de Freeze ou Reset de Ofensiva */}
          {streakNotice && (
            <View
              style={[
                styles.noticeCard,
                {
                  borderRadius: 16,
                  backgroundColor:
                    streakNotice.type === 'freeze_used'
                      ? palette.freezeSoft
                      : palette.warningSoft,
                  borderColor:
                    streakNotice.type === 'freeze_used' ? palette.freeze : palette.warning,
                },
              ]}
            >
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.inlineTitleRow}>
                  <AppIcon
                    name={streakNotice.type === 'freeze_used' ? 'freeze' : 'flame'}
                    size={22}
                  />
                  <Text
                    style={[
                      styles.noticeTitle,
                      { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                    ]}
                  >
                    {streakNotice.title}
                  </Text>
                </View>
                <Text
                  style={[
                    styles.noticeBody,
                    { color: palette.textMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {streakNotice.message}
                </Text>
              </View>
              <Pressable onPress={dismissStreakNotice} style={styles.dismissBtn}>
                <Text
                  style={[
                    styles.dismissText,
                    { color: palette.text, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  OK
                </Text>
              </Pressable>
            </View>
          )}

          {/* Renderização sequencial de TODAS as trilhas do Mapa Principal */}
        {mainTrails.map((trail, trailIdx) => {
          const completedCount = trail.lessons.filter((l) =>
            completedLessonKeys.has(`${trail.id}:${l.id}`)
          ).length;
          const trailAccent = theme.getTrailAccent(trail.theme_color, trail.theme_color_dark);
          const trailNumber = trail.order_in_main_path ?? trailIdx + 1;

          return (
            <View key={trail.id} style={styles.trailSection}>
              <View
                style={[
                  styles.trailHeader,
                  { backgroundColor: trailAccent, borderRadius: 16 },
                ]}
              >
                <Text
                  style={[
                    styles.trailKicker,
                    { color: trailHeaderSub, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  TRILHA {trailNumber} · MAPA PRINCIPAL
                </Text>
                <Text
                  style={[
                    styles.trailTitle,
                    { color: trailHeaderText, fontFamily: theme.fonts.headingBold },
                  ]}
                >
                  {trail.title}
                </Text>
                <Text
                  style={[
                    styles.trailSub,
                    { color: trailHeaderSub, fontFamily: theme.fonts.ui },
                  ]}
                >
                  {trail.subtitle}
                </Text>
                <View
                  style={[
                    styles.progressTrack,
                    {
                      backgroundColor: theme.isDark
                        ? 'rgba(26, 21, 18, 0.22)'
                        : 'rgba(255, 255, 255, 0.25)',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.progressFill,
                      {
                        backgroundColor: palette.gold,
                        width: `${(completedCount / trail.lessons.length) * 100}%`,
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.progressLabel,
                    { color: trailHeaderSub, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  {completedCount} de {trail.lessons.length} lições concluídas
                </Text>
              </View>

              {/* Mapa Visual Sinuoso da Trilha */}
              <View style={styles.mapContainer}>
                {trail.lessons.map((lesson, idx) => {
                  const lessonKey = `${trail.id}:${lesson.id}`;
                  const globalIdx = globalLessonIndexByKey.get(lessonKey) ?? 0;
                  const isCompleted = completedLessonKeys.has(lessonKey);
                  const isUnlocked = globalIdx <= activeGlobalIndex || isCompleted;
                  const isCurrent = globalIdx === activeGlobalIndex && !isCompleted;
                  const isOpen = openLessonKey === lessonKey;
                  const offset = NODE_OFFSETS[idx % NODE_OFFSETS.length];

                  const nodeBg = isCompleted
                    ? palette.nodeCompletedBg
                    : isCurrent
                    ? palette.primary
                    : palette.locked;
                  const nodeShadow = isCompleted
                    ? palette.nodeCompletedShadow
                    : isCurrent
                    ? palette.primaryShadow
                    : palette.lockedShadow;
                  const nodeTextColor = isCompleted
                    ? palette.nodeCompletedText
                    : isCurrent
                    ? palette.primaryOn
                    : palette.lockedText;
                  const popoverAccent = isCompleted
                    ? palette.nodeCompletedBg
                    : isUnlocked
                    ? palette.primary
                    : palette.border;

                  return (
                    <View key={lessonKey} style={styles.stepRow}>
                      <View
                        style={[styles.nodeWrapper, { transform: [{ translateX: offset }] }]}
                      >
                        {isCurrent && !isOpen && (
                          <View
                            style={[
                              styles.floatingTag,
                              {
                                backgroundColor: palette.surface,
                                borderColor: palette.primary,
                              },
                            ]}
                          >
                            <Text
                              maxFontSizeMultiplier={1.2}
                              style={[
                                styles.floatingTagText,
                                { color: palette.primary, fontFamily: theme.fonts.uiBold },
                              ]}
                            >
                              COMEÇAR
                            </Text>
                          </View>
                        )}

                        <View
                          style={[
                            styles.nodeHalo,
                            isCurrent
                              ? {
                                  backgroundColor: palette.nodeCurrentRing,
                                  padding: 7,
                                  borderRadius: 999,
                                }
                              : undefined,
                          ]}
                        >
                          <Pressable
                            onPress={() => toggleNodePopover(lessonKey)}
                            style={styles.nodePressable}
                          >
                            {({ pressed }) => (
                              <View style={styles.nodeStack}>
                                <View
                                  style={[
                                    styles.nodeBase,
                                    { backgroundColor: nodeShadow },
                                  ]}
                                />
                                <View
                                  style={[
                                    styles.nodeFace,
                                    {
                                      backgroundColor: nodeBg,
                                      borderColor: isOpen ? palette.text : nodeShadow,
                                      borderWidth: isOpen ? 2.5 : 1.5,
                                      transform: [{ translateY: pressed ? 4 : 0 }],
                                    },
                                  ]}
                                >
                                  {isCompleted ? (
                                    <Text
                                      style={[
                                        styles.nodeIcon,
                                        {
                                          color: nodeTextColor,
                                          fontFamily: theme.fonts.uiBold,
                                        },
                                      ]}
                                    >
                                      ✓
                                    </Text>
                                  ) : isUnlocked ? (
                                    <Text
                                      style={[
                                        styles.nodeIcon,
                                        {
                                          color: nodeTextColor,
                                          fontFamily: theme.fonts.uiBold,
                                        },
                                      ]}
                                    >
                                      {lesson.day_number}
                                    </Text>
                                  ) : (
                                    <AppIcon name="lock" size={28} />
                                  )}
                                </View>
                              </View>
                            )}
                          </Pressable>
                        </View>

                        <Text
                          style={[
                            styles.nodeLabel,
                            {
                              color: isUnlocked ? palette.text : palette.textMuted,
                              fontFamily: theme.fonts.uiSemiBold,
                            },
                          ]}
                          numberOfLines={2}
                        >
                          Dia {lesson.day_number}: {lesson.passage.reference_label}
                        </Text>
                      </View>

                      {isOpen && (
                        <Animated.View
                          entering={FadeInDown.duration(180)}
                          style={styles.popoverContainer}
                        >
                          <View
                            style={[
                              styles.popoverArrow,
                              {
                                backgroundColor: palette.surface,
                                borderTopColor: popoverAccent,
                                borderLeftColor: popoverAccent,
                                transform: [{ translateX: offset }, { rotate: '45deg' }],
                              },
                            ]}
                          />
                          <View
                            style={[
                              styles.popoverCard,
                              {
                                borderRadius: 16,
                                borderWidth: 1.5,
                                backgroundColor: palette.surface,
                                borderColor: popoverAccent,
                                shadowColor: palette.shadowColor,
                              },
                            ]}
                          >
                            <View style={styles.lessonMetaRow}>
                              <Text
                                style={[
                                  styles.lessonRef,
                                  {
                                    color: isUnlocked ? popoverAccent : palette.textMuted,
                                    fontFamily: theme.fonts.uiBold,
                                  },
                                ]}
                              >
                                DIA {lesson.day_number} ·{' '}
                                {lesson.passage.reference_label.toUpperCase()}
                              </Text>
                              <Pressable
                                onPress={() => setOpenLessonKey(null)}
                                hitSlop={8}
                                style={styles.popoverCloseBtn}
                              >
                                <Text
                                  style={[
                                    styles.popoverCloseText,
                                    { color: palette.textMuted },
                                  ]}
                                >
                                  ✕
                                </Text>
                              </Pressable>
                            </View>

                            <Text
                              style={[
                                styles.lessonTitle,
                                { color: palette.text, fontFamily: theme.fonts.headingBold },
                              ]}
                            >
                              {lesson.title}
                            </Text>
                            <Text
                              style={[
                                styles.lessonTime,
                                {
                                  color: palette.textMuted,
                                  fontFamily: theme.fonts.uiMedium,
                                },
                              ]}
                            >
                              ~{lesson.estimated_minutes} min · {lesson.questions.length}{' '}
                              perguntas
                            </Text>
                            <Text
                              style={[
                                styles.lessonIntro,
                                { color: palette.textMuted, fontFamily: theme.fonts.ui },
                              ]}
                            >
                              {isUnlocked
                                ? lesson.context_intro
                                : 'Conclua a leitura anterior da trilha para desbloquear este dia.'}
                            </Text>

                            <TactileButton
                              label={
                                !isUnlocked
                                  ? 'Bloqueada'
                                  : isCompleted
                                  ? 'Reler e praticar novamente'
                                  : 'Iniciar leitura do dia'
                              }
                              variant={isCompleted ? 'success' : 'primary'}
                              disabled={!isUnlocked}
                              onPress={() => openLesson(trail.id, lesson)}
                            />
                          </View>
                        </Animated.View>
                      )}

                      {idx < trail.lessons.length - 1 && (
                        <FootprintPathConnector
                          fromOffset={offset}
                          toOffset={NODE_OFFSETS[(idx + 1) % NODE_OFFSETS.length]}
                          isCompleted={isCompleted}
                          segmentIndex={globalIdx}
                        />
                      )}
                    </View>
                  );
                })}
              </View>
            </View>
          );
        })}
        </ScrollView>

        {/* Notificações flutuantes em sobreposição ao abrir o app */}
        {(showDailyToast || (showSeasonalToast && primarySeasonal)) && (
          <View pointerEvents="box-none" style={styles.toastOverlay}>
            {showDailyToast && (
              <SwipeableToast
                durationMs={5000}
                entryDelayMs={140}
                accentColor={completedToday ? palette.success : palette.primary}
                cardStyle={{
                  backgroundColor: completedToday ? palette.successSoft : palette.surface,
                  borderColor: completedToday ? palette.success : palette.border,
                  shadowColor: palette.shadowColor,
                }}
                onDismiss={() => setShowDailyToast(false)}
              >
                <AppIcon name={completedToday ? 'check_badge' : 'book'} size={30} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.dailyTitle,
                      { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                    ]}
                  >
                    {completedToday
                      ? 'Leitura de hoje concluída!'
                      : 'Sua leitura diária está te esperando'}
                  </Text>
                  <Text
                    style={[
                      styles.dailySub,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                    numberOfLines={2}
                  >
                    {completedToday
                      ? 'Ofensiva garantida hoje. Você pode seguir na trilha ou ver uma sazonal.'
                      : 'Conclua uma leitura hoje para somar +1 dia na sua ofensiva.'}
                  </Text>
                </View>
              </SwipeableToast>
            )}

            {showSeasonalToast && primarySeasonal && (
              <SwipeableToast
                durationMs={7000}
                entryDelayMs={320}
                accentColor={palette.gold}
                cardStyle={{
                  backgroundColor: palette.seasonalSoft,
                  borderColor: palette.gold,
                  shadowColor: palette.shadowColor,
                }}
                onPress={() => {
                  playBubbleSound();
                  router.push('/(tabs)/seasonal');
                }}
                onDismiss={() => setShowSeasonalToast(false)}
              >
                <AppIcon name="sparkles" size={28} />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.seasonalKicker,
                      { color: palette.seasonal, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    {seasonalEndDate
                      ? `Trilha Sazonal disponível até ${seasonalEndDate}`
                      : 'Trilha Sazonal disponível'}
                  </Text>
                  <Text
                    style={[
                      styles.seasonalTitle,
                      { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                    ]}
                    numberOfLines={1}
                  >
                    {primarySeasonal.title}
                  </Text>
                </View>
                <Text style={[styles.seasonalArrow, { color: palette.seasonal }]}>→</Text>
              </SwipeableToast>
            )}
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  bodyWrap: {
    flex: 1,
    position: 'relative',
  },
  toastOverlay: {
    position: 'absolute',
    top: 10,
    left: 16,
    right: 16,
    zIndex: 20,
    gap: 8,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 44,
    gap: 16,
  },
  trailSection: {
    gap: 12,
  },
  noticeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderWidth: 1.5,
    gap: 12,
  },
  inlineTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  noticeTitle: { fontSize: 15, fontWeight: '800', flexShrink: 1 },
  noticeBody: { fontSize: 13, lineHeight: 19 },
  dismissBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  dismissText: { fontWeight: '800', fontSize: 13 },
  dailyTitle: { fontSize: 14.5, fontWeight: '800' },
  dailySub: { fontSize: 12.5, lineHeight: 17.5, marginTop: 2 },
  seasonalKicker: { fontSize: 12, fontWeight: '700' },
  seasonalTitle: { fontSize: 15, fontWeight: '700', marginTop: 2 },
  seasonalArrow: { fontSize: 20, fontWeight: '800' },
  trailHeader: {
    padding: 20,
    gap: 6,
  },
  trailKicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  trailTitle: {
    fontSize: 25,
    fontWeight: '800',
  },
  trailSub: {
    fontSize: 14,
    lineHeight: 20,
  },
  progressTrack: {
    height: 7,
    borderRadius: 999,
    marginTop: 10,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  mapContainer: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 4,
  },
  stepRow: {
    width: '100%',
    alignItems: 'center',
  },
  nodeWrapper: {
    alignItems: 'center',
    width: 180,
    gap: 8,
  },
  nodeHalo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  popoverContainer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 12,
  },
  popoverArrow: {
    width: 14,
    height: 14,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
    marginBottom: -8,
    zIndex: 2,
  },
  popoverCard: {
    width: '100%',
    padding: 18,
    gap: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  popoverCloseBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  popoverCloseText: {
    fontSize: 16,
    fontWeight: '700',
  },
  floatingTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  floatingTagText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  nodePressable: {
    width: 68,
    height: 73,
  },
  nodeStack: {
    width: 68,
    height: 73,
  },
  nodeBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 68,
    borderRadius: 34,
  },
  nodeFace: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeIcon: {
    fontSize: 23,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  nodeLabel: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  lessonMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  lessonRef: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  lessonTime: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  lessonTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  lessonIntro: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 4,
  },
});
