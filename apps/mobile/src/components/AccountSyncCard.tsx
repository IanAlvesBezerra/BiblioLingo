import React, { useState } from 'react';
import {
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { AppIcon } from '@/src/components/AppIcon';
import { AuthModal } from '@/src/components/AuthModal';
import { AvatarPickerModal } from '@/src/components/AvatarPickerModal';
import { SettingsModal } from '@/src/components/SettingsModal';
import { TactileButton } from '@/src/components/TactileButton';
import { UserAvatar } from '@/src/components/UserAvatar';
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
    setModalVisible(true);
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
      <AuthModal
        visible={modalVisible}
        onClose={() => setModalVisible(false)}
        initialDisplayName={resolvedDisplayName}
      />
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
