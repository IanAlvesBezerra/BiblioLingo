import React, { useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BadgeMedal } from '@/src/components/BadgeMedal';
import {
  selectProfileShowcaseBadges,
  type AchievementCategory,
  type AchievementStatus,
} from '@/src/domain/achievementsEngine';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppTheme } from '@/src/theme/palette';

const CATEGORY_SECTIONS: Array<{ key: AchievementCategory; title: string }> = [
  { key: 'streak', title: 'Ofensiva na Palavra' },
  { key: 'reading', title: 'Leitura e Compreensão' },
  { key: 'trails', title: 'Trilhas e Livros' },
  { key: 'community', title: 'Comunidade' },
];

interface AchievementsSectionProps {
  achievements: AchievementStatus[];
}

/**
 * Seção de Conquistas do Perfil com vitrine enxuta + modal "Ver todas" por categoria
 * + detalhe da medalha selecionada.
 */
export function AchievementsSection({ achievements }: AchievementsSectionProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const [galleryOpen, setGalleryOpen] = useState(false);
  const [selectedBadge, setSelectedBadge] = useState<AchievementStatus | null>(null);

  const unlockedCount = useMemo(
    () => achievements.filter((a) => a.unlocked).length,
    [achievements]
  );

  const showcase = useMemo(
    () => selectProfileShowcaseBadges(achievements, 6),
    [achievements]
  );

  return (
    <>
      <View
        style={[
          styles.card,
          { backgroundColor: palette.surface, borderColor: palette.border },
        ]}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text
              style={[
                styles.cardTitle,
                { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
              ]}
            >
              Conquistas
            </Text>
            <Text
              style={[
                styles.subCount,
                { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
              ]}
            >
              {unlockedCount} de {achievements.length} desbloqueadas
            </Text>
          </View>
          <Pressable
            onPress={() => {
              playBubbleSound();
              setGalleryOpen(true);
            }}
            hitSlop={8}
            style={[
              styles.seeAllBtn,
              { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
            ]}
          >
            <Text
              style={[
                styles.seeAllText,
                { color: palette.primary, fontFamily: theme.fonts.uiBold },
              ]}
            >
              Ver todas
            </Text>
          </Pressable>
        </View>

        <View style={styles.grid}>
          {showcase.map((badge) => (
            <Pressable
              key={badge.id}
              onPress={() => {
                playBubbleSound();
                setSelectedBadge(badge);
              }}
              style={styles.gridCell}
            >
              <BadgeMedal
                visualKind={badge.visualKind}
                unlocked={badge.unlocked}
                numericTag={badge.numericTag}
                size={54}
              />
              <Text
                numberOfLines={2}
                style={[
                  styles.cellLabel,
                  {
                    color: badge.unlocked ? palette.text : palette.textMuted,
                    fontFamily: badge.unlocked
                      ? theme.fonts.uiSemiBold
                      : theme.fonts.ui,
                  },
                ]}
              >
                {badge.title}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Modal completo "Todas as conquistas" */}
      <Modal
        visible={galleryOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setGalleryOpen(false)}
      >
        <View style={styles.backdrop}>
          <View
            style={[
              styles.sheet,
              { backgroundColor: palette.surface, borderColor: palette.border },
            ]}
          >
            <View style={[styles.sheetHeader, { borderBottomColor: palette.border }]}>
              <View style={styles.sheetHeaderLeft}>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.sheetTitle,
                    { color: palette.text, fontFamily: theme.fonts.headingBold },
                  ]}
                >
                  Todas as Conquistas
                </Text>
                <Text
                  style={[
                    styles.subCount,
                    { color: palette.textMuted, fontFamily: theme.fonts.uiMedium },
                  ]}
                >
                  {unlockedCount} de {achievements.length}
                </Text>
              </View>
              <Pressable
                onPress={() => setGalleryOpen(false)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="Fechar todas as conquistas"
              >
                <Text style={[styles.closeText, { color: palette.textMuted }]}>✕</Text>
              </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.sheetContent}>
              {CATEGORY_SECTIONS.map((sec) => {
                const items = achievements.filter((a) => a.category === sec.key);
                if (items.length === 0) return null;
                return (
                  <View key={sec.key} style={styles.catSection}>
                    <Text
                      style={[
                        styles.catTitle,
                        { color: palette.text, fontFamily: theme.fonts.headingSemiBold },
                      ]}
                    >
                      {sec.title}
                    </Text>
                    <View style={styles.grid}>
                      {items.map((badge) => (
                        <Pressable
                          key={badge.id}
                          onPress={() => {
                            playBubbleSound();
                            setSelectedBadge(badge);
                          }}
                          style={styles.gridCell}
                        >
                          <BadgeMedal
                            visualKind={badge.visualKind}
                            unlocked={badge.unlocked}
                            numericTag={badge.numericTag}
                            size={56}
                          />
                          <Text
                            numberOfLines={2}
                            style={[
                              styles.cellLabel,
                              {
                                color: badge.unlocked ? palette.text : palette.textMuted,
                                fontFamily: badge.unlocked
                                  ? theme.fonts.uiSemiBold
                                  : theme.fonts.ui,
                              },
                            ]}
                          >
                            {badge.title}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* Modal de detalhe de uma medalha */}
      <Modal
        visible={Boolean(selectedBadge)}
        transparent
        animationType="fade"
        onRequestClose={() => setSelectedBadge(null)}
      >
        <Pressable style={styles.detailBackdrop} onPress={() => setSelectedBadge(null)}>
          {selectedBadge && (
            <Pressable
              onPress={() => {}}
              style={[
                styles.detailCard,
                { backgroundColor: palette.surface, borderColor: palette.border },
              ]}
            >
              <BadgeMedal
                visualKind={selectedBadge.visualKind}
                unlocked={selectedBadge.unlocked}
                numericTag={selectedBadge.numericTag}
                size={76}
              />
              <Text
                style={[
                  styles.detailTitle,
                  { color: palette.text, fontFamily: theme.fonts.headingBold },
                ]}
              >
                {selectedBadge.title}
              </Text>
              <Text
                style={[
                  styles.detailDesc,
                  { color: palette.textMuted, fontFamily: theme.fonts.ui },
                ]}
              >
                {selectedBadge.description}
              </Text>

              <View style={styles.progressWrap}>
                <View style={[styles.track, { backgroundColor: palette.surfaceMuted }]}>
                  <View
                    style={[
                      styles.fill,
                      {
                        backgroundColor: selectedBadge.unlocked
                          ? palette.success
                          : palette.primary,
                        width: `${Math.round(selectedBadge.progressRatio * 100)}%`,
                      },
                    ]}
                  />
                </View>
                <Text
                  style={[
                    styles.progressText,
                    {
                      color: selectedBadge.unlocked ? palette.success : palette.textMuted,
                      fontFamily: theme.fonts.uiBold,
                    },
                  ]}
                >
                  {selectedBadge.unlocked
                    ? 'Conquista desbloqueada!'
                    : `${selectedBadge.current} / ${selectedBadge.target} ${selectedBadge.unitLabel}`}
                </Text>
              </View>

              <Text
                style={[
                  styles.rewardHint,
                  { color: palette.freeze, fontFamily: theme.fonts.uiMedium },
                ]}
              >
                Recompensa: +1 Congelamento de Ofensiva se tiver menos de 2
              </Text>

              <Pressable
                onPress={() => setSelectedBadge(null)}
                style={[
                  styles.closeDetailBtn,
                  { backgroundColor: palette.surfaceMuted, borderColor: palette.border },
                ]}
              >
                <Text
                  style={[
                    styles.closeDetailText,
                    { color: palette.text, fontFamily: theme.fonts.uiBold },
                  ]}
                >
                  Fechar
                </Text>
              </Pressable>
            </Pressable>
          )}
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    gap: 14,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardTitle: { fontSize: 16, fontWeight: '800' },
  subCount: { fontSize: 12, marginTop: 2, fontVariant: ['tabular-nums'] },
  seeAllBtn: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
  },
  seeAllText: { fontSize: 12, fontWeight: '700' },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 16,
  },
  gridCell: {
    width: '33.3333%',
    alignItems: 'center',
    paddingHorizontal: 4,
    gap: 8,
  },
  cellLabel: {
    fontSize: 11.5,
    textAlign: 'center',
    lineHeight: 15,
  },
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
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 18,
    paddingBottom: 14,
    borderBottomWidth: 1,
    gap: 10,
  },
  sheetHeaderLeft: {
    flex: 1,
    minWidth: 0,
  },
  sheetTitle: { fontSize: 21, fontWeight: '800' },
  closeText: { fontSize: 20, fontWeight: '700', paddingHorizontal: 4 },
  sheetContent: {
    padding: 20,
    paddingBottom: 36,
    gap: 22,
  },
  catSection: { gap: 12 },
  catTitle: { fontSize: 15.5, fontWeight: '800' },
  detailBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 16, 13, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
  },
  detailCard: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 20,
    borderWidth: 1,
    padding: 24,
    alignItems: 'center',
    gap: 12,
  },
  detailTitle: { fontSize: 20, fontWeight: '800', textAlign: 'center', marginTop: 4 },
  detailDesc: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  progressWrap: { width: '100%', gap: 6, marginTop: 2 },
  track: { height: 8, borderRadius: 999, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999 },
  progressText: { fontSize: 12.5, textAlign: 'center', fontVariant: ['tabular-nums'] },
  rewardHint: { fontSize: 12, textAlign: 'center', lineHeight: 17 },
  closeDetailBtn: {
    width: '100%',
    paddingVertical: 11,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    marginTop: 4,
  },
  closeDetailText: { fontSize: 13.5, fontWeight: '700' },
});
