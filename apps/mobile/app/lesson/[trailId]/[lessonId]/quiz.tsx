import React, { useEffect, useMemo, useState } from 'react';
import {
  BackHandler,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { AppIcon } from '@/src/components/AppIcon';
import { TactileButton } from '@/src/components/TactileButton';
import { VerseList } from '@/src/components/VerseList';
import {
  advanceQuizSession,
  createQuizSession,
  getCurrentQuestionId,
  getFirstTryCorrectCount,
  submitQuizAnswer,
  type QuizSessionState,
} from '@/src/domain/quizEngine';
import type { Question } from '@/src/domain/types';
import { getLessonByIds } from '@/src/services/contentService';
import { triggerCorrectHaptic, triggerWrongHaptic } from '@/src/services/haptics';
import {
  playCorrectSound,
  playDialogExitSound,
  playDialogStaySound,
  playWooshDownSound,
  playWrongSound,
} from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export default function QuizLessonScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();
  const { trailId, lessonId } = useLocalSearchParams<{
    trailId: string;
    lessonId: string;
  }>();

  const fontScale = useAppStore((s) => s.settings.font_scale);
  const trails = useAppStore((s) => s.trails);
  const completeLesson = useAppStore((s) => s.completeLesson);

  const data = useMemo(
    () => (trailId && lessonId ? getLessonByIds(trailId, lessonId, trails) : undefined),
    [trailId, lessonId, trails]
  );

  const questionsById = useMemo(() => {
    const map: Record<string, Question> = {};
    if (data) {
      for (const q of data.lesson.questions) {
        map[q.id] = q;
      }
    }
    return map;
  }, [data]);

  const [session, setSession] = useState<QuizSessionState>(() =>
    createQuizSession(data?.lesson.questions ?? [])
  );
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [checkedFeedback, setCheckedFeedback] = useState<{
    isCorrect: boolean;
    willRepeatLater: boolean;
  } | null>(null);
  const [showPassageModal, setShowPassageModal] = useState(false);
  const [showExitModal, setShowExitModal] = useState(false);
  const [submittingFinish, setSubmittingFinish] = useState(false);

  // Micro-interações: pulso sutil (1.02) no acerto e shake mínimo (±4px) no erro
  const cardScale = useSharedValue(1);
  const cardShakeX = useSharedValue(0);

  const animatedOptionsStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: cardShakeX.value }, { scale: cardScale.value }],
  }));

  const handleRequestExit = () => {
    playWooshDownSound();
    setShowExitModal(true);
  };

  const handleStayInQuiz = () => {
    playDialogStaySound();
    setShowExitModal(false);
  };

  const handleConfirmExit = () => {
    playDialogExitSound();
    setShowExitModal(false);
    router.back();
  };

  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (showPassageModal) {
        setShowPassageModal(false);
        return true;
      }
      if (showExitModal) {
        handleStayInQuiz();
        return true;
      }
      handleRequestExit();
      return true;
    });
    return () => sub.remove();
  }, [showPassageModal, showExitModal]);

  if (!data) {
    return (
      <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
        <View style={styles.missingWrap}>
          <Text style={[styles.missingText, { color: palette.text }]}>
            Quiz não encontrado.
          </Text>
          <TactileButton label="Voltar" onPress={() => router.back()} />
        </View>
      </SafeAreaView>
    );
  }

  const { trail, lesson } = data;
  const currentQuestionId = getCurrentQuestionId(session);
  const currentQuestion = currentQuestionId ? questionsById[currentQuestionId] : null;
  const progressRatio =
    session.totalQuestions > 0
      ? session.resolvedIds.length / session.totalQuestions
      : 0;

  const handleConfirmAnswer = () => {
    if (selectedIndex === null || checkedFeedback) return;
    const result = submitQuizAnswer(session, selectedIndex, questionsById);
    if (result.isCorrect) {
      triggerCorrectHaptic();
      playCorrectSound();
      cardScale.value = withSequence(
        withTiming(1.02, { duration: 110 }),
        withTiming(1, { duration: 130 })
      );
    } else {
      triggerWrongHaptic();
      playWrongSound();
      cardShakeX.value = withSequence(
        withTiming(-4, { duration: 55 }),
        withTiming(4, { duration: 55 }),
        withTiming(-4, { duration: 55 }),
        withTiming(4, { duration: 55 }),
        withTiming(0, { duration: 50 })
      );
    }
    setSession(result.nextState);
    setCheckedFeedback({
      isCorrect: result.isCorrect,
      willRepeatLater: result.willRepeatLater,
    });
  };

  const handleNext = async () => {
    const nextSession = advanceQuizSession(session);
    setSelectedIndex(null);
    setCheckedFeedback(null);

    if (nextSession.isFinished) {
      setSubmittingFinish(true);
      try {
        await completeLesson({
          trailId: trail.id,
          trailCategory: trail.category,
          lessonId: lesson.id,
          firstTryCorrectCount: getFirstTryCorrectCount(nextSession),
          totalQuestions: nextSession.totalQuestions,
        });
        router.replace({
          pathname: '/lesson/[trailId]/[lessonId]/complete',
          params: { trailId: trail.id, lessonId: lesson.id },
        });
      } finally {
        setSubmittingFinish(false);
      }
      return;
    }

    setSession(nextSession);
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]} edges={['top', 'bottom']}>
      {/* Barra Superior do Quiz */}
      <View
        style={[
          styles.topBar,
          { backgroundColor: palette.surface, borderBottomColor: palette.border },
        ]}
      >
        <Pressable onPress={handleRequestExit} style={styles.closeBtn}>
          <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
        </Pressable>

        <View style={{ flex: 1, gap: 4 }}>
          <View style={styles.progressHeaderRow}>
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.counterText,
                { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              {session.roundNumber > 1
                ? `Revisão dos erros (${session.activeQueue.length} restante${
                    session.activeQueue.length > 1 ? 's' : ''
                  })`
                : `${session.resolvedIds.length} / ${session.totalQuestions} dominadas`}
            </Text>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: palette.success,
                  width: `${Math.round(progressRatio * 100)}%`,
                },
              ]}
            />
          </View>
        </View>

        <Pressable
          onPress={() => setShowPassageModal(true)}
          style={[
            styles.reviewTextBtn,
            {
              borderRadius: 8,
              backgroundColor: palette.primarySoft,
              borderColor: palette.primary,
            },
          ]}
        >
          <AppIcon name="book" size={19} />
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.reviewTextLabel,
              { color: palette.primary, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Rever texto
          </Text>
        </Pressable>
      </View>

      {/* Corpo da Pergunta */}
      {currentQuestion && (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.typeRow}>
            <View
              style={[
                styles.typeBadge,
                {
                  borderRadius: 8,
                  backgroundColor:
                    session.roundNumber > 1 ? palette.warningSoft : palette.primarySoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.typeBadgeText,
                  {
                    color: session.roundNumber > 1 ? palette.warning : palette.primary,
                    fontFamily: theme.fonts.uiBold,
                  },
                ]}
              >
                {session.roundNumber > 1
                  ? 'REVISÃO DOS ERROS'
                  : currentQuestion.type === 'true_false'
                  ? 'VERDADEIRO OU FALSO'
                  : 'MÚLTIPLA ESCOLHA'}
              </Text>
            </View>
          </View>

          <Text
            style={[
              styles.prompt,
              { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
            ]}
          >
            {currentQuestion.prompt}
          </Text>

          <Animated.View style={[styles.optionsList, animatedOptionsStyle]}>
            {currentQuestion.options.map((opt, idx) => {
              const isSelected = selectedIndex === idx;
              const isCorrectOption = idx === currentQuestion.correct_index;

              let bg = palette.surface;
              let border = palette.border;
              let lip = palette.border;
              let textColor = palette.text;

              if (checkedFeedback) {
                if (isCorrectOption) {
                  bg = palette.successSoft;
                  border = palette.success;
                  lip = palette.successShadow;
                } else if (isSelected && !checkedFeedback.isCorrect) {
                  bg = palette.errorSoft;
                  border = palette.error;
                  lip = palette.errorShadow;
                }
              } else if (isSelected) {
                bg = palette.primarySoft;
                border = palette.primary;
                lip = palette.primaryShadow;
                textColor = palette.primary;
              }

              return (
                <Pressable
                  key={idx}
                  disabled={Boolean(checkedFeedback)}
                  onPress={() => setSelectedIndex(idx)}
                  style={[
                    styles.optionOuterBase,
                    { backgroundColor: lip },
                  ]}
                >
                  {({ pressed }) => (
                    <View
                      style={[
                        styles.optionCard,
                        {
                          borderRadius: 14,
                          backgroundColor: bg,
                          borderColor: border,
                          transform: [
                            { translateY: pressed && !checkedFeedback ? 2.5 : 0 },
                          ],
                        },
                      ]}
                    >
                      <View
                        style={[
                          styles.optionLetter,
                          {
                            borderRadius: 8,
                            borderColor: border,
                            backgroundColor: isSelected ? border : 'transparent',
                          },
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionLetterText,
                            {
                              color: isSelected
                                ? theme.isDark
                                  ? '#1A1512'
                                  : '#FBF8F2'
                                : palette.textMuted,
                              fontFamily: theme.fonts.uiBold,
                            },
                          ]}
                        >
                          {currentQuestion.type === 'true_false'
                            ? idx === 0
                              ? 'V'
                              : 'F'
                            : String.fromCharCode(65 + idx)}
                        </Text>
                      </View>
                      <Text
                        style={[
                          styles.optionText,
                          { color: textColor, fontFamily: theme.fonts.uiMedium },
                        ]}
                      >
                        {opt}
                      </Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </Animated.View>
        </ScrollView>
      )}

      {/* Rodapé de Verificação / Feedback */}
      <View
        style={[
          styles.footer,
          {
            backgroundColor: checkedFeedback
              ? checkedFeedback.isCorrect
                ? palette.successSoft
                : palette.errorSoft
              : palette.surface,
            borderTopColor: checkedFeedback
              ? checkedFeedback.isCorrect
                ? palette.success
                : palette.error
              : palette.border,
          },
        ]}
      >
        {checkedFeedback && currentQuestion ? (
          <View style={styles.feedbackBox}>
            <View style={styles.feedbackHeader}>
              <Text
                style={[
                  styles.feedbackTitle,
                  {
                    color: checkedFeedback.isCorrect ? palette.success : palette.error,
                    fontFamily: theme.fonts.headingBold,
                  },
                ]}
              >
                {checkedFeedback.isCorrect ? '✓ Resposta certa!' : 'Vamos revisar juntos'}
              </Text>
              <View
                style={[
                  styles.verseChip,
                  {
                    backgroundColor: palette.surface,
                    borderColor: palette.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.verseTag,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiSemiBold },
                  ]}
                >
                  {currentQuestion.verse_reference}
                </Text>
              </View>
            </View>

            <Text
              style={[
                styles.feedbackBody,
                { color: palette.text, fontFamily: theme.fonts.ui },
              ]}
            >
              {currentQuestion.explanation}
            </Text>

            {checkedFeedback.willRepeatLater && (
              <Text
                style={[
                  styles.repeatNote,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                Esta pergunta voltará no final da rodada para fixação.
              </Text>
            )}

            <TactileButton
              label={submittingFinish ? 'Salvando progresso...' : 'Continuar'}
              variant={checkedFeedback.isCorrect ? 'success' : 'primary'}
              disabled={submittingFinish}
              onPress={handleNext}
            />
          </View>
        ) : (
          <TactileButton
            label="Verificar resposta"
            disabled={selectedIndex === null}
            onPress={handleConfirmAnswer}
          />
        )}
      </View>

      {/* Modal "Rever texto" */}
      <Modal
        visible={showPassageModal}
        animationType="slide"
        presentationStyle="pageSheet"
        onRequestClose={() => setShowPassageModal(false)}
      >
        <SafeAreaView style={[styles.safe, { backgroundColor: palette.bg }]}>
          <View style={styles.sheetHandleWrap}>
            <View style={[styles.sheetHandle, { backgroundColor: palette.border }]} />
          </View>
          <View
            style={[
              styles.modalHeader,
              { backgroundColor: palette.surface, borderBottomColor: palette.border },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text
                style={[
                  styles.modalTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                {lesson.passage.reference_label}
              </Text>
              <Text
                style={[
                  styles.modalSub,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {lesson.title}
              </Text>
            </View>
            <Pressable
              onPress={() => setShowPassageModal(false)}
              style={[
                styles.modalCloseBtn,
                {
                  backgroundColor: palette.surfaceMuted,
                  borderRadius: 8,
                },
              ]}
            >
              <Text
                style={[
                  styles.modalCloseText,
                  { color: palette.text, fontFamily: theme.fonts.uiBold },
                ]}
              >
                Fechar
              </Text>
            </Pressable>
          </View>

          <ScrollView contentContainerStyle={styles.modalContent}>
            <VerseList
              verses={lesson.passage.verses}
              fontScale={fontScale}
              baseFontSize={17}
            />
          </ScrollView>
        </SafeAreaView>
      </Modal>

      {/* Diálogo de confirmação ao tentar sair do quiz */}
      <Modal
        visible={showExitModal}
        transparent
        animationType="fade"
        onRequestClose={handleStayInQuiz}
      >
        <View style={styles.exitBackdrop}>
          <View
            style={[
              styles.exitDialog,
              {
                backgroundColor: palette.surface,
                borderColor: palette.border,
                shadowColor: palette.shadowColor,
              },
            ]}
          >
            <AppIcon name="book" size={54} style={styles.exitIcon} />
            <Text
              style={[
                styles.exitTitle,
                { color: palette.text, fontFamily: theme.fonts.headingBold },
              ]}
            >
              Sair das perguntas?
            </Text>
            <Text
              style={[
                styles.exitBody,
                { color: palette.textMuted, fontFamily: theme.fonts.ui },
              ]}
            >
              Se você sair agora, o progresso desta rodada será perdido e você precisará
              responder as perguntas novamente depois.
            </Text>

            <View style={styles.exitActions}>
              <TactileButton
                label="Continuar respondendo"
                variant="primary"
                onPress={handleStayInQuiz}
              />
              <Pressable
                onPress={handleConfirmExit}
                style={({ pressed }) => [
                  styles.exitLeaveBtn,
                  {
                    borderRadius: 14,
                    borderColor: palette.error,
                    backgroundColor: pressed ? palette.errorSoft : 'transparent',
                  },
                ]}
              >
                <Text
                  style={[
                    styles.exitLeaveText,
                    { color: palette.error, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Sair mesmo assim
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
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
    gap: 10,
  },
  closeBtn: { padding: 6 },
  closeText: { fontSize: 20, fontWeight: '700' },
  progressHeaderRow: { flexDirection: 'row', justifyContent: 'space-between' },
  counterText: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  progressTrack: { height: 8, borderRadius: 999, overflow: 'hidden' },
  progressFill: { height: '100%', borderRadius: 999 },
  reviewTextBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderWidth: 1,
  },
  reviewTextLabel: { fontSize: 12, fontWeight: '800' },
  content: {
    padding: 20,
    paddingBottom: 32,
    gap: 18,
  },
  typeRow: { flexDirection: 'row' },
  typeBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  typeBadgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },
  prompt: {
    fontSize: 21,
    fontWeight: '800',
    lineHeight: 30,
  },
  optionsList: { gap: 12 },
  optionOuterBase: {
    borderRadius: 14,
    paddingBottom: 3,
  },
  optionCard: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 15,
    borderWidth: 1.5,
    gap: 12,
  },
  optionLetter: {
    width: 30,
    height: 30,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionLetterText: { fontSize: 13, fontWeight: '800' },
  optionText: { flex: 1, fontSize: 15, fontWeight: '600', lineHeight: 22 },
  footer: {
    padding: 16,
    borderTopWidth: 1.5,
  },
  feedbackBox: { gap: 10 },
  feedbackHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  feedbackTitle: { fontSize: 17, fontWeight: '800' },
  verseChip: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
    borderWidth: 1,
  },
  verseTag: { fontSize: 11.5, fontWeight: '700' },
  feedbackBody: { fontSize: 14, lineHeight: 20 },
  repeatNote: { fontSize: 12, fontStyle: 'italic' },
  sheetHandleWrap: {
    alignItems: 'center',
    paddingTop: 10,
    paddingBottom: 4,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 999,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    gap: 12,
  },
  modalTitle: { fontSize: 19, fontWeight: '800' },
  modalSub: { fontSize: 13 },
  modalCloseBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  modalCloseText: { fontSize: 14, fontWeight: '700' },
  modalContent: { padding: 20, gap: 12, paddingBottom: 40 },
  exitBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  exitDialog: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    borderWidth: 1.5,
    padding: 22,
    alignItems: 'center',
    gap: 10,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 8,
  },
  exitIcon: { marginBottom: 4 },
  exitTitle: { fontSize: 21, fontWeight: '800', textAlign: 'center' },
  exitBody: { fontSize: 14, lineHeight: 21, textAlign: 'center', marginBottom: 6 },
  exitActions: { width: '100%', gap: 10, marginTop: 4 },
  exitLeaveBtn: {
    paddingVertical: 13,
    paddingHorizontal: 18,
    borderWidth: 1.5,
    alignItems: 'center',
  },
  exitLeaveText: { fontSize: 15, fontWeight: '700' },
});
