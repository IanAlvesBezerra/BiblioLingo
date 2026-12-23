import React, { useMemo } from 'react';
import {
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AccountSyncCard } from '@/src/components/AccountSyncCard';
import { AchievementsSection } from '@/src/components/AchievementsSection';
import { AppIcon, type AppIconName } from '@/src/components/AppIcon';
import { ReadingCalendarCard } from '@/src/components/ReadingCalendarCard';
import { evaluateAchievements } from '@/src/domain/achievementsEngine';
import { DAYS_PER_NEW_FREEZE, MAX_STREAK_FREEZES } from '@/src/domain/streakEngine';
import { getLevelProgress } from '@/src/domain/xpEngine';
import { PRIVACY_POLICY_URL } from '@/src/services/cloudSyncService';
import { BLIVRE_ATTRIBUTION } from '@/src/services/contentService';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export default function ProfileScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const profile = useAppStore((s) => s.profile);
  const completions = useAppStore((s) => s.completions);
  const streakEvents = useAppStore((s) => s.streakEvents);
  const trails = useAppStore((s) => s.trails);
  const friendsOverview = useAppStore((s) => s.friendsOverview);
  const todayLocal = useAppStore((s) => s.todayLocal);
  const resetAllProgress = useAppStore((s) => s.resetAllProgress);

  const maxDuoStreak = useMemo(
    () =>
      (friendsOverview?.friends ?? []).reduce(
        (max, f) => Math.max(max, f.duo?.current_streak ?? 0, f.duo?.longest_streak ?? 0),
        0
      ),
    [friendsOverview]
  );

  const achievements = useMemo(
    () =>
      evaluateAchievements({
        profile,
        completions,
        trails,
        maxDuoStreak,
      }),
    [profile, completions, trails, maxDuoStreak]
  );

  const levelInfo = getLevelProgress(profile?.total_xp ?? 0);
  const uniqueLessonsCount = new Set(
    completions.map((c) => `${c.trail_id}:${c.lesson_id}`)
  ).size;
  const completedDates = useMemo(
    () =>
      Array.from(
        new Set(
          completions
            .map((c) => c.completed_local_date)
            .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        )
      ).sort(),
    [completions]
  );
  const frozenDates = useMemo(
    () =>
      Array.from(
        new Set(
          streakEvents
            .filter((e) => e.event_type === 'freeze_used')
            .map((e) => e.event_date)
            .filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d))
        )
      ).sort(),
    [streakEvents]
  );

  const freezeCount = profile?.streak_freezes ?? 1;
  const daysTowardFreeze = profile?.days_toward_next_freeze ?? 0;

  const handleReset = () => {
    Alert.alert(
      'Reiniciar progresso local?',
      'Isso apagará sua ofensiva, XP e lições concluídas neste aparelho.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Reiniciar',
          style: 'destructive',
          onPress: () => {
            resetAllProgress();
          },
        },
      ]
    );
  };

  return (
    <View style={[styles.safe, { backgroundColor: palette.bg }]}>
      <ScrollView nestedScrollEnabled contentContainerStyle={styles.content}>
        <Text
          style={[
            styles.title,
            { color: palette.text, fontFamily: theme.fonts.headingBold },
          ]}
        >
          Seu Perfil
        </Text>

        {/* Conta, Backup e botão de Configurações (pop-up) */}
        <AccountSyncCard />

        {/* Nível e XP */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <View>
              <Text
                style={[
                  styles.kicker,
                  { color: palette.xp, fontFamily: theme.fonts.uiBold },
                ]}
              >
                NÍVEL {levelInfo.level}
              </Text>
              <Text
                style={[
                  styles.levelTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                {levelInfo.title}
              </Text>
            </View>
            <Text
              style={[
                styles.xpBadge,
                { color: palette.xp, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {levelInfo.totalXp} XP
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
          <Text
            style={[
              styles.mutedSmall,
              { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
            ]}
          >
            {levelInfo.currentLevelXp} / {levelInfo.xpForNextLevel} XP para o Nível{' '}
            {levelInfo.level + 1}
          </Text>
        </View>

        {/* Grade 2x2 de Estatísticas */}
        <View style={styles.statsGrid2x2}>
          <View style={styles.statsRow}>
            <StatBox
              icon="flame"
              value={String(profile?.current_streak ?? 0)}
              label="Ofensiva atual"
            />
            <StatBox
              icon="trophy"
              value={String(profile?.longest_streak ?? 0)}
              label="Maior ofensiva"
            />
          </View>
          <View style={styles.statsRow}>
            <StatBox
              icon="book"
              value={String(uniqueLessonsCount)}
              label="Leituras feitas"
            />
            <StatBox
              icon="xp"
              value={String(levelInfo.totalXp)}
              label="XP acumulado"
            />
          </View>
        </View>

        {/* Calendário mensal de leituras (antes do Congelamento de Ofensiva) */}
        <ReadingCalendarCard
          completedDates={completedDates}
          frozenDates={frozenDates}
          todayLocal={todayLocal}
        />

        {/* Congelamento de Ofensiva */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={styles.titleIconRow}>
              <AppIcon name="freeze" size={23} />
              <Text
                style={[
                  styles.cardTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Congelamento de Ofensiva
              </Text>
            </View>
            <Text
              style={[
                styles.freezeCount,
                { color: palette.freeze, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {freezeCount} / {MAX_STREAK_FREEZES}
            </Text>
          </View>

          <View style={styles.freezeSlotsRow}>
            {Array.from({ length: MAX_STREAK_FREEZES }, (_, idx) => {
              const filled = idx < freezeCount;
              return (
                <View
                  key={idx}
                  style={[
                    styles.freezeSlot,
                    {
                      backgroundColor: filled ? palette.freezeSoft : palette.surfaceMuted,
                      borderColor: filled ? palette.freeze : palette.border,
                    },
                  ]}
                >
                  <AppIcon name="freeze" size={22} opacity={filled ? 1 : 0.32} />
                  <Text
                    style={[
                      styles.freezeSlotLabel,
                      {
                        color: filled ? palette.freeze : palette.textMuted,
                        fontFamily: theme.fonts.uiSemiBold,
                      },
                    ]}
                  >
                    {filled ? 'Ativo' : 'Vazio'}
                  </Text>
                </View>
              );
            })}
          </View>

          <Text
            style={[
              styles.body,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Protege automaticamente sua sequência se você falhar 1 dia. A cada{' '}
            {DAYS_PER_NEW_FREEZE} dias reais de leitura, você ganha +1 congelamento.
          </Text>

          <View style={styles.miniBarWrap}>
            <View style={[styles.miniTrack, { backgroundColor: palette.surfaceMuted }]}>
              <View
                style={[
                  styles.miniFill,
                  {
                    backgroundColor: palette.freeze,
                    width: `${Math.round((daysTowardFreeze / DAYS_PER_NEW_FREEZE) * 100)}%`,
                  },
                ]}
              />
            </View>
            <Text
              style={[
                styles.mutedSmall,
                { color: palette.freeze, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              {daysTowardFreeze} / {DAYS_PER_NEW_FREEZE} dias
            </Text>
          </View>
        </View>

        {/* Conquistas e Medalhas */}
        <AchievementsSection achievements={achievements} />

        {/* Créditos Obrigatórios BLIVRE (CC BY) & Privacidade */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <Text
            style={[
              styles.cardTitle,
              { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
            ]}
          >
            Tradução Bíblica & Privacidade
          </Text>
          <Text
            style={[
              styles.legalText,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            {BLIVRE_ATTRIBUTION}
          </Text>
          <Pressable
            onPress={() => {
              Linking.openURL(PRIVACY_POLICY_URL).catch(() => {
                Alert.alert('Política de Privacidade', PRIVACY_POLICY_URL);
              });
            }}
            style={[styles.privacyLinkRow, { borderTopColor: palette.border }]}
          >
            <Text
              style={[
                styles.privacyLinkLabel,
                { color: palette.primary, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Ler Política de Privacidade
            </Text>
            <Text style={[styles.privacyLinkArrow, { color: palette.primary }]}>→</Text>
          </Pressable>
        </View>

        {/* Utilitário de Testes Locais (exibido apenas em desenvolvimento) */}
        {__DEV__ && (
          <Pressable
            onPress={handleReset}
            style={[styles.resetBtn, { borderColor: palette.error }]}
          >
            <Text
              style={[
                styles.resetText,
                { color: palette.error, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Reiniciar progresso local (testes)
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function StatBox({
  icon,
  value,
  label,
}: {
  icon: AppIconName;
  value: string;
  label: string;
}) {
  const theme = useAppTheme();
  const palette = theme.colors;
  return (
    <View
      style={[
        styles.statBox,
        { backgroundColor: palette.surface, borderColor: palette.border },
      ]}
    >
      <AppIcon name={icon} size={30} />
      <Text
        style={[
          styles.statValue,
          { color: palette.text, fontFamily: theme.fonts.uiBold },
        ]}
      >
        {value}
      </Text>
      <Text
        style={[
          styles.statLabel,
          { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
        ]}
      >
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 40, gap: 16 },
  title: { fontSize: 26, fontWeight: '800' },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  kicker: { fontSize: 12, fontWeight: '800', letterSpacing: 0.7 },
  levelTitle: { fontSize: 20, fontWeight: '800', marginTop: 2 },
  xpBadge: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  track: { height: 10, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  freezeCount: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  freezeSlotsRow: { flexDirection: 'row', gap: 10 },
  freezeSlot: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    gap: 6,
  },
  freezeSlotLabel: { fontSize: 13, fontWeight: '700' },
  miniBarWrap: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniTrack: { flex: 1, height: 6, borderRadius: 999, overflow: 'hidden' },
  miniFill: { height: '100%', borderRadius: 999 },
  body: { fontSize: 14, lineHeight: 20 },
  legalText: { fontSize: 13, lineHeight: 20 },
  privacyLinkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 12,
    marginTop: 2,
  },
  privacyLinkLabel: { fontSize: 13.5 },
  privacyLinkArrow: { fontSize: 15, fontWeight: '700' },
  mutedSmall: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  statsGrid2x2: { gap: 10 },
  statsRow: { flexDirection: 'row', gap: 10 },
  statBox: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    padding: 12,
    alignItems: 'center',
    gap: 4,
  },
  statValue: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  resetBtn: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  resetText: { fontSize: 14, fontWeight: '700' },
});
