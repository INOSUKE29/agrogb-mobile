import { useMemo } from 'react';
import { Platform } from 'react-native';
import {
  AGRO_COLORS,
  AGRO_GRADIENTS,
  AGRO_RADIUS,
  AGRO_SPACING,
  AGRO_SIZES,
  AGRO_TYPOGRAPHY,
  AGRO_TOKENS,
} from '@agrogb/ui';
import { useTheme } from '../../theme/ThemeContext';

export {
  AGRO_COLORS,
  AGRO_GRADIENTS,
  AGRO_RADIUS,
  AGRO_SPACING,
  AGRO_SIZES,
  AGRO_TYPOGRAPHY,
  AGRO_TOKENS,
};

/**
 * Constrói o mapa completo de tokens AGRO_COLORS reativo ao tema ativo (Light / Solar / Dark).
 * Preserva 100% das chaves legadas de AGRO_COLORS e garante contraste WCAG AA (>= 4.5:1)
 * e a trava de alto contraste nos campos de entrada (INPUT_HIGH_CONTRAST_LOCK).
 */
export function buildAgroColors(themeColors = {}, isDark = false) {
  if (isDark) {
    return {
      ...AGRO_COLORS,
      // Superfícies escuras sem vazamento claro
      background: '#0B1220',
      surface: '#1E293B',
      surfaceMuted: '#263348',
      surfaceSoft: '#162032',
      border: '#334155',
      divider: '#334155',
      borderInput: '#94A3B8',

      // Tipografia de alto contraste no escuro
      textPrimary: '#F8FAFC',
      textSecondary: '#CBD5E1',
      textBody: '#E2E8F0',
      textLabel: '#E2E8F0',
      textMuted: '#94A3B8',
      textOnDark: '#FFFFFF',
      textOnPrimary: themeColors?.onPrimary || '#052E16',
      heroSubtext: '#DCFCE7',
      forestDark: '#0D1B14',

      // Verde de marca luminoso (8.40:1 sobre #1E293B; pareado com #052E16 => 8.55:1)
      primary: themeColors?.primary || '#4ADE80',
      primaryBright: '#4ADE80',
      primaryDarkText: '#86EFAC',
      primarySoftBg: '#14532D',
      primarySoftBorder: '#166534',
      primarySoftBadge: '#14532D',

      // Status semânticos escuros (>= 4.5:1)
      amber: '#FBBF24',
      amberDark: '#FBBF24',
      amberBg: '#451A03',
      amberSoft: '#451A03',
      amberBorder: '#92400E',

      danger: '#F87171',
      onDanger: '#450A0A',
      dangerBg: '#450A0A',
      dangerBorder: '#991B1B',

      info: '#60A5FA',
      infoBg: '#172554',
      infoBorder: '#1E40AF',

      // Trava de alto contraste nos inputs (INPUT_HIGH_CONTRAST_LOCK)
      inputBg: '#FFFFFF',
      inputText: '#0F172A',
      inputPlaceholder: '#64748B',
    };
  }

  return {
    ...AGRO_COLORS,
    background: themeColors?.background || AGRO_COLORS.background,
    surface: themeColors?.surface || AGRO_COLORS.surface,
    border: themeColors?.border || AGRO_COLORS.border,
    textPrimary: themeColors?.textPrimary || AGRO_COLORS.textPrimary,
    textSecondary: themeColors?.textSecondary || AGRO_COLORS.textSecondary,
    primary: themeColors?.primary || AGRO_COLORS.primary,
    textOnPrimary: themeColors?.onPrimary || '#FFFFFF',
    onDanger: '#FFFFFF',
    inputBg: '#FFFFFF',
    inputText: '#0F172A',
    inputPlaceholder: '#64748B',
  };
}

/**
 * Hook reativo para substituir o uso estático de AGRO_COLORS nas telas e componentes.
 */
export function useAgroColors() {
  const { colors, isDark } = useTheme();
  return useMemo(() => buildAgroColors(colors, isDark), [colors, isDark]);
}

export const AGRO_SHADOWS = {
  card: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 10,
    },
    android: {
      elevation: 2,
    },
    default: {},
  }),
  floating: Platform.select({
    ios: {
      shadowColor: '#0F172A',
      shadowOffset: { width: 0, height: 8 },
      shadowOpacity: 0.16,
      shadowRadius: 16,
    },
    android: {
      elevation: 6,
    },
    default: {},
  }),
};
