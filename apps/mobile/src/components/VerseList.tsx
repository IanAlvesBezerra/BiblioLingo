import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { cleanVerseDisplayText } from '@/src/domain/dateUtils';
import type { Verse } from '@/src/domain/types';
import { useAppTheme } from '@/src/theme/palette';

interface VerseListProps {
  verses: Verse[];
  fontScale: number;
  baseFontSize?: number;
}

/**
 * Renderiza versículos em Literata com numeração recuada à esquerda
 * (alinhamento estilo lista enumerada fora do bloco do texto).
 */
export function VerseList({
  verses,
  fontScale,
  baseFontSize = 18,
}: VerseListProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const fontSize = Math.round(baseFontSize * fontScale);
  const lineHeight = Math.round(fontSize * 1.68);
  const numberFontSize = 12;
  const gutterWidth = fontScale >= 1.25 ? 36 : 30;
  const numberPaddingTop = Math.max(2, Math.round((lineHeight - numberFontSize) * 0.34));

  return (
    <View style={styles.container}>
      {verses.map((v) => (
        <View key={v.number} style={styles.row}>
          <View
            style={[
              styles.numberGutter,
              { width: gutterWidth, paddingTop: numberPaddingTop },
            ]}
          >
            <Text
              maxFontSizeMultiplier={1.2}
              style={[
                styles.verseNumber,
                {
                  color: palette.textMuted,
                  fontSize: numberFontSize,
                  fontFamily: theme.fonts.uiMedium,
                },
              ]}
            >
              {v.number}
            </Text>
          </View>
          <Text
            style={[
              styles.verseText,
              {
                color: palette.text,
                fontSize,
                lineHeight,
                fontFamily: theme.fonts.reading,
              },
            ]}
          >
            {cleanVerseDisplayText(v.text)}
          </Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 13,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  numberGutter: {
    marginRight: 10,
    alignItems: 'flex-end',
  },
  verseNumber: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  verseText: {
    flex: 1,
    fontWeight: '400',
  },
});
