import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AppIcon } from '@/src/components/AppIcon';
import { BadgeMedal } from '@/src/components/BadgeMedal';
import { ReadingCalendarCard } from '@/src/components/ReadingCalendarCard';
import { UserAvatar } from '@/src/components/UserAvatar';
import { resolveBadgeDefinitionsByIds } from '@/src/domain/achievementsEngine';
import {
  ENCOURAGEMENT_OPTIONS,
  type EncouragementKind,
  type FriendSummary,
} from '@/src/domain/friendsEngine';
import { getLevelProgress } from '@/src/domain/xpEngine';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

interface FriendProfileModalProps {
  friend: FriendSummary | null;
  todayLocal: string;
  myUserId: string;
  alreadyNudgedToday: boolean;
  onClose: () => void;
}

export function FriendProfileModal({
  friend,
  todayLocal,
  myUserId,
  alreadyNudgedToday,
  onClose,
}: FriendProfileModalProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const profile = useAppStore((s) => s.profile);
  const trails = useAppStore((s) => s.trails);
  const requestDuoStreak = useAppStore((s) => s.requestDuoStreak);
  const respondDuoStreak = useAppStore((s) => s.respondDuoStreak);
  const endDuoStreak = useAppStore((s) => s.endDuoStreak);
  const sendEncouragement = useAppStore((s) => s.sendEncouragement);
  const sendNudge = useAppStore((s) => s.sendNudge);
  const removeOrBlockFriend = useAppStore((s) => s.removeOrBlockFriend);

  const [busy, setBusy] = useState(false);

  if (!friend) return null;

  const friendName = friend.display_name?.trim() || 'Amigo';
  const levelInfo = getLevelProgress(friend.total_xp);
  const completedToday = friend.last_completed_local_date === todayLocal;
  const iCompletedToday = profile?.last_completed_local_date === todayLocal;
  const duo = friend.duo;
  const friendBadges = resolveBadgeDefinitionsByIds(
    friend.earned_badge_ids ?? [],
    trails
  );

  const handleEncourage = async (kind: EncouragementKind, label: string) => {
    setBusy(true);
    try {
      const res = await sendEncouragement(friend.user_id, kind);
      if (!res.ok) {
        Alert.alert('Não foi possível enviar', res.errorMessage || 'Tente novamente.');
        return;
      }
      playBubbleSound();
      Alert.alert('Encorajamento enviado!', `Você enviou "${label}" para ${friendName}.`);
    } finally {
      setBusy(false);
    }
  };

  const handleNudge = async () => {
    setBusy(true);
    try {
      const res = await sendNudge(friend.user_id);
      if (!res.ok) {
        Alert.alert('Aviso', res.errorMessage || 'Não foi possível enviar o lembrete.');
        return;
      }
      playBubbleSound();
      Alert.alert('Lembrete enviado!', `${friendName} verá seu lembrete gentil ao abrir o app.`);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestDuo = async () => {
    setBusy(true);
    try {
      const res = await requestDuoStreak(friend.friendship_id);
      if (!res.ok) {
        Alert.alert('Não foi possível convidar', res.errorMessage || 'Tente novamente.');
        return;
      }
      playBubbleSound();
      Alert.alert(
        res.status === 'active' ? 'Ofensiva em dupla ativada!' : 'Convite de dupla enviado!',
        res.status === 'active'
          ? `Você e ${friendName} agora mantêm uma ofensiva em dupla.`
          : `Assim que ${friendName} aceitar, a chama compartilhada começará a contar.`
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRespondDuo = async (accept: boolean) => {
    if (!duo) return;
    setBusy(true);
    try {
      const res = await respondDuoStreak(duo.id, accept);
      if (!res.ok) {
        Alert.alert('Aviso', res.errorMessage || 'Não foi possível responder.');
        return;
      }
      playBubbleSound();
    } finally {
      setBusy(false);
    }
  };

  const handleEndDuo = () => {
    if (!duo) return;
    Alert.alert(
      'Encerrar ofensiva em dupla?',
      `Vocês continuarão amigos normalmente, mas a chama compartilhada com ${friendName} será encerrada.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Encerrar dupla',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              await endDuoStreak(duo.id);
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleRemove = (block: boolean) => {
    Alert.alert(
      block ? `Bloquear ${friendName}?` : `Remover ${friendName}?`,
      block
        ? 'Vocês não poderão mais se encontrar por código nem trocar interações.'
        : 'Vocês deixarão de ver o progresso um do outro até adicionarem novamente.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: block ? 'Bloquear' : 'Remover',
          style: 'destructive',
          onPress: async () => {
            setBusy(true);
            try {
              const res = await removeOrBlockFriend(friend.friendship_id, block);
              if (res.ok) {
                onClose();
              } else {
                Alert.alert('Erro', res.errorMessage || 'Não foi possível concluir.');
              }
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.headerRow}>
              <Text
                style={[
                  styles.sheetTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                Perfil do amigo
              </Text>
              <Pressable onPress={onClose} hitSlop={10}>
                <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
              </Pressable>
            </View>

            {/* Identidade */}
            <View style={styles.identityWrap}>
              <UserAvatar
                displayName={friend.display_name}
                avatarType={friend.avatar_type}
                avatarValue={friend.avatar_value}
                size={76}
              />
              <Text
                style={[
                  styles.name,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                {friendName}
              </Text>
              <Text
                style={[
                  styles.levelLine,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Nível {levelInfo.level} · {levelInfo.title}
              </Text>
              <Text
                style={[
                  styles.statusLine,
                  {
                    color: completedToday ? palette.success : palette.textMuted,
                    fontFamily: theme.fonts.uiSemiBold,
                  },
                ]}
              >
                {completedToday ? 'Leitura de hoje concluída' : 'Ainda não leu hoje'}
                {friend.current_trail_title
                  ? ` · ${friend.current_lesson_label || friend.current_trail_title}`
                  : ''}
              </Text>
            </View>

            {/* Estatísticas 2x2 */}
            <View style={styles.statsGrid}>
              <View style={styles.statsRow}>
                <MiniStat
                  icon="flame"
                  value={String(friend.current_streak)}
                  label="Ofensiva atual"
                />
                <MiniStat
                  icon="trophy"
                  value={String(friend.longest_streak)}
                  label="Maior ofensiva"
                />
              </View>
              <View style={styles.statsRow}>
                <MiniStat
                  icon="book"
                  value={String(friend.unique_lessons_count)}
                  label="Leituras feitas"
                />
                <MiniStat icon="xp" value={String(friend.total_xp)} label="XP acumulado" />
              </View>
            </View>

            {/* Calendário de leituras do amigo */}
            <View style={[styles.section, { borderTopColor: palette.border }]}>
              <ReadingCalendarCard
                completedDates={friend.completed_dates ?? []}
                todayLocal={todayLocal}
              />
            </View>

            {/* Conquistas do amigo */}
            {friendBadges.length > 0 && (
              <View style={[styles.section, { borderTopColor: palette.border }]}>
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Conquistas ({friendBadges.length})
                </Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.badgesStrip}
                >
                  {friendBadges.map((badge) => (
                    <View key={badge.id} style={styles.badgeStripItem}>
                      <BadgeMedal
                        visualKind={badge.visualKind}
                        unlocked
                        numericTag={badge.numericTag}
                        size={48}
                      />
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.badgeStripLabel,
                          { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        {badge.title}
                      </Text>
                    </View>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* Ofensiva em Dupla */}
            <View style={[styles.section, { borderTopColor: palette.border }]}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Ofensiva em dupla
              </Text>
              {duo?.status === 'active' ? (
                <View style={styles.duoActiveWrap}>
                  <View style={styles.duoMetricRow}>
                    <AppIcon name="flame" size={24} />
                    <Text
                      style={[
                        styles.duoStreakText,
                        { color: palette.text, fontFamily: theme.fonts.headingBold },
                      ]}
                    >
                      {duo.current_streak} {duo.current_streak === 1 ? 'dia' : 'dias'} juntos
                    </Text>
                    <Text
                      style={[
                        styles.duoSub,
                        { color: palette.textMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      Recorde: {duo.longest_streak}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.body,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    {iCompletedToday && completedToday
                      ? 'Vocês dois já garantiram a leitura de hoje!'
                      : iCompletedToday
                      ? `Você já leu hoje. Falta apenas ${friendName} concluir a leitura.`
                      : completedToday
                      ? `${friendName} já leu hoje! Faça sua leitura para manter a chama da dupla.`
                      : 'Quando os dois fizerem a leitura de hoje, a chama da dupla cresce.'}
                  </Text>
                  <Pressable onPress={handleEndDuo} disabled={busy} hitSlop={8}>
                    <Text
                      style={[
                        styles.subtleDangerLink,
                        { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Encerrar ofensiva em dupla
                    </Text>
                  </Pressable>
                </View>
              ) : duo?.status === 'pending' && duo.initiated_by !== myUserId ? (
                <View style={styles.duoActiveWrap}>
                  <Text
                    style={[
                      styles.body,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    {friendName} convidou você para manter uma ofensiva em dupla!
                  </Text>
                  <View style={styles.actionRow}>
                    <Pressable
                      onPress={() => handleRespondDuo(true)}
                      disabled={busy}
                      style={[
                        styles.primaryOutlineBtn,
                        {
                          flex: 1,
                          backgroundColor: palette.primary,
                          borderColor: palette.primary,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.btnText,
                          { color: palette.primaryOn, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        Aceitar dupla
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleRespondDuo(false)}
                      disabled={busy}
                      style={[
                        styles.primaryOutlineBtn,
                        { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                      ]}
                    >
                      <Text
                        style={[
                          styles.btnText,
                          { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Recusar
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : duo?.status === 'pending' ? (
                <Text
                  style={[
                    styles.body,
                    { color: palette.textMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Convite de dupla enviado. Aguardando {friendName} aceitar.
                </Text>
              ) : (
                <View style={styles.duoActiveWrap}>
                  <Text
                    style={[
                      styles.body,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Mantenham uma chama compartilhada: cada dia em que ambos leem soma +1 dia
                    juntos.
                  </Text>
                  <Pressable
                    onPress={handleRequestDuo}
                    disabled={busy}
                    style={[
                      styles.primaryOutlineBtn,
                      {
                        borderColor: palette.primary,
                        backgroundColor: palette.primarySoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.btnText,
                        { color: palette.primary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Convidar para ofensiva em dupla
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Encorajamento e Lembrete gentil */}
            <View style={[styles.section, { borderTopColor: palette.border }]}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Encorajar {friendName}
              </Text>
              <View style={styles.encourageRow}>
                {ENCOURAGEMENT_OPTIONS.map((opt) => (
                  <Pressable
                    key={opt.kind}
                    disabled={busy}
                    onPress={() => handleEncourage(opt.kind, opt.label)}
                    style={[
                      styles.encourageBtn,
                      {
                        backgroundColor: palette.surfaceMuted,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.encourageText,
                        { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {!completedToday && (
                <Pressable
                  onPress={handleNudge}
                  disabled={busy || alreadyNudgedToday}
                  style={[
                    styles.primaryOutlineBtn,
                    {
                      borderColor: alreadyNudgedToday ? palette.border : palette.primary,
                      backgroundColor: alreadyNudgedToday
                        ? palette.surfaceMuted
                        : palette.primarySoft,
                      opacity: alreadyNudgedToday ? 0.7 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.btnText,
                      {
                        color: alreadyNudgedToday ? palette.textMuted : palette.primary,
                        fontFamily: theme.fonts.uiBold,
                      },
                    ]}
                  >
                    {alreadyNudgedToday
                      ? 'Lembrete gentil já enviado hoje'
                      : 'Enviar lembrete gentil (1x hoje)'}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Ações discretas de segurança */}
            <View style={[styles.safetyRow, { borderTopColor: palette.border }]}>
              <Pressable onPress={() => handleRemove(false)} disabled={busy} hitSlop={8}>
                <Text
                  style={[
                    styles.safetyText,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Desfazer amizade
                </Text>
              </Pressable>
              <Pressable onPress={() => handleRemove(true)} disabled={busy} hitSlop={8}>
                <Text
                  style={[
                    styles.safetyText,
                    { color: palette.error, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Bloquear
                </Text>
              </Pressable>
            </View>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function MiniStat({
  icon,
  value,
  label,
}: {
  icon: 'flame' | 'trophy' | 'book' | 'xp';
  value: string;
  label: string;
}) {
  const theme = useAppTheme();
  const palette = theme.colors;
  return (
    <View
      style={[
        styles.statBox,
        { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
      ]}
    >
      <AppIcon name={icon} size={24} />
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
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 16, 13, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.5,
    maxHeight: '90%',
  },
  content: {
    padding: 22,
    paddingBottom: 34,
    gap: 18,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetTitle: { fontSize: 18, fontWeight: '800' },
  closeText: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4 },
  identityWrap: {
    alignItems: 'center',
    gap: 4,
  },
  name: { fontSize: 22, fontWeight: '800', marginTop: 6 },
  levelLine: { fontSize: 13.5 },
  statusLine: { fontSize: 13, textAlign: 'center', marginTop: 2 },
  statsGrid: { gap: 8 },
  statsRow: { flexDirection: 'row', gap: 8 },
  statBox: {
    flex: 1,
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 3,
  },
  statValue: { fontSize: 19, fontWeight: '800', fontVariant: ['tabular-nums'] },
  statLabel: { fontSize: 11.5, textAlign: 'center' },
  section: {
    borderTopWidth: 1,
    paddingTop: 16,
    gap: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 13.5, lineHeight: 20 },
  duoActiveWrap: { gap: 10 },
  badgesStrip: {
    flexDirection: 'row',
    gap: 12,
    paddingVertical: 4,
  },
  badgeStripItem: {
    width: 72,
    alignItems: 'center',
    gap: 6,
  },
  badgeStripLabel: {
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 14,
  },
  duoMetricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  duoStreakText: { fontSize: 17, fontWeight: '800', flex: 1 },
  duoSub: { fontSize: 12.5, fontVariant: ['tabular-nums'] },
  subtleDangerLink: { fontSize: 12.5, alignSelf: 'flex-start' },
  actionRow: { flexDirection: 'row', gap: 8 },
  primaryOutlineBtn: {
    minHeight: 42,
    borderRadius: 12,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  btnText: { fontSize: 13.5, fontWeight: '700' },
  encourageRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  encourageBtn: {
    borderRadius: 12,
    borderWidth: 1,
    paddingVertical: 9,
    paddingHorizontal: 12,
  },
  encourageText: { fontSize: 13, fontWeight: '600' },
  safetyRow: {
    borderTopWidth: 1,
    paddingTop: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  safetyText: { fontSize: 13 },
});
