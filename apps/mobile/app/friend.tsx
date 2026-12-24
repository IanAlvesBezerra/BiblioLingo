import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { TactileButton } from '@/src/components/TactileButton';
import { UserAvatar } from '@/src/components/UserAvatar';
import { normalizeFriendCodeInput } from '@/src/domain/friendsEngine';
import type { FriendActionResult } from '@/src/services/friendsService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

/**
 * Rota de deep link `bibliolingo://friend?code=BL-7K4M`
 * - Se o usuário já estiver logado: envia um pedido de amizade (exige confirmação) e abre a aba Amigos.
 * - Se ainda não estiver logado: guarda o código pendente para enviar assim que fizer login.
 */
export default function FriendInviteCallbackScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string | string[] }>();

  const initialized = useAppStore((s) => s.initialized);
  const authAccount = useAppStore((s) => s.authAccount);
  const onboardingCompleted = useAppStore((s) => s.settings.onboarding_completed);
  const setPendingInviteCode = useAppStore((s) => s.setPendingInviteCode);
  const acceptFriendInviteLink = useAppStore((s) => s.acceptFriendInviteLink);
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);

  const rawCode = Array.isArray(params.code) ? params.code[0] : params.code ?? '';
  const normalizedCode = normalizeFriendCodeInput(rawCode);

  const [state, setState] = useState<'loading' | 'needs_login' | 'success' | 'error'>('loading');
  const [result, setResult] = useState<FriendActionResult | null>(null);
  const handledRef = useRef(false);

  useEffect(() => {
    if (!initialized || handledRef.current) return;
    handledRef.current = true;

    if (!normalizedCode || normalizedCode.length < 4) {
      setState('error');
      setResult({ ok: false, errorMessage: 'Link de convite inválido ou incompleto.' });
      return;
    }

    if (!authAccount) {
      setPendingInviteCode(normalizedCode);
      setState('needs_login');
      return;
    }

    let cancelled = false;
    (async () => {
      const res = await acceptFriendInviteLink(normalizedCode);
      if (cancelled) return;
      setResult(res);
      if (res.ok) {
        playBubbleSound();
        setState('success');
      } else {
        setState('error');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [initialized, authAccount, normalizedCode, setPendingInviteCode, acceptFriendInviteLink]);

  useEffect(() => {
    if (state !== 'success') return;
    const timer = setTimeout(() => {
      setActiveMainTab('friends');
      router.replace('/(tabs)/friends');
    }, 1500);
    return () => clearTimeout(timer);
  }, [state, router, setActiveMainTab]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        {state === 'loading' && (
          <>
            <ActivityIndicator size="large" color={palette.primary} />
            <Text
              style={[
                styles.title,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              Conectando amizade...
            </Text>
            <Text
              style={[
                styles.body,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Validando o convite {normalizedCode}.
            </Text>
          </>
        )}

        {state === 'success' && (
          <>
            <UserAvatar
              displayName={result?.friend?.display_name}
              avatarType={result?.friend?.avatar_type}
              avatarValue={result?.friend?.avatar_value}
              size={72}
            />
            <Text
              style={[
                styles.title,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              {result?.status === 'already_friends'
                ? 'Vocês já são amigos!'
                : result?.status === 'pending'
                ? 'Pedido enviado!'
                : result?.status === 'already_pending'
                ? 'Pedido já enviado'
                : 'Amigo adicionado!'}
            </Text>
            <Text
              style={[
                styles.body,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {result?.status === 'pending' || result?.status === 'already_pending'
                ? result?.friend?.display_name
                  ? `Pedido de amizade enviado para ${result.friend.display_name}. Assim que aceitar, vocês aparecerão na aba Amigos.`
                  : 'Pedido de amizade enviado! Assim que seu amigo confirmar, vocês aparecerão na aba Amigos.'
                : result?.friend?.display_name
                ? `${result.friend.display_name} já está na sua aba Amigos.`
                : 'Seu amigo já está disponível na aba Amigos.'}
            </Text>
            <View style={styles.btnWrap}>
              <TactileButton
                label="Ir para Amigos"
                onPress={() => {
                  setActiveMainTab('friends');
                  router.replace('/(tabs)/friends');
                }}
              />
            </View>
          </>
        )}

        {state === 'needs_login' && (
          <>
            <Text
              style={[
                styles.title,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              Convite recebido
            </Text>
            <Text
              style={[
                styles.body,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Código {normalizedCode} salvo! Entre na sua conta gratuita para enviar seu
              pedido de amizade automaticamente.
            </Text>
            <View style={styles.btnWrap}>
              <TactileButton
                label="Entrar e enviar pedido"
                onPress={() => {
                  if (onboardingCompleted) {
                    setActiveMainTab('profile');
                    router.replace('/(tabs)/profile');
                  } else {
                    router.replace('/onboarding');
                  }
                }}
              />
            </View>
          </>
        )}

        {state === 'error' && (
          <>
            <Text
              style={[
                styles.title,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              Não foi possível abrir o convite
            </Text>
            <Text
              style={[
                styles.body,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {result?.errorMessage || 'Verifique o link ou tente digitar o código na aba Amigos.'}
            </Text>
            <View style={styles.btnWrap}>
              <TactileButton
                label="Ir para Amigos"
                onPress={() => {
                  setActiveMainTab('friends');
                  router.replace('/(tabs)/friends');
                }}
              />
            </View>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 26,
    alignItems: 'center',
    gap: 14,
  },
  title: {
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
  },
  body: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
  },
  btnWrap: {
    width: '100%',
    marginTop: 4,
  },
});
