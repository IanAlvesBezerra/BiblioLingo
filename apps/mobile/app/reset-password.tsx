import React, { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { TactileButton } from '@/src/components/TactileButton';
import { updateAccountPassword } from '@/src/services/cloudSyncService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

/**
 * Tela de definição de nova senha aberta após tocar no link de recuperação enviado por e-mail.
 */
export default function ResetPasswordScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const syncCloudProgress = useAppStore((s) => s.syncCloudProgress);
  const setActiveMainTab = useAppStore((s) => s.setActiveMainTab);

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);

  const handleSave = async () => {
    setErrorText(null);
    if (password.length < 6) {
      setErrorText('A nova senha precisa ter pelo menos 6 caracteres.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorText('As duas senhas precisam ser iguais.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await updateAccountPassword(password);
      if (!res.ok) {
        setErrorText(res.errorMessage || 'Não foi possível redefinir sua senha.');
        return;
      }
      playBubbleSound();
      await syncCloudProgress(true).catch(() => {});
      Alert.alert(
        'Senha atualizada!',
        'Sua nova senha foi salva e você já está conectado na sua conta.',
        [
          {
            text: 'Continuar',
            onPress: () => {
              setActiveMainTab('profile');
              router.replace('/(tabs)/profile');
            },
          },
        ]
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.safe}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View
            style={[
              styles.card,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <Text
              style={[
                styles.title,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              Definir nova senha
            </Text>
            <Text
              style={[
                styles.body,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Escolha uma nova senha para acessar sua conta do BiblioLingo.
            </Text>

            <View style={styles.field}>
              <Text
                style={[
                  styles.label,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Nova senha
              </Text>
              <TextInput
                value={password}
                onChangeText={setPassword}
                placeholder="Mínimo de 6 caracteres"
                placeholderTextColor={palette.textMuted}
                secureTextEntry
                textContentType="newPassword"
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

            <View style={styles.field}>
              <Text
                style={[
                  styles.label,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Confirmar nova senha
              </Text>
              <TextInput
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                placeholder="Digite novamente"
                placeholderTextColor={palette.textMuted}
                secureTextEntry
                textContentType="newPassword"
                returnKeyType="done"
                onSubmitEditing={handleSave}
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

            {errorText && (
              <Text
                style={[
                  styles.errorText,
                  { color: palette.error, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                {errorText}
              </Text>
            )}

            <TactileButton
              label={submitting ? 'Salvando...' : 'Salvar nova senha'}
              disabled={submitting}
              onPress={handleSave}
            />

            <Pressable
              onPress={() => {
                setActiveMainTab('profile');
                router.replace('/(tabs)/profile');
              }}
              style={styles.cancelLink}
            >
              <Text
                style={[
                  styles.cancelText,
                  { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                ]}
              >
                Voltar para o Perfil
              </Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 22,
    gap: 14,
  },
  title: { fontSize: 23, fontWeight: '800' },
  body: { fontSize: 14, lineHeight: 20 },
  field: { gap: 5 },
  label: { fontSize: 13 },
  input: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  errorText: { fontSize: 13, lineHeight: 19 },
  cancelLink: { alignItems: 'center', paddingVertical: 6 },
  cancelText: { fontSize: 13.5 },
});
