import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '@/src/components/AppIcon';
import { SwipeableToast } from '@/src/components/SwipeableToast';
import { formatSeasonEndDatePtBR } from '@/src/domain/dateUtils';
import {
  countPendingFriendBadges,
  formatInteractionText,
} from '@/src/domain/friendsEngine';
import {
  filterActiveSeasonalTrails,
  filterMainPathTrails,
} from '@/src/services/contentService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

let lastDailyToastDate: string | null = null;
let lastSeasonalToastDate: string | null = null;
let lastFriendToastSignature: string | null = null;

/**
 * Toasts flutuantes da tela inicial renderizados em camada própria ACIMA do pager horizontal,
 * garantindo que o arraste lateral para dispensar nunca conflite com a troca de abas.
 */
export function HomeFloatingToasts() {
  const theme = useAppTheme();
  const palette = theme.colors;

  const isHomeTabActive = useAppStore((s) => s.activeMainTab === 'index');
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);
  const authAccount = useAppStore((s) => s.authAccount);
  const friendsOverview = useAppStore((s) => s.friendsOverview);
  const profile = useAppStore((s) => s.profile);
  const trails = useAppStore((s) => s.trails);
  const todayLocal = useAppStore((s) => s.todayLocal);

  const mainTrails = useMemo(() => filterMainPathTrails(trails), [trails]);
  const activeSeasonal = useMemo(
    () => filterActiveSeasonalTrails(trails, todayLocal),
    [trails, todayLocal]
  );

  const [showDailyToast, setShowDailyToast] = useState(false);
  const [showSeasonalToast, setShowSeasonalToast] = useState(false);
  const [showFriendToast, setShowFriendToast] = useState(false);

  const pendingFriendCount = useMemo(
    () => countPendingFriendBadges(friendsOverview, authAccount?.id ?? null),
    [friendsOverview, authAccount?.id]
  );

  const friendToastSummary = useMemo(() => {
    if (!friendsOverview || !authAccount?.id || pendingFriendCount === 0) return null;
    const latestUnread = friendsOverview.interactions.find(
      (i) => i.recipient_id === authAccount.id && i.kind === 'gentle_nudge' && !i.read_at
    );
    if (latestUnread) {
      return {
        signature: `int:${latestUnread.id}`,
        title: `${latestUnread.sender_name || 'Um amigo'} ${formatInteractionText(
          latestUnread.kind
        )}`,
        subtitle: 'Toque para abrir a aba Amigos',
      };
    }
    const incomingReq = friendsOverview.incoming_requests[0];
    if (incomingReq) {
      return {
        signature: `req:${incomingReq.friendship_id}`,
        title: `${incomingReq.display_name || 'Novo amigo'} enviou um pedido de amizade`,
        subtitle: 'Toque para responder na aba Amigos',
      };
    }
    return {
      signature: `cnt:${pendingFriendCount}`,
      title: `Você tem ${pendingFriendCount} novidade(s) na aba Amigos`,
      subtitle: 'Toque para conferir',
    };
  }, [friendsOverview, authAccount?.id, pendingFriendCount]);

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

  useEffect(() => {
    if (!friendToastSummary) return;
    if (lastFriendToastSignature !== friendToastSummary.signature) {
      lastFriendToastSignature = friendToastSummary.signature;
      setShowFriendToast(true);
    }
  }, [friendToastSummary]);

  if (!isHomeTabActive) return null;
  if (
    !showDailyToast &&
    !(showSeasonalToast && primarySeasonal) &&
    !(showFriendToast && friendToastSummary)
  ) {
    return null;
  }

  return (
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
            setShowSeasonalToast(false);
            setActiveMainTab('seasonal');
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

      {showFriendToast && friendToastSummary && (
        <SwipeableToast
          durationMs={6500}
          entryDelayMs={420}
          accentColor={palette.primary}
          cardStyle={{
            backgroundColor: palette.surface,
            borderColor: palette.primary,
            shadowColor: palette.shadowColor,
          }}
          onPress={() => {
            playBubbleSound();
            setShowFriendToast(false);
            setActiveMainTab('friends');
          }}
          onDismiss={() => setShowFriendToast(false)}
        >
          <AppIcon name="olive" size={28} />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.dailyTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
              numberOfLines={2}
            >
              {friendToastSummary.title}
            </Text>
            <Text
              style={[
                styles.dailySub,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
              numberOfLines={1}
            >
              {friendToastSummary.subtitle}
            </Text>
          </View>
          <Text style={[styles.seasonalArrow, { color: palette.primary }]}>→</Text>
        </SwipeableToast>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  toastOverlay: {
    position: 'absolute',
    top: 10,
    left: 16,
    right: 16,
    zIndex: 30,
    gap: 10,
  },
  dailyTitle: { fontSize: 15, fontWeight: '700' },
  dailySub: { fontSize: 13, lineHeight: 18, marginTop: 2 },
  seasonalKicker: { fontSize: 11.5, fontWeight: '700' },
  seasonalTitle: { fontSize: 15, fontWeight: '700', marginTop: 1 },
  seasonalArrow: { fontSize: 18, fontWeight: '700', paddingLeft: 4 },
});
