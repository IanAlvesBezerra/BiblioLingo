import React, { useEffect, useState } from 'react';
import {
  Alert,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import * as Notifications from 'expo-notifications';
import { AppIcon } from '@/src/components/AppIcon';
import { UserAvatar } from '@/src/components/UserAvatar';
import {
  DEFAULT_REMINDER_TIME,
  REMINDER_PRESETS,
  formatTimeHHMM,
  getRiskAlertTime,
  parseTimeHHMM,
  shiftTimeMinutes,
} from '@/src/domain/notificationEngine';
import type { ThemeMode } from '@/src/domain/types';
import { signOutOtherDevices } from '@/src/services/cloudSyncService';
import { getConfiguredContentBaseUrl } from '@/src/services/contentSyncService';
import {
  fetchBlockedUsers,
  type BlockedUserSummary,
} from '@/src/services/friendsService';
import { requestNotificationPermission } from '@/src/services/notifications';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

const FONT_OPTIONS = [
  { label: 'Pequena', scale: 0.85 },
  { label: 'Padrão', scale: 1.0 },
  { label: 'Grande', scale: 1.15 },
  { label: 'Extra', scale: 1.3 },
  { label: 'Máxima', scale: 1.45 },
];

const THEME_OPTIONS: Array<{
  mode: ThemeMode;
  title: string;
  description: string;
  icon: 'sparkles' | 'sun' | 'moon';
}> = [
  {
    mode: 'system',
    title: 'Automático',
    description: 'Acompanha o aparelho',
    icon: 'sparkles',
  },
  {
    mode: 'light',
    title: 'Tema claro',
    description: 'Pergaminho claro e aconchegante',
    icon: 'sun',
  },
  {
    mode: 'dark',
    title: 'Tema escuro',
    description: 'Vigília confortável para a noite',
    icon: 'moon',
  },
];

interface SettingsModalProps {
  visible: boolean;
  onClose: () => void;
}

/**
 * Pop-up central de Configurações (Aparência, Lembretes, Sons, Tamanho do texto,
 * Catálogo de trilhas e Exclusão de conta), aberto pelo botão dentro de Conta e Backup.
 */
export function SettingsModal({ visible, onClose }: SettingsModalProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const authAccount = useAppStore((s) => s.authAccount);
  const settings = useAppStore((s) => s.settings);
  const trails = useAppStore((s) => s.trails);
  const contentSyncing = useAppStore((s) => s.contentSyncing);
  const checkForNewTrails = useAppStore((s) => s.checkForNewTrails);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const removeOrBlockFriend = useAppStore((s) => s.removeOrBlockFriend);
  const deleteAccount = useAppStore((s) => s.deleteAccount);

  const [deletingAccount, setDeletingAccount] = useState(false);
  const [signingOutOthers, setSigningOutOthers] = useState(false);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserSummary[]>([]);
  const [osNotifGranted, setOsNotifGranted] = useState<boolean | null>(null);

  useEffect(() => {
    if (!visible || Platform.OS === 'web') return;
    let active = true;
    Notifications.getPermissionsAsync()
      .then((perm) => {
        if (active) setOsNotifGranted(perm.granted);
      })
      .catch(() => {
        if (active) setOsNotifGranted(null);
      });
    return () => {
      active = false;
    };
  }, [visible]);

  useEffect(() => {
    if (!visible || !authAccount) {
      setBlockedUsers([]);
      return;
    }
    let active = true;
    fetchBlockedUsers().then((list) => {
      if (active) setBlockedUsers(list);
    });
    return () => {
      active = false;
    };
  }, [visible, authAccount]);

  const handleUnblockUser = async (user: BlockedUserSummary) => {
    playBubbleSound();
    const res = await removeOrBlockFriend(user.friendship_id, false);
    if (!res.ok) {
      Alert.alert('Erro', res.errorMessage || 'Não foi possível desbloquear agora.');
      return;
    }
    setBlockedUsers((prev) => prev.filter((u) => u.friendship_id !== user.friendship_id));
  };

  const totalLessonsInstalled = trails.reduce((sum, t) => sum + t.lessons.length, 0);
  const hasRemoteUrl = Boolean(getConfiguredContentBaseUrl());
  const activeReminderTime = settings.reminder_time || DEFAULT_REMINDER_TIME;
  const parsedReminder = parseTimeHHMM(activeReminderTime);
  const riskTime = getRiskAlertTime(parsedReminder.hour, parsedReminder.minute);

  const handleToggleReminder = async (enabled: boolean) => {
    if (enabled) {
      const granted = await requestNotificationPermission();
      if (!granted) {
        Alert.alert(
          'Permissão necessária',
          'Ative as notificações do BiblioLingo nas configurações do seu celular para receber lembretes diários.'
        );
        return;
      }
      playBubbleSound();
      setOsNotifGranted(true);
      if (!settings.reminder_time) {
        await updateSetting('reminder_time', DEFAULT_REMINDER_TIME);
      }
      await updateSetting('reminder_enabled', true);
      await updateSetting('notification_prompt_dismissed', true);
      return;
    }

    await updateSetting('reminder_enabled', false);
  };

  const handleToggleSocialPush = async (enabled: boolean) => {
    if (enabled) {
      const granted = await requestNotificationPermission();
      setOsNotifGranted(granted);
      if (!granted) {
        Alert.alert(
          'Permissão necessária',
          'Ative as notificações do BiblioLingo nas configurações do seu celular para receber avisos de amigos.'
        );
        return;
      }
      playBubbleSound();
    }
    await updateSetting('social_push_enabled', enabled);
  };

  const effectiveSocialPushEnabled =
    settings.social_push_enabled && osNotifGranted !== false;

  const handleCheckNewTrails = async () => {
    playBubbleSound();
    const res = await checkForNewTrails(false);
    if (res.status === 'not_configured') {
      Alert.alert(
        'Catálogo remoto ainda não configurado',
        'Configure a URL do catálogo para receber trilhas novas automaticamente.'
      );
      return;
    }
    if (res.status === 'updated') {
      Alert.alert(
        'Novas trilhas baixadas!',
        `${res.downloadedCount} trilha(s) nova(s) ou atualizada(s) salva(s) para leitura offline.`
      );
      return;
    }
    if (res.status === 'up_to_date') {
      Alert.alert('Tudo atualizado!', 'Você já possui a versão mais recente de todas as trilhas.');
      return;
    }
    Alert.alert(
      'Sem conexão no momento',
      'Não foi possível verificar agora, mas suas trilhas já baixadas continuam 100% disponíveis offline.'
    );
  };

  const handleSignOutOtherDevices = () => {
    Alert.alert(
      'Encerrar outras sessões?',
      'Todos os outros celulares ou navegadores conectados na sua conta serão desconectados. Este aparelho continuará conectado.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desconectar outros',
          style: 'destructive',
          onPress: async () => {
            setSigningOutOthers(true);
            try {
              const res = await signOutOtherDevices();
              if (!res.ok) {
                Alert.alert(
                  'Não foi possível encerrar',
                  res.errorMessage || 'Verifique sua conexão e tente novamente.'
                );
                return;
              }
              playBubbleSound();
              Alert.alert(
                'Sessões encerradas',
                'Todos os outros aparelhos foram desconectados da sua conta.'
              );
            } finally {
              setSigningOutOthers(false);
            }
          },
        },
      ]
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Excluir minha conta?',
      'Esta ação é permanente. Sua conta, progresso na nuvem, foto de perfil, amizades e dados locais neste aparelho serão apagados definitivamente.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Excluir definitivamente',
          style: 'destructive',
          onPress: async () => {
            setDeletingAccount(true);
            try {
              const res = await deleteAccount();
              if (!res.ok) {
                Alert.alert(
                  'Não foi possível excluir a conta',
                  res.errorMessage || 'Verifique sua conexão e tente novamente.'
                );
                return;
              }
              onClose();
              Alert.alert(
                'Conta excluída',
                'Sua conta e seus dados foram removidos com sucesso.'
              );
            } finally {
              setDeletingAccount(false);
            }
          },
        },
      ]
    );
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!deletingAccount) onClose();
      }}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          {/* Cabeçalho fixo do modal */}
          <View style={[styles.headerRow, { borderBottomColor: palette.border }]}>
            <Text
              style={[
                styles.modalTitle,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              Configurações
            </Text>
            <Pressable
              onPress={() => {
                if (!deletingAccount) onClose();
              }}
              hitSlop={10}
            >
              <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.content}>
            {/* 1. Aparência (Modo Claro / Escuro / Sistema) */}
            <View style={styles.section}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Aparência
              </Text>
              <View style={styles.themeList}>
                {THEME_OPTIONS.map((opt, idx) => {
                  const selected = settings.theme_mode === opt.mode;
                  return (
                    <Pressable
                      key={opt.mode}
                      onPress={() => {
                        playBubbleSound();
                        updateSetting('theme_mode', opt.mode);
                      }}
                      style={[
                        styles.themeListRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                        selected && {
                          backgroundColor: palette.primarySoft,
                          marginHorizontal: -20,
                          paddingHorizontal: 20,
                        },
                      ]}
                    >
                      <AppIcon name={opt.icon} size={24} />
                      <View style={{ flex: 1 }}>
                        <Text
                          style={[
                            styles.rowLabel,
                            {
                              color: selected ? palette.primary : palette.text,
                              fontFamily: theme.fonts.uiBold,
                            },
                          ]}
                        >
                          {opt.title}
                        </Text>
                        <Text
                          style={[
                            styles.mutedSmall,
                            { color: palette.textMuted, fontFamily: theme.fonts.ui },
                          ]}
                        >
                          {opt.description}
                        </Text>
                      </View>
                      <View
                        style={[
                          styles.radioOuter,
                          { borderColor: selected ? palette.primary : palette.border },
                        ]}
                      >
                        {selected && (
                          <View
                            style={[styles.radioInner, { backgroundColor: palette.primary }]}
                          />
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 2. Lembretes diários */}
            <View style={[styles.section, { borderTopColor: palette.border, borderTopWidth: 1 }]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <View style={styles.titleIconRow}>
                    <AppIcon name="bell" size={21} />
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                      ]}
                    >
                      Lembretes diários
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.mutedSmall,
                      { color: palette.textMuted, marginTop: 2, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Convite com a passagem do dia · cancela sozinho se você já leu
                  </Text>
                </View>
                <Switch
                  value={settings.reminder_enabled}
                  onValueChange={handleToggleReminder}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor={palette.primaryOn}
                />
              </View>

              {settings.reminder_enabled && (
                <View style={styles.notifControls}>
                  <View style={styles.presetRow}>
                    {REMINDER_PRESETS.map((p) => {
                      const selected = activeReminderTime === p.time;
                      return (
                        <Pressable
                          key={p.time}
                          onPress={() => {
                            playBubbleSound();
                            updateSetting('reminder_time', p.time);
                          }}
                          style={[
                            styles.presetOption,
                            {
                              backgroundColor: selected
                                ? palette.primarySoft
                                : palette.surfaceMuted,
                              borderColor: selected ? palette.primary : palette.border,
                            },
                          ]}
                        >
                          <AppIcon name={p.icon} size={24} />
                          <Text
                            style={[
                              styles.presetTime,
                              {
                                color: selected ? palette.primary : palette.text,
                                fontFamily: theme.fonts.uiBold,
                              },
                            ]}
                          >
                            {p.time}
                          </Text>
                          <Text
                            style={[
                              styles.presetDesc,
                              { color: palette.textMuted, fontFamily: theme.fonts.ui },
                            ]}
                          >
                            {p.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>

                  <View
                    style={[
                      styles.timeAdjustRow,
                      { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                    ]}
                  >
                    <Pressable
                      onPress={() => {
                        playBubbleSound();
                        updateSetting(
                          'reminder_time',
                          shiftTimeMinutes(activeReminderTime, -30)
                        );
                      }}
                      style={[styles.timeStepBtn, { backgroundColor: palette.surface }]}
                    >
                      <Text
                        style={[
                          styles.timeStepText,
                          { color: palette.text, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        -30 min
                      </Text>
                    </Pressable>

                    <Text
                      style={[
                        styles.timeDisplay,
                        { color: palette.primary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      {activeReminderTime}
                    </Text>

                    <Pressable
                      onPress={() => {
                        playBubbleSound();
                        updateSetting(
                          'reminder_time',
                          shiftTimeMinutes(activeReminderTime, 30)
                        );
                      }}
                      style={[styles.timeStepBtn, { backgroundColor: palette.surface }]}
                    >
                      <Text
                        style={[
                          styles.timeStepText,
                          { color: palette.text, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        +30 min
                      </Text>
                    </Pressable>
                  </View>

                  <View style={[styles.riskRow, { borderTopColor: palette.border }]}>
                    <View style={{ flex: 1, paddingRight: 10 }}>
                      <View style={styles.titleIconRow}>
                        <AppIcon name="flame" size={18} />
                        <Text
                          style={[
                            styles.rowLabel,
                            { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                          ]}
                        >
                          Resgate de ofensiva à noite
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.mutedSmall,
                          { color: palette.textMuted, marginTop: 2, fontFamily: theme.fonts.ui },
                        ]}
                      >
                        {riskTime
                          ? `Aviso extra às ${formatTimeHHMM(riskTime.hour, riskTime.minute)} só se ainda não tiver lido`
                          : 'Desativado automaticamente para lembretes após 21:30'}
                      </Text>
                    </View>
                    <Switch
                      value={settings.risk_alert_enabled}
                      disabled={!riskTime}
                      onValueChange={(val) => updateSetting('risk_alert_enabled', val)}
                      trackColor={{ false: palette.border, true: palette.streak }}
                      thumbColor={palette.primaryOn}
                    />
                  </View>
                </View>
              )}

              {authAccount && (
                <View style={[styles.riskRow, { borderTopColor: palette.border }]}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text
                      style={[
                        styles.rowLabel,
                        { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Avisos de amigos (push)
                    </Text>
                    <Text
                      style={[
                        styles.mutedSmall,
                        { color: palette.textMuted, marginTop: 2, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      {osNotifGranted === false
                        ? 'Ative para liberar a permissão do Android e receber lembretes e convites de amigos'
                        : 'Receba lembretes de leitura, pedidos de amizade e convites de dupla mesmo com o app fechado'}
                    </Text>
                  </View>
                  <Switch
                    value={effectiveSocialPushEnabled}
                    onValueChange={handleToggleSocialPush}
                    trackColor={{ false: palette.border, true: palette.primary }}
                    thumbColor={palette.primaryOn}
                  />
                </View>
              )}
            </View>

            {/* 3. Efeitos sonoros */}
            <View style={[styles.section, { borderTopColor: palette.border, borderTopWidth: 1 }]}>
              <View style={styles.rowBetween}>
                <View style={{ flex: 1, paddingRight: 12 }}>
                  <View style={styles.titleIconRow}>
                    <AppIcon name="sound" size={21} />
                    <Text
                      style={[
                        styles.sectionTitle,
                        { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                      ]}
                    >
                      Efeitos sonoros
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.mutedSmall,
                      { color: palette.textMuted, marginTop: 2, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Sons de toque, acerto, erro e conclusão das leituras
                  </Text>
                </View>
                <Switch
                  value={settings.sound_effects_enabled}
                  onValueChange={async (val) => {
                    await updateSetting('sound_effects_enabled', val);
                    if (val) playBubbleSound();
                  }}
                  trackColor={{ false: palette.border, true: palette.primary }}
                  thumbColor={palette.primaryOn}
                />
              </View>
            </View>

            {/* 4. Tamanho do texto bíblico (no tamanho real de leitura em Literata) */}
            <View style={[styles.section, { borderTopColor: palette.border, borderTopWidth: 1 }]}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Tamanho do texto bíblico
              </Text>
              <View>
                {FONT_OPTIONS.map((opt, idx) => {
                  const selected = Math.abs(settings.font_scale - opt.scale) < 0.01;
                  const realFontSize = Math.round(18 * opt.scale);
                  return (
                    <Pressable
                      key={opt.label}
                      onPress={() => {
                        playBubbleSound();
                        updateSetting('font_scale', opt.scale);
                      }}
                      style={[
                        styles.fontOptionRow,
                        idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                        selected && {
                          backgroundColor: palette.primarySoft,
                          marginHorizontal: -20,
                          paddingHorizontal: 20,
                        },
                      ]}
                    >
                      <Text
                        style={{
                          color: selected ? palette.primary : palette.text,
                          fontFamily: theme.fonts.reading,
                          fontSize: realFontSize,
                          lineHeight: Math.round(realFontSize * 1.35),
                        }}
                      >
                        {opt.label}
                      </Text>
                      <View
                        style={[
                          styles.radioOuter,
                          { borderColor: selected ? palette.primary : palette.border },
                        ]}
                      >
                        {selected && (
                          <View
                            style={[styles.radioInner, { backgroundColor: palette.primary }]}
                          />
                        )}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </View>

            {/* 5. Catálogo de trilhas */}
            <View style={[styles.section, { borderTopColor: palette.border, borderTopWidth: 1 }]}>
              <View style={styles.rowBetween}>
                <View style={styles.titleIconRow}>
                  <AppIcon name="catalog" size={21} />
                  <Text
                    style={[
                      styles.sectionTitle,
                      { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                    ]}
                  >
                    Catálogo de trilhas
                  </Text>
                </View>
                <Text
                  style={[
                    styles.mutedSmall,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {trails.length} trilhas · {totalLessonsInstalled} lições
                </Text>
              </View>
              <Text
                style={[
                  styles.mutedSmall,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {hasRemoteUrl
                  ? 'Trilhas novas são baixadas automaticamente e ficam disponíveis offline.'
                  : 'Todas as trilhas atuais estão salvas offline.'}
              </Text>
              <Pressable
                onPress={handleCheckNewTrails}
                disabled={contentSyncing}
                style={[
                  styles.outlineBtn,
                  {
                    borderColor: palette.primary,
                    backgroundColor: palette.primarySoft,
                    opacity: contentSyncing ? 0.6 : 1,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.outlineBtnText,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  {contentSyncing ? 'Verificando novidades...' : 'Verificar novas trilhas'}
                </Text>
              </Pressable>
            </View>

            {/* 6. Usuários bloqueados (exibido apenas quando houver alguém bloqueado) */}
            {authAccount && blockedUsers.length > 0 && (
              <View
                style={[styles.section, { borderTopColor: palette.border, borderTopWidth: 1 }]}
              >
                <Text
                  style={[
                    styles.sectionTitle,
                    { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                  ]}
                >
                  Usuários bloqueados ({blockedUsers.length})
                </Text>
                {blockedUsers.map((u, idx) => (
                  <View
                    key={u.friendship_id}
                    style={[
                      styles.blockedRow,
                      idx > 0 && { borderTopWidth: 1, borderTopColor: palette.border },
                    ]}
                  >
                    <UserAvatar
                      displayName={u.display_name}
                      avatarType={u.avatar_type}
                      avatarValue={u.avatar_value}
                      size={36}
                    />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.rowLabel,
                        { color: palette.text, fontFamily: theme.fonts.uiSemiBold, flex: 1 },
                      ]}
                    >
                      {u.display_name || 'Usuário'}
                    </Text>
                    <Pressable
                      onPress={() => handleUnblockUser(u)}
                      style={[
                        styles.unblockBtn,
                        { borderColor: palette.border, backgroundColor: palette.surfaceMuted },
                      ]}
                    >
                      <Text
                        style={[
                          styles.unblockText,
                          { color: palette.primary, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        Desbloquear
                      </Text>
                    </Pressable>
                  </View>
                ))}
              </View>
            )}

            {/* 7. Segurança e exclusão de conta (apenas quando logado) */}
            {authAccount && (
              <View
                style={[styles.section, { borderTopColor: palette.border, borderTopWidth: 1 }]}
              >
                <Pressable
                  onPress={handleSignOutOtherDevices}
                  disabled={signingOutOthers || deletingAccount}
                  style={[
                    styles.outlineBtn,
                    {
                      borderColor: palette.border,
                      backgroundColor: palette.surfaceMuted,
                      opacity: signingOutOthers || deletingAccount ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.outlineBtnText,
                      { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                    ]}
                  >
                    {signingOutOthers
                      ? 'Encerrando outras sessões...'
                      : 'Encerrar sessão em outros aparelhos'}
                  </Text>
                </Pressable>

                <Pressable
                  onPress={handleDeleteAccount}
                  disabled={deletingAccount || signingOutOthers}
                  style={[
                    styles.outlineBtn,
                    {
                      borderColor: palette.error,
                      backgroundColor: palette.surface,
                      opacity: deletingAccount || signingOutOthers ? 0.6 : 1,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.outlineBtnText,
                      { color: palette.error, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    {deletingAccount ? 'Excluindo conta...' : 'Excluir minha conta'}
                  </Text>
                </Pressable>
              </View>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 16, 13, 0.55)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1.5,
    maxHeight: '90%',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
  },
  modalTitle: { fontSize: 21, fontWeight: '800' },
  closeText: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4 },
  content: {
    paddingHorizontal: 20,
    paddingBottom: 34,
  },
  section: {
    paddingVertical: 16,
    gap: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800' },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  titleIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  rowLabel: { fontSize: 14, fontWeight: '700' },
  mutedSmall: { fontSize: 12, lineHeight: 17, fontVariant: ['tabular-nums'] },
  themeList: {},
  themeListRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
  },
  radioOuter: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioInner: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  notifControls: { gap: 12, marginTop: 4 },
  presetRow: { flexDirection: 'row', gap: 8 },
  presetOption: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1.25,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 3,
  },
  presetTime: { fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
  presetDesc: { fontSize: 11 },
  timeAdjustRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
  timeStepBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  timeStepText: { fontSize: 12, fontWeight: '700' },
  timeDisplay: { fontSize: 18, fontWeight: '800', fontVariant: ['tabular-nums'] },
  riskRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
  },
  fontOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10,
  },
  outlineBtn: {
    borderWidth: 1.25,
    borderRadius: 12,
    paddingVertical: 11,
    alignItems: 'center',
  },
  outlineBtnText: { fontSize: 13.5, fontWeight: '700' },
  blockedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
  },
  unblockBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  unblockText: { fontSize: 12, fontWeight: '700' },
});
