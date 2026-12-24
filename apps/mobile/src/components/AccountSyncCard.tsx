import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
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
import { AppIcon } from '@/src/components/AppIcon';
import { AvatarPickerModal } from '@/src/components/AvatarPickerModal';
import { SettingsModal } from '@/src/components/SettingsModal';
import { TactileButton } from '@/src/components/TactileButton';
import { TurnstileWidget } from '@/src/components/TurnstileWidget';
import { UserAvatar } from '@/src/components/UserAvatar';
import {
  getTurnstileSiteKey,
  PRIVACY_POLICY_URL,
  requestPasswordReset,
} from '@/src/services/cloudSyncService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

function formatSyncTimePtBR(isoUtc: string | null): string {
  if (!isoUtc) return 'Aguardando sincronização';
  try {
    const syncMs = new Date(isoUtc).getTime();
    if (Number.isNaN(syncMs)) return 'Sincronizado';
    const diffMins = Math.max(0, Math.floor((Date.now() - syncMs) / 60000));
    if (diffMins < 1) return 'Sincronizado agora';
    if (diffMins < 60) return `Sincronizado há ${diffMins} min`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `Sincronizado há ${diffHours} h`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return 'Sincronizado ontem';
    if (diffDays < 30) return `Sincronizado há ${diffDays} dias`;
    const d = new Date(syncMs);
    const dd = String(d.getDate()).padStart(2, '0');
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    return `Sincronizado em ${dd}/${mm}`;
  } catch {
    return 'Sincronizado';
  }
}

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

function SettingsGearSvg({ size = 18, color }: { size?: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path
        d="M19.14 12.94c.04-.31.06-.63.06-.94 0-.31-.02-.63-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.1 7.1 0 0 0-1.63-.94l-.36-2.54a.48.48 0 0 0-.48-.41h-3.84a.48.48 0 0 0-.48.41l-.36 2.54c-.58.23-1.12.54-1.63.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58c-.04.31-.06.63-.06.94s.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32a.5.5 0 0 0 .6.22l2.39-.96c.5.4 1.05.72 1.63.94l.36 2.54a.48.48 0 0 0 .48.41h3.84a.48.48 0 0 0 .48-.41l.36-2.54c.58-.23 1.12-.54 1.63-.94l2.39.96a.5.5 0 0 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64l-2.03-1.58ZM12 15.6A3.6 3.6 0 1 1 12 8.4a3.6 3.6 0 0 1 0 7.2Z"
        fill={color}
      />
    </Svg>
  );
}

/**
 * Card opcional de Conta & Backup em Nuvem (Supabase Auth + Sync) na tela de Perfil.
 */
export function AccountSyncCard() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const insets = useSafeAreaInsets();
  const authScrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const scrollAuthModalToInputs = () => {
    setTimeout(() => {
      authScrollRef.current?.scrollToEnd({ animated: true });
    }, 120);
  };

  const profile = useAppStore((s) => s.profile);
  const settings = useAppStore((s) => s.settings);
  const authAccount = useAppStore((s) => s.authAccount);
  const cloudFlags = useAppStore((s) => s.cloudFlags);
  const cloudSyncing = useAppStore((s) => s.cloudSyncing);
  const lastCloudSyncedAt = useAppStore((s) => s.lastCloudSyncedAt);
  const syncCloudProgress = useAppStore((s) => s.syncCloudProgress);
  const updateDisplayName = useAppStore((s) => s.updateDisplayName);
  const updateAvatar = useAppStore((s) => s.updateAvatar);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const signInEmail = useAppStore((s) => s.signInEmail);
  const signUpEmail = useAppStore((s) => s.signUpEmail);
  const signInGoogle = useAppStore((s) => s.signInGoogle);
  const signOut = useAppStore((s) => s.signOut);

  const resolvedDisplayName =
    profile?.display_name?.trim() || authAccount?.displayName?.trim() || null;

  const showGooglePhotoPrompt = Boolean(
    authAccount?.googlePhotoUrl &&
      (profile?.avatar_type ?? 'initials') === 'initials' &&
      !settings.google_avatar_prompt_dismissed
  );

  const [avatarModalVisible, setAvatarModalVisible] = useState(false);
  const [settingsModalVisible, setSettingsModalVisible] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState('');
  const [savingName, setSavingName] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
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

  const startEditingName = () => {
    playBubbleSound();
    setNameDraft(resolvedDisplayName ?? '');
    setEditingName(true);
  };

  const handleSaveName = async () => {
    setSavingName(true);
    try {
      await updateDisplayName(nameDraft);
      playBubbleSound();
      setEditingName(false);
    } finally {
      setSavingName(false);
    }
  };

  const openAvatarModal = () => {
    playBubbleSound();
    setAvatarModalVisible(true);
  };

  const handleAcceptGooglePhoto = async () => {
    if (!authAccount?.googlePhotoUrl) return;
    playBubbleSound();
    await updateAvatar('google', authAccount.googlePhotoUrl);
    await updateSetting('google_avatar_prompt_dismissed', true);
  };

  const handleDismissGooglePhoto = async () => {
    playBubbleSound();
    await updateSetting('google_avatar_prompt_dismissed', true);
  };

  const openAuthModal = () => {
    playBubbleSound();
    setFormError(null);
    setFormInfo(null);
    setAuthMode('login');
    setSignupName(resolvedDisplayName ?? '');
    resetCaptcha();
    setModalVisible(true);
  };

  const closeAuthModal = () => {
    if (submitting || googleLoading) return;
    setModalVisible(false);
  };

  const handleManualSync = async () => {
    playBubbleSound();
    const res = await syncCloudProgress(false, true);
    if (res.status === 'synced') {
      Alert.alert(
        'Progresso sincronizado!',
        'Sua ofensiva, XP, congelamentos e leituras concluídas estão salvos com segurança na nuvem.'
      );
      return;
    }
    if (res.status === 'paused') {
      Alert.alert(
        'Sincronização pausada',
        res.errorMessage ||
          'A sincronização em nuvem está temporariamente pausada. Seu progresso continua salvo no aparelho.'
      );
      return;
    }
    Alert.alert(
      'Sem conexão no momento',
      'Não foi possível sincronizar agora, mas seu progresso continua 100% salvo no aparelho e subirá automaticamente depois.'
    );
  };

  const handleSignOut = () => {
    Alert.alert(
      'Sair da conta?',
      'Seu progresso atual continuará salvo neste aparelho, mas deixará de sincronizar com a nuvem até você entrar novamente.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair',
          style: 'destructive',
          onPress: () => {
            signOut();
          },
        },
      ]
    );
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
          'Enviamos um link de redefinição para o seu e-mail. Abra o link neste celular para escolher uma nova senha.'
        );
        setAuthMode('login');
      } finally {
        resetCaptcha();
        setSubmitting(false);
      }
      return;
    }

    if (password.length < 6) {
      setFormError('A senha precisa ter pelo menos 6 caracteres.');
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
          'Conta criada! Verifique sua caixa de entrada e clique no link de confirmação para ativar seu login.'
        );
        setAuthMode('login');
        return;
      }

      setPassword('');
      setModalVisible(false);
      if (!res.conflictPending) {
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
      setModalVisible(false);
      if (!res.conflictPending) {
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
    <>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.rowBetween}>
          <View style={styles.titleRow}>
            <AppIcon name={authAccount ? 'check_badge' : 'sparkles'} size={22} />
            <Text
              numberOfLines={1}
              style={[
                styles.cardTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              Conta e Backup
            </Text>
          </View>
          <Pressable
            onPress={() => {
              playBubbleSound();
              setSettingsModalVisible(true);
            }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel="Abrir configurações"
            style={[
              styles.settingsTriggerBtn,
              {
                backgroundColor: palette.surfaceMuted,
                borderColor: palette.border,
              },
            ]}
          >
            <SettingsGearSvg size={16} color={palette.primary} />
            <Text
              style={[
                styles.settingsTriggerText,
                { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Ajustes
            </Text>
          </Pressable>
        </View>

        {editingName ? (
          <View
            style={[
              styles.accountBox,
              { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
            ]}
          >
            <Text
              style={[
                styles.inputLabel,
                { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              Como gostaria de ser chamado?
            </Text>
            <TextInput
              value={nameDraft}
              onChangeText={setNameDraft}
              placeholder="Seu nome ou apelido"
              placeholderTextColor={palette.textMuted}
              maxLength={60}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={handleSaveName}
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
            <View style={styles.connectedActions}>
              <Pressable
                onPress={handleSaveName}
                disabled={savingName}
                style={[
                  styles.actionBtn,
                  {
                    flex: 1,
                    borderColor: palette.primary,
                    backgroundColor: palette.primarySoft,
                    opacity: savingName ? 0.6 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {savingName ? 'Salvando...' : 'Salvar nome'}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setEditingName(false)}
                disabled={savingName}
                style={[
                  styles.actionBtn,
                  { borderColor: palette.border, backgroundColor: palette.surface },
                ]}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Cancelar
                </Text>
              </Pressable>
            </View>
          </View>
        ) : authAccount ? (
          <>
            <View
              style={[
                styles.accountBox,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <View style={styles.profileIdentityRow}>
                <UserAvatar
                  displayName={resolvedDisplayName}
                  avatarType={profile?.avatar_type}
                  avatarValue={profile?.avatar_value}
                  size={56}
                  editable
                  onPress={openAvatarModal}
                />
                <View style={styles.identityMeta}>
                  <View style={styles.accountNameRow}>
                    <Text
                      style={[
                        styles.accountDisplayName,
                        {
                          color: resolvedDisplayName ? palette.text : palette.textMuted,
                          fontFamily: theme.fonts.headingBold,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {resolvedDisplayName || 'Definir seu nome'}
                    </Text>
                    <Pressable
                      onPress={startEditingName}
                      hitSlop={8}
                      style={[
                        styles.editNamePill,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editNameText,
                          { color: palette.primary, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        {resolvedDisplayName ? 'Editar' : 'Definir'}
                      </Text>
                    </Pressable>
                  </View>

                  <Text
                    style={[
                      styles.accountEmailSecondary,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                    numberOfLines={1}
                  >
                    {authAccount.email || 'Conta conectada'}
                  </Text>
                  <Text
                    style={[
                      styles.syncMetaText,
                      { color: palette.success, fontFamily: theme.fonts.uiMedium },
                    ]}
                    numberOfLines={1}
                  >
                    {formatSyncTimePtBR(lastCloudSyncedAt)}
                  </Text>
                </View>
              </View>
            </View>

            {/* Opt-in explícito para foto do Google (nunca aplicada automaticamente) */}
            {showGooglePhotoPrompt && authAccount.googlePhotoUrl && (
              <View
                style={[
                  styles.googlePromptBox,
                  { backgroundColor: palette.primarySoft, borderColor: palette.border },
                ]}
              >
                <View style={styles.googlePromptHeader}>
                  <Image
                    source={{ uri: authAccount.googlePhotoUrl }}
                    style={styles.googlePromptThumb}
                    resizeMode="cover"
                  />
                  <Text
                    style={[
                      styles.googlePromptText,
                      { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    Deseja usar sua foto do Google no perfil?
                  </Text>
                </View>
                <View style={styles.googlePromptActions}>
                  <Pressable
                    onPress={handleAcceptGooglePhoto}
                    style={[
                      styles.googlePromptBtn,
                      { backgroundColor: palette.primary, borderColor: palette.primary },
                    ]}
                  >
                    <Text
                      style={[
                        styles.googlePromptBtnText,
                        { color: palette.primaryOn, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Usar foto
                    </Text>
                  </Pressable>
                  <Pressable
                    onPress={handleDismissGooglePhoto}
                    style={[
                      styles.googlePromptBtn,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Text
                      style={[
                        styles.googlePromptBtnText,
                        { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Agora não
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}

            {!cloudFlags.sync_enabled && (
              <View
                style={[
                  styles.feedbackBanner,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    styles.feedbackText,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  {cloudFlags.maintenance_message ||
                    'Sincronização temporariamente pausada para manutenção. Seu progresso continua salvo neste aparelho.'}
                </Text>
              </View>
            )}

            <View style={styles.connectedActions}>
              <Pressable
                onPress={handleManualSync}
                disabled={cloudSyncing || !cloudFlags.sync_enabled}
                style={[
                  styles.actionBtn,
                  {
                    flex: 1,
                    borderColor: palette.primary,
                    backgroundColor: palette.primarySoft,
                    opacity: cloudSyncing || !cloudFlags.sync_enabled ? 0.6 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {cloudSyncing ? 'Sincronizando...' : 'Sincronizar agora'}
                </Text>
              </Pressable>

              <Pressable
                onPress={handleSignOut}
                style={[
                  styles.actionBtn,
                  { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                ]}
              >
                <Text
                  style={[
                    styles.actionBtnText,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  Sair
                </Text>
              </Pressable>
            </View>
          </>
        ) : (
          <>
            <View
              style={[
                styles.accountBox,
                { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
              ]}
            >
              <View style={styles.profileIdentityRow}>
                <UserAvatar
                  displayName={resolvedDisplayName}
                  avatarType={profile?.avatar_type}
                  avatarValue={profile?.avatar_value}
                  size={52}
                  editable
                  onPress={openAvatarModal}
                />
                <View style={styles.identityMeta}>
                  <View style={styles.accountNameRow}>
                    <Text
                      style={[
                        styles.accountDisplayName,
                        {
                          color: resolvedDisplayName ? palette.text : palette.textMuted,
                          fontFamily: theme.fonts.headingBold,
                        },
                      ]}
                      numberOfLines={1}
                    >
                      {resolvedDisplayName || 'Seu nome'}
                    </Text>
                    <Pressable
                      onPress={startEditingName}
                      hitSlop={8}
                      style={[
                        styles.editNamePill,
                        {
                          backgroundColor: palette.surface,
                          borderColor: palette.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.editNameText,
                          { color: palette.primary, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        {resolvedDisplayName ? 'Editar' : 'Definir'}
                      </Text>
                    </Pressable>
                  </View>
                  <Text
                    style={[
                      styles.syncMetaText,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Salvo localmente · sem backup em nuvem
                  </Text>
                </View>
              </View>
            </View>

            <Text
              style={[
                styles.body,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Entre opcionalmente para guardar sua ofensiva, XP e leituras na nuvem e restaurar
              em qualquer celular.
            </Text>
            <TactileButton
              label="Entrar ou criar conta"
              variant="primary"
              size="md"
              onPress={openAuthModal}
            />
          </>
        )}
      </View>

      {/* Seletor híbrido de foto / avatar */}
      <AvatarPickerModal
        visible={avatarModalVisible}
        onClose={() => setAvatarModalVisible(false)}
        onRequestSignIn={openAuthModal}
      />

      {/* Pop-up de Configurações */}
      <SettingsModal
        visible={settingsModalVisible}
        onClose={() => setSettingsModalVisible(false)}
      />

      {/* Modal de Login / Cadastro */}
      <Modal
        visible={modalVisible}
        transparent
        statusBarTranslucent
        animationType="slide"
        onRequestClose={closeAuthModal}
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
                <Pressable onPress={closeAuthModal} hitSlop={10}>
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
                  : 'Seu progresso atual deste aparelho será preservado e mesclado automaticamente com a sua conta.'}
              </Text>

              {authMode !== 'forgot' && (
                <>
                  {/* Botão Google */}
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

                  {/* Seletor Entrar / Criar conta */}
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
                    placeholder="Mínimo de 6 caracteres"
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

              {turnstileSiteKey && modalVisible && (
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
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 10,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  cardTitle: { fontSize: 16, fontWeight: '800', flexShrink: 1 },
  settingsTriggerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  settingsTriggerText: {
    fontSize: 12,
    fontWeight: '700',
  },
  body: { fontSize: 13.5, lineHeight: 20 },
  accountBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 13,
    gap: 6,
  },
  profileIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  identityMeta: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  googlePromptBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 11,
    gap: 9,
  },
  googlePromptHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  googlePromptThumb: {
    width: 34,
    height: 34,
    borderRadius: 17,
  },
  googlePromptText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 18,
  },
  googlePromptActions: {
    flexDirection: 'row',
    gap: 8,
  },
  googlePromptBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  googlePromptBtnText: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  accountNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  accountDisplayName: {
    fontSize: 18,
    fontWeight: '800',
    flex: 1,
  },
  editNamePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    flexShrink: 0,
  },
  editNameText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  accountEmailSecondary: {
    fontSize: 11.5,
    lineHeight: 15,
    opacity: 0.85,
  },
  syncMetaText: {
    fontSize: 10.5,
    lineHeight: 14,
    opacity: 0.85,
    fontVariant: ['tabular-nums'],
  },
  connectedActions: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: { fontSize: 13, fontWeight: '700' },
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
