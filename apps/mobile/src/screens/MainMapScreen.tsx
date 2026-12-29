import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  FadeInDown,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useRouter } from 'expo-router';
import { AppIcon } from '@/src/components/AppIcon';
import { FootprintPathConnector } from '@/src/components/FootprintPathConnector';
import { TactileButton } from '@/src/components/TactileButton';
import type { Lesson, TrailBundle } from '@/src/domain/types';
import { filterMainPathTrails } from '@/src/services/contentService';
import {
  playBubbleSound,
  playStartReadingSound,
} from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

// Deslocamento horizontal formando um caminho fluido em S
const NODE_OFFSETS = [0, -60, -16, 56, 20, -54, 0];

// Distância do topo da área do mapa onde o banner fica flutuando
const STICKY_TOP_OFFSET = 12;
// Margem entre seções (garante que o banner flutuante colida com folga sem encostar no próximo banner)
const SECTION_COLLISION_GAP = 22;

const EXPANDED_PAD_V = 20;
const COLLAPSED_PAD_V = 11;
const FOOTER_LABEL_HEIGHT = 18;
const FOOTER_LABEL_MARGIN_TOP = 5;
const SUBTITLE_MARGIN_TOP = 6;
const TITLE_COLLAPSE_SCALE = 0.84;
const TITLE_VERTICAL_BUFFER = 2;

interface TrailLayoutSnapshot {
  sectionY: number;
  mapY: number;
}

interface TrailSectionProps {
  trail: TrailBundle;
  trailNumber: number;
  scrollY: SharedValue<number>;
  completedLessonKeys: Set<string>;
  globalLessonIndexByKey: Map<string, number>;
  activeGlobalIndex: number;
  activeLessonKey: string | null;
  openLessonKey: string | null;
  onTogglePopover: (lessonKey: string) => void;
  onClosePopover: () => void;
  onOpenLesson: (trailId: string, lesson: Lesson) => void;
  onPressBanner: (trailId: string) => void;
  onSectionLayout: (trailId: string, y: number) => void;
  onMapLayout: (trailId: string, y: number) => void;
  onStepLayout: (lessonKey: string, y: number) => void;
}

function TrailSection({
  trail,
  trailNumber,
  scrollY,
  completedLessonKeys,
  globalLessonIndexByKey,
  activeGlobalIndex,
  activeLessonKey,
  openLessonKey,
  onTogglePopover,
  onClosePopover,
  onOpenLesson,
  onPressBanner,
  onSectionLayout,
  onMapLayout,
  onStepLayout,
}: TrailSectionProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const completedCount = useMemo(
    () => trail.lessons.filter((l) => completedLessonKeys.has(`${trail.id}:${l.id}`)).length,
    [completedLessonKeys, trail.id, trail.lessons]
  );
  const totalCount = trail.lessons.length;
  const progressPct = totalCount > 0 ? (completedCount / totalCount) * 100 : 0;

  const trailAccent = theme.getTrailAccent(trail.theme_color, trail.theme_color_dark);
  const trailHeaderText = theme.isDark ? '#1A1512' : '#FBF8F2';
  const trailHeaderSub = theme.isDark
    ? 'rgba(26, 21, 18, 0.82)'
    : 'rgba(251, 248, 242, 0.88)';
  const progressTrackBg = theme.isDark
    ? 'rgba(26, 21, 18, 0.22)'
    : 'rgba(255, 255, 255, 0.25)';

  // Alturas medidas dinamicamente para funcionar com títulos/descrições de qualquer número de linhas
  const [measuredTitleH, setMeasuredTitleH] = useState(28);
  const [measuredSubH, setMeasuredSubH] = useState(40);

  const sectionYSV = useSharedValue(0);
  const sectionHSV = useSharedValue(2000);
  const titleWSV = useSharedValue(300);
  const titleHSV = useSharedValue(28);
  const subHSV = useSharedValue(40);

  // Calcula a altura total expandida do slot reservado no topo da seção
  const expandedSlotHeight =
    EXPANDED_PAD_V * 2 +
    15 +
    5 +
    measuredTitleH +
    TITLE_VERTICAL_BUFFER +
    SUBTITLE_MARGIN_TOP +
    measuredSubH +
    10 +
    7 +
    FOOTER_LABEL_MARGIN_TOP +
    FOOTER_LABEL_HEIGHT;

  // Posição e sombra do próprio banner:
  // - Antes de alcançar o topo: translateY = 0 (desce/sobe normalmente com a seção, 100% completo)
  // - Ao alcançar o topo: trava flutuando em STICKY_TOP_OFFSET enquanto encolhe suavemente
  // - Ao chegar no fim da seção: colide mantendo SECTION_COLLISION_GAP de margem para o próximo banner
  const bannerContainerAnimStyle = useAnimatedStyle(() => {
    const titleExpandedH = titleHSV.value + TITLE_VERTICAL_BUFFER;
    const titleCollapsedH = Math.ceil(titleHSV.value * TITLE_COLLAPSE_SCALE) + TITLE_VERTICAL_BUFFER;
    const expH =
      EXPANDED_PAD_V * 2 +
      15 +
      5 +
      titleExpandedH +
      SUBTITLE_MARGIN_TOP +
      subHSV.value +
      10 +
      7 +
      FOOTER_LABEL_MARGIN_TOP +
      FOOTER_LABEL_HEIGHT;
    const colH = COLLAPSED_PAD_V * 2 + 15 + 4 + titleCollapsedH + 7 + 5;
    const collapseRange = Math.max(1, expH - colH);

    const stickyOffset = scrollY.value + STICKY_TOP_OFFSET - sectionYSV.value;
    if (stickyOffset <= 0) {
      return {
        paddingVertical: EXPANDED_PAD_V,
        transform: [{ translateY: 0 }],
        shadowOpacity: 0,
        elevation: 0,
      };
    }

    const p = interpolate(stickyOffset, [0, collapseRange], [0, 1], Extrapolation.CLAMP);
    const currentH = expH - p * (expH - colH);
    const maxTranslateY = Math.max(0, sectionHSV.value - currentH);
    const clampedTranslateY = Math.min(stickyOffset, maxTranslateY);

    return {
      paddingVertical: interpolate(p, [0, 1], [EXPANDED_PAD_V, COLLAPSED_PAD_V]),
      transform: [{ translateY: clampedTranslateY }],
      shadowOpacity: interpolate(p, [0, 0.4, 1], [0, 0.14, 0.22], Extrapolation.CLAMP),
      elevation: p > 0.05 ? 9 : 0,
    };
  });

  const compactCountAnimStyle = useAnimatedStyle(() => {
    const titleExpandedH = titleHSV.value + TITLE_VERTICAL_BUFFER;
    const titleCollapsedH = Math.ceil(titleHSV.value * TITLE_COLLAPSE_SCALE) + TITLE_VERTICAL_BUFFER;
    const expH =
      EXPANDED_PAD_V * 2 +
      15 +
      5 +
      titleExpandedH +
      SUBTITLE_MARGIN_TOP +
      subHSV.value +
      10 +
      7 +
      FOOTER_LABEL_MARGIN_TOP +
      FOOTER_LABEL_HEIGHT;
    const colH = COLLAPSED_PAD_V * 2 + 15 + 4 + titleCollapsedH + 7 + 5;
    const collapseRange = Math.max(1, expH - colH);
    const stickyOffset = scrollY.value + STICKY_TOP_OFFSET - sectionYSV.value;
    const p = interpolate(stickyOffset, [0, collapseRange], [0, 1], Extrapolation.CLAMP);

    return {
      opacity: interpolate(p, [0.35, 1], [0, 1], Extrapolation.CLAMP),
    };
  });

  // Wrapper externo controla apenas a altura reservada (sem aplicar scale no wrapper)
  const titleOuterAnimStyle = useAnimatedStyle(() => {
    const titleExpandedH = titleHSV.value + TITLE_VERTICAL_BUFFER;
    const titleCollapsedH = Math.ceil(titleHSV.value * TITLE_COLLAPSE_SCALE) + TITLE_VERTICAL_BUFFER;
    const expH =
      EXPANDED_PAD_V * 2 +
      15 +
      5 +
      titleExpandedH +
      SUBTITLE_MARGIN_TOP +
      subHSV.value +
      10 +
      7 +
      FOOTER_LABEL_MARGIN_TOP +
      FOOTER_LABEL_HEIGHT;
    const colH = COLLAPSED_PAD_V * 2 + 15 + 4 + titleCollapsedH + 7 + 5;
    const collapseRange = Math.max(1, expH - colH);
    const stickyOffset = scrollY.value + STICKY_TOP_OFFSET - sectionYSV.value;
    const p = interpolate(stickyOffset, [0, collapseRange], [0, 1], Extrapolation.CLAMP);

    return {
      height: interpolate(p, [0, 1], [titleExpandedH, titleCollapsedH]),
      marginTop: interpolate(p, [0, 1], [5, 4]),
    };
  });

  // Filho interno mantém altura natural intacta e escala ancorado em (0, 0) via compensação geométrica
  const titleInnerAnimStyle = useAnimatedStyle(() => {
    const titleExpandedH = titleHSV.value + TITLE_VERTICAL_BUFFER;
    const titleCollapsedH = Math.ceil(titleHSV.value * TITLE_COLLAPSE_SCALE) + TITLE_VERTICAL_BUFFER;
    const expH =
      EXPANDED_PAD_V * 2 +
      15 +
      5 +
      titleExpandedH +
      SUBTITLE_MARGIN_TOP +
      subHSV.value +
      10 +
      7 +
      FOOTER_LABEL_MARGIN_TOP +
      FOOTER_LABEL_HEIGHT;
    const colH = COLLAPSED_PAD_V * 2 + 15 + 4 + titleCollapsedH + 7 + 5;
    const collapseRange = Math.max(1, expH - colH);
    const stickyOffset = scrollY.value + STICKY_TOP_OFFSET - sectionYSV.value;
    const p = interpolate(stickyOffset, [0, collapseRange], [0, 1], Extrapolation.CLAMP);
    const s = interpolate(p, [0, 1], [1, TITLE_COLLAPSE_SCALE]);

    return {
      transform: [
        { translateX: -((1 - s) * titleWSV.value) / 2 },
        { translateY: -((1 - s) * titleHSV.value) / 2 },
        { scale: s },
      ],
    };
  });

  const subtitleAnimStyle = useAnimatedStyle(() => {
    const titleExpandedH = titleHSV.value + TITLE_VERTICAL_BUFFER;
    const titleCollapsedH = Math.ceil(titleHSV.value * TITLE_COLLAPSE_SCALE) + TITLE_VERTICAL_BUFFER;
    const expH =
      EXPANDED_PAD_V * 2 +
      15 +
      5 +
      titleExpandedH +
      SUBTITLE_MARGIN_TOP +
      subHSV.value +
      10 +
      7 +
      FOOTER_LABEL_MARGIN_TOP +
      FOOTER_LABEL_HEIGHT;
    const colH = COLLAPSED_PAD_V * 2 + 15 + 4 + titleCollapsedH + 7 + 5;
    const collapseRange = Math.max(1, expH - colH);
    const stickyOffset = scrollY.value + STICKY_TOP_OFFSET - sectionYSV.value;
    const p = interpolate(stickyOffset, [0, collapseRange], [0, 1], Extrapolation.CLAMP);

    return {
      height: interpolate(p, [0, 1], [subHSV.value, 0]),
      marginTop: interpolate(p, [0, 1], [SUBTITLE_MARGIN_TOP, 0]),
      opacity: interpolate(p, [0, 0.65], [1, 0], Extrapolation.CLAMP),
    };
  });

  const progressTrackAnimStyle = useAnimatedStyle(() => {
    const titleExpandedH = titleHSV.value + TITLE_VERTICAL_BUFFER;
    const titleCollapsedH = Math.ceil(titleHSV.value * TITLE_COLLAPSE_SCALE) + TITLE_VERTICAL_BUFFER;
    const expH =
      EXPANDED_PAD_V * 2 +
      15 +
      5 +
      titleExpandedH +
      SUBTITLE_MARGIN_TOP +
      subHSV.value +
      10 +
      7 +
      FOOTER_LABEL_MARGIN_TOP +
      FOOTER_LABEL_HEIGHT;
    const colH = COLLAPSED_PAD_V * 2 + 15 + 4 + titleCollapsedH + 7 + 5;
    const collapseRange = Math.max(1, expH - colH);
    const stickyOffset = scrollY.value + STICKY_TOP_OFFSET - sectionYSV.value;
    const p = interpolate(stickyOffset, [0, collapseRange], [0, 1], Extrapolation.CLAMP);

    return {
      height: interpolate(p, [0, 1], [7, 5]),
      marginTop: interpolate(p, [0, 1], [10, 7]),
    };
  });

  const footerLabelAnimStyle = useAnimatedStyle(() => {
    const titleExpandedH = titleHSV.value + TITLE_VERTICAL_BUFFER;
    const titleCollapsedH = Math.ceil(titleHSV.value * TITLE_COLLAPSE_SCALE) + TITLE_VERTICAL_BUFFER;
    const expH =
      EXPANDED_PAD_V * 2 +
      15 +
      5 +
      titleExpandedH +
      SUBTITLE_MARGIN_TOP +
      subHSV.value +
      10 +
      7 +
      FOOTER_LABEL_MARGIN_TOP +
      FOOTER_LABEL_HEIGHT;
    const colH = COLLAPSED_PAD_V * 2 + 15 + 4 + titleCollapsedH + 7 + 5;
    const collapseRange = Math.max(1, expH - colH);
    const stickyOffset = scrollY.value + STICKY_TOP_OFFSET - sectionYSV.value;
    const p = interpolate(stickyOffset, [0, collapseRange], [0, 1], Extrapolation.CLAMP);

    return {
      height: interpolate(p, [0, 1], [FOOTER_LABEL_HEIGHT, 0]),
      marginTop: interpolate(p, [0, 1], [FOOTER_LABEL_MARGIN_TOP, 0]),
      opacity: interpolate(p, [0, 0.55], [1, 0], Extrapolation.CLAMP),
    };
  });

  return (
    <View
      style={styles.trailSection}
      onLayout={(e) => {
        const { y, height } = e.nativeEvent.layout;
        sectionYSV.value = y;
        sectionHSV.value = height;
        onSectionLayout(trail.id, y);
      }}
    >
      {/* Medidor invisível para capturar a altura exata do título e da descrição sem reflow */}
      <View pointerEvents="none" style={styles.hiddenMeasurer}>
        <Text
          onLayout={(e) => {
            const w = e.nativeEvent.layout.width;
            const h = Math.ceil(e.nativeEvent.layout.height);
            if (w > 0 && Math.abs(w - titleWSV.value) > 1) {
              titleWSV.value = w;
            }
            if (h > 0 && Math.abs(h - titleHSV.value) > 1) {
              titleHSV.value = h;
              setMeasuredTitleH(h);
            }
          }}
          style={[styles.trailTitle, { fontFamily: theme.fonts.headingBold }]}
        >
          {trail.title}
        </Text>
        <Text
          onLayout={(e) => {
            const h = Math.ceil(e.nativeEvent.layout.height);
            if (h > 0 && Math.abs(h - subHSV.value) > 1) {
              subHSV.value = h;
              setMeasuredSubH(h);
            }
          }}
          style={[styles.trailSub, { fontFamily: theme.fonts.ui }]}
        >
          {trail.subtitle}
        </Text>
      </View>

      {/* Espaço reservado do banner expandido no topo da trilha */}
      <View style={{ height: expandedSlotHeight }} />

      {/* Mapa Visual Sinuoso da Trilha */}
      <View
        style={styles.mapContainer}
        onLayout={(e) => {
          onMapLayout(trail.id, e.nativeEvent.layout.y);
        }}
      >
        {trail.lessons.map((lesson, idx) => {
          const lessonKey = `${trail.id}:${lesson.id}`;
          const globalIdx = globalLessonIndexByKey.get(lessonKey) ?? 0;
          const isCompleted = completedLessonKeys.has(lessonKey);
          const isUnlocked = globalIdx <= activeGlobalIndex || isCompleted;
          const isCurrent = globalIdx === activeGlobalIndex && !isCompleted;
          const isOpen = openLessonKey === lessonKey;
          const offset = NODE_OFFSETS[idx % NODE_OFFSETS.length];

          const nodeBg = isCompleted
            ? palette.nodeCompletedBg
            : isCurrent
            ? palette.primary
            : palette.locked;
          const nodeShadow = isCompleted
            ? palette.nodeCompletedShadow
            : isCurrent
            ? palette.primaryShadow
            : palette.lockedShadow;
          const nodeTextColor = isCompleted
            ? palette.nodeCompletedText
            : isCurrent
            ? palette.primaryOn
            : palette.lockedText;
          const popoverAccent = isCompleted
            ? palette.nodeCompletedBg
            : isUnlocked
            ? palette.primary
            : palette.border;

          return (
            <View
              key={lessonKey}
              style={styles.stepRow}
              onLayout={(e) => {
                onStepLayout(lessonKey, e.nativeEvent.layout.y);
              }}
            >
              <View style={[styles.nodeWrapper, { transform: [{ translateX: offset }] }]}>
                {isCurrent && !isOpen && (
                  <View
                    style={[
                      styles.floatingTag,
                      {
                        backgroundColor: palette.surface,
                        borderColor: palette.primary,
                      },
                    ]}
                  >
                    <Text
                      maxFontSizeMultiplier={1.2}
                      style={[
                        styles.floatingTagText,
                        { color: palette.primary, fontFamily: theme.fonts.uiBold },
                      ]}
                    >
                      COMEÇAR
                    </Text>
                  </View>
                )}

                <View
                  style={[
                    styles.nodeHalo,
                    isCurrent
                      ? {
                          backgroundColor: palette.nodeCurrentRing,
                          padding: 7,
                          borderRadius: 999,
                        }
                      : undefined,
                  ]}
                >
                  <Pressable
                    onPress={() => onTogglePopover(lessonKey)}
                    style={styles.nodePressable}
                  >
                    {({ pressed }) => (
                      <View style={styles.nodeStack}>
                        <View
                          style={[styles.nodeBase, { backgroundColor: nodeShadow }]}
                        />
                        <View
                          style={[
                            styles.nodeFace,
                            {
                              backgroundColor: nodeBg,
                              borderColor: isOpen ? palette.text : nodeShadow,
                              borderWidth: isOpen ? 2.5 : 1.5,
                              transform: [{ translateY: pressed ? 4 : 0 }],
                            },
                          ]}
                        >
                          {isCompleted ? (
                            <Text
                              style={[
                                styles.nodeIcon,
                                {
                                  color: nodeTextColor,
                                  fontFamily: theme.fonts.uiBold,
                                },
                              ]}
                            >
                              ✓
                            </Text>
                          ) : isUnlocked ? (
                            <Text
                              style={[
                                styles.nodeIcon,
                                {
                                  color: nodeTextColor,
                                  fontFamily: theme.fonts.uiBold,
                                },
                              ]}
                            >
                              {lesson.day_number}
                            </Text>
                          ) : (
                            <AppIcon name="lock" size={28} />
                          )}
                        </View>
                      </View>
                    )}
                  </Pressable>
                </View>

                <Text
                  style={[
                    styles.nodeLabel,
                    {
                      color: isUnlocked ? palette.text : palette.textMuted,
                      fontFamily: theme.fonts.uiSemiBold,
                    },
                  ]}
                  numberOfLines={2}
                >
                  Dia {lesson.day_number}: {lesson.passage.reference_label}
                </Text>
              </View>

              {isOpen && (
                <Animated.View
                  entering={FadeInDown.duration(180)}
                  style={styles.popoverContainer}
                >
                  <View
                    style={[
                      styles.popoverArrow,
                      {
                        backgroundColor: palette.surface,
                        borderTopColor: popoverAccent,
                        borderLeftColor: popoverAccent,
                        transform: [{ translateX: offset }, { rotate: '45deg' }],
                      },
                    ]}
                  />
                  <View
                    style={[
                      styles.popoverCard,
                      {
                        borderRadius: 16,
                        borderWidth: 1.5,
                        backgroundColor: palette.surface,
                        borderColor: popoverAccent,
                        shadowColor: palette.shadowColor,
                      },
                    ]}
                  >
                    <View style={styles.lessonMetaRow}>
                      <Text
                        style={[
                          styles.lessonRef,
                          {
                            color: isUnlocked ? popoverAccent : palette.textMuted,
                            fontFamily: theme.fonts.uiBold,
                          },
                        ]}
                      >
                        DIA {lesson.day_number} ·{' '}
                        {lesson.passage.reference_label.toUpperCase()}
                      </Text>
                      <Pressable
                        onPress={onClosePopover}
                        hitSlop={8}
                        style={styles.popoverCloseBtn}
                      >
                        <Text
                          style={[
                            styles.popoverCloseText,
                            { color: palette.textMuted },
                          ]}
                        >
                          ✕
                        </Text>
                      </Pressable>
                    </View>

                    <Text
                      style={[
                        styles.lessonTitle,
                        { color: palette.text, fontFamily: theme.fonts.headingBold },
                      ]}
                    >
                      {lesson.title}
                    </Text>
                    <Text
                      style={[
                        styles.lessonTime,
                        {
                          color: palette.textMuted,
                          fontFamily: theme.fonts.uiMedium,
                        },
                      ]}
                    >
                      ~{lesson.estimated_minutes} min · {lesson.questions.length} perguntas
                    </Text>
                    <Text
                      style={[
                        styles.lessonIntro,
                        { color: palette.textMuted, fontFamily: theme.fonts.ui },
                      ]}
                    >
                      {isUnlocked
                        ? lesson.context_intro
                        : 'Conclua a leitura anterior da trilha para desbloquear este dia.'}
                    </Text>

                    <TactileButton
                      label={
                        !isUnlocked
                          ? 'Bloqueada'
                          : isCompleted
                          ? 'Reler e praticar novamente'
                          : 'Iniciar leitura do dia'
                      }
                      variant={isCompleted ? 'success' : 'primary'}
                      disabled={!isUnlocked}
                      onPress={() => onOpenLesson(trail.id, lesson)}
                    />
                  </View>
                </Animated.View>
              )}

              {idx < trail.lessons.length - 1 && (
                <FootprintPathConnector
                  fromOffset={offset}
                  toOffset={NODE_OFFSETS[(idx + 1) % NODE_OFFSETS.length]}
                  isCompleted={isCompleted}
                  segmentIndex={globalIdx}
                />
              )}
            </View>
          );
        })}
      </View>

      {/* O PRÓPRIO banner da trilha (renderizado por último na seção para flutuar acima dos nós, comprimindo-se com o scroll) */}
      <Animated.View
        style={[
          styles.trailHeaderAnimated,
          {
            backgroundColor: trailAccent,
            shadowColor: palette.shadowColor,
          },
          bannerContainerAnimStyle,
        ]}
      >
        <Pressable onPress={() => onPressBanner(trail.id)}>
          <View style={styles.kickerRow}>
            <Text
              style={[
                styles.trailKicker,
                { color: trailHeaderSub, fontFamily: theme.fonts.uiBold },
              ]}
            >
              TRILHA {trailNumber}
            </Text>
            <Animated.Text
              style={[
                styles.compactCountText,
                { color: trailHeaderSub, fontFamily: theme.fonts.uiSemiBold },
                compactCountAnimStyle,
              ]}
            >
              {completedCount} / {totalCount}
            </Animated.Text>
          </View>

          <Animated.View style={[styles.titleOuterWrap, titleOuterAnimStyle]}>
            <Animated.View
              style={[
                styles.titleInnerWrap,
                { height: measuredTitleH },
                titleInnerAnimStyle,
              ]}
            >
              <Text
                style={[
                  styles.trailTitle,
                  { color: trailHeaderText, fontFamily: theme.fonts.headingBold },
                ]}
              >
                {trail.title}
              </Text>
            </Animated.View>
          </Animated.View>

          <Animated.View style={[styles.collapsibleBlock, subtitleAnimStyle]}>
            <Text
              style={[
                styles.trailSub,
                { color: trailHeaderSub, fontFamily: theme.fonts.ui },
              ]}
            >
              {trail.subtitle}
            </Text>
          </Animated.View>

          <Animated.View
            style={[
              styles.progressTrack,
              { backgroundColor: progressTrackBg },
              progressTrackAnimStyle,
            ]}
          >
            <View
              style={[
                styles.progressFill,
                {
                  backgroundColor: palette.gold,
                  width: `${progressPct}%`,
                },
              ]}
            />
          </Animated.View>

          <Animated.View style={[styles.collapsibleBlock, footerLabelAnimStyle]}>
            <Text
              style={[
                styles.progressLabel,
                { color: trailHeaderSub, fontFamily: theme.fonts.uiSemiBold },
              ]}
            >
              {completedCount} de {totalCount} lições concluídas
            </Text>
          </Animated.View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export default function MainMapScreen() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const router = useRouter();

  const initialized = useAppStore((s) => s.initialized);
  const completions = useAppStore((s) => s.completions);
  const trails = useAppStore((s) => s.trails);

  const mainTrails = useMemo(() => filterMainPathTrails(trails), [trails]);

  const completedLessonKeys = useMemo(() => {
    const set = new Set<string>();
    for (const c of completions) {
      set.add(`${c.trail_id}:${c.lesson_id}`);
    }
    return set;
  }, [completions]);

  // Sequência global do mapa principal para desbloqueio contínuo entre Trilha 1, Trilha 2, ...
  const {
    globalLessonIndexByKey,
    activeGlobalIndex,
    activeLessonKey,
    activeTrailId,
    activeLessonIndexInTrail,
  } = useMemo(() => {
    const indexByKey = new Map<string, number>();
    let cursor = 0;
    let firstIncomplete = -1;
    let firstIncompleteKey: string | null = null;
    let firstIncompleteTrailId: string | null = null;
    let firstIncompleteIdxInTrail = 0;
    let lastKey: string | null = null;
    let lastTrailId: string | null = null;
    let lastIdxInTrail = 0;

    for (const trail of mainTrails) {
      trail.lessons.forEach((lesson, lessonIdx) => {
        const key = `${trail.id}:${lesson.id}`;
        indexByKey.set(key, cursor);
        lastKey = key;
        lastTrailId = trail.id;
        lastIdxInTrail = lessonIdx;
        if (firstIncomplete === -1 && !completedLessonKeys.has(key)) {
          firstIncomplete = cursor;
          firstIncompleteKey = key;
          firstIncompleteTrailId = trail.id;
          firstIncompleteIdxInTrail = lessonIdx;
        }
        cursor += 1;
      });
    }

    return {
      globalLessonIndexByKey: indexByKey,
      activeGlobalIndex: firstIncomplete === -1 ? Math.max(0, cursor - 1) : firstIncomplete,
      activeLessonKey: firstIncompleteKey ?? lastKey,
      activeTrailId: firstIncompleteTrailId ?? lastTrailId,
      activeLessonIndexInTrail:
        firstIncompleteKey !== null ? firstIncompleteIdxInTrail : lastIdxInTrail,
    };
  }, [mainTrails, completedLessonKeys]);

  const [openLessonKey, setOpenLessonKey] = useState<string | null>(null);

  const scrollViewRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const scrollY = useSharedValue(0);
  const viewportHeightRef = useRef(0);
  const trailLayoutsRef = useRef<Map<string, TrailLayoutSnapshot>>(new Map());
  const stepYByKeyRef = useRef<Map<string, number>>(new Map());
  const lastAutoScrolledKeyRef = useRef<string | null>(null);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.value = event.contentOffset.y;
    },
  });

  const tryScrollToActiveLesson = useCallback(
    (animated: boolean, force = false) => {
      if (!initialized || !activeLessonKey || !activeTrailId) return;
      if (!force && lastAutoScrolledKeyRef.current === activeLessonKey) return;

      const viewportH = viewportHeightRef.current;
      if (viewportH <= 0) return;

      // Dia 1 ou 2 da Trilha 1: mantém o topo com o banner completo
      if (activeTrailId === mainTrails[0]?.id && activeLessonIndexInTrail <= 1 && !force) {
        lastAutoScrolledKeyRef.current = activeLessonKey;
        scrollViewRef.current?.scrollTo({ y: 0, animated });
        return;
      }

      const trailSnap = trailLayoutsRef.current.get(activeTrailId);
      const stepY = stepYByKeyRef.current.get(activeLessonKey);
      if (!trailSnap || trailSnap.sectionY < 0 || trailSnap.mapY < 0 || stepY === undefined) {
        return;
      }

      // Se o usuário acabou de entrar nos primeiros 2 dias de uma nova trilha (ex.: Trilha 2),
      // alinha no início dessa trilha para exibir seu banner completo + a lição logo abaixo
      if (activeLessonIndexInTrail <= 1 && !force) {
        const targetStart = Math.max(0, trailSnap.sectionY - STICKY_TOP_OFFSET);
        lastAutoScrolledKeyRef.current = activeLessonKey;
        scrollViewRef.current?.scrollTo({ y: targetStart, animated });
        return;
      }

      const absoluteNodeY = trailSnap.sectionY + trailSnap.mapY + stepY;
      const topPadding = Math.max(155, Math.round(viewportH * 0.3));
      const targetY = Math.max(0, absoluteNodeY - topPadding);

      lastAutoScrolledKeyRef.current = activeLessonKey;
      scrollViewRef.current?.scrollTo({ y: targetY, animated });
    },
    [
      activeLessonIndexInTrail,
      activeLessonKey,
      activeTrailId,
      initialized,
      mainTrails,
    ]
  );

  useEffect(() => {
    if (!initialized || !activeLessonKey) return;
    if (lastAutoScrolledKeyRef.current === null) {
      tryScrollToActiveLesson(false);
    } else if (lastAutoScrolledKeyRef.current !== activeLessonKey) {
      tryScrollToActiveLesson(true);
    }
  }, [activeLessonKey, initialized, tryScrollToActiveLesson]);

  const handleSectionLayout = useCallback(
    (trailId: string, y: number) => {
      const prev = trailLayoutsRef.current.get(trailId) ?? { sectionY: -1, mapY: -1 };
      trailLayoutsRef.current.set(trailId, { ...prev, sectionY: y });
      if (trailId === activeTrailId) {
        tryScrollToActiveLesson(false);
      }
    },
    [activeTrailId, tryScrollToActiveLesson]
  );

  const handleMapLayout = useCallback(
    (trailId: string, y: number) => {
      const prev = trailLayoutsRef.current.get(trailId) ?? { sectionY: -1, mapY: -1 };
      trailLayoutsRef.current.set(trailId, { ...prev, mapY: y });
      if (trailId === activeTrailId) {
        tryScrollToActiveLesson(false);
      }
    },
    [activeTrailId, tryScrollToActiveLesson]
  );

  const handleStepLayout = useCallback(
    (lessonKey: string, y: number) => {
      stepYByKeyRef.current.set(lessonKey, y);
      if (lessonKey === activeLessonKey) {
        tryScrollToActiveLesson(false);
      }
    },
    [activeLessonKey, tryScrollToActiveLesson]
  );

  const toggleNodePopover = useCallback((lessonKey: string) => {
    playBubbleSound();
    setOpenLessonKey((prev) => (prev === lessonKey ? null : lessonKey));
  }, []);

  const closePopover = useCallback(() => {
    setOpenLessonKey(null);
  }, []);

  const openLesson = useCallback(
    (trailId: string, lesson: Lesson) => {
      playStartReadingSound();
      setOpenLessonKey(null);
      router.push({
        pathname: '/lesson/[trailId]/[lessonId]/read',
        params: { trailId, lessonId: lesson.id },
      });
    },
    [router]
  );

  const handlePressBanner = useCallback(
    (trailId: string) => {
      playBubbleSound();
      if (trailId === activeTrailId) {
        tryScrollToActiveLesson(true, true);
        return;
      }
      const snap = trailLayoutsRef.current.get(trailId);
      if (snap && snap.sectionY >= 0) {
        scrollViewRef.current?.scrollTo({
          y: Math.max(0, snap.sectionY - STICKY_TOP_OFFSET),
          animated: true,
        });
      }
    },
    [activeTrailId, tryScrollToActiveLesson]
  );

  if (mainTrails.length === 0) {
    return (
      <View style={[styles.safe, { backgroundColor: palette.bg }]}>
        <Text style={{ color: palette.text, padding: 24 }}>
          Nenhuma trilha principal carregada.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.safe, { backgroundColor: palette.bg }]}>
      <View style={styles.bodyWrap}>
        <Animated.ScrollView
          ref={scrollViewRef}
          nestedScrollEnabled
          onScroll={onScroll}
          scrollEventThrottle={16}
          onLayout={(e) => {
            viewportHeightRef.current = e.nativeEvent.layout.height;
            tryScrollToActiveLesson(false);
          }}
          contentContainerStyle={styles.scrollContent}
        >
          {mainTrails.map((trail, trailIdx) => (
            <TrailSection
              key={trail.id}
              trail={trail}
              trailNumber={trail.order_in_main_path ?? trailIdx + 1}
              scrollY={scrollY}
              completedLessonKeys={completedLessonKeys}
              globalLessonIndexByKey={globalLessonIndexByKey}
              activeGlobalIndex={activeGlobalIndex}
              activeLessonKey={activeLessonKey}
              openLessonKey={openLessonKey}
              onTogglePopover={toggleNodePopover}
              onClosePopover={closePopover}
              onOpenLesson={openLesson}
              onPressBanner={handlePressBanner}
              onSectionLayout={handleSectionLayout}
              onMapLayout={handleMapLayout}
              onStepLayout={handleStepLayout}
            />
          ))}
        </Animated.ScrollView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  bodyWrap: {
    flex: 1,
    position: 'relative',
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: STICKY_TOP_OFFSET,
    paddingBottom: 48,
    gap: SECTION_COLLISION_GAP,
  },
  trailSection: {
    position: 'relative',
    gap: 12,
  },
  hiddenMeasurer: {
    position: 'absolute',
    top: 0,
    left: 20,
    right: 20,
    opacity: 0,
  },
  trailHeaderAnimated: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    borderRadius: 16,
    zIndex: 20,
    shadowOffset: { width: 0, height: 6 },
    shadowRadius: 12,
  },
  kickerRow: {
    height: 15,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  trailKicker: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '800',
    letterSpacing: 0.9,
  },
  compactCountText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  titleOuterWrap: {
    width: '100%',
    overflow: 'visible',
  },
  titleInnerWrap: {
    width: '100%',
  },
  trailTitle: {
    fontSize: 22,
    lineHeight: 28,
    fontWeight: '800',
    includeFontPadding: false,
  },
  collapsibleBlock: {
    overflow: 'hidden',
  },
  trailSub: {
    fontSize: 14,
    lineHeight: 20,
  },
  progressTrack: {
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  progressLabel: {
    fontSize: 12,
    lineHeight: FOOTER_LABEL_HEIGHT,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  mapContainer: {
    alignItems: 'center',
    paddingVertical: 14,
    gap: 4,
  },
  stepRow: {
    width: '100%',
    alignItems: 'center',
  },
  nodeWrapper: {
    alignItems: 'center',
    width: 180,
    gap: 8,
  },
  nodeHalo: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  popoverContainer: {
    width: '100%',
    alignItems: 'center',
    marginTop: 12,
  },
  popoverArrow: {
    width: 14,
    height: 14,
    borderTopWidth: 1.5,
    borderLeftWidth: 1.5,
    marginBottom: -8,
    zIndex: 2,
  },
  popoverCard: {
    width: '100%',
    padding: 18,
    gap: 8,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
    elevation: 5,
  },
  popoverCloseBtn: {
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  popoverCloseText: {
    fontSize: 16,
    fontWeight: '700',
  },
  floatingTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  floatingTagText: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  nodePressable: {
    width: 68,
    height: 73,
  },
  nodeStack: {
    width: 68,
    height: 73,
  },
  nodeBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 68,
    borderRadius: 34,
  },
  nodeFace: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  nodeIcon: {
    fontSize: 23,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
  },
  nodeLabel: {
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },
  lessonMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  lessonRef: {
    flex: 1,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.7,
  },
  lessonTime: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  lessonTitle: {
    fontSize: 20,
    fontWeight: '800',
  },
  lessonIntro: {
    fontSize: 14,
    lineHeight: 21,
    marginBottom: 4,
  },
});
