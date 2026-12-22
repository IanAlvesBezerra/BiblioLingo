import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AppIcon } from '@/src/components/AppIcon';
import { TactileButton } from '@/src/components/TactileButton';
import { TopStatsBar } from '@/src/components/TopStatsBar';
import { isSeasonActive } from '@/src/domain/dateUtils';
import { filterVisibleSeasonalTrails } from '@/src/services/contentService';
import { playStartReadingSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export default function SeasonalTrailsScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const completions = useAppStore((s) => s.completions);
  const trails = useAppStore((s) => s.trails);
  const todayLocal = useAppStore((s) => s.todayLocal);

  const completedSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of completions) {
      s.add(`${c.trail_id}:${c.lesson_id}`);
    }
    return s;
  }, [completions]);

  const seasonalTrails = useMemo(() => {
    const visible = filterVisibleSeasonalTrails(trails, todayLocal);
    return [...visible].sort((a, b) => {
      const aActive = isSeasonActive(a.season_start_mmdd, a.season_end_mmdd, todayLocal) ? 1 : 0;
      const bActive = isSeasonActive(b.season_start_mmdd, b.season_end_mmdd, todayLocal) ? 1 : 0;
      if (aActive !== bActive) return bActive - aActive;

      const aStarted = a.lessons.some((l) => completedSet.has(`${a.id}:${l.id}`)) ? 1 : 0;
      const bStarted = b.lessons.some((l) => completedSet.has(`${b.id}:${l.id}`)) ? 1 : 0;
      if (aStarted !== bStarted) return bStarted - aStarted;

      return a.title.localeCompare(b.title);
    });
  }, [trails, todayLocal, completedSet]);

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

        {seasonalTrails.map((trail) => {
          const activeNow = isSeasonActive(
            trail.season_start_mmdd,
            trail.season_end_mmdd,
            todayLocal
          );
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
                    {activeNow ? 'TEMPORADA ATIVA' : 'FORA DE TEMPORADA'}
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
        })}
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
});
