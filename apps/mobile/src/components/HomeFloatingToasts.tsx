import React, { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '@/src/components/AppIcon';
import { SwipeableToast } from '@/src/components/SwipeableToast';
import { formatSeasonEndDatePtBR } from '@/src/domain/dateUtils';
import {
  countPendingFriendBadges,
  formatInteractionText,
} from '@/src/domain/friendsEngine';
import {
  DEFAULT_TOAST_COOLDOWN_MS,
  DEFAULT_TOAST_MAX_PER_DAY,
  isSeasonalToastFulfilled,
  pickPendingSeasonalTrail,
  shouldShowToast,
} from '@/src/domain/toastPolicyEngine';
import {
  filterActiveSeasonalTrails,
  filterMainPathTrails,
} from '@/src/services/contentService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

/**
 * Toasts flutuantes da tela inicial renderizados em camada própria ACIMA do pager horizontal,
 * garantindo que o arraste lateral para dispensar nunca conflite com a troca de abas.
 *
 * Regras de exibição (persistidas no SQLite via `toastHistory`):
 * - Avisos de reinício/congelamento de ofensiva e de novos conteúdos/trilhas também são toasts.
 * - Nenhum toast aparece mais de 2 vezes no mesmo dia e respeita cooldown mínimo de 4h
 *   mesmo que o usuário feche e reabra o app.
 * - Se o objetivo do toast já foi cumprido (leitura diária feita, trilha sazonal concluída
 *   ou lida hoje, sem pendências de amigos), o toast não é exibido.
 */
export function HomeFloatingToasts() {
  const theme = useAppTheme();
  const palette = theme.colors;

  const initialized = useAppStore((s) => s.initialized);
  const isHomeTabActive = useAppStore((s) => s.activeMainTab === 'index');
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);
  const authAccount = useAppStore((s) => s.authAccount);
  const friendsOverview = useAppStore((s) => s.friendsOverview);
  const profile = useAppStore((s) => s.profile);
  const completions = useAppStore((s) => s.completions);
  const trails = useAppStore((s) => s.trails);
  const todayLocal = useAppStore((s) => s.todayLocal);
  const streakNotice = useAppStore((s) => s.streakNotice);
  const dismissStreakNotice = useAppStore((s) => s.dismissStreakNotice);
  const contentUpdateBanner = useAppStore((s) => s.contentUpdateBanner);
  const dismissContentUpdateBanner = useAppStore((s) => s.dismissContentUpdateBanner);
  const recordToastDisplay = useAppStore((s) => s.recordToastDisplay);

  const mainTrails = useMemo(() => filterMainPathTrails(trails), [trails]);
  const activeSeasonal = useMemo(
    () => filterActiveSeasonalTrails(trails, todayLocal),
    [trails, todayLocal]
  );

  const [showStreakToast, setShowStreakToast] = useState(false);
  const [showContentToast, setShowContentToast] = useState(false);
  const [showDailyToast, setShowDailyToast] = useState(false);
  const [showSeasonalToast, setShowSeasonalToast] = useState(false);
  const [showFriendToast, setShowFriendToast] = useState(false);

  // Evita disparar novamente na mesma sessão em memória se um efeito re-executar
  const evaluatedInSessionRef = useRef<Set<string>>(new Set());

  const completedToday = profile?.last_completed_local_date === todayLocal;

  const primarySeasonal = useMemo(
    () => pickPendingSeasonalTrail(activeSeasonal, completions),
    [activeSeasonal, completions]
  );

  const seasonalFulfilled = useMemo(
    () => isSeasonalToastFulfilled(primarySeasonal, completions, todayLocal),
    [primarySeasonal, completions, todayLocal]
  );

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

  // Limpa marcas em memória quando o dia vira com o app aberto
  useEffect(() => {
    evaluatedInSessionRef.current.clear();
  }, [todayLocal]);

  // Se o usuário mudar de aba enquanto toasts estavam visíveis, fecha-os para não reaparecerem ao voltar
  useEffect(() => {
    if (!isHomeTabActive) {
      if (showStreakToast) {
        setShowStreakToast(false);
        dismissStreakNotice();
      }
      if (showContentToast) {
        setShowContentToast(false);
        dismissContentUpdateBanner();
      }
      if (showDailyToast) setShowDailyToast(false);
      if (showSeasonalToast) setShowSeasonalToast(false);
      if (showFriendToast) setShowFriendToast(false);
    }
  }, [
    dismissContentUpdateBanner,
    dismissStreakNotice,
    isHomeTabActive,
    showContentToast,
    showDailyToast,
    showFriendToast,
    showSeasonalToast,
    showStreakToast,
  ]);

  // 1. Toast de congelamento usado ou reinício de ofensiva
  useEffect(() => {
    if (!initialized || !isHomeTabActive || !streakNotice) return;

    const isFulfilled = streakNotice.type === 'streak_reset' && completedToday;
    if (isFulfilled) {
      dismissStreakNotice();
      return;
    }

    const toastKey = `streak_notice:${streakNotice.type}`;
    const sessionKey = `${todayLocal}:${toastKey}`;
    if (evaluatedInSessionRef.current.has(sessionKey)) return;

    const nowMs = Date.now();
    const history = useAppStore.getState().toastHistory;
    if (
      shouldShowToast(history, toastKey, todayLocal, nowMs, {
        isFulfilled: false,
        maxPerDay: 1,
        cooldownMs: DEFAULT_TOAST_COOLDOWN_MS,
      })
    ) {
      evaluatedInSessionRef.current.add(sessionKey);
      recordToastDisplay(toastKey, nowMs);
      setShowStreakToast(true);
    } else {
      dismissStreakNotice();
    }
  }, [
    completedToday,
    dismissStreakNotice,
    initialized,
    isHomeTabActive,
    recordToastDisplay,
    streakNotice,
    todayLocal,
  ]);

  // 2. Toast de novas trilhas / conteúdos baixados em segundo plano
  useEffect(() => {
    if (!initialized || !isHomeTabActive || !contentUpdateBanner) return;

    const toastKey = 'content_update';
    const sessionKey = `${todayLocal}:${toastKey}:${contentUpdateBanner}`;
    if (evaluatedInSessionRef.current.has(sessionKey)) return;

    const nowMs = Date.now();
    const history = useAppStore.getState().toastHistory;
    if (
      shouldShowToast(history, toastKey, todayLocal, nowMs, {
        isFulfilled: false,
        maxPerDay: DEFAULT_TOAST_MAX_PER_DAY,
        cooldownMs: DEFAULT_TOAST_COOLDOWN_MS,
      })
    ) {
      evaluatedInSessionRef.current.add(sessionKey);
      recordToastDisplay(toastKey, nowMs);
      setShowContentToast(true);
    } else {
      dismissContentUpdateBanner();
    }
  }, [
    contentUpdateBanner,
    dismissContentUpdateBanner,
    initialized,
    isHomeTabActive,
    recordToastDisplay,
    todayLocal,
  ]);

  // 3. Toast de leitura diária (somente se ainda não cumpriu hoje e sem aviso de ofensiva ativo)
  useEffect(() => {
    if (!initialized || !isHomeTabActive || mainTrails.length === 0) return;
    if (completedToday) {
      setShowDailyToast(false);
      return;
    }
    if (streakNotice || showStreakToast) return;

    const toastKey = 'daily_reading';
    const sessionKey = `${todayLocal}:${toastKey}`;
    if (evaluatedInSessionRef.current.has(sessionKey)) return;

    const nowMs = Date.now();
    const history = useAppStore.getState().toastHistory;
    if (
      shouldShowToast(history, toastKey, todayLocal, nowMs, {
        isFulfilled: completedToday,
        maxPerDay: DEFAULT_TOAST_MAX_PER_DAY,
        cooldownMs: DEFAULT_TOAST_COOLDOWN_MS,
      })
    ) {
      evaluatedInSessionRef.current.add(sessionKey);
      recordToastDisplay(toastKey, nowMs);
      setShowDailyToast(true);
    }
  }, [
    completedToday,
    initialized,
    isHomeTabActive,
    mainTrails.length,
    recordToastDisplay,
    showStreakToast,
    streakNotice,
    todayLocal,
  ]);

  // 4. Toast de trilha sazonal (somente se ainda houver lições pendentes e não tiver lido hoje)
  useEffect(() => {
    if (!initialized || !isHomeTabActive) return;
    if (!primarySeasonal || seasonalFulfilled) {
      setShowSeasonalToast(false);
      return;
    }

    const toastKey = `seasonal_trail:${primarySeasonal.id}`;
    const sessionKey = `${todayLocal}:${toastKey}`;
    if (evaluatedInSessionRef.current.has(sessionKey)) return;

    const nowMs = Date.now();
    const history = useAppStore.getState().toastHistory;
    if (
      shouldShowToast(history, toastKey, todayLocal, nowMs, {
        isFulfilled: seasonalFulfilled,
        maxPerDay: DEFAULT_TOAST_MAX_PER_DAY,
        cooldownMs: DEFAULT_TOAST_COOLDOWN_MS,
      })
    ) {
      evaluatedInSessionRef.current.add(sessionKey);
      recordToastDisplay(toastKey, nowMs);
      setShowSeasonalToast(true);
    }
  }, [
    initialized,
    isHomeTabActive,
    primarySeasonal,
    recordToastDisplay,
    seasonalFulfilled,
    todayLocal,
  ]);

  // 5. Toast de pendências na aba Amigos (somente enquanto houver pendências não resolvidas)
  useEffect(() => {
    if (!initialized || !isHomeTabActive) return;
    if (!friendToastSummary) {
      setShowFriendToast(false);
      return;
    }

    const toastKey = 'friend_activity';
    const sessionKey = `${todayLocal}:${toastKey}`;
    if (evaluatedInSessionRef.current.has(sessionKey)) return;

    const nowMs = Date.now();
    const history = useAppStore.getState().toastHistory;
    if (
      shouldShowToast(history, toastKey, todayLocal, nowMs, {
        isFulfilled: false,
        maxPerDay: DEFAULT_TOAST_MAX_PER_DAY,
        cooldownMs: DEFAULT_TOAST_COOLDOWN_MS,
      })
    ) {
      evaluatedInSessionRef.current.add(sessionKey);
      recordToastDisplay(toastKey, nowMs);
      setShowFriendToast(true);
    }
  }, [
    friendToastSummary,
    initialized,
    isHomeTabActive,
    recordToastDisplay,
    todayLocal,
  ]);

  if (!isHomeTabActive) return null;

  const hasVisibleToast =
    (showStreakToast && Boolean(streakNotice)) ||
    (showContentToast && Boolean(contentUpdateBanner)) ||
    (showDailyToast && !completedToday) ||
    (showSeasonalToast && Boolean(primarySeasonal) && !seasonalFulfilled) ||
    (showFriendToast && Boolean(friendToastSummary));

  if (!hasVisibleToast) {
    return null;
  }

  return (
    <View pointerEvents="box-none" style={styles.toastOverlay}>
      {showStreakToast && streakNotice && (
        <SwipeableToast
          durationMs={7500}
          entryDelayMs={120}
          accentColor={
            streakNotice.type === 'freeze_used' ? palette.freeze : palette.warning
          }
          cardStyle={{
            backgroundColor:
              streakNotice.type === 'freeze_used'
                ? palette.freezeSoft
                : palette.warningSoft,
            borderColor:
              streakNotice.type === 'freeze_used' ? palette.freeze : palette.warning,
            shadowColor: palette.shadowColor,
          }}
          onDismiss={() => {
            setShowStreakToast(false);
            dismissStreakNotice();
          }}
        >
          <AppIcon
            name={streakNotice.type === 'freeze_used' ? 'freeze' : 'flame'}
            size={28}
          />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.dailyTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              {streakNotice.title}
            </Text>
            <Text
              style={[
                styles.dailySub,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
              numberOfLines={3}
            >
              {streakNotice.message}
            </Text>
          </View>
        </SwipeableToast>
      )}

      {showContentToast && contentUpdateBanner && (
        <SwipeableToast
          durationMs={6500}
          entryDelayMs={220}
          accentColor={palette.success}
          cardStyle={{
            backgroundColor: palette.successSoft,
            borderColor: palette.success,
            shadowColor: palette.shadowColor,
          }}
          onPress={() => {
            playBubbleSound();
            setShowContentToast(false);
            dismissContentUpdateBanner();
          }}
          onDismiss={() => {
            setShowContentToast(false);
            dismissContentUpdateBanner();
          }}
        >
          <AppIcon name="sparkles" size={28} />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.dailyTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              Novidades no catálogo
            </Text>
            <Text
              style={[
                styles.dailySub,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
              numberOfLines={2}
            >
              {contentUpdateBanner}
            </Text>
          </View>
        </SwipeableToast>
      )}

      {showDailyToast && !completedToday && (
        <SwipeableToast
          durationMs={5000}
          entryDelayMs={160}
          accentColor={palette.primary}
          cardStyle={{
            backgroundColor: palette.surface,
            borderColor: palette.border,
            shadowColor: palette.shadowColor,
          }}
          onDismiss={() => setShowDailyToast(false)}
        >
          <AppIcon name="book" size={30} />
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.dailyTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              Sua leitura diária está te esperando
            </Text>
            <Text
              style={[
                styles.dailySub,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
              numberOfLines={2}
            >
              Conclua uma leitura hoje para somar +1 dia na sua ofensiva.
            </Text>
          </View>
        </SwipeableToast>
      )}

      {showSeasonalToast && primarySeasonal && !seasonalFulfilled && (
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
