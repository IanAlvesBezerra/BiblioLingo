import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Animated,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { Slot, useSegments } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { HomeFloatingToasts } from '@/src/components/HomeFloatingToasts';
import { TopStatsBar } from '@/src/components/TopStatsBar';
import { countPendingFriendBadges } from '@/src/domain/friendsEngine';
import FriendsScreen from '@/src/screens/FriendsScreen';
import MainMapScreen from '@/src/screens/MainMapScreen';
import ProfileScreen from '@/src/screens/ProfileScreen';
import SeasonalTrailsScreen from '@/src/screens/SeasonalTrailsScreen';
import { useAppStore, type MainTabKey } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

const TAB_ITEMS: Array<{
  key: MainTabKey;
  title: string;
}> = [
  { key: 'index', title: 'Mapa' },
  { key: 'seasonal', title: 'Sazonais' },
  { key: 'friends', title: 'Amigos' },
  { key: 'profile', title: 'Perfil' },
];

const TAB_KEYS: MainTabKey[] = TAB_ITEMS.map((t) => t.key);
const TAB_BAR_PADDING_H = 8;
const CAPSULE_HEIGHT = 58;

// Telas memoizadas para jamais re-renderizarem ao trocar de aba no pager
const MemoMainMapScreen = React.memo(MainMapScreen);
const MemoSeasonalTrailsScreen = React.memo(SeasonalTrailsScreen);
const MemoFriendsScreen = React.memo(FriendsScreen);
const MemoProfileScreen = React.memo(ProfileScreen);

function parseRouteTab(segment: string | undefined): MainTabKey {
  if (segment === 'seasonal' || segment === 'friends' || segment === 'profile') {
    return segment;
  }
  return 'index';
}

function TabIcon({
  tabKey,
  active,
  color,
  size = 21,
}: {
  tabKey: MainTabKey;
  active: boolean;
  color: string;
  size?: number;
}) {
  if (tabKey === 'index') {
    if (active) {
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Path d="M3 6.2L8.3 4.1V17.9L3 20V6.2Z" fill={color} />
          <Path d="M9.7 4.4L14.3 6.1V19.6L9.7 17.9V4.4Z" fill={color} />
          <Path d="M15.7 5.9L21 3.8V17.6L15.7 19.7V5.9Z" fill={color} />
        </Svg>
      );
    }
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M3 6.2L9 4L15 6.2L21 4V17.8L15 20L9 17.8L3 20V6.2Z"
          stroke={color}
          strokeWidth={1.8}
          strokeLinejoin="round"
        />
        <Path d="M9 4V17.8" stroke={color} strokeWidth={1.6} />
        <Path d="M15 6.2V20" stroke={color} strokeWidth={1.6} />
      </Svg>
    );
  }

  if (tabKey === 'seasonal') {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Path
          d="M10.5 3L12.3 8.1L17.4 9.9L12.3 11.7L10.5 16.8L8.7 11.7L3.6 9.9L8.7 8.1L10.5 3Z"
          fill={active ? color : 'none'}
          stroke={color}
          strokeWidth={active ? 1.2 : 1.8}
          strokeLinejoin="round"
        />
        <Path
          d="M18.2 13.8L19.1 16.4L21.7 17.3L19.1 18.2L18.2 20.8L17.3 18.2L14.7 17.3L17.3 16.4L18.2 13.8Z"
          fill={active ? color : 'none'}
          stroke={color}
          strokeWidth={active ? 1.1 : 1.65}
          strokeLinejoin="round"
        />
      </Svg>
    );
  }

  if (tabKey === 'friends') {
    if (active) {
      return (
        <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
          <Circle cx="9" cy="8" r="3.5" fill={color} />
          <Path
            d="M2.6 19.2C2.9 15.8 5.6 13.6 9 13.6C12.4 13.6 15.1 15.8 15.4 19.2C15.4 19.8 15 20.2 14.4 20.2H3.6C3 20.2 2.6 19.8 2.6 19.2Z"
            fill={color}
          />
          <Circle cx="16.7" cy="9.2" r="2.7" fill={color} />
          <Path
            d="M15.4 14.2C18.3 14.4 20.8 16.1 21.3 19.2C21.4 19.8 20.9 20.2 20.3 20.2H16.6C16.7 18.2 16.3 16 15.4 14.2Z"
            fill={color}
          />
        </Svg>
      );
    }
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="9" cy="8" r="3.3" stroke={color} strokeWidth={1.8} />
        <Path
          d="M2.8 19.6C3.1 16.2 5.7 14 9 14C12.3 14 14.9 16.2 15.2 19.6"
          stroke={color}
          strokeWidth={1.8}
          strokeLinecap="round"
        />
        <Circle cx="16.8" cy="9.2" r="2.5" stroke={color} strokeWidth={1.7} />
        <Path
          d="M15.6 14.4C18.3 14.6 20.7 16.4 21.1 19.6"
          stroke={color}
          strokeWidth={1.7}
          strokeLinecap="round"
        />
      </Svg>
    );
  }

  // profile
  if (active) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
        <Circle cx="12" cy="8.2" r="3.9" fill={color} />
        <Path
          d="M4.5 19.5C4.8 15.8 7.9 13.7 12 13.7C16.1 13.7 19.2 15.8 19.5 19.5C19.5 20.1 19.1 20.5 18.5 20.5H5.5C4.9 20.5 4.5 20.1 4.5 19.5Z"
          fill={color}
        />
      </Svg>
    );
  }
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx="12" cy="8.2" r="3.7" stroke={color} strokeWidth={1.85} />
      <Path
        d="M4.8 19.8C5.1 16.2 8 14 12 14C16 14 18.9 16.2 19.2 19.8"
        stroke={color}
        strokeWidth={1.85}
        strokeLinecap="round"
      />
    </Svg>
  );
}

/**
 * Barra inferior isolada com cápsula arredondada deslizante ligada diretamente
 * ao `scrollX` nativo (60fps tanto ao arrastar quanto ao tocar nos botões).
 */
const BottomTabBar = React.memo(function BottomTabBar({
  bottomInset,
  pageWidth,
  scrollX,
  onSelectTab,
}: {
  bottomInset: number;
  pageWidth: number;
  scrollX: Animated.Value;
  onSelectTab: (tabKey: MainTabKey) => void;
}) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const activeMainTab = useAppStore((s) => s.activeMainTab);
  const authAccountId = useAppStore((s) => s.authAccount?.id ?? null);
  const friendsOverview = useAppStore((s) => s.friendsOverview);

  const friendBadgeCount = countPendingFriendBadges(friendsOverview, authAccountId);

  const activeTint = theme.isDark ? palette.gold : '#52301B';
  const inactiveTint = theme.isDark ? '#877768' : '#9A8A7B';
  const activePillBg = theme.isDark ? 'rgba(216, 176, 110, 0.20)' : '#E6D6BE';
  const activePillBorder = theme.isDark ? 'rgba(216, 176, 110, 0.36)' : '#D3BD9D';

  const safeWidth = Math.max(pageWidth, 1);
  const slotWidth = Math.max(
    1,
    (safeWidth - TAB_BAR_PADDING_H * 2) / TAB_ITEMS.length
  );
  const capsuleWidth = Math.min(slotWidth - 4, 84);
  const capsuleLeft = (slotWidth - capsuleWidth) / 2;

  const indicatorTranslateX = useMemo(
    () =>
      scrollX.interpolate({
        inputRange: TAB_ITEMS.map((_, idx) => idx * safeWidth),
        outputRange: TAB_ITEMS.map((_, idx) => idx * slotWidth),
        extrapolate: 'clamp',
      }),
    [scrollX, safeWidth, slotWidth]
  );

  return (
    <View
      style={[
        styles.tabBar,
        {
          backgroundColor: palette.surface,
          borderTopColor: palette.border,
          paddingBottom: bottomInset,
        },
      ]}
    >
      <View style={styles.tabRow}>
        {/* Cápsula circular deslizante que envolve ícone + nome da aba */}
        <Animated.View
          pointerEvents="none"
          style={[
            styles.slidingCapsule,
            {
              width: capsuleWidth,
              left: capsuleLeft,
              backgroundColor: activePillBg,
              borderColor: activePillBorder,
              transform: [{ translateX: indicatorTranslateX }],
            },
          ]}
        />

        {TAB_ITEMS.map((item) => {
          const active = activeMainTab === item.key;
          const tint = active ? activeTint : inactiveTint;
          const showBadge = item.key === 'friends' && friendBadgeCount > 0;

          return (
            <Pressable
              key={item.key}
              onPress={() => onSelectTab(item.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.title}
              style={({ pressed }) => [
                styles.tabBtn,
                pressed && { opacity: 0.72 },
              ]}
            >
              <View style={styles.iconWrap}>
                <TabIcon tabKey={item.key} active={active} color={tint} size={21} />
                {showBadge && (
                  <View style={[styles.badge, { backgroundColor: palette.streak }]}>
                    <Text style={styles.badgeText}>
                      {friendBadgeCount > 9 ? '9+' : friendBadgeCount}
                    </Text>
                  </View>
                )}
              </View>
              <Text
                numberOfLines={1}
                style={[
                  styles.tabLabel,
                  {
                    color: tint,
                    fontFamily: active ? theme.fonts.uiBold : theme.fonts.uiMedium,
                  },
                ]}
              >
                {item.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
});

/**
 * Layout das 4 abas principais com todas as telas pré-carregadas em cache
 * dentro de um Animated.ScrollView horizontal com paginação nativa (60fps) +
 * barra inferior sincronizada diretamente ao offset de rolagem.
 */
export default function TabLayout() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const insets = useSafeAreaInsets();
  const { width: pageWidth } = useWindowDimensions();
  const segments = useSegments();
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);

  const pagerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const pageWidthRef = useRef(pageWidth);
  pageWidthRef.current = pageWidth;

  const initialIdx = Math.max(
    0,
    TAB_KEYS.indexOf(useAppStore.getState().activeMainTab)
  );
  const scrollX = useRef(new Animated.Value(initialIdx * pageWidth)).current;
  const lastIndexRef = useRef(initialIdx);
  const isDraggingRef = useRef(false);
  const programmaticScrollUntilRef = useRef(0);
  const lastRouteKeyRef = useRef<string>('');

  // Sincroniza rotas externas (ex.: router.replace('/(tabs)/friends') ou '/(tabs)/profile')
  useEffect(() => {
    if (segments[0] !== '(tabs)') return;
    const routeKey = `${segments[0]}/${segments[1] ?? 'index'}`;
    if (routeKey === lastRouteKeyRef.current) return;
    lastRouteKeyRef.current = routeKey;
    const targetTab = parseRouteTab(segments[1]);
    setActiveMainTab(targetTab);
  }, [segments, setActiveMainTab]);

  // Move o pager imperativamente quando a aba ativa muda por código (toasts, deep links, botões internos)
  useEffect(() => {
    const unsubscribe = useAppStore.subscribe((state, prevState) => {
      if (state.activeMainTab === prevState.activeMainTab) return;
      const targetIdx = Math.max(0, TAB_KEYS.indexOf(state.activeMainTab));
      const width = pageWidthRef.current;
      if (targetIdx !== lastIndexRef.current && width > 0) {
        isDraggingRef.current = false;
        programmaticScrollUntilRef.current = Date.now() + 450;
        lastIndexRef.current = targetIdx;
        pagerRef.current?.scrollTo({ x: targetIdx * width, animated: true });
      }
    });
    return unsubscribe;
  }, []);

  // Mantém a posição alinhada no mount e caso a largura da tela mude (rotação / split screen)
  useEffect(() => {
    const idx = Math.max(0, TAB_KEYS.indexOf(useAppStore.getState().activeMainTab));
    lastIndexRef.current = idx;
    if (pageWidth > 0) {
      scrollX.setValue(idx * pageWidth);
      pagerRef.current?.scrollTo({ x: idx * pageWidth, animated: false });
    }
  }, [pageWidth, scrollX]);

  const handleScrollListener = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const width = pageWidthRef.current;
      if (
        !isDraggingRef.current ||
        width <= 0 ||
        Date.now() < programmaticScrollUntilRef.current
      ) {
        return;
      }
      const x = e.nativeEvent.contentOffset.x;
      const nearestIdx = Math.max(
        0,
        Math.min(TAB_KEYS.length - 1, Math.round(x / width))
      );
      if (nearestIdx !== lastIndexRef.current) {
        lastIndexRef.current = nearestIdx;
        setActiveMainTab(TAB_KEYS[nearestIdx]);
      }
    },
    [setActiveMainTab]
  );

  const onAnimatedScroll = useMemo(
    () =>
      Animated.event(
        [{ nativeEvent: { contentOffset: { x: scrollX } } }],
        {
          useNativeDriver: true,
          listener: handleScrollListener,
        }
      ),
    [scrollX, handleScrollListener]
  );

  const handleMomentumEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const wasDragging = isDraggingRef.current;
      isDraggingRef.current = false;
      const width = pageWidthRef.current;
      if (!wasDragging && Date.now() < programmaticScrollUntilRef.current) {
        return;
      }
      if (width <= 0) return;
      const x = e.nativeEvent.contentOffset.x;
      const finalIdx = Math.max(
        0,
        Math.min(TAB_KEYS.length - 1, Math.round(x / width))
      );
      if (finalIdx !== lastIndexRef.current) {
        lastIndexRef.current = finalIdx;
        setActiveMainTab(TAB_KEYS[finalIdx]);
      }
    },
    [setActiveMainTab]
  );

  const handleSelectTab = useCallback(
    (tabKey: MainTabKey) => {
      const targetIdx = TAB_KEYS.indexOf(tabKey);
      const width = pageWidthRef.current;
      if (targetIdx === -1 || targetIdx === lastIndexRef.current) return;

      isDraggingRef.current = false;
      programmaticScrollUntilRef.current = Date.now() + 450;
      lastIndexRef.current = targetIdx;
      if (width > 0) {
        pagerRef.current?.scrollTo({ x: targetIdx * width, animated: true });
      }
      setActiveMainTab(tabKey);
    },
    [setActiveMainTab]
  );

  const bottomInset = Math.max(8, insets.bottom);

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.bg }]} edges={['top']}>
      {/* Slot oculto mantém o roteamento tipado do Expo Router para /(tabs)/* */}
      <View style={styles.hiddenSlot}>
        <Slot />
      </View>

      {/* Barra superior fixa — não acompanha o arraste horizontal entre as abas */}
      <TopStatsBar />

      {/* Área do pager + camada flutuante de toasts acima do ScrollView horizontal */}
      <View style={styles.pagerWrap}>
        <Animated.ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          directionalLockEnabled
          nestedScrollEnabled
          bounces={false}
          overScrollMode="never"
          decelerationRate="fast"
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          scrollEventThrottle={16}
          onScrollBeginDrag={() => {
            isDraggingRef.current = true;
            programmaticScrollUntilRef.current = 0;
          }}
          onScroll={onAnimatedScroll}
          onMomentumScrollEnd={handleMomentumEnd}
          style={styles.pager}
        >
          <View style={[styles.page, { width: pageWidth }]}>
            <MemoMainMapScreen />
          </View>
          <View style={[styles.page, { width: pageWidth }]}>
            <MemoSeasonalTrailsScreen />
          </View>
          <View style={[styles.page, { width: pageWidth }]}>
            <MemoFriendsScreen />
          </View>
          <View style={[styles.page, { width: pageWidth }]}>
            <MemoProfileScreen />
          </View>
        </Animated.ScrollView>

        <HomeFloatingToasts />
      </View>

      {/* Barra inferior fixa com cápsula circular deslizante */}
      <BottomTabBar
        bottomInset={bottomInset}
        pageWidth={pageWidth}
        scrollX={scrollX}
        onSelectTab={handleSelectTab}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  hiddenSlot: { display: 'none' },
  pagerWrap: { flex: 1, position: 'relative' },
  pager: { flex: 1 },
  page: { flex: 1 },
  tabBar: {
    borderTopWidth: 1,
    paddingTop: 6,
    paddingHorizontal: TAB_BAR_PADDING_H,
  },
  tabRow: {
    position: 'relative',
    flexDirection: 'row',
    height: CAPSULE_HEIGHT,
  },
  slidingCapsule: {
    position: 'absolute',
    top: 0,
    height: CAPSULE_HEIGHT,
    borderRadius: CAPSULE_HEIGHT / 2,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    height: CAPSULE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -11,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
  tabLabel: {
    fontSize: 11,
  },
});
