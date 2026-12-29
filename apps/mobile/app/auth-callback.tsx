import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { completeAuthFromCode } from '@/src/services/cloudSyncService';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

/**
 * Rota de retorno para deep links de autenticação
 * (confirmação de e-mail, Google OAuth ou redefinição de senha).
 */
export default function AuthCallbackScreen() {
  const router = useRouter();
  const theme = useAppTheme();
  const params = useLocalSearchParams<{
    code?: string | string[];
    type?: string | string[];
    flow?: string | string[];
  }>();
  const syncAfterAuthCallback = useAppStore((s) => s.syncAfterAuthCallback);
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);

  const code = Array.isArray(params.code) ? params.code[0] : params.code;
  const type = Array.isArray(params.type) ? params.type[0] : params.type;
  const flow = Array.isArray(params.flow) ? params.flow[0] : params.flow;
  const handledRef = useRef(false);

  useEffect(() => {
    if (handledRef.current) return;
    handledRef.current = true;

    let targetRoute: '/reset-password' | '/(tabs)/profile' = '/(tabs)/profile';

    (async () => {
      let isRecovery = type === 'recovery' || flow === 'recovery';
      let exchangedOk = false;

      if (typeof code === 'string' && code.length > 0) {
        const res = await completeAuthFromCode(code);
        exchangedOk = res.ok;
        if (res.isPasswordRecovery) {
          isRecovery = true;
        }
      }

      if (isRecovery && exchangedOk) {
        targetRoute = '/reset-password';
        return;
      }

      if (exchangedOk) {
        await syncAfterAuthCallback().catch(() => {});
      }
    })().finally(() => {
      if (targetRoute === '/(tabs)/profile') {
        setActiveMainTab('profile');
      }
      router.replace(targetRoute);
    });
  }, [code, type, flow, router, syncAfterAuthCallback, setActiveMainTab]);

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
