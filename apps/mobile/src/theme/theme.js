export const COLORS = {
  // Login e Verdes AgroGB
  loginBg: '#0D1B14',
  topStrip: '#051F12',
  subStrip: '#14532D',
  heroDark: '#072A19',
  heroMain: '#0B3B24',
  heroLight: '#0E4B2E',
  greenPrimary: '#15803D',
  greenVibrant: '#22C55E',
  greenMint: '#86EFAC',
  greenSoftBg: '#ECFDF5',
  greenSoftBorder: '#A7F3D0',
  amberBg: '#FEF3C7',
  amberIcon: '#D97706',

  // Superfícies Claras (Legibilidade sob sol forte)
  bodyBg: '#F4F7F5',
  cardBg: '#FFFFFF',
  borderSubtle: '#E2E8F0',
  borderInput: '#CBD5E1',

  // Tipografia Clara
  textPrimary: '#0F172A',
  textSecondary: '#334155',
  textMuted: '#64748B',
  textLightMuted: '#94A3B8',
  white: '#FFFFFF',

  // Tema Escuro (Configurações e Perfil)
  darkBg: '#0B111A',
  darkCard: '#141D2B',
  darkBorder: '#243044',
  darkDivider: '#1E293B',
  darkBtnBg: '#232F42',
  darkBtnBorder: '#334155',
  darkAccentBlue: '#60A5FA',
  darkText: '#F8FAFC',
  darkTextMuted: '#94A3B8',
  danger: '#F87171',
};

export const RADIUS = {
  sm: 12,
  md: 16,
  lg: 18,
  xl: 26,
  full: 999,
};

export const SHADOWS = {
  card: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  dock: {
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: -6 },
    shadowOpacity: 0.08,
    shadowRadius: 16,
    elevation: 10,
  },
  fab: {
    shadowColor: '#15803D',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 12,
    elevation: 8,
  },
};

export const APP_VERSION = `AgroGB • v${require('../../app.json')?.expo?.version || '1.2.1'}`;
