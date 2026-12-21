import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { AppIcon } from '@/src/components/AppIcon';
import { ThemeToggleButton } from '@/src/components/ThemeToggleButton';
import { getLevelProgress } from '@/src/domain/xpEngine';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

export function TopStatsBar() {
  const theme = useAppTheme();
  const palette = theme.colors;
  const profile = useAppStore((s) => s.profile);

  const streak = profile?.current_streak ?? 0;
  const freezes = profile?.streak_freezes ?? 1;
  const levelInfo = getLevelProgress(profile?.total_xp ?? 0);

  return (
    <View
      style={[
        styles.container,
        { backgroundColor: palette.surface, borderBottomColor: palette.border },
      ]}
    >
      <View style={styles.pillsGroup}>
        <View style={[styles.pill, { backgroundColor: palette.streakSoft }]}>
          <AppIcon name="flame" size={19} />
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.value,
              { color: palette.streak, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {streak}
          </Text>
        </View>

        <View style={[styles.pill, { backgroundColor: palette.freezeSoft }]}>
          <AppIcon name="freeze" size={19} />
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.value,
              { color: palette.freeze, fontFamily: theme.fonts.uiBold },
            ]}
          >
            {freezes}
          </Text>
        </View>

        <View style={[styles.pill, { backgroundColor: palette.xpSoft }]}>
          <AppIcon name="xp" size={19} />
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.value,
              { color: palette.xp, fontFamily: theme.fonts.uiBold },
            ]}
          >
            Nv.{levelInfo.level} · {levelInfo.totalXp} XP
          </Text>
        </View>
      </View>

      <ThemeToggleButton />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    gap: 8,
  },
  pillsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 1,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: 999,
    gap: 5,
  },
  emoji: {
    fontSize: 14,
  },
  value: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
  },
});
