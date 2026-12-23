import React, { useEffect, useRef } from 'react';
import {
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
import { SymbolView } from 'expo-symbols';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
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
  iosIcon: 'map.fill' | 'sparkles' | 'person.2.fill' | 'person.crop.circle.fill';
  androidIcon: 'map' | 'auto_awesome' | 'group' | 'person';
  webIcon: 'map' | 'star' | 'group' | 'person';
}> = [
  {
    key: 'index',
    title: 'Mapa',
    iosIcon: 'map.fill',
    androidIcon: 'map',
    webIcon: 'map',
  },
  {
    key: 'seasonal',
    title: 'Sazonais',
    iosIcon: 'sparkles',
    androidIcon: 'auto_awesome',
    webIcon: 'star',
  },
  {
    key: 'friends',
    title: 'Amigos',
    iosIcon: 'person.2.fill',
    androidIcon: 'group',
    webIcon: 'group',
  },
  {
    key: 'profile',
    title: 'Perfil',
    iosIcon: 'person.crop.circle.fill',
    androidIcon: 'person',
    webIcon: 'person',
  },
];

const TAB_KEYS: MainTabKey[] = TAB_ITEMS.map((t) => t.key);

function parseRouteTab(segment: string | undefined): MainTabKey {
  if (segment === 'seasonal' || segment === 'friends' || segment === 'profile') {
    return segment;
  }
  return 'index';
}

/**
 * Layout das 4 abas principais com todas as telas pré-carregadas em cache
 * dentro de um ScrollView horizontal com paginação nativa (60fps) + barra inferior sincronizada.
 */
export default function TabLayout() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const insets = useSafeAreaInsets();
  const { width: pageWidth } = useWindowDimensions();
  const segments = useSegments();

  const authAccount = useAppStore((s) => s.authAccount);
  const friendsOverview = useAppStore((s) => s.friendsOverview);
  const activeMainTab = useAppStore((s) => s.activeMainTab);
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);

  const friendBadgeCount = countPendingFriendBadges(
    friendsOverview,
    authAccount?.id ?? null
  );

  const pagerRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastIndexRef = useRef(TAB_KEYS.indexOf(activeMainTab));
  const isDraggingRef = useRef(false);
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

  // Rola suavemente o pager quando a aba ativa muda por toque na barra ou por código
  useEffect(() => {
    const targetIdx = Math.max(0, TAB_KEYS.indexOf(activeMainTab));
    if (targetIdx !== lastIndexRef.current && pageWidth > 0) {
      lastIndexRef.current = targetIdx;
      pagerRef.current?.scrollTo({ x: targetIdx * pageWidth, animated: true });
    }
  }, [activeMainTab, pageWidth]);

  // Mantém a posição alinhada caso a largura da tela mude (rotação / split screen)
  useEffect(() => {
    const idx = Math.max(0, TAB_KEYS.indexOf(activeMainTab));
    if (pageWidth > 0) {
      pagerRef.current?.scrollTo({ x: idx * pageWidth, animated: false });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageWidth]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!isDraggingRef.current || pageWidth <= 0) return;
    const x = e.nativeEvent.contentOffset.x;
    const nearestIdx = Math.max(
      0,
      Math.min(TAB_KEYS.length - 1, Math.round(x / pageWidth))
    );
    if (nearestIdx !== lastIndexRef.current) {
      lastIndexRef.current = nearestIdx;
      setActiveMainTab(TAB_KEYS[nearestIdx]);
    }
  };

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    isDraggingRef.current = false;
    if (pageWidth <= 0) return;
    const x = e.nativeEvent.contentOffset.x;
    const finalIdx = Math.max(
      0,
      Math.min(TAB_KEYS.length - 1, Math.round(x / pageWidth))
    );
    if (finalIdx !== lastIndexRef.current) {
      lastIndexRef.current = finalIdx;
      setActiveMainTab(TAB_KEYS[finalIdx]);
    }
  };

  const handleSelectTab = (tabKey: MainTabKey) => {
    const targetIdx = TAB_KEYS.indexOf(tabKey);
    if (targetIdx === -1) return;
    isDraggingRef.current = false;
    lastIndexRef.current = targetIdx;
    setActiveMainTab(tabKey);
    pagerRef.current?.scrollTo({ x: targetIdx * pageWidth, animated: true });
  };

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
        <ScrollView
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
          }}
          onScroll={handleScroll}
          onMomentumScrollEnd={handleMomentumEnd}
          style={styles.pager}
        >
          <View style={[styles.page, { width: pageWidth }]}>
            <MainMapScreen />
          </View>
          <View style={[styles.page, { width: pageWidth }]}>
            <SeasonalTrailsScreen />
          </View>
          <View style={[styles.page, { width: pageWidth }]}>
            <FriendsScreen />
          </View>
          <View style={[styles.page, { width: pageWidth }]}>
            <ProfileScreen />
          </View>
        </ScrollView>

        <HomeFloatingToasts />
      </View>

      {/* Barra inferior fixa */}
      <View
        style={[
          styles.tabBar,
          {
            backgroundColor: palette.surface,
            borderTopColor: palette.border,
            height: 56 + bottomInset,
            paddingBottom: bottomInset,
          },
        ]}
      >
        {TAB_ITEMS.map((item) => {
          const active = activeMainTab === item.key;
          const color = active ? palette.primary : palette.textMuted;
          const showBadge = item.key === 'friends' && friendBadgeCount > 0;

          return (
            <Pressable
              key={item.key}
              onPress={() => handleSelectTab(item.key)}
              accessibilityRole="tab"
              accessibilityState={{ selected: active }}
              accessibilityLabel={item.title}
              style={styles.tabBtn}
            >
              <View style={styles.iconWrap}>
                <SymbolView
                  name={{
                    ios: item.iosIcon,
                    android: item.androidIcon,
                    web: item.webIcon,
                  }}
                  tintColor={color}
                  size={24}
                />
                {showBadge && (
                  <View style={[styles.badge, { backgroundColor: palette.streak }]}>
                    <Text style={styles.badgeText}>
                      {friendBadgeCount > 9 ? '9+' : friendBadgeCount}
                    </Text>
                  </View>
                )}
              </View>
              <Text
                style={[
                  styles.tabLabel,
                  {
                    color,
                    fontFamily: active ? theme.fonts.uiBold : theme.fonts.uiSemiBold,
                  },
                ]}
              >
                {item.title}
              </Text>
            </Pressable>
          );
        })}
      </View>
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
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 6,
  },
  tabBtn: {
    flex: 1,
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
    right: -10,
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
    fontSize: 12,
  },
});
