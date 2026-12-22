import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AccountSyncCard } from '@/src/components/AccountSyncCard';
import { AppIcon, type AppIconName } from '@/src/components/AppIcon';
import { TopStatsBar } from '@/src/components/TopStatsBar';
import { DAYS_PER_NEW_FREEZE, MAX_STREAK_FREEZES } from '@/src/domain/streakEngine';
import {
  DEFAULT_REMINDER_TIME,
  formatTimeHHMM,
  getRiskAlertTime,
  parseTimeHHMM,
  REMINDER_PRESETS,
  shiftTimeMinutes,
} from '@/src/domain/notificationEngine';
import { getLevelProgress } from '@/src/domain/xpEngine';
import { BLIVRE_ATTRIBUTION } from '@/src/services/contentService';
import { getConfiguredContentBaseUrl } from '@/src/services/contentSyncService';
import {
  requestNotificationPermission,
  sendTestNotificationIn3s,
} from '@/src/services/notifications';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

const FONT_OPTIONS = [
  { label: 'Pequena', scale: 0.85 },
  { label: 'Padrão', scale: 1.0 },
  { label: 'Grande', scale: 1.15 },
  { label: 'Extra', scale: 1.3 },
  { label: 'Máxima', scale: 1.45 },
];

export default function ProfileScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const profile = useAppStore((s) => s.profile);
  const completions = useAppStore((s) => s.completions);
  const settings = useAppStore((s) => s.settings);
  const trails = useAppStore((s) => s.trails);
  const contentSyncing = useAppStore((s) => s.contentSyncing);
  const checkForNewTrails = useAppStore((s) => s.checkForNewTrails);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const resetAllProgress = useAppStore((s) => s.resetAllProgress);

  const totalLessonsInstalled = trails.reduce((sum, t) => sum + t.lessons.length, 0);
  const hasRemoteUrl = Boolean(getConfiguredContentBaseUrl());

  const handleCheckNewTrails = async () => {
    playBubbleSound();
    const res = await checkForNewTrails(false);
    if (res.status === 'not_configured') {
      Alert.alert(
        'Catálogo remoto ainda não configurado',
        'Ative o GitHub Pages na pasta /docs e configure EXPO_PUBLIC_CONTENT_BASE_URL (ou extra.contentBaseUrl no app.json) para receber trilhas novas automaticamente.'
      );
      return;
    }
    if (res.status === 'updated') {
      Alert.alert(
        'Novas trilhas baixadas!',
        `${res.downloadedCount} trilha(s) nova(s) ou atualizada(s) salva(s) para leitura offline.`
      );
      return;
    }
    if (res.status === 'up_to_date') {
      Alert.alert('Tudo atualizado!', 'Você já possui a versão mais recente de todas as trilhas.');
      return;
    }
    Alert.alert(
      'Sem conexão no momento',
      'Não foi possível verificar agora, mas suas trilhas já baixadas continuam 100% disponíveis offline.'
    );
  };

  const levelInfo = getLevelProgress(profile?.total_xp ?? 0);
  const uniqueLessonsCount = new Set(
    completions.map((c) => `${c.trail_id}:${c.lesson_id}`)
  ).size;
  const freezeCount = profile?.streak_freezes ?? 1;
  const daysTowardFreeze = profile?.days_toward_next_freeze ?? 0;

  const activeReminderTime = settings.reminder_time || DEFAULT_REMINDER_TIME;
  const parsedReminder = parseTimeHHMM(activeReminderTime);
  const riskTime = getRiskAlertTime(parsedReminder.hour, parsedReminder.minute);

  const handleToggleReminder = async (enabled: boolean) => {
    if (enabled) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Permissão necessária',
          'Ative as notificações do BiblioLingo nas configurações do seu celular para receber lembretes diários.'
        );
        return;
      }
      playBubbleSound();
      if (!settings.reminder_time) {
        await updateSetting('reminder_time', DEFAULT_REMINDER_TIME);
      }
      await updateSetting('reminder_enabled', true);
      await updateSetting('notification_prompt_dismissed', true);
      return;
    }

    await updateSetting('reminder_enabled', false);
  };

  const handleTestNotification = async () => {
    const ok = await sendTestNotificationIn3s(completions);
    if (!ok) {
      Alert.alert(
        'Não foi possível testar',
        'Permita notificações para o Expo Go / BiblioLingo nas configurações do celular.'
      );
      return;
    }
    playBubbleSound();
    Alert.alert(
      'Notificação agendada!',
      'Ela vai aparecer em 3 segundos com a sua próxima leitura.'
    );
  };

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
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <TopStatsBar />

      <ScrollView contentContainerStyle={styles.content}>
        <Text
          style={[
            styles.title,
            { color: palette.text, fontFamily: theme.fonts.headingBold },
          ]}
        >
          Seu Perfil
        </Text>

        {/* Conta e Sincronização Opcional na Nuvem (Supabase) */}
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

        {/* Congelamento de Ofensiva com 2 slots em azul-ardósia mineral + mini-barra 0/7 */}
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

        {/* Lembretes Diários (Notificações Locais) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <View style={styles.titleIconRow}>
                <AppIcon name="bell" size={23} />
                <Text
                  style={[
                    styles.cardTitle,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Lembretes diários
                </Text>
              </View>
              <Text
                style={[
                  styles.mutedSmall,
                  { color: palette.textMuted, marginTop: 2, fontFamily: theme.fonts.ui },
                ]}
              >
                Convite com a passagem do dia · cancela sozinho se você já leu
              </Text>
            </View>
            <Switch
              value={settings.reminder_enabled}
              onValueChange={handleToggleReminder}
              trackColor={{ false: palette.border, true: palette.primary }}
              thumbColor={palette.primaryOn}
            />
          </View>

          {settings.reminder_enabled && (
            <View style={styles.notifControls}>
              <View style={styles.themeRow}>
                {REMINDER_PRESETS.map((p) => {
                  const selected = activeReminderTime === p.time;
                  return (
                    <Pressable
                      key={p.time}
                      onPress={() => {
                        playBubbleSound();
                        updateSetting('reminder_time', p.time);
                      }}
                      style={[
                        styles.themeOption,
                        {
                          backgroundColor: selected
                            ? palette.primarySoft
                            : palette.surfaceMuted,
                          borderColor: selected ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <AppIcon name={p.icon} size={28} />
                      <Text
                        style={[
                          styles.themeName,
                          {
                            color: selected ? palette.primary : palette.text,
                            fontFamily: theme.fonts.uiBold,
                          },
                        ]}
                      >
                        {p.time}
                      </Text>
                      <Text
                        style={[
                          styles.themeDesc,
                          { color: palette.textMuted, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        {p.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              {/* Ajuste fino ±30 min */}
              <View
                style={[
                  styles.timeAdjustRow,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Pressable
                  onPress={() => {
                    playBubbleSound();
                    updateSetting(
                      'reminder_time',
                      shiftTimeMinutes(activeReminderTime, -30)
                    );
                  }}
                  style={[styles.timeStepBtn, { backgroundColor: palette.surface }]}
                >
                  <Text
                    style={[
                      styles.timeStepText,
                      { color: palette.text, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    -30 min
                  </Text>
                </Pressable>

                <Text
                  style={[
                    styles.timeDisplay,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {activeReminderTime}
                </Text>

                <Pressable
                  onPress={() => {
                    playBubbleSound();
                    updateSetting(
                      'reminder_time',
                      shiftTimeMinutes(activeReminderTime, 30)
                    );
                  }}
                  style={[styles.timeStepBtn, { backgroundColor: palette.surface }]}
                >
                  <Text
                    style={[
                      styles.timeStepText,
                      { color: palette.text, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    +30 min
                  </Text>
                </Pressable>
              </View>

              {/* Resgate noturno de ofensiva */}
              <View style={[styles.riskRow, { borderTopColor: palette.border }]}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <View style={styles.titleIconRow}>
                    <AppIcon name="flame" size={20} />
                    <Text
                      style={[
                        styles.riskTitle,
                        { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Resgate de ofensiva à noite
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.mutedSmall,
                      { color: palette.textMuted, marginTop: 2, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    {riskTime
                      ? `Aviso extra às ${formatTimeHHMM(riskTime.hour, riskTime.minute)} só se ainda não tiver lido`
                      : 'Desativado automaticamente para lembretes após 21:30'}
                  </Text>
                </View>
                <Switch
                  value={settings.risk_alert_enabled}
                  disabled={!riskTime}
                  onValueChange={(val) => updateSetting('risk_alert_enabled', val)}
                  trackColor={{ false: palette.border, true: palette.streak }}
                  thumbColor={palette.primaryOn}
                />
              </View>

              <Pressable
                onPress={handleTestNotification}
                style={[
                  styles.testNotifBtn,
                  { borderColor: palette.primary, backgroundColor: palette.primarySoft },
                ]}
              >
                <Text
                  style={[
                    styles.testNotifText,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Testar notificação agora (3s)
                </Text>
              </Pressable>
            </View>
          )}
        </View>

        {/* Efeitos Sonoros */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <View style={styles.titleIconRow}>
                <AppIcon name="sound" size={23} />
                <Text
                  style={[
                    styles.cardTitle,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Efeitos sonoros
                </Text>
              </View>
              <Text
                style={[
                  styles.mutedSmall,
                  { color: palette.textMuted, marginTop: 2, fontFamily: theme.fonts.ui },
                ]}
              >
                Sons de toque, acerto, erro e conclusão das leituras
              </Text>
            </View>
            <Switch
              value={settings.sound_effects_enabled}
              onValueChange={async (val) => {
                await updateSetting('sound_effects_enabled', val);
                if (val) playBubbleSound();
              }}
              trackColor={{ false: palette.border, true: palette.primary }}
              thumbColor={palette.primaryOn}
            />
          </View>
        </View>

        {/* Tamanho da Fonte de Leitura */}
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
            Tamanho do texto bíblico
          </Text>
          <View style={styles.fontRow}>
            {FONT_OPTIONS.map((opt) => {
              const selected = Math.abs(settings.font_scale - opt.scale) < 0.01;
              return (
                <Pressable
                  key={opt.label}
                  onPress={() => updateSetting('font_scale', opt.scale)}
                  style={[
                    styles.fontChip,
                    {
                      backgroundColor: selected
                        ? palette.primarySoft
                        : palette.surfaceMuted,
                      borderColor: selected ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.fontChipText,
                      {
                        color: selected ? palette.primary : palette.text,
                        fontFamily: theme.fonts.uiSemiBold,
                      },
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* Catálogo de Trilhas (Offline + Atualização Remota) */}
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={styles.titleIconRow}>
              <AppIcon name="catalog" size={23} />
              <Text
                style={[
                  styles.cardTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Catálogo de trilhas
              </Text>
            </View>
            <Text
              style={[
                styles.mutedSmall,
                { color: palette.primary, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {trails.length} trilhas · {totalLessonsInstalled} lições
            </Text>
          </View>
          <Text
            style={[
              styles.mutedSmall,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            {hasRemoteUrl
              ? 'Trilhas novas são baixadas automaticamente e ficam disponíveis offline.'
              : 'Todas as trilhas atuais estão salvas offline. Configure a URL do GitHub Pages para receber novas trilhas sem atualizar o app.'}
          </Text>
          <Pressable
            onPress={handleCheckNewTrails}
            disabled={contentSyncing}
            style={[
              styles.testNotifBtn,
              {
                borderColor: palette.primary,
                backgroundColor: palette.primarySoft,
                opacity: contentSyncing ? 0.6 : 1,
              },
            ]}
          >
            <Text
              style={[
                styles.testNotifText,
                { color: palette.primary, fontFamily: theme.fonts.uiBold },
              ]}
            >
              {contentSyncing ? 'Verificando novidades...' : 'Verificar novas trilhas'}
            </Text>
          </Pressable>
        </View>

        {/* Créditos Obrigatórios BLIVRE (CC BY) */}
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
            Tradução Bíblica & Créditos
          </Text>
          <Text
            style={[
              styles.legalText,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            {BLIVRE_ATTRIBUTION}
          </Text>
        </View>

        {/* Utilitário de Testes Locais */}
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
      </ScrollView>
    </SafeAreaView>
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
  statEmoji: { fontSize: 20 },
  statValue: { fontSize: 22, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11, fontWeight: '600', textAlign: 'center' },
  themeRow: { flexDirection: 'row', gap: 8, marginTop: 2 },
  themeOption: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.5,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 3,
  },
  themeEmoji: { fontSize: 20 },
  themeName: { fontSize: 13, fontWeight: '700', textAlign: 'center', fontVariant: ['tabular-nums'] },
  themeDesc: { fontSize: 11, textAlign: 'center' },
  notifControls: { gap: 12, marginTop: 4 },
  timeAdjustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  timeStepBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  timeStepText: { fontSize: 12, fontWeight: '700' },
  timeDisplay: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  riskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  riskTitle: { fontSize: 14, fontWeight: '700' },
  testNotifBtn: {
    borderWidth: 1,
    borderRadius: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  testNotifText: { fontSize: 13, fontWeight: '700' },
  fontRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  fontChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    borderWidth: 1.5,
  },
  fontChipText: { fontSize: 13, fontWeight: '700' },
  resetBtn: {
    borderWidth: 1.5,
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  resetText: { fontSize: 14, fontWeight: '700' },
});
