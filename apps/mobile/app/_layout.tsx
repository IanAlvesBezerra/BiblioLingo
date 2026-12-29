import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from '@expo-google-fonts/inter';
import {
  Literata_400Regular,
  Literata_400Regular_Italic,
  Literata_600SemiBold,
} from '@expo-google-fonts/literata';
import {
  Lora_500Medium,
  Lora_600SemiBold,
  Lora_700Bold,
} from '@expo-google-fonts/lora';
import { useFonts } from 'expo-font';
import { NavigationBar } from 'expo-navigation-bar';
import * as Notifications from 'expo-notifications';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, useRouter, useSegments } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { ActivityIndicator, AppState, Platform, View } from 'react-native';
import 'react-native-reanimated';

import { CloudSyncConflictModal } from '@/src/components/CloudSyncConflictModal';
import { preloadSoundEffects } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export { ErrorBoundary } from 'expo-router';

export const unstable_settings = {
  anchor: '(tabs)',
};

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SpaceMono: require('../assets/fonts/SpaceMono-Regular.ttf'),
    Lora_500Medium,
    Lora_600SemiBold,
    Lora_700Bold,
    Literata_400Regular,
    Literata_400Regular_Italic,
    Literata_600SemiBold,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
  });
  const bootstrap = useAppStore((s) => s.bootstrap);
  const refreshForForeground = useAppStore((s) => s.refreshForForeground);
  const initialized = useAppStore((s) => s.initialized);

  useEffect(() => {
    bootstrap();
    preloadSoundEffects();
  }, [bootstrap]);

  // Oculta a barra de navegação no Android e reconcilia virada de dia ao voltar do segundo plano
  useEffect(() => {
    if (Platform.OS === 'android') {
      NavigationBar.setHidden(true);
    }

    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        if (Platform.OS === 'android') {
          NavigationBar.setHidden(true);
        }
        refreshForForeground().catch(() => {});
      }
    });
    return () => sub.remove();
  }, [refreshForForeground]);

  useEffect(() => {
    if (fontError) throw fontError;
  }, [fontError]);

  useEffect(() => {
    if (fontsLoaded && initialized) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, initialized]);

  if (!fontsLoaded || !initialized) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator size="large" color="#6E4730" />
      </View>
    );
  }

  return <RootLayoutNav />;
}

function RootLayoutNav() {
  const theme = useAppTheme();
  const router = useRouter();
  const segments = useSegments();
  const onboardingCompleted = useAppStore((s) => s.settings.onboarding_completed);
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);
  const refreshFriends = useAppStore((s) => s.refreshFriends);

  useEffect(() => {
    if (Platform.OS === 'web') return;

    const handleNotificationData = (data: Record<string, unknown> | undefined) => {
      if (data?.screen === 'friends') {
        setActiveMainTab('friends');
        refreshFriends(true, true).catch(() => {});
        router.replace('/(tabs)/friends');
      }
    };

    Notifications.getLastNotificationResponseAsync()
      .then((response) => {
        if (response) {
          handleNotificationData(
            response.notification.request.content.data as Record<string, unknown> | undefined
          );
        }
      })
      .catch(() => {});

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      handleNotificationData(
        response.notification.request.content.data as Record<string, unknown> | undefined
      );
    });
    return () => sub.remove();
  }, [router, setActiveMainTab, refreshFriends]);

  useEffect(() => {
    const firstSegment = segments[0] as string | undefined;
    const inOnboarding = firstSegment === 'onboarding';
    const inDeepLinkCallback =
      firstSegment === 'auth-callback' ||
      firstSegment === 'friend' ||
      firstSegment === 'convite' ||
      firstSegment === 'reset-password';
    if (!onboardingCompleted && !inOnboarding && !inDeepLinkCallback) {
      router.replace('/onboarding');
    } else if (onboardingCompleted && inOnboarding) {
      router.replace('/(tabs)');
    }
  }, [onboardingCompleted, segments, router]);

  const navTheme = theme.isDark
    ? {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          background: theme.colors.bg,
          card: theme.colors.surface,
          text: theme.colors.text,
          border: theme.colors.border,
          primary: theme.colors.primary,
        },
      }
    : {
        ...DefaultTheme,
        colors: {
          ...DefaultTheme.colors,
          background: theme.colors.bg,
          card: theme.colors.surface,
          text: theme.colors.text,
          border: theme.colors.border,
          primary: theme.colors.primary,
        },
      };

  return (
    <ThemeProvider value={navTheme}>
      <StatusBar style={theme.isDark ? 'light' : 'dark'} />
      {Platform.OS === 'android' && (
        <NavigationBar hidden style={theme.isDark ? 'light' : 'dark'} />
      )}
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" />
        <Stack.Screen name="auth-callback" />
        <Stack.Screen name="reset-password" />
        <Stack.Screen name="friend" />
        <Stack.Screen name="convite" />
        <Stack.Screen name="lesson/[trailId]/[lessonId]/read" />
        <Stack.Screen name="lesson/[trailId]/[lessonId]/quiz" />
        <Stack.Screen name="lesson/[trailId]/[lessonId]/complete" />
      </Stack>
      <CloudSyncConflictModal />
    </ThemeProvider>
  );
}
