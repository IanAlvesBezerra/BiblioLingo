import React, { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { TactileButton } from '@/src/components/TactileButton';
import { TurnstileWidget } from '@/src/components/TurnstileWidget';
import {
  getTurnstileSiteKey,
  PRIVACY_POLICY_URL,
  requestPasswordReset,
} from '@/src/services/cloudSyncService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

function GoogleLogoSvg({ size = 19 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M21.805 10.023H12.24v3.955h5.504c-.238 1.276-.96 2.357-2.047 3.082v2.562h3.307c1.936-1.783 3.051-4.41 3.051-7.535 0-.695-.062-1.394-.25-2.064Z"
        fill="#4285F4"
      />
      <Path
        d="M12.24 22c2.762 0 5.078-.916 6.77-2.478l-3.307-2.562c-.916.615-2.088.978-3.463.978-2.663 0-4.918-1.798-5.724-4.215H3.099v2.646C4.782 19.713 8.239 22 12.24 22Z"
        fill="#34A853"
      />
      <Path
        d="M6.516 13.723A6.017 6.017 0 0 1 6.2 11.8c0-.668.115-1.316.316-1.923V7.231H3.099A9.97 9.97 0 0 0 2 11.8c0 1.612.387 3.136 1.099 4.569l3.417-2.646Z"
        fill="#FBBC05"
      />
      <Path
        d="M12.24 5.662c1.502 0 2.851.516 3.912 1.53l2.934-2.934C17.31 2.604 14.994 1.6 12.24 1.6 8.239 1.6 4.782 3.887 3.099 7.231l3.417 2.646c.806-2.417 3.061-4.215 5.724-4.215Z"
        fill="#EA4335"
      />
    </Svg>
  );
}

interface AuthModalProps {
  visible: boolean;
  onClose: () => void;
  initialDisplayName?: string | null;
  /** Chamado após login/cadastro bem-sucedido (ex.: finalizar onboarding e ir para o mapa). */
  onAuthenticated?: (info: { conflictPending?: boolean }) => void | Promise<void>;
  /** Suprime o Alert padrão de confirmação quando a tela chamadora já faz navegação imediata. */
  suppressSuccessAlert?: boolean;
}

/**
 * Modal reutilizável de Login, Cadastro e Recuperação de Senha
 * (usado no Perfil em AccountSyncCard e na tela inicial de Onboarding).
 */
export function AuthModal({
  visible,
  onClose,
  initialDisplayName = null,
  onAuthenticated,
  suppressSuccessAlert = false,
}: AuthModalProps) {
  const theme = useAppTheme();
  const palette = theme.colors;
  const insets = useSafeAreaInsets();
  const authScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const signInEmail = useAppStore((s) => s.signInEmail);
  const signUpEmail = useAppStore((s) => s.signUpEmail);
  const signInGoogle = useAppStore((s) => s.signInGoogle);

  const [authMode, setAuthMode] = useState<'login' | 'signup' | 'forgot'>('login');
  const [signupName, setSignupName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formInfo, setFormInfo] = useState<string | null>(null);
  const turnstileSiteKey = getTurnstileSiteKey();
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaResetKey, setCaptchaResetKey] = useState(0);

  const resetCaptcha = () => {
    setCaptchaToken(null);
    setCaptchaResetKey((k) => k + 1);
  };

  useEffect(() => {
    if (visible) {
      setFormError(null);
      setFormInfo(null);
      setAuthMode('login');
      setSignupName(initialDisplayName ?? '');
      resetCaptcha();
    }
  }, [visible, initialDisplayName]);

  const scrollAuthModalToInputs = () => {
    setTimeout(() => {
      authScrollRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  const handleClose = () => {
    if (submitting || googleLoading) return;
    onClose();
  };

  const handleOpenPrivacyPolicy = () => {
    Linking.openURL(PRIVACY_POLICY_URL).catch(() => {
      Alert.alert('Política de Privacidade', PRIVACY_POLICY_URL);
    });
  };

  const handleEmailSubmit = async () => {
    setFormError(null);
    setFormInfo(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setFormError('Digite um endereço de e-mail válido.');
      return;
    }

    if (turnstileSiteKey && Platform.OS !== 'web' && !captchaToken) {
      setFormError('Aguarde a verificação de segurança ser concluída antes de continuar.');
      return;
    }

    if (authMode === 'forgot') {
      setSubmitting(true);
      try {
        const res = await requestPasswordReset(trimmedEmail, captchaToken);
        if (!res.ok) {
          setFormError(res.errorMessage || 'Não foi possível enviar o e-mail de recuperação.');
          return;
        }
        playBubbleSound();
        setFormInfo(
          'Se houver uma conta associada a este e-mail, enviaremos um link de redefinição. Abra o link neste celular para escolher uma nova senha.'
        );
        setAuthMode('login');
      } finally {
        resetCaptcha();
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 8) {
      setFormError('A senha precisa ter pelo menos 8 caracteres.');
      return;
    }

    setSubmitting(true);
    try {
      const res =
        authMode === 'login'
          ? await signInEmail(trimmedEmail, password, captchaToken)
          : await signUpEmail(trimmedEmail, password, signupName, captchaToken);

      if (!res.ok) {
        setFormError(res.errorMessage || 'Não foi possível concluir o acesso.');
        return;
      }

      if (res.needsEmailConfirmation) {
        setFormInfo(
          'Verifique sua caixa de entrada e clique no link enviado para ativar sua conta.'
        );
        setAuthMode('login');
        return;
      }

      setPassword('');
      onClose();
      if (onAuthenticated) {
        await onAuthenticated({ conflictPending: res.conflictPending });
      }
      if (!res.conflictPending && !suppressSuccessAlert) {
        Alert.alert(
          'Conta conectada!',
          'Seu progresso local e da nuvem foram sincronizados com sucesso.'
        );
      }
    } finally {
      resetCaptcha();
      setSubmitting(false);
    }
  };

  const handleGooglePress = async () => {
    setFormError(null);
    setFormInfo(null);
    if (turnstileSiteKey && Platform.OS !== 'web' && !captchaToken) {
      setFormError('Aguarde a verificação de segurança ser concluída antes de continuar.');
      return;
    }
    setGoogleLoading(true);
    try {
      const res = await signInGoogle(captchaToken);
      if (res.cancelled) return;
      if (!res.ok) {
        setFormError(res.errorMessage || 'Não foi possível entrar com o Google.');
        return;
      }
      onClose();
      if (onAuthenticated) {
        await onAuthenticated({ conflictPending: res.conflictPending });
      }
      if (!res.conflictPending && !suppressSuccessAlert) {
        Alert.alert(
          'Conectado com Google!',
          'Seu progresso local e da nuvem foram sincronizados com sucesso.'
        );
      }
    } finally {
      resetCaptcha();
      setGoogleLoading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
        <View
          style={[
            styles.modalSheet,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <ScrollView
            ref={authScrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.modalContent,
              { paddingBottom: Math.max(28, insets.bottom + 14) },
            ]}
          >
            <View style={styles.rowBetween}>
              <Text
                style={[
                  styles.modalTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                {authMode === 'login'
                  ? 'Entrar na sua conta'
                  : authMode === 'signup'
                  ? 'Criar conta gratuita'
                  : 'Recuperar senha'}
              </Text>
              <Pressable onPress={handleClose} hitSlop={10}>
                <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
              </Pressable>
            </View>

            <Text
              style={[
                styles.body,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              {authMode === 'forgot'
                ? 'Digite o e-mail da sua conta para receber um link seguro de redefinição de senha.'
                : 'Entre para restaurar sua ofensiva, leituras e amigos salvos na nuvem ou criar um backup gratuito.'}
            </Text>

            {authMode !== 'forgot' && (
              <>
                <Pressable
                  onPress={handleGooglePress}
                  disabled={googleLoading || submitting}
                  style={({ pressed }) => [
                    styles.googleBtn,
                    {
                      backgroundColor: theme.isDark ? palette.surfaceMuted : '#FFFFFF',
                      borderColor: palette.border,
                      opacity: pressed || googleLoading ? 0.75 : 1,
                    },
                  ]}
                >
                  {googleLoading ? (
                    <ActivityIndicator size="small" color={palette.primary} />
                  ) : (
                    <GoogleLogoSvg size={19} />
                  )}
                  <Text
                    style={[
                      styles.googleBtnText,
                      { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    {googleLoading ? 'Conectando ao Google...' : 'Continuar com Google'}
                  </Text>
                </Pressable>

                <View style={styles.dividerRow}>
                  <View style={[styles.dividerLine, { backgroundColor: palette.border }]} />
                  <Text
                    style={[
                      styles.dividerText,
                      { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                    ]}
                  >
                    ou com e-mail
                  </Text>
                  <View style={[styles.dividerLine, { backgroundColor: palette.border }]} />
                </View>

                <View
                  style={[
                    styles.modeTabs,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Pressable
                    onPress={() => {
                      setAuthMode('login');
                      setFormError(null);
                    }}
                    style={[
                      styles.modeTab,
                      authMode === 'login' && {
                        backgroundColor: palette.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeTabText,
                        {
                          color: authMode === 'login' ? palette.primary : palette.textMuted,
                          fontFamily: theme.fonts.uiBold,
                        },
                      ]}
                    >
                      Já tenho conta
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={() => {
                      setAuthMode('signup');
                      setFormError(null);
                    }}
                    style={[
                      styles.modeTab,
                      authMode === 'signup' && {
                        backgroundColor: palette.surface,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.modeTabText,
                        {
                          color: authMode === 'signup' ? palette.primary : palette.textMuted,
                          fontFamily: theme.fonts.uiBold,
                        },
                      ]}
                    >
                      Criar conta
                    </Text>
                  </Pressable>
                </View>
              </>
            )}

            {authMode === 'signup' && (
              <View style={styles.inputGroup}>
                <Text
                  style={[
                    styles.inputLabel,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Seu nome
                </Text>
                <TextInput
                  value={signupName}
                  onChangeText={setSignupName}
                  onFocus={scrollAuthModalToInputs}
                  placeholder="Como gostaria de ser chamado?"
                  placeholderTextColor={palette.textMuted}
                  maxLength={60}
                  textContentType="name"
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.bg,
                      borderColor: palette.border,
                      color: palette.text,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                />
              </View>
            )}

            <View style={styles.inputGroup}>
              <Text
                style={[
                  styles.inputLabel,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                E-mail
              </Text>
              <TextInput
                value={email}
                onChangeText={setEmail}
                onFocus={scrollAuthModalToInputs}
                placeholder="voce@exemplo.com"
                placeholderTextColor={palette.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                    color: palette.text,
                    fontFamily: theme.fonts.ui,
                  },
                ]}
              />
            </View>

            {authMode !== 'forgot' && (
              <View style={styles.inputGroup}>
                <View style={styles.rowBetween}>
                  <Text
                    style={[
                      styles.inputLabel,
                      { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Senha
                  </Text>
                  {authMode === 'login' && (
                    <Pressable
                      onPress={() => {
                        setAuthMode('forgot');
                        setFormError(null);
                        setFormInfo(null);
                      }}
                      hitSlop={8}
                    >
                      <Text
                        style={[
                          styles.forgotLinkText,
                          { color: palette.primary, fontFamily: theme.fonts.uiSemiBold },
                        ]}
                      >
                        Esqueci minha senha
                      </Text>
                    </Pressable>
                  )}
                </View>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  onFocus={scrollAuthModalToInputs}
                  placeholder="Mínimo de 8 caracteres"
                  placeholderTextColor={palette.textMuted}
                  secureTextEntry
                  textContentType={authMode === 'signup' ? 'newPassword' : 'password'}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.bg,
                      borderColor: palette.border,
                      color: palette.text,
                      fontFamily: theme.fonts.ui,
                    },
                  ]}
                />
              </View>
            )}

            {turnstileSiteKey && visible && (
              <TurnstileWidget
                siteKey={turnstileSiteKey}
                resetKey={captchaResetKey}
                onToken={(token) => {
                  setCaptchaToken(token);
                  if (token) setFormError(null);
                }}
                onError={(msg) => setFormError(msg)}
              />
            )}

            {formError && (
              <View
                style={[
                  styles.feedbackBanner,
                  { backgroundColor: palette.errorSoft, borderColor: palette.error },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    { color: palette.error, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  {formError}
                </Text>
              </View>
            )}

            {formInfo && (
              <View
                style={[
                  styles.feedbackBanner,
                  { backgroundColor: palette.successSoft, borderColor: palette.success },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    { color: palette.success, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  {formInfo}
                </Text>
              </View>
            )}

            <TactileButton
              label={
                submitting
                  ? 'Aguarde...'
                  : authMode === 'login'
                  ? 'Entrar e sincronizar'
                  : authMode === 'signup'
                  ? 'Criar conta e sincronizar'
                  : 'Enviar link de redefinição'
              }
              disabled={submitting || googleLoading}
              onPress={handleEmailSubmit}
            />

            {authMode === 'forgot' ? (
              <Pressable
                onPress={() => {
                  setAuthMode('login');
                  setFormError(null);
                }}
                style={styles.privacyFooter}
              >
                <Text
                  style={[
                    styles.privacyLinkText,
                    { color: palette.primary, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Voltar para entrar
                </Text>
              </Pressable>
            ) : (
              <Pressable onPress={handleOpenPrivacyPolicy} style={styles.privacyFooter}>
                <Text
                  style={[
                    styles.privacyLinkText,
                    { color: palette.textMuted, fontFamily: theme.fonts.ui },
                  ]}
                >
                  Ao continuar, você concorda com nossa{' '}
                  <Text style={{ color: palette.primary, fontFamily: theme.fonts.uiSemiBold }}>
                    Política de Privacidade
                  </Text>
                  .
                </Text>
              </Pressable>
            )}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  body: { fontSize: 13.5, lineHeight: 20 },
  forgotLinkText: {
    fontSize: 12.5,
  },
  privacyFooter: {
    alignItems: 'center',
    paddingTop: 2,
  },
  privacyLinkText: {
    fontSize: 12,
    textAlign: 'center',
    lineHeight: 18,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 16, 13, 0.55)',
    justifyContent: 'flex-end',
  },
  modalSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.5,
    maxHeight: '88%',
  },
  modalContent: {
    padding: 22,
    paddingBottom: 32,
    gap: 14,
  },
  modalTitle: { fontSize: 21, fontWeight: '800' },
  closeText: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4 },
  googleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1.25,
    paddingHorizontal: 16,
  },
  googleBtnText: { fontSize: 14.5, fontWeight: '700' },
  dividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  dividerLine: { flex: 1, height: 1 },
  dividerText: { fontSize: 12 },
  modeTabs: {
    flexDirection: 'row',
    borderRadius: 12,
    borderWidth: 1,
    padding: 3,
    gap: 4,
  },
  modeTab: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 9,
    alignItems: 'center',
  },
  modeTabText: { fontSize: 13, fontWeight: '700' },
  inputGroup: { gap: 5 },
  inputLabel: { fontSize: 12.5, fontWeight: '700' },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14.5,
  },
  feedbackBanner: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
  },
  feedbackText: { fontSize: 13, lineHeight: 19 },
});
