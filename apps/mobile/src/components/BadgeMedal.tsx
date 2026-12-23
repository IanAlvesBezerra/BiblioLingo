import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path, Polygon } from 'react-native-svg';
import { AppIcon } from '@/src/components/AppIcon';
import type { BadgeVisualKind } from '@/src/domain/achievementsEngine';
import { useAppTheme } from '@/src/theme/palette';

interface BadgeMedalProps {
  visualKind: BadgeVisualKind;
  unlocked: boolean;
  numericTag?: string;
  size?: number;
}

const MEDAL_THEMES: Record<
  BadgeVisualKind,
  { fillLight: string; fillDark: string; rimLight: string; rimDark: string; tagBg: string }
> = {
  first_step: {
    fillLight: '#E5EFE2',
    fillDark: '#233625',
    rimLight: '#6F8F5C',
    rimDark: '#8EA878',
    tagBg: '#4D5E3C',
  },
  flame_week: {
    fillLight: '#FCE9DE',
    fillDark: '#47281C',
    rimLight: '#D97B4A',
    rimDark: '#EA8B57',
    tagBg: '#B34B24',
  },
  flame_month: {
    fillLight: '#FAF0D4',
    fillDark: '#433519',
    rimLight: '#D49E32',
    rimDark: '#E6B955',
    tagBg: '#8F651D',
  },
  century: {
    fillLight: '#F3E5D5',
    fillDark: '#3E2B1E',
    rimLight: '#A87042',
    rimDark: '#D29B6B',
    tagBg: '#6E4730',
  },
  half_year: {
    fillLight: '#E3EFE3',
    fillDark: '#1F3424',
    rimLight: '#588252',
    rimDark: '#8AB584',
    tagBg: '#3F523D',
  },
  yearly: {
    fillLight: '#FBF0CC',
    fillDark: '#473612',
    rimLight: '#D49A1F',
    rimDark: '#F0C24E',
    tagBg: '#8C6218',
  },
  millennium: {
    fillLight: '#F8E7C0',
    fillDark: '#4A3410',
    rimLight: '#C78A18',
    rimDark: '#F6CB5C',
    tagBg: '#6E4730',
  },
  perfect: {
    fillLight: '#E2EEF4',
    fillDark: '#1E333E',
    rimLight: '#4E86A6',
    rimDark: '#89BFD9',
    tagBg: '#3E5E6B',
  },
  faithful: {
    fillLight: '#EFE4D4',
    fillDark: '#3A2B21',
    rimLight: '#8E6444',
    rimDark: '#C99D6F',
    tagBg: '#6E4730',
  },
  trail_main: {
    fillLight: '#F2E5D8',
    fillDark: '#3C2A1F',
    rimLight: '#85583B',
    rimDark: '#C99D6F',
    tagBg: '#6E4730',
  },
  trail_seasonal: {
    fillLight: '#E8EFE5',
    fillDark: '#233322',
    rimLight: '#567452',
    rimDark: '#8BA687',
    tagBg: '#3F523D',
  },
  duo: {
    fillLight: '#F7E7DF',
    fillDark: '#42271E',
    rimLight: '#CC6A3D',
    rimDark: '#EA8B57',
    tagBg: '#B34B24',
  },
};

function renderMedalCenter(kind: BadgeVisualKind, size: number, unlocked: boolean) {
  const iconSize = Math.round(size * 0.52);
  const opacity = unlocked ? 1 : 0.35;

  switch (kind) {
    case 'first_step':
      return <AppIcon name="olive" size={iconSize} opacity={opacity} />;
    case 'flame_week':
    case 'flame_month':
      return <AppIcon name="flame" size={iconSize} opacity={opacity} />;
    case 'century':
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 32 32" opacity={opacity}>
          <Polygon
            points="16,3.5 19.6,10.8 27.6,12 21.8,17.7 23.2,25.7 16,21.9 8.8,25.7 10.2,17.7 4.4,12 12.4,10.8"
            fill="#D49A2A"
          />
          <Polygon
            points="16,7.6 18.4,12.4 23.7,13.2 19.9,17 20.8,22.2 16,19.7 11.2,22.2 12.1,17 8.3,13.2 13.6,12.4"
            fill="#F7DC88"
          />
        </Svg>
      );
    case 'half_year':
      return <AppIcon name="olive" size={iconSize} opacity={opacity} />;
    case 'yearly':
    case 'millennium':
      return (
        <Svg width={iconSize} height={iconSize} viewBox="0 0 32 32" opacity={opacity}>
          <Path
            d="M4.5 22.5L6.8 11.2L12.2 15.8L16 8.2L19.8 15.8L25.2 11.2L27.5 22.5H4.5Z"
            fill="#DDA029"
          />
          <Path
            d="M6.2 22.5H25.8V25.2C25.8 26 25.1 26.6 24.3 26.6H7.7C6.9 26.6 6.2 26 6.2 25.2V22.5Z"
            fill="#B57A14"
          />
          <Circle cx={16} cy={7.6} r={1.8} fill="#F8DC81" />
          <Circle cx={6.6} cy={10.5} r={1.5} fill="#F8DC81" />
          <Circle cx={25.4} cy={10.5} r={1.5} fill="#F8DC81" />
        </Svg>
      );
    case 'perfect':
      return <AppIcon name="check_badge" size={iconSize} opacity={opacity} />;
    case 'faithful':
    case 'trail_main':
      return <AppIcon name="book" size={iconSize} opacity={opacity} />;
    case 'trail_seasonal':
      return <AppIcon name="sparkles" size={iconSize} opacity={opacity} />;
    case 'duo':
      return <AppIcon name="trophy" size={iconSize} opacity={opacity} />;
  }
}

/**
 * Medalhão vetorial de conquista no estilo "Terra, Linho e Luz".
 */
export function BadgeMedal({
  visualKind,
  unlocked,
  numericTag,
  size = 56,
}: BadgeMedalProps) {
  const theme = useAppTheme();
  const palette = theme.colors;
  const t = MEDAL_THEMES[visualKind];

  const bg = unlocked
    ? theme.isDark
      ? t.fillDark
      : t.fillLight
    : palette.surfaceMuted;
  const rim = unlocked
    ? theme.isDark
      ? t.rimDark
      : t.rimLight
    : palette.border;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: bg,
            borderColor: rim,
            borderWidth: unlocked ? 2.25 : 1.25,
          },
        ]}
      >
        {renderMedalCenter(visualKind, size, unlocked)}
      </View>

      {numericTag && (
        <View
          style={[
            styles.tag,
            {
              backgroundColor: unlocked ? t.tagBg : palette.border,
              borderColor: palette.surface,
            },
          ]}
        >
          <Text
            style={[
              styles.tagText,
              {
                color: unlocked ? '#FBF8F2' : palette.textMuted,
                fontFamily: theme.fonts.uiBold,
              },
            ]}
          >
            {numericTag}
          </Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
  },
  circle: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  tag: {
    position: 'absolute',
    bottom: -4,
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  tagText: {
    fontSize: 9.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
