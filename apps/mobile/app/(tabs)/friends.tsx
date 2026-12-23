import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { AddFriendModal } from '@/src/components/AddFriendModal';
import { AppIcon } from '@/src/components/AppIcon';
import { FriendProfileModal } from '@/src/components/FriendProfileModal';
import { TactileButton } from '@/src/components/TactileButton';
import { TopStatsBar } from '@/src/components/TopStatsBar';
import { UserAvatar } from '@/src/components/UserAvatar';
import {
  ENCOURAGEMENT_OPTIONS,
  buildFriendInviteUrl,
  buildFriendShareMessage,
  buildWeeklyRanking,
  computeProfileSocialSummary,
  formatInteractionText,
  formatMilestoneText,
  type EncouragementKind,
  type FriendSummary,
} from '@/src/domain/friendsEngine';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

type FriendsSegment = 'friends' | 'week' | 'activity';

function formatRelativeTimePtBR(isoUtc: string): string {
  try {
    const diffMs = Date.now() - new Date(isoUtc).getTime();
    const mins = Math.max(0, Math.floor(diffMs / 60000));
    if (mins < 1) return 'agora';
    if (mins < 60) return `há ${mins} min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `há ${hours} h`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'ontem';
    return `há ${days} dias`;
  } catch {
    return '';
  }
}

export default function FriendsScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();

  const authAccount = useAppStore((s) => s.authAccount);
  const profile = useAppStore((s) => s.profile);
  const completions = useAppStore((s) => s.completions);
  const trails = useAppStore((s) => s.trails);
  const todayLocal = useAppStore((s) => s.todayLocal);
  const friendsOverview = useAppStore((s) => s.friendsOverview);
  const friendsLoading = useAppStore((s) => s.friendsLoading);
  const refreshFriends = useAppStore((s) => s.refreshFriends);
  const respondFriendRequest = useAppStore((s) => s.respondFriendRequest);
  const respondDuoStreak = useAppStore((s) => s.respondDuoStreak);
  const sendEncouragement = useAppStore((s) => s.sendEncouragement);
  const sendNudge = useAppStore((s) => s.sendNudge);
  const markInteractionsAsRead = useAppStore((s) => s.markInteractionsAsRead);

  const [segment, setSegment] = useState<FriendsSegment>('friends');
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [selectedFriendId, setSelectedFriendId] = useState<string | null>(null);
  const [quickEncourageFriendId, setQuickEncourageFriendId] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (authAccount) {
        refreshFriends(true);
      }
    }, [authAccount, refreshFriends])
  );

  useEffect(() => {
    if (segment === 'activity' && authAccount) {
      markInteractionsAsRead();
    }
  }, [segment, authAccount, markInteractionsAsRead]);

  const myUserId = authAccount?.id ?? '';
  const friends = friendsOverview?.friends ?? [];
  const incomingRequests = friendsOverview?.incoming_requests ?? [];
  const outgoingRequests = friendsOverview?.outgoing_requests ?? [];
  const milestones = friendsOverview?.milestones ?? [];
  const interactions = friendsOverview?.interactions ?? [];

  const nudgedTodaySet = useMemo(() => {
    const set = new Set<string>();
    for (const item of interactions) {
      if (
        item.sender_id === myUserId &&
        item.kind === 'gentle_nudge' &&
        item.local_date === todayLocal
      ) {
        set.add(item.recipient_id);
      }
    }
    return set;
  }, [interactions, myUserId, todayLocal]);

  const incomingDuoInvites = useMemo(
    () =>
      friends.filter(
        (f) => f.duo && f.duo.status === 'pending' && f.duo.initiated_by !== myUserId
      ),
    [friends, myUserId]
  );

  const activeDuos = useMemo(
    () => friends.filter((f) => f.duo && f.duo.status === 'active'),
    [friends]
  );

  const receivedInteractions = useMemo(
    () => interactions.filter((i) => i.recipient_id === myUserId),
    [interactions, myUserId]
  );

  const unreadInteractionsCount = useMemo(
    () => receivedInteractions.filter((i) => !i.read_at).length,
    [receivedInteractions]
  );

  const selfSocialSummary = useMemo(
    () => computeProfileSocialSummary(completions, trails, todayLocal),
    [completions, trails, todayLocal]
  );

  const weeklyRanking = useMemo(() => {
    if (!profile || !myUserId) return [];
    return buildWeeklyRanking(myUserId, profile, selfSocialSummary, friends, todayLocal);
  }, [myUserId, profile, selfSocialSummary, friends, todayLocal]);

  const selectedFriend: FriendSummary | null = useMemo(
    () => friends.find((f) => f.user_id === selectedFriendId) ?? null,
    [friends, selectedFriendId]
  );

  const handleQuickNudge = async (friend: FriendSummary) => {
    const res = await sendNudge(friend.user_id);
    if (!res.ok) {
      Alert.alert('Aviso', res.errorMessage || 'Não foi possível enviar o lembrete.');
      return;
    }
    playBubbleSound();
    Alert.alert(
      'Lembrete enviado!',
      `${friend.display_name || 'Seu amigo'} verá seu lembrete gentil ao abrir o app.`
    );
  };

  const handleQuickEncourage = async (
    recipientId: string,
    recipientName: string,
    kind: EncouragementKind,
    label: string,
    milestoneId: string | null = null
  ) => {
    const res = await sendEncouragement(recipientId, kind, milestoneId);
    if (!res.ok) {
      Alert.alert('Erro', res.errorMessage || 'Não foi possível enviar agora.');
      return;
    }
    playBubbleSound();
    setQuickEncourageFriendId(null);
    if (!milestoneId) {
      Alert.alert('Encorajamento enviado!', `Você enviou "${label}" para ${recipientName}.`);
    }
  };

  const handleShareMyCode = async () => {
    const code = friendsOverview?.my_friend_code;
    if (!code) return;
    playBubbleSound();
    try {
      await Share.share({
        message: buildFriendShareMessage(code),
        url: buildFriendInviteUrl(code),
      });
    } catch {
      // Cancelado
    }
  };

  if (!authAccount) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
        <TopStatsBar />
        <ScrollView contentContainerStyle={styles.guestContent}>
          <Text
            style={[
              styles.pageTitle,
              { color: palette.text, fontFamily: theme.fonts.headingBold },
            ]}
          >
            Amigos
          </Text>
          <Text
            style={[
              styles.guestSubtitle,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Caminhe na Palavra acompanhado de quem você ama — família, célula ou amigos da
            igreja.
          </Text>

          <View
            style={[
              styles.guestList,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <GuestBenefitRow
              icon="flame"
              title="Ofensiva em dupla"
              description="Escolha até 5 amigos para manter uma chama compartilhada a cada dia de leitura."
            />
            <View style={[styles.divider, { backgroundColor: palette.border }]} />
            <GuestBenefitRow
              icon="check_badge"
              title="Encorajamento sem cobrança"
              description="Celebre conquistas com Amém e Parabéns, ou envie um lembrete gentil uma vez ao dia."
            />
            <View style={[styles.divider, { backgroundColor: palette.border }]} />
            <GuestBenefitRow
              icon="trophy"
              title="Constância da semana"
              description="Acompanhe quem manteve a leitura nesta semana em um quadro leve, sem rebaixamento."
            />
          </View>

          <TactileButton
            label="Entrar ou criar conta gratuita"
            onPress={() => {
              playBubbleSound();
              router.push('/(tabs)/profile');
            }}
          />
          <Text
            style={[
              styles.guestFootnote,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            O login continua opcional · seu progresso offline nunca se perde.
          </Text>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top']}>
      <TopStatsBar />

      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={friendsLoading}
            onRefresh={() => refreshFriends(false)}
            tintColor={palette.primary}
          />
        }
      >
        {/* Cabeçalho */}
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.pageTitle,
              { color: palette.text, fontFamily: theme.fonts.headingBold },
            ]}
          >
            Amigos
          </Text>
          <Pressable
            onPress={() => {
              playBubbleSound();
              setAddModalVisible(true);
            }}
            style={[styles.addBtn, { backgroundColor: palette.primary }]}
          >
            <Text
              style={[
                styles.addBtnText,
                { color: palette.primaryOn, fontFamily: theme.fonts.uiBold },
              ]}
            >
              + Adicionar
            </Text>
          </Pressable>
        </View>

        {/* Controle segmentado conectado (Amigos · Semana · Atividade) */}
        <View
          style={[
            styles.segmentBar,
            { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
          ]}
        >
          {(
            [
              { id: 'friends', label: 'Amigos' },
              { id: 'week', label: 'Semana' },
              { id: 'activity', label: 'Atividade' },
            ] as const
          ).map((tab) => {
            const active = segment === tab.id;
            const showDot = tab.id === 'activity' && unreadInteractionsCount > 0;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  playBubbleSound();
                  setSegment(tab.id);
                }}
                style={[
                  styles.segmentItem,
                  active && {
                    backgroundColor: palette.surface,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    {
                      color: active ? palette.primary : palette.textMuted,
                      fontFamily: active ? theme.fonts.uiBold : theme.fonts.uiSemiBold,
                    },
                  ]}
                >
                  {tab.label}
                </Text>
                {showDot && (
                  <View style={[styles.unreadDot, { backgroundColor: palette.streak }]} />
                )}
              </Pressable>
            );
          })}
        </View>

        {/* ==================== VISÃO 1: AMIGOS ==================== */}
        {segment === 'friends' && (
          <>
            {/* Convites pendentes (amizade e dupla) */}
            {(incomingRequests.length > 0 || incomingDuoInvites.length > 0) && (
              <View
                style={[
                  styles.surfaceBlock,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Convites pendentes
                </Text>

                {incomingRequests.map((req, idx) => (
                  <View
                    key={req.friendship_id}
                    style={[
                      styles.requestRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                    ]}
                  >
                    <UserAvatar
                      displayName={req.display_name}
                      avatarType={req.avatar_type}
                      avatarValue={req.avatar_value}
                      size={42}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[
                          styles.rowName,
                          { color: palette.text, fontFamily: theme.fonts.uiBold },
                        ]}
                        numberOfLines={1}
                      >
                        {req.display_name || 'Novo amigo'}
                      </Text>
                      <Text
                        style={[
                          styles.rowSub,
                          { color: palette.textMuted, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        Quer acompanhar leituras com você
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        playBubbleSound();
                        respondFriendRequest(req.friendship_id, true);
                      }}
                      style={[styles.smallPrimaryBtn, { backgroundColor: palette.primary }]}
                    >
                      <Text
                        style={[
                          styles.smallBtnText,
                          { color: palette.primaryOn, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        Aceitar
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => respondFriendRequest(req.friendship_id, false)}
                      style={[
                        styles.smallGhostBtn,
                        { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      <Text
                        style={[
                          styles.smallBtnText,
                          { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        ✕
                      </Text>
                    </Pressable>
                  </View>
                ))}

                {incomingDuoInvites.map((friend, idx) => (
                  <View
                    key={`duo-${friend.duo?.id}`}
                    style={[
                      styles.requestRow,
                      (incomingRequests.length > 0 || idx > 0) && {
                        borderTopWidth: 1,
                        borderTopColor: palette.border,
                      },
                    ]}
                  >
                    <UserAvatar
                      displayName={friend.display_name}
                      avatarType={friend.avatar_type}
                      avatarValue={friend.avatar_value}
                      size={42}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[
                          styles.rowName,
                          { color: palette.text, fontFamily: theme.fonts.uiBold },
                        ]}
                        numberOfLines={1}
                      >
                        {friend.display_name || 'Amigo'}
                      </Text>
                      <Text
                        style={[
                          styles.rowSub,
                          { color: palette.textMuted, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        Convidou você para uma ofensiva em dupla
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        if (!friend.duo) return;
                        playBubbleSound();
                        respondDuoStreak(friend.duo.id, true);
                      }}
                      style={[styles.smallPrimaryBtn, { backgroundColor: palette.primary }]}
                    >
                      <Text
                        style={[
                          styles.smallBtnText,
                          { color: palette.primaryOn, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        Aceitar
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        if (!friend.duo) return;
                        respondDuoStreak(friend.duo.id, false);
                      }}
                      style={[
                        styles.smallGhostBtn,
                        { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      <Text
                        style={[
                          styles.smallBtnText,
                          { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        ✕
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            {/* Ofensivas em Dupla ativas */}
            {activeDuos.length > 0 && (
              <View
                style={[
                  styles.surfaceBlock,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Ofensivas em dupla
                </Text>
                {activeDuos.map((friend, idx) => {
                  const bothDoneToday =
                    profile?.last_completed_local_date === todayLocal &&
                    friend.last_completed_local_date === todayLocal;
                  return (
                    <Pressable
                      key={`active-duo-${friend.user_id}`}
                      onPress={() => {
                        playBubbleSound();
                        setSelectedFriendId(friend.user_id);
                      }}
                      style={[
                        styles.duoRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                      ]}
                    >
                      <View style={styles.duoAvatarPair}>
                        <UserAvatar
                          displayName={profile?.display_name}
                          avatarType={profile?.avatar_type}
                          avatarValue={profile?.avatar_value}
                          size={34}
                        />
                        <View style={styles.duoSecondAvatar}>
                          <UserAvatar
                            displayName={friend.display_name}
                            avatarType={friend.avatar_type}
                            avatarValue={friend.avatar_value}
                            size={34}
                          />
                        </View>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text
                          style={[
                            styles.rowName,
                            { color: palette.text, fontFamily: theme.fonts.uiBold },
                          ]}
                          numberOfLines={1}
                        >
                          Você e {friend.display_name || 'Amigo'}
                        </Text>
                        <Text
                          style={[
                            styles.rowSub,
                            {
                              color: bothDoneToday ? palette.success : palette.textMuted,
                              fontFamily: theme.fonts.ui,
                            },
                          ]}
                        >
                          {bothDoneToday
                            ? 'Ambos leram hoje'
                            : friend.last_completed_local_date === todayLocal
                            ? `${friend.display_name || 'Amigo'} já leu hoje`
                            : 'Aguardando leitura de hoje'}
                        </Text>
                      </View>
                      <View style={styles.streakInline}>
                        <AppIcon name="flame" size={18} />
                        <Text
                          style={[
                            styles.streakNumber,
                            { color: palette.streak, fontFamily: theme.fonts.uiBold },
                          ]}
                        >
                          {friend.duo?.current_streak ?? 0}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}

            {/* Lista principal de amigos */}
            {friends.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: palette.text, fontFamily: theme.fonts.headingBold },
                  ]}
                >
                  Convide seus primeiros amigos
                </Text>
                <Text
                  style={[
                    styles.emptyBody,
                    { color: palette.textMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Compartilhe seu código para acompanhar o ritmo de leitura e incentivar quem
                  caminha com você.
                </Text>

                {friendsOverview?.my_friend_code && (
                  <View
                    style={[
                      styles.inlineCodePill,
                      {
                        backgroundColor: palette.surfaceMuted,
                        borderColor: palette.border,
                      },
                    ]}
                  >
                    <Text
                      selectable
                      style={[
                        styles.inlineCodeText,
                        { color: palette.primary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      {friendsOverview.my_friend_code}
                    </Text>
                  </View>
                )}

                <View style={styles.emptyActions}>
                  <TactileButton
                    label="Compartilhar link de convite"
                    onPress={handleShareMyCode}
                  />
                  <Pressable
                    onPress={() => {
                      playBubbleSound();
                      setAddModalVisible(true);
                    }}
                    style={[
                      styles.secondaryWideBtn,
                      { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                    ]}
                  >
                    <Text
                      style={[
                        styles.secondaryWideText,
                        { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Digitar código de um amigo
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.surfaceBlock,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Seus amigos ({friends.length})
                </Text>

                {friends.map((friend, idx) => {
                  const doneToday = friend.last_completed_local_date === todayLocal;
                  const nudged = nudgedTodaySet.has(friend.user_id);
                  const showingQuickEncourage = quickEncourageFriendId === friend.user_id;
                  const friendName = friend.display_name?.trim() || 'Amigo';

                  return (
                    <View
                      key={friend.friendship_id}
                      style={[
                        styles.friendItemWrap,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                      ]}
                    >
                      <Pressable
                        onPress={() => {
                          playBubbleSound();
                          setSelectedFriendId(friend.user_id);
                        }}
                        style={styles.friendRow}
                      >
                        <UserAvatar
                          displayName={friend.display_name}
                          avatarType={friend.avatar_type}
                          avatarValue={friend.avatar_value}
                          size={46}
                        />
                        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <Text
                            style={[
                              styles.rowName,
                              { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                            ]}
                            numberOfLines={1}
                          >
                            {friendName}
                          </Text>
                          <Text
                            style={[
                              styles.rowSub,
                              { color: palette.textMuted, fontFamily: theme.fonts.ui },
                            ]}
                            numberOfLines={1}
                          >
                            {friend.current_lesson_label
                              ? `${friend.current_lesson_label}${
                                  friend.current_trail_title
                                    ? ` · ${friend.current_trail_title}`
                                    : ''
                                }`
                              : 'Começando a jornada'}
                          </Text>
                          <Text
                            style={[
                              styles.rowMeta,
                              {
                                color: doneToday ? palette.success : palette.textMuted,
                                fontFamily: theme.fonts.uiMedium,
                              },
                            ]}
                          >
                            {doneToday ? 'Leu hoje' : 'Ainda não leu hoje'} · {friend.current_streak}{' '}
                            {friend.current_streak === 1 ? 'dia' : 'dias'}
                          </Text>
                        </View>

                        {doneToday ? (
                          <Pressable
                            onPress={() => {
                              playBubbleSound();
                              setQuickEncourageFriendId(
                                showingQuickEncourage ? null : friend.user_id
                              );
                            }}
                            style={[
                              styles.rowActionBtn,
                              {
                                borderColor: palette.primary,
                                backgroundColor: palette.primarySoft,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.rowActionText,
                                { color: palette.primary, fontFamily: theme.fonts.uiBold },
                              ]}
                            >
                              Encorajar
                            </Text>
                          </Pressable>
                        ) : (
                          <Pressable
                            disabled={nudged}
                            onPress={() => handleQuickNudge(friend)}
                            style={[
                              styles.rowActionBtn,
                              {
                                borderColor: nudged ? palette.border : palette.primary,
                                backgroundColor: nudged
                                  ? palette.surfaceMuted
                                  : palette.primarySoft,
                                opacity: nudged ? 0.65 : 1,
                              },
                            ]}
                          >
                            <Text
                              style={[
                                styles.rowActionText,
                                {
                                  color: nudged ? palette.textMuted : palette.primary,
                                  fontFamily: theme.fonts.uiBold,
                                },
                              ]}
                            >
                              {nudged ? 'Lembrado' : 'Lembrar'}
                            </Text>
                          </Pressable>
                        )}
                      </Pressable>

                      {showingQuickEncourage && (
                        <View style={styles.quickEncourageBar}>
                          {ENCOURAGEMENT_OPTIONS.map((opt) => (
                            <Pressable
                              key={opt.kind}
                              onPress={() =>
                                handleQuickEncourage(
                                  friend.user_id,
                                  friendName,
                                  opt.kind,
                                  opt.label
                                )
                              }
                              style={[
                                styles.quickEncourageChip,
                                {
                                  backgroundColor: palette.surfaceMuted,
                                  borderColor: palette.border,
                                },
                              ]}
                            >
                              <Text
                                style={[
                                  styles.quickEncourageText,
                                  { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                                ]}
                              >
                                {opt.label}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {outgoingRequests.length > 0 && (
              <Text
                style={[
                  styles.outgoingHint,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {outgoingRequests.length === 1
                  ? `1 pedido enviado aguardando resposta (${outgoingRequests[0].display_name || 'amigo'}).`
                  : `${outgoingRequests.length} pedidos enviados aguardando resposta.`}
              </Text>
            )}
          </>
        )}

        {/* ==================== VISÃO 2: SEMANA (RANKING LEVE) ==================== */}
        {segment === 'week' && (
          <View
            style={[
              styles.surfaceBlock,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={{ gap: 2 }}>
              <Text
                style={[
                  styles.sectionHeading,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Constância da semana
              </Text>
              <Text
                style={[
                  styles.rowSub,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Ordenado por dias lidos de segunda a domingo (XP como desempate).
              </Text>
            </View>

            {weeklyRanking.map((entry, idx) => (
              <Pressable
                key={entry.user_id}
                disabled={entry.is_self}
                onPress={() => {
                  if (!entry.is_self) {
                    playBubbleSound();
                    setSelectedFriendId(entry.user_id);
                  }
                }}
                style={[
                  styles.rankRow,
                  idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                  entry.is_self && {
                    backgroundColor: palette.primarySoft,
                    marginHorizontal: -16,
                    paddingHorizontal: 16,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.rankPos,
                    {
                      color: idx === 0 ? palette.xp : palette.textMuted,
                      fontFamily: theme.fonts.uiBold,
                    },
                  ]}
                >
                  {idx + 1}º
                </Text>
                <UserAvatar
                  displayName={entry.display_name}
                  avatarType={entry.avatar_type}
                  avatarValue={entry.avatar_value}
                  size={40}
                />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text
                    style={[
                      styles.rowName,
                      { color: palette.text, fontFamily: theme.fonts.uiBold },
                    ]}
                    numberOfLines={1}
                  >
                    {entry.is_self ? `${entry.display_name} (Você)` : entry.display_name}
                  </Text>
                  <Text
                    style={[
                      styles.rowSub,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    {entry.weekly_xp} XP na semana · {entry.current_streak}{' '}
                    {entry.current_streak === 1 ? 'dia' : 'dias'} de ofensiva
                  </Text>
                </View>
                <Text
                  style={[
                    styles.rankDays,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {entry.weekly_days_count} {entry.weekly_days_count === 1 ? 'dia' : 'dias'}
                </Text>
              </Pressable>
            ))}
          </View>
        )}

        {/* ==================== VISÃO 3: ATIVIDADE (FEED E RECADOS) ==================== */}
        {segment === 'activity' && (
          <>
            {receivedInteractions.length > 0 && (
              <View
                style={[
                  styles.surfaceBlock,
                  { backgroundColor: palette.surface, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    styles.sectionHeading,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Recados recebidos
                </Text>
                {receivedInteractions.slice(0, 12).map((item, idx) => (
                  <View
                    key={item.id}
                    style={[
                      styles.activityRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                    ]}
                  >
                    <UserAvatar
                      displayName={item.sender_name}
                      avatarType={item.sender_avatar_type}
                      avatarValue={item.sender_avatar_value}
                      size={38}
                    />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text
                        style={[
                          styles.activityText,
                          { color: palette.text, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        <Text style={{ fontFamily: theme.fonts.uiBold }}>
                          {item.sender_name || 'Amigo'}
                        </Text>{' '}
                        {formatInteractionText(item.kind)}
                      </Text>
                      <Text
                        style={[
                          styles.rowMeta,
                          { color: palette.textMuted, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        {formatRelativeTimePtBR(item.created_at)}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}

            <View
              style={[
                styles.surfaceBlock,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <Text
                style={[
                  styles.sectionHeading,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Marcos recentes
              </Text>

              {milestones.length === 0 ? (
                <Text
                  style={[
                    styles.rowSub,
                    { color: palette.textMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Quando você ou seus amigos alcançarem 3 ou 7 dias seguidos, subirem de nível
                  ou concluírem uma trilha, as conquistas aparecerão aqui para celebrar juntos.
                </Text>
              ) : (
                milestones.map((m, idx) => {
                  const isMine = m.user_id === myUserId;
                  const actorName = isMine
                    ? 'Você'
                    : m.display_name?.trim() || 'Amigo';
                  return (
                    <View
                      key={m.id}
                      style={[
                        styles.milestoneItem,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                      ]}
                    >
                      <View style={styles.activityRow}>
                        <UserAvatar
                          displayName={m.display_name}
                          avatarType={m.avatar_type}
                          avatarValue={m.avatar_value}
                          size={38}
                        />
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Text
                            style={[
                              styles.activityText,
                              { color: palette.text, fontFamily: theme.fonts.ui },
                            ]}
                          >
                            <Text style={{ fontFamily: theme.fonts.uiBold }}>
                              {actorName}
                            </Text>{' '}
                            {formatMilestoneText(m)}
                          </Text>
                          <Text
                            style={[
                              styles.rowMeta,
                              { color: palette.textMuted, fontFamily: theme.fonts.ui },
                            ]}
                          >
                            {formatRelativeTimePtBR(m.created_at)}
                          </Text>
                        </View>
                      </View>

                      {!isMine && (
                        <View style={styles.reactionRow}>
                          {ENCOURAGEMENT_OPTIONS.map((opt) => {
                            const reacted = m.my_reactions?.includes(opt.kind);
                            const count = m.reaction_counts?.[opt.kind] ?? 0;
                            return (
                              <Pressable
                                key={opt.kind}
                                disabled={reacted}
                                onPress={() =>
                                  handleQuickEncourage(
                                    m.user_id,
                                    actorName,
                                    opt.kind,
                                    opt.label,
                                    m.id
                                  )
                                }
                                style={[
                                  styles.reactionBtn,
                                  {
                                    backgroundColor: reacted
                                      ? palette.primarySoft
                                      : palette.surfaceMuted,
                                    borderColor: reacted ? palette.primary : palette.border,
                                  },
                                ]}
                              >
                                <Text
                                  style={[
                                    styles.reactionBtnText,
                                    {
                                      color: reacted ? palette.primary : palette.textMuted,
                                      fontFamily: theme.fonts.uiSemiBold,
                                    },
                                  ]}
                                >
                                  {opt.shortLabel}
                                  {count > 0 ? ` · ${count}` : ''}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })
              )}
            </View>
          </>
        )}
      </ScrollView>

      <AddFriendModal
        visible={addModalVisible}
        myFriendCode={friendsOverview?.my_friend_code ?? null}
        onClose={() => setAddModalVisible(false)}
      />

      <FriendProfileModal
        friend={selectedFriend}
        todayLocal={todayLocal}
        myUserId={myUserId}
        alreadyNudgedToday={
          selectedFriend ? nudgedTodaySet.has(selectedFriend.user_id) : false
        }
        onClose={() => setSelectedFriendId(null)}
      />
    </SafeAreaView>
  );
}

function GuestBenefitRow({
  icon,
  title,
  description,
}: {
  icon: 'flame' | 'check_badge' | 'trophy';
  title: string;
  description: string;
}) {
  const theme = useAppTheme();
  const palette = theme.colors;
  return (
    <View style={styles.guestRow}>
      <AppIcon name={icon} size={28} />
      <View style={{ flex: 1, gap: 2 }}>
        <Text
          style={[
            styles.rowName,
            { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
          ]}
        >
          {title}
        </Text>
        <Text
          style={[
            styles.rowSub,
            { color: palette.textMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          {description}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 20, paddingVertical: 16, paddingBottom: 40, gap: 16 },
  guestContent: { paddingHorizontal: 20, paddingVertical: 20, paddingBottom: 40, gap: 16 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  pageTitle: { fontSize: 26, fontWeight: '800' },
  addBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
  },
  addBtnText: { fontSize: 13.5, fontWeight: '700' },
  segmentBar: {
    flexDirection: 'row',
    borderRadius: 14,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 11,
  },
  segmentLabel: { fontSize: 13.5 },
  unreadDot: { width: 7, height: 7, borderRadius: 4 },
  surfaceBlock: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  sectionHeading: { fontSize: 16, fontWeight: '700' },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
  },
  duoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 12,
  },
  duoAvatarPair: { flexDirection: 'row', alignItems: 'center' },
  duoSecondAvatar: { marginLeft: -10 },
  streakInline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  streakNumber: { fontSize: 16, fontWeight: '800', fontVariant: ['tabular-nums'] },
  smallPrimaryBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
  },
  smallGhostBtn: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  smallBtnText: { fontSize: 12.5, fontWeight: '700' },
  friendItemWrap: { paddingTop: 12, gap: 10 },
  friendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  rowName: { fontSize: 15, fontWeight: '700' },
  rowSub: { fontSize: 13, lineHeight: 18 },
  rowMeta: { fontSize: 12, fontVariant: ['tabular-nums'] },
  rowActionBtn: {
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
    flexShrink: 0,
  },
  rowActionText: { fontSize: 12, fontWeight: '700' },
  quickEncourageBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingLeft: 58,
  },
  quickEncourageChip: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  quickEncourageText: { fontSize: 12.5 },
  emptyBox: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 12,
    alignItems: 'center',
  },
  emptyBody: { fontSize: 13.5, lineHeight: 20, textAlign: 'center' },
  inlineCodePill: {
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 10,
  },
  inlineCodeText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  emptyActions: { width: '100%', gap: 8, marginTop: 4 },
  secondaryWideBtn: {
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryWideText: { fontSize: 13.5, fontWeight: '600' },
  outgoingHint: { fontSize: 12.5, textAlign: 'center' },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
  },
  rankPos: { width: 28, fontSize: 15, fontVariant: ['tabular-nums'] },
  rankDays: { fontSize: 14, fontWeight: '800', fontVariant: ['tabular-nums'] },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingTop: 12,
  },
  activityText: { fontSize: 13.5, lineHeight: 19 },
  milestoneItem: { gap: 8 },
  reactionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    paddingLeft: 48,
  },
  reactionBtn: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  reactionBtnText: { fontSize: 12, fontVariant: ['tabular-nums'] },
  guestSubtitle: { fontSize: 15, lineHeight: 22 },
  guestList: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  guestRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  divider: { height: 1 },
  guestFootnote: { fontSize: 12.5, textAlign: 'center' },
});
