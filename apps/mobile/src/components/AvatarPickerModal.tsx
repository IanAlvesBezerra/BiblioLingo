import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  AVATAR_PRESETS,
  UserAvatar,
  getInitials,
  renderPresetArtwork,
  type AvatarPresetId,
} from '@/src/components/UserAvatar';
import { removeUploadedAvatar } from '@/src/services/avatarService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

interface AvatarPickerModalProps {
  visible: boolean;
  onClose: () => void;
  onRequestSignIn: () => void;
}

/**
 * Seletor híbrido de avatar:
 * - Foto da galeria / câmera (comprimida em 160x160 JPEG leve no Supabase Storage)
 * - Foto da conta Google (opt-in explícito, nunca aplicada sem permissão)
 * - 8 avatares ilustrados do BiblioLingo + iniciais (100% offline)
 */
export function AvatarPickerModal({
  visible,
  onClose,
  onRequestSignIn,
}: AvatarPickerModalProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const profile = useAppStore((s) => s.profile);
  const authAccount = useAppStore((s) => s.authAccount);
  const updateAvatar = useAppStore((s) => s.updateAvatar);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const uploadProfilePhoto = useAppStore((s) => s.uploadProfilePhoto);

  const [uploading, setUploading] = useState(false);

  const resolvedName =
    profile?.display_name?.trim() || authAccount?.displayName?.trim() || null;
  const currentType = profile?.avatar_type ?? 'initials';
  const currentValue = profile?.avatar_value ?? null;
  const googlePhotoUrl = authAccount?.googlePhotoUrl ?? null;

  const handleSelectInitials = async () => {
    playBubbleSound();
    if (currentType === 'uploaded') {
      removeUploadedAvatar().catch(() => {});
    }
    await updateAvatar('initials', null);
    onClose();
  };

  const handleSelectPreset = async (presetId: AvatarPresetId) => {
    playBubbleSound();
    if (currentType === 'uploaded') {
      removeUploadedAvatar().catch(() => {});
    }
    await updateAvatar('preset', presetId);
    onClose();
  };

  const handleUseGooglePhoto = async () => {
    if (!googlePhotoUrl) return;
    playBubbleSound();
    if (currentType === 'uploaded') {
      removeUploadedAvatar().catch(() => {});
    }
    await updateAvatar('google', googlePhotoUrl);
    await updateSetting('google_avatar_prompt_dismissed', true);
    onClose();
  };

  const handleUploadPhoto = async (source: 'library' | 'camera') => {
    if (!authAccount) {
      onClose();
      onRequestSignIn();
      return;
    }

    setUploading(true);
    try {
      const res = await uploadProfilePhoto(source);
      if (res.cancelled) return;
      if (!res.ok) {
        Alert.alert(
          'Não foi possível salvar a foto',
          res.errorMessage || 'Tente novamente em instantes.'
        );
        return;
      }
      playBubbleSound();
      await updateSetting('google_avatar_prompt_dismissed', true);
      onClose();
    } finally {
      setUploading(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={() => {
        if (!uploading) onClose();
      }}
    >
      <View style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <ScrollView contentContainerStyle={styles.content}>
            <View style={styles.headerRow}>
              <Text
                style={[
                  styles.title,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                Foto do Perfil
              </Text>
              <Pressable
                onPress={() => {
                  if (!uploading) onClose();
                }}
                hitSlop={10}
              >
                <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
              </Pressable>
            </View>

            <View style={styles.previewWrap}>
              <UserAvatar
                displayName={resolvedName}
                avatarType={currentType}
                avatarValue={currentValue}
                size={76}
              />
              <Text
                style={[
                  styles.previewSub,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Esse avatar será exibido no seu perfil e para seus amigos.
              </Text>
            </View>

            {/* Foto própria (Galeria / Câmera -> Supabase Storage super comprimido) */}
            <View style={styles.section}>
              <Text
                style={[
                  styles.sectionLabel,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiBold },
                ]}
              >
                SUA FOTO (GALERIA OU CÂMERA)
              </Text>

              {authAccount ? (
                <View style={styles.photoBtnRow}>
                  <Pressable
                    onPress={() => handleUploadPhoto('library')}
                    disabled={uploading}
                    style={[
                      styles.photoBtn,
                      {
                        borderColor: palette.primary,
                        backgroundColor: palette.primarySoft,
                        opacity: uploading ? 0.6 : 1,
                      },
                    ]}
                  >
                    {uploading ? (
                      <ActivityIndicator size="small" color={palette.primary} />
                    ) : (
                      <Text
                        style={[
                          styles.photoBtnText,
                          { color: palette.primary, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        Escolher da galeria
                      </Text>
                    )}
                  </Pressable>
                  <Pressable
                    onPress={() => handleUploadPhoto('camera')}
                    disabled={uploading}
                    style={[
                      styles.photoBtn,
                      {
                        borderColor: palette.border,
                        backgroundColor: palette.surfaceMuted,
                        opacity: uploading ? 0.6 : 1,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.photoBtnText,
                        { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Tirar foto
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View
                  style={[
                    styles.infoBox,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <Text
                    style={[
                      styles.infoText,
                      { color: palette.textMuted, fontFamily: theme.fonts.ui },
                    ]}
                  >
                    Entre na sua conta para enviar uma foto própria na nuvem. Sem conta, você
                    já pode escolher qualquer avatar do BiblioLingo abaixo.
                  </Text>
                  <Pressable
                    onPress={() => {
                      onClose();
                      onRequestSignIn();
                    }}
                    style={[
                      styles.inlineLoginBtn,
                      { borderColor: palette.primary, backgroundColor: palette.primarySoft },
                    ]}
                  >
                    <Text
                      style={[
                        styles.inlineLoginText,
                        { color: palette.primary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Entrar ou criar conta
                    </Text>
                  </Pressable>
                </View>
              )}
            </View>

            {/* Opção explícita de foto do Google (somente se disponível e escolhida) */}
            {googlePhotoUrl && (
              <View style={styles.section}>
                <Text
                  style={[
                    styles.sectionLabel,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  CONTA GOOGLE
                </Text>
                <Pressable
                  onPress={handleUseGooglePhoto}
                  disabled={uploading}
                  style={[
                    styles.googlePhotoRow,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor:
                        currentType === 'google' ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <Image
                    source={{ uri: googlePhotoUrl }}
                    style={styles.googleThumb}
                    resizeMode="cover"
                  />
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.googleRowTitle,
                        { color: palette.text, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Usar foto do Google
                    </Text>
                    <Text
                      style={[
                        styles.googleRowSub,
                        { color: palette.textMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      {currentType === 'google'
                        ? 'Foto atual do seu perfil'
                        : 'Toque para aplicar a foto da sua conta Google'}
                    </Text>
                  </View>
                  {currentType === 'google' && (
                    <View
                      style={[styles.activePill, { backgroundColor: palette.primarySoft }]}
                    >
                      <Text
                        style={[
                          styles.activePillText,
                          { color: palette.primary, fontFamily: theme.fonts.uiBold },
                        ]}
                      >
                        Ativa
                      </Text>
                    </View>
                  )}
                </Pressable>
              </View>
            )}

            {/* Avatares ilustrados do BiblioLingo + Iniciais */}
            <View style={styles.section}>
              <Text
                style={[
                  styles.sectionLabel,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiBold },
                ]}
              >
                AVATARES DO BIBLIOLINGO
              </Text>
              <View style={styles.presetGrid}>
                {/* Opção padrão: Iniciais */}
                <Pressable
                  onPress={handleSelectInitials}
                  disabled={uploading}
                  style={[
                    styles.presetTile,
                    {
                      backgroundColor: palette.surfaceMuted,
                      borderColor:
                        currentType === 'initials' ? palette.primary : palette.border,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.presetCircle,
                      {
                        backgroundColor: palette.primarySoft,
                        borderColor: palette.primary,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.initialsSample,
                        { color: palette.primary, fontFamily: theme.fonts.headingBold },
                      ]}
                    >
                      {getInitials(resolvedName) || 'AB'}
                    </Text>
                  </View>
                  <Text
                    style={[
                      styles.presetLabel,
                      {
                        color: currentType === 'initials' ? palette.primary : palette.text,
                        fontFamily: theme.fonts.uiSemiBold,
                      },
                    ]}
                    numberOfLines={1}
                  >
                    Iniciais
                  </Text>
                </Pressable>

                {AVATAR_PRESETS.map((preset) => {
                  const selected =
                    currentType === 'preset' && currentValue === preset.id;
                  return (
                    <Pressable
                      key={preset.id}
                      onPress={() => handleSelectPreset(preset.id)}
                      disabled={uploading}
                      style={[
                        styles.presetTile,
                        {
                          backgroundColor: palette.surfaceMuted,
                          borderColor: selected ? palette.primary : palette.border,
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.presetCircle,
                          {
                            backgroundColor: theme.isDark
                              ? preset.bgDark
                              : preset.bgLight,
                            borderColor: theme.isDark
                              ? preset.borderDark
                              : preset.borderLight,
                          },
                        ]}
                      >
                        {renderPresetArtwork(preset, 44)}
                      </View>
                      <Text
                        style={[
                          styles.presetLabel,
                          {
                            color: selected ? palette.primary : palette.text,
                            fontFamily: theme.fonts.uiSemiBold,
                          },
                        ]}
                        numberOfLines={1}
                      >
                        {preset.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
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
    maxHeight: '88%',
  },
  content: {
    padding: 22,
    paddingBottom: 32,
    gap: 18,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 21, fontWeight: '800' },
  closeText: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4 },
  previewWrap: {
    alignItems: 'center',
    gap: 8,
  },
  previewSub: {
    fontSize: 12.5,
    textAlign: 'center',
    lineHeight: 18,
  },
  section: { gap: 9 },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  photoBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  photoBtn: {
    flex: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  photoBtnText: { fontSize: 13, fontWeight: '700' },
  infoBox: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  infoText: { fontSize: 12.5, lineHeight: 18 },
  inlineLoginBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 10,
    borderWidth: 1,
  },
  inlineLoginText: { fontSize: 12.5, fontWeight: '700' },
  googlePhotoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 10,
    borderRadius: 14,
    borderWidth: 1.5,
  },
  googleThumb: {
    width: 42,
    height: 42,
    borderRadius: 21,
  },
  googleRowTitle: { fontSize: 14, fontWeight: '700' },
  googleRowSub: { fontSize: 12, marginTop: 1 },
  activePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  activePillText: { fontSize: 11, fontWeight: '700' },
  presetGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetTile: {
    width: '31%',
    borderRadius: 14,
    borderWidth: 1.5,
    paddingVertical: 10,
    paddingHorizontal: 6,
    alignItems: 'center',
    gap: 6,
  },
  presetCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsSample: { fontSize: 15, fontWeight: '800' },
  presetLabel: { fontSize: 11.5, fontWeight: '700' },
});
