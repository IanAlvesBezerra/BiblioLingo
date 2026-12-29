import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TactileButton } from '@/src/components/TactileButton';
import { UserAvatar } from '@/src/components/UserAvatar';
import {
  buildFriendInviteUrl,
  buildFriendShareMessage,
  normalizeFriendCodeInput,
} from '@/src/domain/friendsEngine';
import {
  lookupUserByFriendCode,
  rotateMyFriendCode,
  type FriendLookupResult,
} from '@/src/services/friendsService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

interface AddFriendModalProps {
  visible: boolean;
  myFriendCode: string | null;
  onClose: () => void;
}

export function AddFriendModal({
  visible,
  myFriendCode,
  onClose,
}: AddFriendModalProps) {
  const theme = useAppTheme();
  const palette = theme.colors;
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  const sendFriendRequest = useAppStore((s) => s.sendFriendRequest);
  const respondFriendRequest = useAppStore((s) => s.respondFriendRequest);
  const refreshFriends = useAppStore((s) => s.refreshFriends);

  const [codeInput, setCodeInput] = useState('');
  const [searching, setSearching] = useState(false);
  const [sending, setSending] = useState(false);
  const [rotating, setRotating] = useState(false);
  const [lookup, setLookup] = useState<FriendLookupResult | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'error' | 'success'; text: string } | null>(
    null
  );

  const resetAndClose = () => {
    if (searching || sending) return;
    setCodeInput('');
    setLookup(null);
    setFeedback(null);
    onClose();
  };

  const handleShareCode = async () => {
    if (!myFriendCode) return;
    playBubbleSound();
    try {
      await Share.share({
        message: buildFriendShareMessage(myFriendCode),
        url: buildFriendInviteUrl(myFriendCode),
      });
    } catch {
      // Usuário cancelou o compartilhamento
    }
  };

  const handleRotateCode = () => {
    Alert.alert(
      'Gerar novo código de amigo?',
      'Links ou códigos que você compartilhou antes deixarão de funcionar para novos convites. Suas amizades atuais continuam intactas.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Gerar novo código',
          onPress: async () => {
            setRotating(true);
            try {
              const res = await rotateMyFriendCode();
              if (!res.ok) {
                Alert.alert(
                  'Não foi possível alterar',
                  res.errorMessage || 'Tente novamente mais tarde.'
                );
                return;
              }
              playBubbleSound();
              await refreshFriends(true, true).catch(() => {});
            } finally {
              setRotating(false);
            }
          },
        },
      ]
    );
  };

  const handleLookup = async () => {
    const normalized = normalizeFriendCodeInput(codeInput);
    if (normalized.length < 4) {
      setFeedback({ type: 'error', text: 'Digite o código do seu amigo (ex.: BL-7K4M-9P2Q).' });
      setLookup(null);
      return;
    }

    playBubbleSound();
    setSearching(true);
    setFeedback(null);
    setLookup(null);
    try {
      const res = await lookupUserByFriendCode(normalized);
      if (!res.found) {
        if (res.reason === 'self') {
          setFeedback({ type: 'error', text: 'Esse é o seu próprio código de amigo.' });
        } else if (res.reason === 'rate_limited') {
          setFeedback({
            type: 'error',
            text: 'Muitas buscas seguidas. Aguarde alguns minutos e tente novamente.',
          });
        } else {
          setFeedback({
            type: 'error',
            text: 'Nenhum perfil encontrado com este código. Confira as letras e números.',
          });
        }
        return;
      }
      setLookup(res);
    } finally {
      setSearching(false);
    }
  };

  const handleSendRequest = async () => {
    if (!lookup?.user) return;
    setSending(true);
    setFeedback(null);
    try {
      if (lookup.relationship === 'incoming_pending' && lookup.friendship_id) {
        const res = await respondFriendRequest(lookup.friendship_id, true);
        if (!res.ok) {
          setFeedback({ type: 'error', text: res.errorMessage || 'Não foi possível aceitar.' });
          return;
        }
        playBubbleSound();
        setFeedback({ type: 'success', text: 'Amizade confirmada! Vocês já estão conectados.' });
        setLookup({ ...lookup, relationship: 'accepted' });
        return;
      }

      const res = await sendFriendRequest(lookup.user.friend_code, lookup.user.user_id);
      if (!res.ok) {
        setFeedback({ type: 'error', text: res.errorMessage || 'Não foi possível enviar.' });
        return;
      }
      playBubbleSound();
      if (res.status === 'accepted') {
        setFeedback({ type: 'success', text: 'Amizade confirmada! Vocês já estão conectados.' });
        setLookup({ ...lookup, relationship: 'accepted' });
      } else {
        setFeedback({
          type: 'success',
          text: 'Pedido de amizade enviado! Assim que aceitar, aparecerá na sua lista.',
        });
        setLookup({ ...lookup, relationship: 'outgoing_pending' });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      statusBarTranslucent
      animationType="slide"
      onRequestClose={resetAndClose}
    >
      <KeyboardAvoidingView behavior="padding" style={styles.backdrop}>
        <View
          style={[
            styles.sheet,
            { backgroundColor: palette.surface, borderColor: palette.border },
          ]}
        >
          <ScrollView
            ref={scrollRef}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
              styles.content,
              { paddingBottom: Math.max(30, insets.bottom + 14) },
            ]}
          >
            <View style={styles.headerRow}>
              <Text
                style={[
                  styles.title,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                Adicionar amigo
              </Text>
              <Pressable onPress={resetAndClose} hitSlop={10}>
                <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
              </Pressable>
            </View>

            {/* Seu código de amigo */}
            <View style={[styles.section, { borderBottomColor: palette.border }]}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Seu código de amigo
              </Text>
              <Text
                style={[
                  styles.body,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Envie para alguém da sua família, célula ou igreja. Seu e-mail nunca fica visível.
              </Text>

              <View
                style={[
                  styles.myCodeRow,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text
                  selectable
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[
                    styles.myCodeText,
                    { color: palette.primary, fontFamily: theme.fonts.uiBold, flex: 1 },
                  ]}
                >
                  {myFriendCode || 'Gerando...'}
                </Text>
                <Pressable
                  onPress={handleShareCode}
                  disabled={!myFriendCode || rotating}
                  style={[
                    styles.shareBtn,
                    {
                      backgroundColor: palette.primary,
                      opacity: myFriendCode && !rotating ? 1 : 0.5,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.shareBtnText,
                      { color: palette.primaryOn, fontFamily: theme.fonts.uiBold },
                    ]}
                  >
                    Enviar link
                  </Text>
                </Pressable>
              </View>

              {myFriendCode && (
                <Pressable
                  onPress={handleRotateCode}
                  disabled={rotating}
                  hitSlop={6}
                  style={{ alignSelf: 'flex-start' }}
                >
                  <Text
                    style={{
                      fontSize: 12,
                      color: palette.textMuted,
                      fontFamily: theme.fonts.uiSemiBold,
                      opacity: rotating ? 0.5 : 1,
                    }}
                  >
                    {rotating ? 'Gerando novo código...' : 'Gerar novo código'}
                  </Text>
                </Pressable>
              )}
            </View>

            {/* Buscar por código */}
            <View style={styles.searchSection}>
              <Text
                style={[
                  styles.sectionTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                ]}
              >
                Entrar com o código de um amigo
              </Text>
              <View style={styles.inputRow}>
                <TextInput
                  value={codeInput}
                  onChangeText={(txt) => {
                    setCodeInput(txt.toUpperCase());
                    setFeedback(null);
                  }}
                  onFocus={() => {
                    setTimeout(() => {
                      scrollRef.current?.scrollToEnd({ animated: true });
                    }, 120);
                  }}
                  placeholder="Ex.: BL-7K4M-9P2Q"
                  placeholderTextColor={palette.textMuted}
                  autoCapitalize="characters"
                  autoCorrect={false}
                  maxLength={14}
                  returnKeyType="search"
                  onSubmitEditing={handleLookup}
                  style={[
                    styles.input,
                    {
                      backgroundColor: palette.bg,
                      borderColor: palette.border,
                      color: palette.text,
                      fontFamily: theme.fonts.uiSemiBold,
                    },
                  ]}
                />
                <Pressable
                  onPress={handleLookup}
                  disabled={searching}
                  style={[
                    styles.lookupBtn,
                    {
                      borderColor: palette.primary,
                      backgroundColor: palette.primarySoft,
                      opacity: searching ? 0.6 : 1,
                    },
                  ]}
                >
                  {searching ? (
                    <ActivityIndicator size="small" color={palette.primary} />
                  ) : (
                    <Text
                      style={[
                        styles.lookupBtnText,
                        { color: palette.primary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Buscar
                    </Text>
                  )}
                </Pressable>
              </View>

              {lookup?.found && lookup.user && (
                <View
                  style={[
                    styles.previewCard,
                    { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                  ]}
                >
                  <UserAvatar
                    displayName={lookup.user.display_name}
                    avatarType={lookup.user.avatar_type}
                    avatarValue={lookup.user.avatar_value}
                    size={50}
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text
                      style={[
                        styles.previewName,
                        { color: palette.text, fontFamily: theme.fonts.headingBold },
                      ]}
                      numberOfLines={1}
                    >
                      {lookup.user.display_name || 'Leitor do BiblioLingo'}
                    </Text>
                    <Text
                      style={[
                        styles.previewCode,
                        { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                      ]}
                    >
                      {lookup.user.friend_code}
                    </Text>
                  </View>

                  {lookup.relationship === 'accepted' ? (
                    <Text
                      style={[
                        styles.statusLabel,
                        { color: palette.success, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      Já são amigos
                    </Text>
                  ) : lookup.relationship === 'outgoing_pending' ? (
                    <Text
                      style={[
                        styles.statusLabel,
                        { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                      ]}
                    >
                      Pedido enviado
                    </Text>
                  ) : (
                    <TactileButton
                      label={
                        sending
                          ? 'Enviando...'
                          : lookup.relationship === 'incoming_pending'
                          ? 'Aceitar'
                          : 'Adicionar'
                      }
                      size="md"
                      disabled={sending}
                      onPress={handleSendRequest}
                    />
                  )}
                </View>
              )}

              {feedback && (
                <Text
                  style={[
                    styles.feedbackText,
                    {
                      color: feedback.type === 'error' ? palette.error : palette.success,
                      fontFamily: theme.fonts.uiSemiBold,
                    },
                  ]}
                >
                  {feedback.text}
                </Text>
              )}
            </View>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
    paddingBottom: 34,
    gap: 18,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: { fontSize: 22, fontWeight: '800' },
  closeText: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4 },
  section: {
    gap: 10,
    paddingBottom: 18,
    borderBottomWidth: 1,
  },
  searchSection: {
    gap: 10,
  },
  sectionTitle: { fontSize: 16, fontWeight: '700' },
  body: { fontSize: 13.5, lineHeight: 20 },
  myCodeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 10,
    paddingLeft: 16,
    paddingRight: 10,
    gap: 12,
  },
  myCodeText: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 1.4,
    fontVariant: ['tabular-nums'],
  },
  shareBtn: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  shareBtnText: { fontSize: 13, fontWeight: '700' },
  inputRow: {
    flexDirection: 'row',
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
    letterSpacing: 1,
  },
  lookupBtn: {
    minWidth: 86,
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
  },
  lookupBtnText: { fontSize: 13.5, fontWeight: '700' },
  previewCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    padding: 12,
    marginTop: 4,
  },
  previewName: { fontSize: 16, fontWeight: '800' },
  previewCode: { fontSize: 12.5, marginTop: 2, fontVariant: ['tabular-nums'] },
  statusLabel: { fontSize: 13, fontWeight: '700' },
  feedbackText: { fontSize: 13, lineHeight: 19, marginTop: 2 },
});
