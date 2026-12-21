import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';
import { AppIcon } from '@/src/components/AppIcon';
import { playBubbleSound } from '@/src/services/soundEffects';
import { useAppStore } from '@/src/store/useAppStore';
import { useAppTheme } from '@/src/theme/palette';

interface ThemeToggleButtonProps {
  showLabel?: boolean;
}

/**
 * Alterna entre o modo Claro (Pergaminho) e o modo Escuro (Vigília)
 * da identidade visual "Terra, Linho e Luz".
 */
export function ThemeToggleButton({ showLabel = false }: ThemeToggleButtonProps) {
  const theme = useAppTheme();
  const updateSetting = useAppStore((s) => s.updateSetting);

  const handleToggle = () => {
    playBubbleSound();
    updateSetting('theme_mode', theme.isDark ? 'light' : 'dark');
  };

  return (
    <Pressable
      onPress={handleToggle}
      accessibilityRole="button"
      accessibilityLabel={
        theme.isDark
          ? 'Mudar para o modo claro (Pergaminho)'
          : 'Mudar para o modo escuro (Vigília)'
      }
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: theme.colors.surfaceMuted,
          borderColor: theme.colors.border,
          opacity: pressed ? 0.75 : 1,
          transform: [{ scale: pressed ? 0.95 : 1 }],
        },
      ]}
    >
      <AppIcon
        name={showLabel ? (theme.isDark ? 'moon' : 'sun') : theme.isDark ? 'sun' : 'moon'}
        size={20}
      />
      {showLabel && (
        <Text
          maxFontSizeMultiplier={1.2}
          style={[
            styles.label,
            {
              color: theme.colors.text,
              fontFamily: theme.fonts.uiSemiBold,
            },
          ]}
        >
          {theme.isDark ? 'Vigília · Tema escuro' : 'Pergaminho · Tema claro'}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 36,
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: 1,
    gap: 5,
  },
  icon: {
    fontSize: 15,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
});
