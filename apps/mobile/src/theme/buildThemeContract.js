/**
 * AGROGB — CONTRATO CANONICO MATERIAL 3 + MAPA UNICO DE ALIASES LEGADOS
 * Recebe tokens canonicos de um tema e monta o objeto `colors` fechado,
 * garantindo 100% de paridade entre `light`, `solar` e `dark` e zero vazamentos.
 */

import { brandGreen, neutralsDark, neutralsLight, semanticStatus } from './themePalette';

export const HERO_FOREST_GRADIENT = [
    brandGreen.heroStart,
    brandGreen.heroMid,
    brandGreen.heroEnd,
];

export const HERO_FOREST_GRADIENT_DUO = [
    brandGreen.heroStart,
    brandGreen.heroEnd,
];

// Invariante obrigatoria: inputs sempre em alto contraste para leitura em campo
export const INPUT_HIGH_CONTRAST_LOCK = Object.freeze({
    inputBg: neutralsLight.n100,
    bgInput: neutralsLight.n100,
    inputBackground: neutralsLight.n100,
    inputText: neutralsDark.n12,
    textInput: neutralsDark.n12,
    placeholder: neutralsDark.n50,
    textPlaceholder: neutralsDark.n50,
});

export const BASE_METRICS = Object.freeze({
    radius: 14,
    cardRadius: 18,
    heroRadius: 26,
    inputHeight: 52,
    buttonHeight: 52,
    minTouchTarget: 48,
    touchTargetSize: 48,
    inputFontSize: 16,
    minFontSize: 16,
});

export const BASE_TOUCH_TARGET = Object.freeze({
    minWidth: 48,
    minHeight: 48,
});

export const BASE_SPACING = Object.freeze({
    xs: 4,
    sm: 8,
    md: 16,
    lg: 24,
    xl: 32,
});

/**
 * Monta o contrato fechado de `colors` (papeis canonicos M3 + todos os aliases legados).
 * Nenhuma chave legada do SolarLightTheme original pode ser removida ou ficar undefined.
 */
export function buildThemeContract(spec) {
    const {
        // Superficies canonicas
        surface,
        surfaceContainerLowest,
        surfaceContainerLow,
        surfaceContainer,
        surfaceContainerHigh,
        surfaceContainerHighest,
        background,

        // Texto e bordas canonicas
        onSurface,
        onSurfaceVariant,
        outline,
        outlineVariant,
        textMuted,
        textLight,
        footerTagline,

        // Marca e acao canonicas
        primary,
        onPrimary,
        primaryContainer,
        onPrimaryContainer,
        primaryDark,
        accent,
        buttonGradient,

        // Status estendidos canonicos
        error,
        onError,
        errorContainer,
        onErrorContainer,
        dangerSoftBg,
        dangerGradient,

        success,
        onSuccess,
        successContainer,
        onSuccessContainer,

        warning,
        onWarning,
        warningContainer,
        onWarningContainer,
        amberCardBg,
        amberCardBorder,
        warningDeep,

        info,
        onInfo,
        infoContainer,
        onInfoContainer,
        blueGlow,

        // Overrides especificos de componentes/hero/overlays
        bgGradient,
        cardKPI,
        cardMenu,
        inputBorder,
        borderFocus,
        glowBorder,
        glowBorderStrong,
        buttonDisabledBg,
        buttonDisabledText,
        hideBtnBg,
        hideBtnText,
        trustBg,
        trustBorder,
        trustText,
        logoGlow,
        modalOverlay,
        shadow,
        headerGradient = HERO_FOREST_GRADIENT,
        heroGradientDuo = HERO_FOREST_GRADIENT_DUO,
    } = spec;

    return {
        // ============================================================
        // 1. PAPEIS CANONICOS MATERIAL 3
        // ============================================================
        surface,
        surfaceContainerLowest,
        surfaceContainerLow,
        surfaceContainer,
        surfaceContainerHigh,
        surfaceContainerHighest,

        onSurface,
        onSurfaceVariant,
        outline,
        outlineVariant,

        primary,
        onPrimary,
        primaryContainer,
        onPrimaryContainer,

        error,
        onError,
        errorContainer,
        onErrorContainer,

        success,
        onSuccess,
        successContainer,
        onSuccessContainer,

        warning,
        onWarning,
        warningContainer,
        onWarningContainer,

        info,
        onInfo,
        infoContainer,
        onInfoContainer,

        // ============================================================
        // 2. CABECALHOS / HERO (VERDE-FLORESTA)
        // ============================================================
        headerGradient,
        heroGradient: headerGradient,
        heroGradientDuo,
        headerBg: headerGradient,
        headerGrad: headerGradient,
        heroStart: brandGreen.heroStart,
        heroMid: brandGreen.heroMid,
        heroEnd: brandGreen.heroEnd,
        heroLight: brandGreen.heroStart,
        heroMain: brandGreen.heroMid,
        heroDark: brandGreen.heroEnd,
        heroBgBase: brandGreen.heroBase,
        loginBg: brandGreen.heroEnd,
        primaryDeep: brandGreen.heroEnd,
        subStripBg: brandGreen.t20,
        subStripText: brandGreen.t99,
        subStripBorder: 'rgba(255, 255, 255, 0.08)',
        roleBadgeBg: 'rgba(255, 255, 255, 0.14)',
        roleBadgeText: brandGreen.t95,
        miniLogoGrad: [brandGreen.t60, brandGreen.t40],
        miniLogoBorder: 'rgba(134, 239, 172, 0.55)',
        syncPillBg: 'rgba(34, 197, 94, 0.16)',
        syncPillBorder: 'rgba(34, 197, 94, 0.45)',
        bellBadgeText: brandGreen.t10,

        // ============================================================
        // 3. HERO CLIMA & ATALHOS CIRCULARES
        // ============================================================
        weatherCardBg: 'rgba(255, 255, 255, 0.11)',
        weatherCardBorder: 'rgba(255, 255, 255, 0.20)',
        weatherIcoBg: 'rgba(251, 191, 36, 0.14)',
        weatherIcoBorder: 'rgba(251, 191, 36, 0.32)',
        weatherSun: semanticStatus.weather.sunAccent,
        weatherSub: brandGreen.t90,
        alertPillBg: 'rgba(245, 158, 11, 0.24)',
        alertPillBorder: 'rgba(251, 191, 36, 0.70)',
        alertPillText: semanticStatus.warning.container,
        circleBtnGrad: ['rgba(34, 197, 94, 0.36)', 'rgba(21, 128, 61, 0.28)'],
        circleBtnBorder: 'rgba(134, 239, 172, 0.58)',
        circleBtnAltGrad: ['rgba(255, 255, 255, 0.18)', 'rgba(255, 255, 255, 0.08)'],
        circleBtnAltBorder: 'rgba(255, 255, 255, 0.42)',
        drawerEditBg: 'rgba(255, 255, 255, 0.12)',
        drawerEditBorder: 'rgba(255, 255, 255, 0.22)',

        // ============================================================
        // 4. ALIASES LEGADOS — FUNDOS E SUPERFICIES
        // ============================================================
        bg: background,
        background,
        bodyBg: background,
        bgSec: surfaceContainerHigh,
        container: background,
        bgGradient,

        card: surface,
        cardBg: surface,
        bgCard: surface,
        modal: surfaceContainerHighest,
        cardKPI: cardKPI || surface,
        cardMenu: cardMenu || surface,
        cardAlt: surfaceContainerHigh,

        // ============================================================
        // 5. ALIASES LEGADOS — BORDAS
        // ============================================================
        border: outlineVariant,
        borderSubtle: outlineVariant,
        glassBorder: outlineVariant,
        glowBorder,
        glowBorderStrong,
        borderFocus: borderFocus || primary,

        // ============================================================
        // 6. ALIASES LEGADOS — MARCA / ACAO / DESTAQUE
        // ============================================================
        green: primary,
        greenPrimary: primary,
        primaryDark,
        greenDark: primaryDark,
        accent,
        active: accent,
        sync: accent,
        greenVibrant: accent,
        primaryGlow: accent,
        greenGlow: accent,
        glow: primary,
        glowSoft: accent,
        greenMint: brandGreen.t80,
        buttonGradient,

        // ============================================================
        // 7. ALIASES LEGADOS — TIPOGRAFIA
        // ============================================================
        textPrimary: onSurface,
        text: onSurface,
        textMain: onSurface,
        textDark: onSurface,
        textSecondary: onSurfaceVariant,
        textSub: onSurfaceVariant,
        textMuted,
        textLight,
        textOnPrimary: onPrimary,
        white: neutralsLight.n100,
        footerTagline,

        // ============================================================
        // 8. INPUTS (TRAVA DE ALTO CONTRASTE INVARIANTE)
        // ============================================================
        ...INPUT_HIGH_CONTRAST_LOCK,
        inputBorder,

        // ============================================================
        // 9. ALIASES LEGADOS — STATUS, FEEDBACK E SELO DE CONFIANCA
        // ============================================================
        amber: warning,
        amberBg: warningContainer,
        amberCardBg,
        amberCardBorder,
        warningDeep,

        danger: error,
        dangerBg: errorContainer,
        dangerSoftBg,
        dangerGradient,

        blue: info,
        blueGlow,
        icon: onSurfaceVariant,

        buttonDisabledBg,
        buttonDisabledText,
        hideBtnBg,
        hideBtnText,
        leafTagBg: primaryContainer,
        mintSoft: trustBg,
        mintBorder: trustBorder,
        trustBg,
        trustBorder,
        trustText,

        logoGlow,
        loginGlowInner: 'rgba(255, 255, 255, 0.12)',
        splashTrackBg: 'rgba(255, 255, 255, 0.12)',
        modalOverlay,
        shadow,
    };
}

export function buildThemeInputs(inputBorder, focusBorderColor) {
    return {
        backgroundColor: INPUT_HIGH_CONTRAST_LOCK.inputBg,
        color: INPUT_HIGH_CONTRAST_LOCK.inputText,
        placeholderTextColor: INPUT_HIGH_CONTRAST_LOCK.placeholder,
        borderColor: inputBorder,
        focusBorderColor,
        fontSize: BASE_METRICS.inputFontSize,
        height: BASE_METRICS.inputHeight,
        minHeight: BASE_METRICS.minTouchTarget,
        minWidth: BASE_METRICS.minTouchTarget,
        borderRadius: 12,
        paddingHorizontal: 14,
    };
}

export function buildThemeTypography(onSurface, onSurfaceVariant) {
    return {
        h1: { fontSize: 24, fontWeight: '800', color: onSurface },
        h2: { fontSize: 20, fontWeight: '700', color: onSurface },
        body: { fontSize: 16, fontWeight: '400', color: onSurface },
        label: { fontSize: 16, fontWeight: '600', color: onSurface },
        input: { fontSize: 16, fontWeight: '500', color: INPUT_HIGH_CONTRAST_LOCK.inputText },
        caption: { fontSize: 13, fontWeight: '600', color: onSurfaceVariant },
    };
}

export default buildThemeContract;
