import React from 'react';
import { Pressable, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { useAppTheme } from '@/src/theme/palette';

interface TactileButtonProps {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'success' | 'seasonal' | 'outline';
  size?: 'md' | 'sm';
  disabled?: boolean;
  style?: ViewStyle;
}

const LIP_HEIGHT = 4;

/**
 * Botão tátil 3D sem deslocamento de layout (zero layout shift):
 * a altura total do container é fixa (base 3D estática no fundo) e apenas
 * a face superior se move via `transform: translateY` no GPU ao pressionar.
 */
export function TactileButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  style,
}: TactileButtonProps) {
  const theme = useAppTheme();
  const palette = theme.colors;

  const colors = {
    primary: {
      bg: palette.primary,
      border: palette.primaryShadow,
      text: palette.primaryOn,
    },
    success: {
      bg: palette.success,
      border: palette.successShadow,
      text: palette.successOn,
    },
    seasonal: {
      bg: palette.seasonal,
      border: palette.seasonalShadow,
      text: palette.seasonalOn,
    },
    outline: {
      bg: palette.surface,
      border: palette.border,
      text: palette.text,
    },
  }[variant];

  const faceBg = disabled ? palette.locked : colors.bg;
  const lipColor = disabled ? palette.lockedShadow : colors.border;
  const textColor = disabled ? palette.lockedText : colors.text;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.outerBase,
        {
          backgroundColor: lipColor,
          opacity: disabled ? 0.75 : 1,
        },
        style,
      ]}
    >
      {({ pressed }) => (
        <View
          style={[
            styles.face,
            size === 'sm' ? styles.faceSm : styles.faceMd,
            {
              backgroundColor: faceBg,
              borderColor: lipColor,
              transform: [{ translateY: pressed ? LIP_HEIGHT - 1 : 0 }],
            },
          ]}
        >
          <Text
            maxFontSizeMultiplier={1.2}
            style={[
              styles.label,
              size === 'sm' ? styles.labelSm : undefined,
              {
                color: textColor,
                fontFamily: theme.fonts.uiBold,
              },
            ]}
          >
            {label}
          </Text>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  outerBase: {
    borderRadius: 14,
    paddingBottom: LIP_HEIGHT,
  },
  face: {
    borderRadius: 14,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  faceMd: {
    minHeight: 48,
    paddingVertical: 13,
    paddingHorizontal: 20,
  },
  faceSm: {
    minHeight: 38,
    paddingVertical: 9,
    paddingHorizontal: 16,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  labelSm: {
    fontSize: 14,
  },
});
