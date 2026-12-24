import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppIcon } from '@/src/components/AppIcon';
import { TactileButton } from '@/src/components/TactileButton';
import type { ProgressComparisonSummary } from '@/src/domain/cloudSyncEngine';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

function SummaryCard({
  title,
  summary,
  highlighted,
}: {
  title: string;
  summary: ProgressComparisonSummary;
  highlighted?: boolean;
}) {
  const theme = useAppTheme();
  const palette = theme.colors;

  return (
    <View
      style={[
        styles.summaryBox,
        {
          backgroundColor: highlighted ? palette.primarySoft : palette.surfaceMuted,
          borderColor: highlighted ? palette.primary : palette.border,
        },
      ]}
    >
      <Text
        style={[
          styles.summaryTitle,
          {
            color: highlighted ? palette.primary : palette.text,
            fontFamily: theme.fonts.uiBold,
          },
        ]}
      >
        {title}
      </Text>

      <View style={styles.metricsRow}>
        <View style={styles.metricCol}>
          <Text
            style={[
              styles.metricVal,
              { color: palette.text, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {summary.uniqueLessonsCount}
          </Text>
          <Text
            style={[
              styles.metricLbl,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            {summary.uniqueLessonsCount === 1 ? 'leitura' : 'leituras'}
          </Text>
        </View>

        <View style={styles.metricCol}>
          <Text
            style={[
              styles.metricVal,
              { color: palette.streak, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {summary.currentStreak}
          </Text>
          <Text
            style={[
              styles.metricLbl,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            {summary.currentStreak === 1 ? 'dia' : 'dias'}
          </Text>
        </View>

        <View style={styles.metricCol}>
          <Text
            style={[
              styles.metricVal,
              { color: palette.xp, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {summary.totalXp}
          </Text>
          <Text
            style={[
              styles.metricLbl,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            XP
          </Text>
        </View>
      </View>
    </View>
  );
}

/**
 * Modal global exibido após login quando o aparelho já tem progresso local (> 0)
 * e o progresso salvo na nuvem para a conta autenticada é diferente.
 * Permite escolher aplicar o progresso da nuvem, mesclar ambos ou cancelar o login.
 */
export function CloudSyncConflictModal() {
  const theme = useAppTheme();
  const palette = theme.colors;

  const conflict = useAppStore((s) => s.pendingCloudConflict);
  const resolveCloudConflict = useAppStore((s) => s.resolveCloudConflict);
  const [busy, setBusy] = useState(false);

  if (!conflict) return null;

  const accountLabel =
    conflict.account.email || conflict.account.displayName || 'esta conta';

  const handleChoice = async (choice: 'use_cloud' | 'merge' | 'cancel') => {
    if (busy) return;
    playBubbleSound();
    setBusy(true);
    try {
      const res = await resolveCloudConflict(choice);
      if (choice === 'cancel') return;
      if (res.status !== 'synced') {
        Alert.alert(
          'Sem conexão no momento',
          res.errorMessage ||
            'Não foi possível aplicar sua escolha agora. Tente novamente em instantes.'
        );
        return;
      }
      Alert.alert(
        choice === 'use_cloud'
          ? 'Progresso da nuvem aplicado!'
          : 'Progresso mesclado e sincronizado!',
        choice === 'use_cloud'
          ? 'Este aparelho agora exibe o progresso salvo na nuvem para sua conta.'
          : 'Seu progresso local foi unido ao progresso da nuvem sem perder nenhuma leitura.'
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible
      transparent
      statusBarTranslucent
      animationType="fade"
      onRequestClose={() => handleChoice('cancel')}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.card,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <View style={styles.iconHeader}>
            <AppIcon name="sparkles" size={28} />
            <Text
              style={[
                styles.title,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              Aplicar progresso da nuvem?
            </Text>
          </View>

          <Text
            style={[
              styles.body,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            O progresso salvo em{' '}
            <Text style={{ color: palette.text, fontFamily: theme.fonts.uiSemiBold }}>
              {accountLabel}
            </Text>{' '}
            é diferente do progresso atual deste aparelho. Como você prefere continuar?
          </Text>

          <View style={styles.compareStack}>
            <SummaryCard
              title="Salvo na nuvem (esta conta)"
              summary={conflict.cloudSummary}
              highlighted
            />
            <SummaryCard
              title="Progresso atual neste aparelho"
              summary={conflict.localSummary}
            />
          </View>

          <View style={styles.actions}>
            <TactileButton
              label={
                busy
                  ? 'Aplicando...'
                  : conflict.cloudSummary.hasProgress
                  ? 'Aplicar progresso da nuvem'
                  : 'Usar conta zerada da nuvem'
              }
              disabled={busy}
              onPress={() => handleChoice('use_cloud')}
            />

            <Pressable
              disabled={busy}
              onPress={() => handleChoice('merge')}
              style={({ pressed }) => [
                styles.secondaryBtn,
                {
                  borderColor: palette.border,
                  backgroundColor: pressed ? palette.primarySoft : palette.surfaceMuted,
                  opacity: busy ? 0.6 : 1,
                },
              ]}
            >
              <Text
                style={[
                  styles.secondaryBtnText,
                  { color: palette.text, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Mesclar com progresso deste aparelho
              </Text>
            </Pressable>

            <Pressable
              disabled={busy}
              onPress={() => handleChoice('cancel')}
              hitSlop={8}
              style={styles.cancelBtn}
            >
              <Text
                style={[
                  styles.cancelText,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Cancelar e sair desta conta
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 16, 13, 0.62)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 22,
    borderWidth: 1.5,
    padding: 22,
    gap: 14,
  },
  iconHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  title: {
    flex: 1,
    fontSize: 20,
    fontWeight: '800',
  },
  body: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  compareStack: {
    gap: 10,
  },
  summaryBox: {
    borderRadius: 14,
    borderWidth: 1.25,
    paddingVertical: 11,
    paddingHorizontal: 14,
    gap: 8,
  },
  summaryTitle: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  metricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 8,
  },
  metricCol: {
    flex: 1,
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  metricLbl: {
    fontSize: 11.5,
  },
  actions: {
    gap: 9,
    marginTop: 2,
  },
  secondaryBtn: {
    minHeight: 46,
    borderRadius: 13,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  secondaryBtnText: {
    fontSize: 13.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  cancelBtn: {
    alignItems: 'center',
    paddingVertical: 6,
  },
  cancelText: {
    fontSize: 13,
  },
});
