/**
 * AGROGB — SOLAR LIGHT THEME (ALTO CONTRASTE PARA CAMPO)
 * Identidade visual aprovada estilo App de Banco para leitura sob sol forte.
 * Mantém compatibilidade integral com todos os tokens legados do Design System.
 */

export const SOLAR_HEADER_GRADIENT = ['#166534', '#114226', '#0D1B14'];
export const SOLAR_HERO_GRADIENT_DUO = ['#166534', '#0D1B14'];

export const SolarLightTheme = {
    id: 'solar',
    mode: 'light',
    name: 'Alto Contraste (Campo)',
    dark: false,

    colors: {
        // --- CABEÇALHOS / HERO (VERDE-FLORESTA) ---
        headerGradient: SOLAR_HEADER_GRADIENT,
        heroGradient: SOLAR_HEADER_GRADIENT,
        heroGradientDuo: SOLAR_HERO_GRADIENT_DUO,
        headerBg: SOLAR_HEADER_GRADIENT,
        headerGrad: SOLAR_HEADER_GRADIENT,
        heroStart: '#166534',
        heroMid: '#114226',
        heroEnd: '#0D1B14',
        heroLight: '#166534',
        heroMain: '#114226',
        heroDark: '#0D1B14',
        heroBgBase: '#0B3B24',
        loginBg: '#0D1B14',
        primaryDeep: '#0D1B14',
        subStripBg: '#14532D',
        subStripText: '#ECFDF5',
        subStripBorder: 'rgba(255, 255, 255, 0.08)',
        roleBadgeBg: 'rgba(255, 255, 255, 0.14)',
        roleBadgeText: '#DCFCE7',
        miniLogoGrad: ['#22C55E', '#15803D'],
        miniLogoBorder: 'rgba(134, 239, 172, 0.55)',
        syncPillBg: 'rgba(34, 197, 94, 0.16)',
        syncPillBorder: 'rgba(34, 197, 94, 0.45)',
        bellBadgeText: '#052E16',

        // --- HERO CLIMA & ATALHOS CIRCULARES ---
        weatherCardBg: 'rgba(255, 255, 255, 0.11)',
        weatherCardBorder: 'rgba(255, 255, 255, 0.20)',
        weatherIcoBg: 'rgba(251, 191, 36, 0.14)',
        weatherIcoBorder: 'rgba(251, 191, 36, 0.32)',
        weatherSun: '#FBBF24',
        weatherSub: '#BBF7D0',
        alertPillBg: 'rgba(245, 158, 11, 0.24)',
        alertPillBorder: 'rgba(251, 191, 36, 0.70)',
        alertPillText: '#FEF3C7',
        circleBtnGrad: ['rgba(34, 197, 94, 0.36)', 'rgba(21, 128, 61, 0.28)'],
        circleBtnBorder: 'rgba(134, 239, 172, 0.58)',
        circleBtnAltGrad: ['rgba(255, 255, 255, 0.18)', 'rgba(255, 255, 255, 0.08)'],
        circleBtnAltBorder: 'rgba(255, 255, 255, 0.42)',
        drawerEditBg: 'rgba(255, 255, 255, 0.12)',
        drawerEditBorder: 'rgba(255, 255, 255, 0.22)',

        // --- FUNDO PRINCIPAL (CORPO ALTO CONTRASTE) ---
        bg: '#F8FAFC',
        background: '#F8FAFC',
        bodyBg: '#F8FAFC',
        bgSec: '#F1F5F9',
        container: '#F8FAFC',
        bgGradient: ['#F8FAFC', '#F1F5F9'],

        // --- CARDS / SUPERFÍCIES ---
        card: '#FFFFFF',
        cardBg: '#FFFFFF',
        bgCard: '#FFFFFF',
        surface: '#FFFFFF',
        modal: '#FFFFFF',
        cardKPI: '#FFFFFF',
        cardMenu: '#FFFFFF',
        cardAlt: '#F1F5F9',

        // --- BORDAS ---
        border: '#E2E8F0',
        borderSubtle: '#E2E8F0',
        glassBorder: '#E2E8F0',
        glowBorder: 'rgba(21, 128, 61, 0.14)',
        glowBorderStrong: 'rgba(21, 128, 61, 0.28)',
        borderFocus: '#15803D',

        // --- VERDE PRIMÁRIO (AÇÕES) & DESTAQUE / ATIVO / SYNC ---
        primary: '#15803D',
        green: '#15803D',
        greenPrimary: '#15803D',
        primaryDark: '#166534',
        greenDark: '#166534',
        accent: '#22C55E',
        active: '#22C55E',
        sync: '#22C55E',
        greenVibrant: '#22C55E',
        primaryGlow: '#22C55E',
        greenGlow: '#22C55E',
        glow: '#15803D',
        glowSoft: '#22C55E',
        greenMint: '#86EFAC',
        buttonGradient: ['#166534', '#15803D'],

        // --- TIPOGRAFIA SOBRE CLARO ---
        textPrimary: '#0F172A',
        text: '#0F172A',
        textMain: '#0F172A',
        textDark: '#0F172A',
        textSecondary: '#475569',
        textSub: '#475569',
        textMuted: '#64748B',
        textLight: '#94A3B8',
        textOnPrimary: '#FFFFFF',
        white: '#FFFFFF',
        footerTagline: '#CBD5E1',

        // --- INPUTS (ALTO CONTRASTE) ---
        inputBg: '#FFFFFF',
        bgInput: '#FFFFFF',
        inputBackground: '#FFFFFF',
        inputText: '#0F172A',
        textInput: '#0F172A',
        placeholder: '#64748B',
        textPlaceholder: '#64748B',
        inputBorder: '#CBD5E1',

        // --- STATUS, FEEDBACK E SELO DE CONFIANÇA ---
        success: '#22C55E',
        warning: '#D97706',
        amber: '#D97706',
        amberBg: '#FEF3C7',
        amberCardBg: '#FFFBEB',
        amberCardBorder: '#FDE68A',
        warningDeep: '#B45309',
        error: '#DC2626',
        danger: '#EF4444',
        dangerBg: '#FEE2E2',
        dangerSoftBg: '#FEF2F2',
        dangerGradient: ['#EF4444', '#DC2626'],
        info: '#2563EB',
        blue: '#2563EB',
        blueGlow: '#60A5FA',
        icon: '#475569',
        buttonDisabledBg: '#E2E8F0',
        buttonDisabledText: '#94A3B8',
        hideBtnBg: '#E2E8F0',
        hideBtnText: '#334155',
        leafTagBg: '#DCFCE7',
        trustBg: '#ECFDF5',
        trustBorder: '#A7F3D0',
        trustText: '#065F46',
        logoGlow: 'rgba(34, 197, 94, 0.12)',
        loginGlowInner: 'rgba(255, 255, 255, 0.12)',
        splashTrackBg: 'rgba(255, 255, 255, 0.12)',
        modalOverlay: 'rgba(15, 23, 42, 0.52)',
        shadow: 'rgba(15, 23, 42, 0.08)',
    },

    // --- MÉTRICAS DE ACESSIBILIDADE NO CAMPO (ADS #18) ---
    metrics: {
        radius: 14,
        cardRadius: 18,
        heroRadius: 26,
        inputHeight: 52,
        buttonHeight: 52,
        minTouchTarget: 48,
        touchTargetSize: 48,
        inputFontSize: 16,
        minFontSize: 16,
    },

    touchTarget: {
        minWidth: 48,
        minHeight: 48,
    },

    inputs: {
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        placeholderTextColor: '#64748B',
        borderColor: '#CBD5E1',
        focusBorderColor: '#15803D',
        fontSize: 16,
        height: 52,
        minHeight: 48,
        minWidth: 48,
        borderRadius: 12,
        paddingHorizontal: 14,
    },

    typography: {
        h1: { fontSize: 24, fontWeight: '800', color: '#0F172A' },
        h2: { fontSize: 20, fontWeight: '700', color: '#0F172A' },
        body: { fontSize: 16, fontWeight: '400', color: '#0F172A' },
        label: { fontSize: 16, fontWeight: '600', color: '#0F172A' },
        input: { fontSize: 16, fontWeight: '500', color: '#0F172A' },
        caption: { fontSize: 13, fontWeight: '600', color: '#475569' },
    },
};

export default SolarLightTheme;
