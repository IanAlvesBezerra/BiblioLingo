import { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { completeAuthFromCode } from '@/src/services/cloudSyncService';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

/**
 * Rota de retorno para deep links de autenticação (ex.: confirmação de e-mail ou Google OAuth).
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const { code } = useLocalSearchParams<{ code?: string }>();
  const syncCloudProgress = useAppStore((s) => s.syncCloudProgress);

  useEffect(() => {
    (async () => {
      if (typeof code === 'string' && code.length > 0) {
        await completeAuthFromCode(code);
      }
      await syncCloudProgress(true).catch(() => {});
    })().finally(() => {
      router.replace('/(tabs)/profile');
    });
  }, [code, router, syncCloudProgress]);

  return (
    <View
      style={{
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: theme.colors.bg,
      }}
    >
      <ActivityIndicator size="large" color={theme.colors.primary} />
    </View>
  );
}
