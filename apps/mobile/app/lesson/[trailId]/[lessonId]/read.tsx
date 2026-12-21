import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { TactileButton } from '@/src/components/TactileButton';
import { VerseList } from '@/src/components/VerseList';
import { getReadingBookmark, saveReadingBookmark } from '@/src/db/repository';
import { getLessonByIds } from '@/src/services/contentService';
import { playWooshDownSound, playWooshUpSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

const MIN_FONT_SCALE = 0.85;
const MAX_FONT_SCALE = 1.45;

export default function ReadLessonScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const { trailId, lessonId } = useLocalSearchParams<{
    trailId: string;
    lessonId: string;
  }>();

  const fontScale = useAppStore((s) => s.settings.font_scale);
  const trails = useAppStore((s) => s.trails);
  const updateSetting = useAppStore((s) => s.updateSetting);

  const data = useMemo(
    () => (trailId && lessonId ? getLessonByIds(trailId, lessonId, trails) : undefined),
    [trailId, lessonId, trails]
  );

  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const lastSavedY = useRef(0);
  const [readProgress, setReadProgress] = useState(0);

  useEffect(() => {
    if (!lessonId) return;
    let active = true;
    getReadingBookmark(lessonId).then((savedY) => {
      if (active && savedY > 60) {
        setTimeout(() => {
          scrollRef.current?.scrollTo({ y: savedY, animated: false });
        }, 120);
      }
    });
    return () => {
      active = false;
    };
  }, [lessonId]);

  const handleScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
    const maxScroll = Math.max(1, contentSize.height - layoutMeasurement.height);
    const ratio = Math.min(1, Math.max(0, contentOffset.y / maxScroll));
    setReadProgress(ratio);

    if (lessonId && Math.abs(contentOffset.y - lastSavedY.current) > 120) {
      lastSavedY.current = contentOffset.y;
      saveReadingBookmark(lessonId, contentOffset.y).catch(() => {});
    }
  };

  const adjustFont = (delta: number) => {
    const next = Math.min(
      MAX_FONT_SCALE,
      Math.max(MIN_FONT_SCALE, Number((fontScale + delta).toFixed(2)))
    );
    updateSetting('font_scale', next);
  };

  if (!data) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
        <View style={styles.missingWrap}>
          <Text style={[styles.missingText, { color: palette.text }]}>
            Lição não encontrada.
          </Text>
          <TactileButton label="Voltar" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const { trail, lesson } = data;
  const trailAccent = theme.getTrailAccent(trail.id, trail.theme_color || palette.primary);

  const handleClose = () => {
    playWooshDownSound();
    router.back();
  };

  const goToQuiz = () => {
    playWooshUpSound();
    saveReadingBookmark(lesson.id, 0).catch(() => {});
    router.push({
      pathname: '/lesson/[trailId]/[lessonId]/quiz',
      params: { trailId: trail.id, lessonId: lesson.id },
    });
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top', 'bottom']}>
      {/* Barra Superior + Progresso de Leitura */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Pressable onPress={handleClose} style={styles.closeBtn}>
          <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
        </Pressable>

        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.topRef,
              { color: palette.text, fontFamily: theme.fonts.uiSemiBold },
            ]}
            numberOfLines={1}
          >
            {lesson.passage.reference_label}
          </Text>
          <View
            style={[
              styles.progressTrack,
              {
                height: 4,
                backgroundColor: palette.surfaceMuted,
              },
            ]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: trailAccent,
                  width: `${Math.round(readProgress * 100)}%`,
                },
              ]}
            />
          </View>
        </View>

        <View style={styles.fontControls}>
          <Pressable
            onPress={() => adjustFont(-0.15)}
            style={[
              styles.fontBtn,
              {
                backgroundColor: palette.surfaceMuted,
                borderRadius: 8,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.fontBtnText,
                { color: palette.text, fontFamily: theme.fonts.uiBold },
              ]}
            >
              A-
            </Text>
          </Pressable>
          <Pressable
            onPress={() => adjustFont(0.15)}
            style={[
              styles.fontBtn,
              {
                backgroundColor: palette.surfaceMuted,
                borderRadius: 8,
              },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.fontBtnText,
                { color: palette.text, fontFamily: theme.fonts.uiBold },
              ]}
            >
              A+
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Área de Leitura Confortável */}
      <ScrollView
        ref={scrollRef}
        onScroll={handleScroll}
        scrollEventThrottle={120}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.headerBlock}>
          <Text
            style={[
              styles.dayBadge,
              { color: trailAccent, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {trail.title.toUpperCase()} · DIA {lesson.day_number} · ~{lesson.estimated_minutes} MIN
          </Text>
          <Text
            style={[
              styles.title,
              { color: palette.text, fontFamily: theme.fonts.headingBold },
            ]}
          >
            {lesson.title}
          </Text>
        </View>

        {/* Card de Contexto (barra vertical ouro velho) */}
        <View
          style={[
            styles.contextCardEditorial,
            {
              backgroundColor: palette.surfaceMuted,
              borderLeftColor: palette.gold,
            },
          ]}
        >
          <Text
            style={[
              styles.contextKicker,
              {
                color: palette.primary,
                fontFamily: theme.fonts.uiBold,
              },
            ]}
          >
            NA LEITURA DE HOJE
          </Text>
          <Text
            style={[
              styles.contextBody,
              {
                color: palette.text,
                fontFamily: theme.fonts.ui,
                fontSize: 14,
              },
            ]}
          >
            {lesson.context_intro}
          </Text>
        </View>

        {/* Texto Bíblico com numeração recuada à esquerda */}
        <VerseList verses={lesson.passage.verses} fontScale={fontScale} />

        {/* Selo BLIVRE com filete 48px */}
        <View style={styles.creditWrap}>
          <View style={[styles.creditRule, { backgroundColor: palette.border }]} />
          <Text
            style={[
              styles.translationCredit,
              {
                color: palette.textMuted,
                fontFamily: theme.fonts.ui,
                fontSize: 11.5,
              },
            ]}
          >
            Tradução: Bíblia Livre (BLIVRE) · Licença CC BY
          </Text>
        </View>

        <View style={styles.ctaWrap}>
          <TactileButton
            label={`Responder ${lesson.questions.length} perguntas`}
            variant={trail.category === 'seasonal' ? 'seasonal' : 'primary'}
            onPress={goToQuiz}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  missingWrap: { flex: 1, padding: 24, justifyContent: 'center', gap: 16 },
  missingText: { fontSize: 18, fontWeight: '700', textAlign: 'center' },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 12,
  },
  closeBtn: { padding: 6 },
  closeText: { fontSize: 20, fontWeight: '700' },
  topRef: { fontSize: 15, fontWeight: '800', marginBottom: 5 },
  progressTrack: { borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  fontControls: { flexDirection: 'row', gap: 6 },
  fontBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  fontBtnText: { fontSize: 13, fontWeight: '800' },
  scrollContent: {
    padding: 20,
    paddingBottom: 44,
    gap: 18,
  },
  headerBlock: { gap: 6 },
  dayBadge: { fontSize: 11.5, fontWeight: '800', letterSpacing: 0.8 },
  title: { fontSize: 25, fontWeight: '800', lineHeight: 32 },
  contextCardClassic: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    gap: 6,
  },
  contextCardEditorial: {
    borderRadius: 12,
    borderLeftWidth: 3,
    paddingVertical: 14,
    paddingHorizontal: 16,
    gap: 6,
  },
  contextKicker: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8 },
  contextBody: { lineHeight: 22 },
  creditWrap: {
    alignItems: 'center',
    gap: 10,
    marginTop: 10,
  },
  creditRule: {
    width: 48,
    height: 1.5,
    borderRadius: 999,
  },
  translationCredit: {
    textAlign: 'center',
  },
  ctaWrap: { marginTop: 8 },
});
