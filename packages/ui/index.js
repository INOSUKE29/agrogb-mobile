/**
 * @agrogb/ui — Design Tokens Oficiais AgroGB (SolarLight + Brand Forest)
 * Extraídos diretamente de apps/mobile/mockups_design/mockups-Telas/telas-aprovadas
 * Compartilhados entre Mobile (React Native) e Desktop (Electron/React).
 */

const AGRO_COLORS = Object.freeze({
  // Marca & Hero Floresta
  forestDark: '#0D1B14',
  forestMid: '#14532D',
  forestHeroStart: '#166534',
  forestHeroEnd: '#0D1B14',
  primary: '#15803D',
  primaryBright: '#22C55E',
  primaryMint: '#86EFAC',
  primarySoftBg: '#ECFDF5',
  primarySoftBadge: '#DCFCE7',
  primarySoftBorder: '#A7F3D0',
  primaryDarkText: '#065F46',
  heroSubtext: '#BBF7D0',

  // Superfícies SolarLight (Alto Contraste sob Sol Forte)
  background: '#F8FAFC',
  surface: '#FFFFFF',
  surfaceMuted: '#F1F5F9',
  border: '#E2E8F0',
  borderInput: '#CBD5E1',
  divider: '#F1F5F9',

  // Tipografia
  textPrimary: '#0F172A',
  textLabel: '#1E293B',
  textBody: '#334155',
  textSecondary: '#475569',
  textMuted: '#64748B',
  textOnDark: '#FFFFFF',
  textOnDarkMuted: '#CBD5E1',

  // Semânticos (Alerta / Perigo / Info)
  amber: '#D97706',
  amberDark: '#B45309',
  amberBg: '#FFFBEB',
  amberSoft: '#FEF3C7',
  amberBorder: '#FDE68A',
  danger: '#DC2626',
  dangerBg: '#FEF2F2',
  dangerBorder: '#FECACA',
  info: '#0284C7',
  infoBg: '#F0F9FF',
});

const AGRO_GRADIENTS = Object.freeze({
  hero: ['#166534', '#0D1B14'],
  fab: ['#22C55E', '#15803D'],
  circleAction: ['rgba(34,197,94,0.36)', 'rgba(21,128,61,0.28)'],
});

const AGRO_RADIUS = Object.freeze({
  sm: 10,
  input: 12,
  button: 12,
  md: 14,
  card: 18,
  tile: 18,
  drawer: 24,
  sheet: 26,
  pill: 999,
});

const AGRO_SPACING = Object.freeze({
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  screenX: 18,
  xl: 20,
  xxl: 26,
});

const AGRO_SIZES = Object.freeze({
  minTouchTarget: 48,
  buttonHeight: 52,
  inputHeight: 50,
  circleAction: 64,
  serviceTile: 64,
  fabSize: 56,
  avatarHeader: 42,
  avatarDrawer: 48,
});

const AGRO_TYPOGRAPHY = Object.freeze({
  heroTitle: 22,
  headerTitle: 18,
  sectionTitle: 16,
  input: 16,
  button: 16,
  cardTitle: 15,
  body: 14,
  label: 13,
  caption: 12,
  badge: 11,
});

const AGRO_TOKENS = Object.freeze({
  colors: AGRO_COLORS,
  gradients: AGRO_GRADIENTS,
  radius: AGRO_RADIUS,
  spacing: AGRO_SPACING,
  sizes: AGRO_SIZES,
  typography: AGRO_TYPOGRAPHY,
});

module.exports = {
  AGRO_COLORS,
  AGRO_GRADIENTS,
  AGRO_RADIUS,
  AGRO_SPACING,
  AGRO_SIZES,
  AGRO_TYPOGRAPHY,
  AGRO_TOKENS,
};
