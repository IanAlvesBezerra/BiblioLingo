import { useColorScheme } from '@/components/useColorScheme';
import type { ThemeMode } from '@/src/domain/types';
import { useAppStore } from '@/src/store/useAppStore';

export interface Palette {
  bg: string;
  surface: string;
  surfaceMuted: string;
  border: string;
  text: string;
  textMuted: string;
  primary: string;
  primaryShadow: string;
  primarySoft: string;
  primaryOn: string;
  success: string;
  successShadow: string;
  successSoft: string;
  successOn: string;
  warning: string;
  warningSoft: string;
  error: string;
  errorShadow: string;
  errorSoft: string;
  streak: string;
  streakSoft: string;
  freeze: string;
  freezeSoft: string;
  xp: string;
  xpBar: string;
  xpSoft: string;
  seasonal: string;
  seasonalShadow: string;
  seasonalSoft: string;
  seasonalOn: string;
  locked: string;
  lockedShadow: string;
  lockedText: string;
  nodeCompletedBg: string;
  nodeCompletedShadow: string;
  nodeCompletedText: string;
  nodeCurrentRing: string;
  christAccent: string;
  gold: string;
  trailLinePending: string;
  trailLineDone: string;
  shadowColor: string;
}

export interface ThemeFonts {
  heading: string;
  headingSemiBold: string;
  headingBold: string;
  reading: string;
  readingItalic: string;
  readingSemiBold: string;
  ui: string;
  uiMedium: string;
  uiSemiBold: string;
  uiBold: string;
}

export interface AppTheme {
  mode: ThemeMode;
  isDark: boolean;
  colors: Palette;
  fonts: ThemeFonts;
  getTrailAccent: (trailId: string, fallback?: string) => string;
}

/**
 * Identidade Visual "Terra, Linho e Luz" — Modo Claro (Pergaminho)
 */
const PERGAMINHO_LIGHT: Palette = {
  bg: '#F7F2E8',
  surface: '#FBF8F2',
  surfaceMuted: '#EFE7D8',
  border: '#D8CCBA',
  text: '#2C221B',
  textMuted: '#615043',
  primary: '#6E4730',
  primaryShadow: '#4E3120',
  primarySoft: '#EFE7D8',
  primaryOn: '#FBF8F2',
  success: '#4D5E3C',
  successShadow: '#3A472D',
  successSoft: '#E5ECDC',
  successOn: '#FBF8F2',
  warning: '#8F651D',
  warningSoft: '#F5EBD3',
  error: '#943F2C',
  errorShadow: '#6F2E20',
  errorSoft: '#F4E4DF',
  streak: '#B34B24',
  streakSoft: '#F6E5DB',
  freeze: '#3E5E6B',
  freezeSoft: '#E2ECEF',
  xp: '#8C6218',
  xpBar: '#C89B54',
  xpSoft: '#F5ECD7',
  seasonal: '#3F523D',
  seasonalShadow: '#2D3B2C',
  seasonalSoft: '#EAEFE6',
  seasonalOn: '#FBF8F2',
  locked: '#DDD2C1',
  lockedShadow: '#C5B7A2',
  lockedText: '#847463',
  nodeCompletedBg: '#566146',
  nodeCompletedShadow: '#3D4631',
  nodeCompletedText: '#FBF8F2',
  nodeCurrentRing: 'rgba(200, 155, 84, 0.35)',
  christAccent: '#8A3528',
  gold: '#C89B54',
  trailLinePending: '#D2C5B1',
  trailLineDone: '#6F7C5D',
  shadowColor: 'rgba(44, 34, 27, 0.14)',
};

/**
 * Identidade Visual "Terra, Linho e Luz" — Modo Escuro (Vigília)
 */
const VIGILIA_DARK: Palette = {
  bg: '#1A1512',
  surface: '#251E19',
  surfaceMuted: '#14100D',
  border: '#3A3028',
  text: '#EAE1D3',
  textMuted: '#B6A695',
  primary: '#C99D6F',
  primaryShadow: '#96704B',
  primarySoft: '#2E241C',
  primaryOn: '#1A1512',
  success: '#99B37D',
  successShadow: '#667553',
  successSoft: '#222A1C',
  successOn: '#1A1512',
  warning: '#E0B467',
  warningSoft: '#302617',
  error: '#E0917B',
  errorShadow: '#A86250',
  errorSoft: '#33201B',
  streak: '#EA8B57',
  streakSoft: '#332118',
  freeze: '#93B8C6',
  freezeSoft: '#1E2A30',
  xp: '#E2B96D',
  xpBar: '#D8B06E',
  xpSoft: '#2E2518',
  seasonal: '#8BA687',
  seasonalShadow: '#62785F',
  seasonalSoft: '#20291F',
  seasonalOn: '#1A1512',
  locked: '#2C241E',
  lockedShadow: '#1E1814',
  lockedText: '#786859',
  nodeCompletedBg: '#8EA076',
  nodeCompletedShadow: '#667553',
  nodeCompletedText: '#1A1512',
  nodeCurrentRing: 'rgba(216, 176, 110, 0.35)',
  christAccent: '#E08E79',
  gold: '#D8B06E',
  trailLinePending: '#3A3028',
  trailLineDone: '#8EA076',
  shadowColor: 'rgba(0, 0, 0, 0.45)',
};

const THEME_FONTS: ThemeFonts = {
  heading: 'Lora_500Medium',
  headingSemiBold: 'Lora_600SemiBold',
  headingBold: 'Lora_700Bold',
  reading: 'Literata_400Regular',
  readingItalic: 'Literata_400Regular_Italic',
  readingSemiBold: 'Literata_600SemiBold',
  ui: 'Inter_400Regular',
  uiMedium: 'Inter_500Medium',
  uiSemiBold: 'Inter_600SemiBold',
  uiBold: 'Inter_700Bold',
};

const TRAIL_THEMES: Record<string, { light: string; dark: string }> = {
  'quem-e-jesus-joao': { light: '#6E4730', dark: '#C99D6F' },
  'antigo-testamento': { light: '#8A5E2E', dark: '#D4A46A' },
  'salmos-e-profetas': { light: '#535E45', dark: '#95A67E' },
  'atos-jesus-na-igreja': { light: '#475D66', dark: '#8EB0BD' },
  'atos-e-epistolas': { light: '#475D66', dark: '#8EB0BD' },
  'pascoa-7-dias': { light: '#7D3530', dark: '#D4827C' },
  'advento-promessa-cumprida': { light: '#3F523D', dark: '#8BA687' },
  'proverbios-sabedoria-diaria': { light: '#6A6242', dark: '#C4BA8A' },
  'ano-novo': { light: '#6A6242', dark: '#C4BA8A' },
};

function isDarkHexColor(hex: string): boolean {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return false;
  const r = Number.parseInt(clean.slice(0, 2), 16);
  const g = Number.parseInt(clean.slice(2, 4), 16);
  const b = Number.parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance < 0.48;
}

export function useAppTheme(): AppTheme {
  const systemScheme = useColorScheme();
  const mode = useAppStore((s) => s.settings.theme_mode);

  const isDark = mode === 'system' ? systemScheme === 'dark' : mode === 'dark';
  const colors = isDark ? VIGILIA_DARK : PERGAMINHO_LIGHT;

  return {
    mode,
    isDark,
    colors,
    fonts: THEME_FONTS,
    getTrailAccent: (trailId: string, fallback?: string) => {
      const mapped = TRAIL_THEMES[trailId];
      if (mapped) return isDark ? mapped.dark : mapped.light;
      if (fallback && isDark && isDarkHexColor(fallback)) {
        return colors.primary;
      }
      return fallback ?? colors.primary;
    },
  };
}

export function usePalette(): Palette {
  return useAppTheme().colors;
}
