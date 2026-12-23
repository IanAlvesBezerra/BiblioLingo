import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  Dimensions,
  Easing,
  PanResponder,
  Pressable,
  StyleSheet,
  View,
  type ViewStyle,
} from 'react-native';

interface SwipeableToastProps {
  /** Duração em ms até sair automaticamente (pausa enquanto o usuário segura/arrasta). */
  durationMs: number;
  /** Atraso inicial em ms para entrada escalonada. */
  entryDelayMs?: number;
  /** Cor de destaque da micro barra de tempo na borda inferior. */
  accentColor: string;
  /** Estilo do cartão flutuante (fundo sólido, borda, sombra). */
  cardStyle?: ViewStyle;
  /** Ação opcional ao tocar no cartão sem arrastar. */
  onPress?: () => void;
  /** Chamado quando o toast termina de sair (por tempo ou por arraste). */
  onDismiss: () => void;
  children: React.ReactNode;
}

const SCREEN_WIDTH = Dimensions.get('window').width;
const SWIPE_DISMISS_DISTANCE = 72;
const SWIPE_DISMISS_VELOCITY = 0.5;

/**
 * Notificação flutuante em sobreposição com entrada suave, saída automática
 * (pausável ao tocar/segurar) e dispensa imediata arrastando para esquerda ou direita.
 */
export function SwipeableToast({
  durationMs,
  entryDelayMs = 120,
  accentColor,
  cardStyle,
  onPress,
  onDismiss,
  children,
}: SwipeableToastProps) {
  const dragX = useRef(new Animated.Value(0)).current;
  const enterOpacity = useRef(new Animated.Value(0)).current;
  const enterTranslateY = useRef(new Animated.Value(-16)).current;
  const progress = useRef(new Animated.Value(1)).current;

  const dismissedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startedAtRef = useRef<number | null>(null);
  const remainingMsRef = useRef(durationMs);
  const progressAnimRef = useRef<Animated.CompositeAnimation | null>(null);

  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  const clearAutoDismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (progressAnimRef.current) {
      progressAnimRef.current.stop();
      progressAnimRef.current = null;
    }
  }, []);

  const finishDismiss = useCallback(() => {
    if (dismissedRef.current) return;
    dismissedRef.current = true;
    clearAutoDismiss();
    onDismissRef.current();
  }, [clearAutoDismiss]);

  const animateAutoExit = useCallback(() => {
    if (dismissedRef.current) return;
    clearAutoDismiss();
    Animated.parallel([
      Animated.timing(enterOpacity, {
        toValue: 0,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(enterTranslateY, {
        toValue: -14,
        duration: 220,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(({ finished }) => {
      if (finished) finishDismiss();
    });
  }, [clearAutoDismiss, enterOpacity, enterTranslateY, finishDismiss]);

  const startCountdown = useCallback(
    (ms: number) => {
      if (dismissedRef.current) return;
      clearAutoDismiss();
      const safeMs = Math.max(400, ms);
      remainingMsRef.current = safeMs;
      startedAtRef.current = Date.now();

      timerRef.current = setTimeout(() => {
        animateAutoExit();
      }, safeMs);

      progressAnimRef.current = Animated.timing(progress, {
        toValue: 0,
        duration: safeMs,
        easing: Easing.linear,
        useNativeDriver: false,
      });
      progressAnimRef.current.start();
    },
    [animateAutoExit, clearAutoDismiss, progress]
  );

  const pauseCountdown = useCallback(() => {
    if (dismissedRef.current) return;
    if (startedAtRef.current !== null) {
      const elapsed = Date.now() - startedAtRef.current;
      remainingMsRef.current = Math.max(900, remainingMsRef.current - elapsed);
      startedAtRef.current = null;
    }
    clearAutoDismiss();
  }, [clearAutoDismiss]);

  const resumeCountdown = useCallback(() => {
    if (dismissedRef.current) return;
    if (timerRef.current === null) {
      startCountdown(remainingMsRef.current);
    }
  }, [startCountdown]);

  useEffect(() => {
    const delayTimer = setTimeout(() => {
      if (dismissedRef.current) return;
      Animated.parallel([
        Animated.timing(enterOpacity, {
          toValue: 1,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(enterTranslateY, {
          toValue: 0,
          duration: 240,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start();
      startCountdown(durationMs);
    }, entryDelayMs);

    return () => {
      clearTimeout(delayTimer);
      clearAutoDismiss();
    };
  }, [
    clearAutoDismiss,
    durationMs,
    enterOpacity,
    enterTranslateY,
    entryDelayMs,
    startCountdown,
  ]);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.1,
        onMoveShouldSetPanResponderCapture: (_, gesture) =>
          Math.abs(gesture.dx) > 6 && Math.abs(gesture.dx) > Math.abs(gesture.dy) * 1.1,
        onPanResponderTerminationRequest: () => false,
        onPanResponderGrant: () => {
          pauseCountdown();
        },
        onPanResponderMove: (_, gesture) => {
          dragX.setValue(gesture.dx);
        },
        onPanResponderRelease: (_, gesture) => {
          const shouldDismiss =
            Math.abs(gesture.dx) > SWIPE_DISMISS_DISTANCE ||
            Math.abs(gesture.vx) > SWIPE_DISMISS_VELOCITY;

          if (shouldDismiss) {
            const direction = gesture.dx === 0 ? (gesture.vx >= 0 ? 1 : -1) : gesture.dx > 0 ? 1 : -1;
            clearAutoDismiss();
            Animated.parallel([
              Animated.timing(dragX, {
                toValue: direction * (SCREEN_WIDTH + 60),
                duration: 180,
                easing: Easing.out(Easing.cubic),
                useNativeDriver: true,
              }),
              Animated.timing(enterOpacity, {
                toValue: 0,
                duration: 160,
                useNativeDriver: true,
              }),
            ]).start(() => {
              finishDismiss();
            });
            return;
          }

          Animated.spring(dragX, {
            toValue: 0,
            tension: 120,
            friction: 13,
            useNativeDriver: true,
          }).start();
          resumeCountdown();
        },
        onPanResponderTerminate: () => {
          Animated.spring(dragX, {
            toValue: 0,
            tension: 120,
            friction: 13,
            useNativeDriver: true,
          }).start();
          resumeCountdown();
        },
      }),
    [clearAutoDismiss, dragX, enterOpacity, finishDismiss, pauseCountdown, resumeCountdown]
  );

  const dragOpacity = dragX.interpolate({
    inputRange: [-180, 0, 180],
    outputRange: [0.25, 1, 0.25],
    extrapolate: 'clamp',
  });

  const combinedOpacity = Animated.multiply(enterOpacity, dragOpacity);
  const progressWidth = progress.interpolate({
    inputRange: [0, 1],
    outputRange: ['0%', '100%'],
  });

  const handlePress = () => {
    if (!onPress) return;
    finishDismiss();
    onPress();
  };

  return (
    <Animated.View
      {...panResponder.panHandlers}
      style={[
        styles.wrapper,
        {
          opacity: combinedOpacity,
          transform: [{ translateX: dragX }, { translateY: enterTranslateY }],
        },
      ]}
    >
      <Pressable
        onPress={onPress ? handlePress : undefined}
        onPressIn={pauseCountdown}
        onPressOut={resumeCountdown}
        style={[styles.card, cardStyle]}
      >
        <View style={styles.inner}>{children}</View>
        <View style={styles.progressTrack}>
          <Animated.View
            style={[
              styles.progressFill,
              { backgroundColor: accentColor, width: progressWidth },
            ]}
          />
        </View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '100%',
  },
  card: {
    borderRadius: 16,
    borderWidth: 1.25,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
    elevation: 8,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
    backgroundColor: 'transparent',
  },
  progressFill: {
    height: '100%',
    opacity: 0.65,
  },
});
