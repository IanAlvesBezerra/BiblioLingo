import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { AppIcon, type AppIconName } from '@/src/components/AppIcon';
import type { AvatarType } from '@/src/domain/types';
import { useAppTheme } from '@/src/theme/palette';

export type AvatarPresetId =
  | 'flame'
  | 'book'
  | 'olive'
  | 'cross'
  | 'crown'
  | 'mountain'
  | 'dove'
  | 'star';

export interface AvatarPresetDefinition {
  id: AvatarPresetId;
  label: string;
  bgLight: string;
  bgDark: string;
  borderLight: string;
  borderDark: string;
  appIcon?: AppIconName;
}

export const AVATAR_PRESETS: AvatarPresetDefinition[] = [
  {
    id: 'flame',
    label: 'Chama',
    bgLight: '#FCE9DE',
    bgDark: '#47281C',
    borderLight: '#E8B89E',
    borderDark: '#7C4530',
    appIcon: 'flame',
  },
  {
    id: 'book',
    label: 'Palavra',
    bgLight: '#EFE4D4',
    bgDark: '#3A2B21',
    borderLight: '#D4BE9E',
    borderDark: '#6A4E3B',
    appIcon: 'book',
  },
  {
    id: 'olive',
    label: 'Oliveira',
    bgLight: '#E5EFE2',
    bgDark: '#233625',
    borderLight: '#B6D0B0',
    borderDark: '#476A4A',
    appIcon: 'olive',
  },
  {
    id: 'cross',
    label: 'Graça',
    bgLight: '#F4E5DC',
    bgDark: '#412720',
    borderLight: '#DAB7A5',
    borderDark: '#74483C',
    appIcon: 'cross',
  },
  {
    id: 'crown',
    label: 'Coroa',
    bgLight: '#FAF0D4',
    bgDark: '#433519',
    borderLight: '#E6CA82',
    borderDark: '#7C642D',
  },
  {
    id: 'mountain',
    label: 'Monte',
    bgLight: '#E8EFF2',
    bgDark: '#23313A',
    borderLight: '#BCCED8',
    borderDark: '#455E6E',
  },
  {
    id: 'dove',
    label: 'Paz',
    bgLight: '#CFE4F7',
    bgDark: '#1F354D',
    borderLight: '#97BFE4',
    borderDark: '#476E96',
  },
  {
    id: 'star',
    label: 'Estrela',
    bgLight: '#EAE6F4',
    bgDark: '#2B243E',
    borderLight: '#C5BBE0',
    borderDark: '#5A4D7D',
    appIcon: 'sparkles',
  },
];

const INITIALS_PALETTE_LIGHT = [
  { bg: '#EFE1D3', text: '#6E4730', border: '#D7BEA6' },
  { bg: '#E3EFE4', text: '#34643E', border: '#B9D6BC' },
  { bg: '#E2ECF4', text: '#2E5B75', border: '#B6CEE0' },
  { bg: '#F7EBD2', text: '#8C6214', border: '#E2C994' },
  { bg: '#F3E3E0', text: '#863D34', border: '#DFB9B2' },
];

const INITIALS_PALETTE_DARK = [
  { bg: '#3E2C22', text: '#E7C3A5', border: '#6A4C3A' },
  { bg: '#223526', text: '#A7D8AE', border: '#3E6245' },
  { bg: '#1F313D', text: '#9CCCE6', border: '#3B5C72' },
  { bg: '#3E3219', text: '#F0CF7F', border: '#6E582B' },
  { bg: '#3E2623', text: '#E9AFA8', border: '#6D423C' },
];

export function getInitials(displayName?: string | null): string {
  const cleaned = (displayName || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';
  const parts = cleaned.split(' ').filter(Boolean);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return `${parts[0][0] ?? ''}${parts[parts.length - 1][0] ?? ''}`.toUpperCase();
}

function hashName(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i += 1) {
    h = (h * 31 + name.charCodeAt(i)) >>> 0;
  }
  return h;
}

function CustomPresetGlyph({ id, size }: { id: AvatarPresetId; size: number }) {
  switch (id) {
    case 'crown':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32">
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
          <Circle cx={16} cy={19.2} r={1.6} fill="#FFF4CC" />
        </Svg>
      );
    case 'mountain':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32">
          {/* Sol nascendo atrás dos montes */}
          <Circle cx={22.2} cy={9.8} r={3.5} fill="#F2B94B" />
          {/* Monte secundário ao fundo */}
          <Path
            d="M12.6 25.0L20.4 13.0C20.9 12.2 22.1 12.2 22.6 13.0L29.2 25.0H12.6Z"
            fill="#846049"
          />
          <Path
            d="M19.0 15.1L20.4 13.0C20.9 12.2 22.1 12.2 22.6 13.0L24.0 15.4L22.5 16.0L21.5 14.9L20.4 15.9L19.0 15.1Z"
            fill="#EFE3CF"
          />
          {/* Monte principal em primeiro plano */}
          <Path
            d="M2.8 25.0L12.5 8.6C13.1 7.6 14.5 7.6 15.1 8.6L24.6 25.0H2.8Z"
            fill="#5D3E2B"
          />
          {/* Face iluminada do monte principal */}
          <Path
            d="M13.8 8.0L15.1 8.6L24.6 25.0H16.2L13.8 8.0Z"
            fill="#78523B"
          />
          {/* Cume iluminado */}
          <Path
            d="M10.3 12.4L12.5 8.6C13.1 7.6 14.5 7.6 15.1 8.6L17.3 12.4L15.3 13.7L13.8 12.2L12.2 13.7L10.3 12.4Z"
            fill="#FAF4E8"
          />
          {/* Linha de base */}
          <Path
            d="M2.8 25.0H29.2"
            stroke="#4B3222"
            strokeWidth={1.6}
            strokeLinecap="round"
          />
        </Svg>
      );
    case 'dove':
      return (
        <Svg width={size} height={size} viewBox="0 0 32 32">
          {/* Asa traseira aberta para cima */}
          <Path
            d="M14.4 15.6C13.4 11.4 13.4 7.4 16.2 4.8C18.8 6.8 20.0 10.2 19.4 14.2L14.4 15.6Z"
            fill="#D4E6F8"
            stroke="#5D86B0"
            strokeWidth={0.75}
            strokeLinejoin="round"
          />
          {/* Cauda aberta */}
          <Path
            d="M10.8 19.6L4.2 18.6L6.0 21.4L4.8 24.0L11.6 22.4Z"
            fill="#E8F2FC"
            stroke="#5D86B0"
            strokeWidth={0.75}
            strokeLinejoin="round"
          />
          {/* Corpo e cabeça da pomba branca */}
          <Path
            d="M9.6 20.8C11.4 23.0 14.8 24.4 18.4 23.5C22.0 22.6 24.1 19.4 24.1 15.4C24.1 14.4 24.5 13.4 24.5 12.2C24.5 10.3 23.0 9.1 21.2 9.3C19.4 9.5 18.2 11.0 18.1 12.8C17.9 14.7 16.0 16.4 13.4 17.0C11.3 17.5 9.8 18.8 9.6 20.8Z"
            fill="#FFFFFF"
            stroke="#5D86B0"
            strokeWidth={0.8}
            strokeLinejoin="round"
          />
          {/* Asa frontal em destaque */}
          <Path
            d="M17.2 17.2C13.8 12.6 9.8 9.2 4.8 8.2C5.8 12.6 8.0 16.6 12.0 18.8C14.0 19.9 16.2 19.2 17.2 17.2Z"
            fill="#FFFFFF"
            stroke="#5D86B0"
            strokeWidth={0.8}
            strokeLinejoin="round"
          />
          {/* Detalhe suave da asa */}
          <Path
            d="M8.8 11.8C10.8 13.2 12.8 15.0 14.6 17.2"
            fill="none"
            stroke="#C2DCF4"
            strokeWidth={1.1}
            strokeLinecap="round"
          />
          {/* Bico dourado */}
          <Path d="M24.2 11.5L27.4 12.4L24.1 13.3Z" fill="#E6A028" />
          {/* Olho */}
          <Circle cx={22.2} cy={11.4} r={0.95} fill="#2A4668" />
          {/* Raminho verde de oliveira no bico */}
          <Path
            d="M25.7 12.8C27.2 14.0 28.4 15.6 29.2 17.4"
            fill="none"
            stroke="#4A8A40"
            strokeWidth={1.15}
            strokeLinecap="round"
          />
          <Path
            d="M27.4 14.4C28.8 13.6 29.8 14.2 29.5 15.4C28.6 15.8 27.6 15.4 27.4 14.4Z"
            fill="#5CA44F"
          />
          <Path
            d="M26.9 15.5C25.5 16.0 25.4 17.2 26.5 17.5C27.3 17.2 27.5 16.2 26.9 15.5Z"
            fill="#70BA61"
          />
        </Svg>
      );
    default:
      return null;
  }
}

export function renderPresetArtwork(preset: AvatarPresetDefinition, size: number) {
  if (preset.appIcon) {
    return <AppIcon name={preset.appIcon} size={Math.round(size * 0.6)} />;
  }
  return <CustomPresetGlyph id={preset.id} size={Math.round(size * 0.62)} />;
}

export interface UserAvatarProps {
  displayName?: string | null;
  avatarType?: AvatarType | null;
  avatarValue?: string | null;
  size?: number;
  editable?: boolean;
  onPress?: () => void;
}

/**
 * Componente reutilizável de avatar do usuário (pronto para Perfil e listas futuras de amigos).
 * Suporta: foto enviada (Supabase Storage), foto do Google (opt-in), avatares ilustrados do
 * BiblioLingo e monograma com iniciais como padrão offline-first.
 */
export function UserAvatar({
  displayName,
  avatarType = 'initials',
  avatarValue = null,
  size = 56,
  editable = false,
  onPress,
}: UserAvatarProps) {
  const theme = useAppTheme();
  const palette = theme.colors;
  const [imageFailed, setImageFailed] = useState(false);

  useEffect(() => {
    setImageFailed(false);
  }, [avatarType, avatarValue]);

  const showRemoteImage =
    (avatarType === 'uploaded' || avatarType === 'google') &&
    Boolean(avatarValue) &&
    !imageFailed;

  const preset =
    avatarType === 'preset' && avatarValue
      ? AVATAR_PRESETS.find((p) => p.id === avatarValue) ?? null
      : null;

  const initials = getInitials(displayName);
  const palettes = theme.isDark ? INITIALS_PALETTE_DARK : INITIALS_PALETTE_LIGHT;
  const tone = palettes[hashName(displayName || 'BiblioLingo') % palettes.length];

  const bgColor = preset
    ? theme.isDark
      ? preset.bgDark
      : preset.bgLight
    : tone.bg;
  const borderColor = preset
    ? theme.isDark
      ? preset.borderDark
      : preset.borderLight
    : showRemoteImage
    ? palette.border
    : tone.border;

  const badgeSize = Math.max(18, Math.round(size * 0.34));

  const circle = (
    <View style={{ width: size, height: size, position: 'relative' }}>
      <View
        style={[
          styles.circle,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: bgColor,
            borderColor,
          },
        ]}
      >
        {showRemoteImage && avatarValue ? (
          <Image
            source={{ uri: avatarValue }}
            style={{ width: size, height: size, borderRadius: size / 2 }}
            resizeMode="cover"
            onError={() => setImageFailed(true)}
          />
        ) : preset ? (
          renderPresetArtwork(preset, size)
        ) : initials ? (
          <Text
            style={[
              styles.initialsText,
              {
                color: tone.text,
                fontSize: Math.round(size * 0.37),
                fontFamily: theme.fonts.headingBold,
              },
            ]}
          >
            {initials}
          </Text>
        ) : (
          <Svg
            width={Math.round(size * 0.52)}
            height={Math.round(size * 0.52)}
            viewBox="0 0 24 24"
          >
            <Circle cx={12} cy={8.5} r={3.8} fill={tone.text} opacity={0.85} />
            <Path
              d="M5.2 19.6C5.6 15.9 8.4 13.8 12 13.8C15.6 13.8 18.4 15.9 18.8 19.6"
              fill={tone.text}
              opacity={0.85}
            />
          </Svg>
        )}
      </View>

      {editable && (
        <View
          style={[
            styles.editBadge,
            {
              width: badgeSize,
              height: badgeSize,
              borderRadius: badgeSize / 2,
              backgroundColor: palette.primary,
              borderColor: palette.surface,
            },
          ]}
        >
          <Svg
            width={Math.round(badgeSize * 0.54)}
            height={Math.round(badgeSize * 0.54)}
            viewBox="0 0 24 24"
          >
            <Path
              d="M4 17.2V20H6.8L17.8 9L15 6.2L4 17.2ZM20.4 6.4C20.8 6 20.8 5.3 20.4 4.9L19.1 3.6C18.7 3.2 18 3.2 17.6 3.6L16.2 5L19 7.8L20.4 6.4Z"
              fill={palette.primaryOn}
            />
          </Svg>
        </View>
      )}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        hitSlop={6}
        accessibilityRole="button"
        accessibilityLabel="Alterar foto ou avatar de perfil"
        style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}
      >
        {circle}
      </Pressable>
    );
  }

  return circle;
}

const styles = StyleSheet.create({
  circle: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  initialsText: {
    fontWeight: '800',
    letterSpacing: 0.4,
  },
  editBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
