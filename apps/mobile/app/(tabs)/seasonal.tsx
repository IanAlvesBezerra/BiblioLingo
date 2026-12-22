import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AppIcon } from '@/src/components/AppIcon';
import { TactileButton } from '@/src/components/TactileButton';
import { TopStatsBar } from '@/src/components/TopStatsBar';
import { isSeasonActive } from '@/src/domain/dateUtils';
import type { TrailBundle } from '@/src/domain/types';
import { filterVisibleSeasonalTrails } from '@/src/services/contentService';
import { playBubbleSound, playStartReadingSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export default function SeasonalTrailsScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const completions = useAppStore((s) => s.completions);
  const trails = useAppStore((s) => s.trails);
  const todayLocal = useAppStore((s) => s.todayLocal);
  const [showPastSeasons, setShowPastSeasons] = useState(false);

  const completedSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of completions) {
      s.add(`${c.trail_id}:${c.lesson_id}`);
    }
    return s;
  }, [completions]);

  const { activeTrails, pastTrails } = useMemo(() => {
    const visible = filterVisibleSeasonalTrails(trails, todayLocal);
    const active: TrailBundle[] = [];
    const past: TrailBundle[] = [];

    for (const trail of visible) {
      if (isSeasonActive(trail.season_start_mmdd, trail.season_end_mmdd, todayLocal)) {
        active.push(trail);
      } else {
        past.push(trail);
      }
    }

    active.sort((a, b) => a.title.localeCompare(b.title));
    past.sort((a, b) => {
      const aStarted = a.lessons.some((l) => completedSet.has(`${a.id}:${l.id}`)) ? 1 : 0;
      const bStarted = b.lessons.some((l) => completedSet.has(`${b.id}:${l.id}`)) ? 1 : 0;
      if (aStarted !== bStarted) return bStarted - aStarted;
      return a.title.localeCompare(b.title);
    });

    return { activeTrails: active, pastTrails: past };
  }, [trails, todayLocal, completedSet]);

  const renderTrailCard = (trail: TrailBundle, activeNow: boolean) => {
    const completedCount = trail.lessons.filter((l) =>
      completedSet.has(`${trail.id}:${l.id}`)
    ).length;
    const accent = theme.getTrailAccent(
      trail.theme_color || palette.seasonal,
      trail.theme_color_dark || palette.seasonal
    );

    return (
      <View
        key={trail.id}
        style={[
          styles.trailCard,
          {
            borderRadius: 16,
            borderWidth: 1,
            backgroundColor: palette.surface,
            borderColor: palette.border,
          },
        ]}
      >
        <View style={styles.badgeRow}>
          <View
            style={[
              styles.badge,
              {
                backgroundColor: activeNow
                  ? palette.seasonalSoft
                  : palette.surfaceMuted,
                borderColor: activeNow ? palette.gold : 'transparent',
                borderWidth: activeNow ? 1 : 0,
              },
            ]}
          >
            {activeNow && <AppIcon name="sparkles" size={17} />}
            <Text
              style={[
                styles.badgeText,
                {
                  color: activeNow ? accent : palette.textMuted,
                  fontFamily: theme.fonts.uiBold,
                },
              ]}
            >
              {activeNow ? 'TEMPORADA ATIVA' : 'TEMPORADA PASSADA'}
            </Text>
          </View>
          <Text
            style={[
              styles.countText,
              { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
            ]}
          >
            {completedCount}/{trail.lessons.length} concluídas
          </Text>
        </View>

        <Text
          style={[
            styles.trailTitle,
            { color: palette.text, fontFamily: theme.fonts.headingBold },
          ]}
        >
          {trail.title}
        </Text>
        <Text
          style={[
            styles.trailSub,
            { color: palette.textMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          {trail.subtitle}
        </Text>

        <View style={styles.lessonsList}>
          {trail.lessons.map((lesson) => {
            const done = completedSet.has(`${trail.id}:${lesson.id}`);
            return (
              <View
                key={lesson.id}
                style={[
                  styles.lessonItem,
                  {
                    backgroundColor: palette.surfaceMuted,
                    borderColor: done ? palette.success : palette.border,
                  },
                ]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <Text
                    style={[
                      styles.lessonKicker,
                      { color: accent, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    DIA {lesson.day_number} ·{' '}
                    {lesson.passage.reference_label.toUpperCase()}
                  </Text>
                  <Text
                    style={[
                      styles.lessonTitle,
                      { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                    ]}
                  >
                    {done ? '✓ ' : ''}
                    {lesson.title}
                  </Text>
                  <Text
                    style={[
                      styles.lessonMeta,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    ~{lesson.estimated_minutes} min · {lesson.questions.length} perguntas
                  </Text>
                </View>

                <TactileButton
                  label={done ? 'Reler' : 'Ler'}
                  variant={done ? 'success' : 'seasonal'}
                  size="sm"
                  onPress={() => {
                    playStartReadingSound();
                    router.push({
                      pathname: '/lesson/[trailId]/[lessonId]/read',
                      params: { trailId: trail.id, lessonId: lesson.id },
                    });
                  }}
                />
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <TopStatsBar />

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.header}>
          <Text
            style={[
              styles.title,
              { color: palette.text, fontFamily: theme.fonts.headingBold },
            ]}
          >
            Trilhas Sazonais
          </Text>
          <Text
            style={[
              styles.subtitle,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Leituras temáticas alternativas fora do mapa principal. São opcionais, mas cada
            lição concluída aqui conta normalmente como +1 dia na sua ofensiva e dá XP.
          </Text>
        </View>

        {activeTrails.length > 0 ? (
          activeTrails.map((trail) => renderTrailCard(trail, true))
        ) : (
          <View
            style={[
              styles.emptyCard,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
              },
            ]}
          >
            <AppIcon name="sparkles" size={28} />
            <Text
              style={[
                styles.emptyTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              Nenhuma temporada ativa no momento
            </Text>
            <Text
              style={[
                styles.emptySub,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Novas trilhas sazonais chegam nas próximas datas especiais. Enquanto isso,
              você pode avançar no Mapa Principal ou rever temporadas anteriores abaixo.
            </Text>
          </View>
        )}

        {pastTrails.length > 0 && (
          <View style={styles.pastSection}>
            <Pressable
              onPress={() => {
                playBubbleSound();
                setShowPastSeasons((prev) => !prev);
              }}
              style={({ pressed }) => [
                styles.pastToggleBtn,
                {
                  backgroundColor: palette.surface,
                  borderColor: showPastSeasons ? palette.primary : palette.border,
                  opacity: pressed ? 0.85 : 1,
                },
              ]}
            >
              <View style={styles.pastToggleLeft}>
                <Text
                  style={[
                    styles.pastToggleLabel,
                    { color: palette.text, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Temporadas passadas
                </Text>
                <View
                  style={[
                    styles.pastCountPill,
                    { backgroundColor: palette.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.pastCountText,
                      { color: palette.textMuted, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    {pastTrails.length}
                  </Text>
                </View>
              </View>
              <Text
                style={[
                  styles.pastChevron,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiBold },
                ]}
              >
                {showPastSeasons ? '▴' : '▾'}
              </Text>
            </Pressable>

            {showPastSeasons && (
              <Animated.View
                entering={FadeInDown.duration(180)}
                style={styles.pastList}
              >
                {pastTrails.map((trail) => renderTrailCard(trail, false))}
              </Animated.View>
            )}
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 40,
    gap: 16,
  },
  header: { gap: 6 },
  title: { fontSize: 26, fontWeight: '800' },
  subtitle: { fontSize: 14, lineHeight: 21 },
  trailCard: {
    padding: 18,
    gap: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  countText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  trailTitle: { fontSize: 21, fontWeight: '800' },
  trailSub: { fontSize: 14, lineHeight: 20 },
  lessonsList: {
    marginTop: 8,
    gap: 10,
  },
  lessonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
  },
  lessonKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.6 },
  lessonTitle: { fontSize: 15, fontWeight: '700' },
  lessonMeta: { fontSize: 12, fontVariant: ['tabular-nums'] },
  lessonBtn: {
    minHeight: 42,
    paddingVertical: 10,
    paddingHorizontal: 16,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    alignItems: 'center',
    gap: 8,
  },
  emptyTitle: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptySub: { fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  pastSection: {
    gap: 12,
    marginTop: 4,
  },
  pastToggleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1.25,
  },
  pastToggleLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pastToggleLabel: {
    fontSize: 14.5,
    fontWeight: '800',
  },
  pastCountPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
  },
  pastCountText: {
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  pastChevron: {
    fontSize: 16,
    fontWeight: '800',
  },
  pastList: {
    gap: 14,
  },
});
