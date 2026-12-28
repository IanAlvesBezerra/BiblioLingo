import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { AppIcon, type AppIconName } from '@/src/components/AppIcon';
import { AuthModal } from '@/src/components/AuthModal';
import { TactileButton } from '@/src/components/TactileButton';
import { ThemeToggleButton } from '@/src/components/ThemeToggleButton';
import { filterMainPathTrails } from '@/src/services/contentService';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export default function OnboardingScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const trails = useAppStore((s) => s.trails);
  const updateSetting = useAppStore((s) => s.updateSetting);
  const updateDisplayName = useAppStore((s) => s.updateDisplayName);
  const firstMainTrailTitle = filterMainPathTrails(trails)[0]?.title ?? 'Quem é Jesus?';
  const [nameInput, setNameInput] = useState('');
  const [authModalVisible, setAuthModalVisible] = useState(false);

  const handleStart = async () => {
    if (nameInput.trim()) {
      await updateDisplayName(nameInput.trim());
    }
    await updateSetting('onboarding_completed', true);
    router.replace('/(tabs)');
  };

  const handleAuthenticatedFromOnboarding = async () => {
    await updateSetting('onboarding_completed', true);
    router.replace('/(tabs)');
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView behavior="padding" style={styles.safe}>
        <View style={styles.topActionRow}>
          <ThemeToggleButton showLabel />
        </View>

        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
        <View
          style={[
            styles.badge,
            {
              backgroundColor: palette.primarySoft,
              borderColor: palette.gold,
              borderWidth: 1,
            },
          ]}
        >
          <Text
            style={[
              styles.badgeText,
              { color: palette.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            BIBLIOLINGO · HÁBITO BÍBLICO DIÁRIO
          </Text>
        </View>

        <Text
          style={[
            styles.title,
            { color: palette.text, fontFamily: theme.fonts.headingBold },
          ]}
        >
          Descubra como toda a Bíblia aponta para Cristo
        </Text>
        <Text
          style={[
            styles.subtitle,
            { color: palette.textMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          Leia um capítulo por dia com calma, fixe o que leu com 10 perguntas rápidas e
          construa sua sequência diária.
        </Text>

        <View
          style={[
            styles.featureCard,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
              borderRadius: 16,
              borderWidth: 1,
            },
          ]}
        >
          <FeatureRow
            icon="book"
            title={`Começando em '${firstMainTrailTitle}'`}
            description="Sua jornada principal percorre as Escrituras acompanhando uma linha clara de raciocínio centrada em Cristo."
          />
          <FeatureRow
            icon="check_badge"
            title="10 perguntas de compreensão"
            description="Fixe o que leu com explicação imediata, consulta ao texto e revisão dos erros no final."
          />
          <FeatureRow
            icon="flame"
            title="Ofensiva diária com proteção"
            description="Cada leitura diária soma +1 dia (inclusive nas trilhas sazonais opcionais). Você já começa com 1 congelamento."
          />
        </View>

        <View
          style={[
            styles.nameCard,
            {
              backgroundColor: palette.surface,
              borderColor: palette.border,
            },
          ]}
        >
          <Text
            style={[
              styles.nameLabel,
              { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
            ]}
          >
            Como podemos te chamar?{' '}
            <Text style={{ color: palette.textMuted, fontWeight: '500' }}>(opcional)</Text>
          </Text>
          <TextInput
            value={nameInput}
            onChangeText={setNameInput}
            placeholder="Seu nome ou apelido"
            placeholderTextColor={palette.textMuted}
            maxLength={60}
            returnKeyType="done"
            onSubmitEditing={handleStart}
            style={[
              styles.nameInput,
              {
                backgroundColor: palette.bg,
                borderColor: palette.border,
                color: palette.text,
                fontFamily: theme.fonts.ui,
              },
            ]}
          />
        </View>

        <View style={styles.footer}>
          <TactileButton label="Começar minha jornada" onPress={handleStart} />
          <Pressable
            onPress={() => {
              playBubbleSound();
              setAuthModalVisible(true);
            }}
            style={({ pressed }) => [
              styles.loginBtn,
              {
                borderColor: palette.primary,
                backgroundColor: pressed ? palette.primarySoft : palette.surface,
              },
            ]}
          >
            <Text
              style={[
                styles.loginBtnText,
                { color: palette.primary, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Já tenho conta · Entrar
            </Text>
          </Pressable>
          <Text
            style={[
              styles.note,
              { color: palette.textMuted, fontFamily: theme.fonts.ui },
            ]}
          >
            Sem cadastro obrigatório · Seu progresso fica salvo no aparelho
          </Text>
        </View>
      </ScrollView>
      </KeyboardAvoidingView>

      <AuthModal
        visible={authModalVisible}
        onClose={() => setAuthModalVisible(false)}
        initialDisplayName={nameInput.trim() || null}
        onAuthenticated={handleAuthenticatedFromOnboarding}
        suppressSuccessAlert
      />
    </SafeAreaView>
  );
}

function FeatureRow({
  icon,
  title,
  description,
}: {
  icon: AppIconName;
  title: string;
  description: string;
}) {
  const theme = useAppTheme();
  const palette = theme.colors;
  return (
    <View style={styles.featureRow}>
      <View style={styles.featureIconWrap}>
        <AppIcon name={icon} size={32} />
      </View>
      <View style={styles.featureText}>
        <Text
          style={[
            styles.featureTitle,
            { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
          ]}
        >
          {title}
        </Text>
        <Text
          style={[
            styles.featureDesc,
            { color: palette.textMuted, fontFamily: theme.fonts.ui },
          ]}
        >
          {description}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topActionRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 20,
    paddingTop: 8,
  },
  content: {
    flexGrow: 1,
    padding: 24,
    paddingTop: 12,
    justifyContent: 'center',
    gap: 20,
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  title: {
    fontSize: 30,
    fontWeight: '800',
    lineHeight: 38,
  },
  subtitle: {
    fontSize: 16,
    lineHeight: 24,
  },
  featureCard: {
    padding: 18,
    gap: 18,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 14,
  },
  featureIconWrap: {
    marginTop: 2,
  },
  featureText: {
    flex: 1,
    gap: 4,
  },
  featureTitle: {
    fontSize: 16,
    fontWeight: '700',
  },
  featureDesc: {
    fontSize: 14,
    lineHeight: 20,
  },
  nameCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 8,
  },
  nameLabel: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  nameInput: {
    minHeight: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 15,
  },
  footer: {
    gap: 10,
    marginTop: 8,
  },
  loginBtn: {
    minHeight: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
  },
  loginBtnText: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  note: {
    fontSize: 13,
    textAlign: 'center',
  },
});
