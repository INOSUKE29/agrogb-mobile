/**
 * AGROGB — THEME LIGHT (MODO CLARO EQUILIBRADO — INDOOR / ESCRITORIO)
 * contrastLevel: 0.0 — superficies e bordas mais suaves que o modo Solar,
 * preservando a identidade visual oficial e 100% de paridade de tokens.
 */

import { brandGreen, neutralsDark, neutralsLight, semanticStatus } from './themePalette';
import {
    BASE_METRICS,
    BASE_SPACING,
    BASE_TOUCH_TARGET,
    HERO_FOREST_GRADIENT,
    HERO_FOREST_GRADIENT_DUO,
    buildThemeContract,
    buildThemeInputs,
    buildThemeTypography,
} from './buildThemeContract';

const colors = buildThemeContract({
    // Superficies canonicas (modo claro equilibrado)
    surface: neutralsLight.n100,
    surfaceContainerLowest: neutralsLight.n100,
    surfaceContainerLow: neutralsLight.n96,
    surfaceContainer: neutralsLight.n94,
    surfaceContainerHigh: neutralsLight.n90,
    surfaceContainerHighest: neutralsLight.n100,
    background: neutralsLight.n96,

    // Texto e bordas canonicas (contraste AA/AAA equilibrado)
    onSurface: neutralsDark.n12,
    onSurfaceVariant: neutralsDark.n40,
    outline: neutralsLight.n60,
    outlineVariant: neutralsLight.n80,
    textMuted: neutralsDark.n50,
    textLight: neutralsLight.n60,
    footerTagline: neutralsLight.n70,

    // Marca e acao canonicas
    primary: brandGreen.t40,
    onPrimary: neutralsLight.n100,
    primaryContainer: brandGreen.t95,
    onPrimaryContainer: brandGreen.t10,
    primaryDark: brandGreen.t30,
    accent: brandGreen.t60,
    buttonGradient: [brandGreen.t30, brandGreen.t40],

    // Status estendidos canonicos (>= 4.5:1 em todos os pares)
    error: semanticStatus.error.mainLight,
    onError: semanticStatus.error.onMain,
    errorContainer: semanticStatus.error.container,
    onErrorContainer: semanticStatus.error.onContainer,
    dangerSoftBg: semanticStatus.error.softLight,
    dangerGradient: [semanticStatus.error.mainLight, semanticStatus.error.mainSolar],

    success: semanticStatus.success.main,
    onSuccess: semanticStatus.success.onMain,
    successContainer: semanticStatus.success.container,
    onSuccessContainer: semanticStatus.success.onContainer,

    warning: semanticStatus.warning.main,
    onWarning: semanticStatus.warning.onMain,
    warningContainer: semanticStatus.warning.container,
    onWarningContainer: semanticStatus.warning.onContainer,
    amberCardBg: semanticStatus.warning.softLight,
    amberCardBorder: semanticStatus.warning.borderLight,
    warningDeep: semanticStatus.warning.deep,

    info: semanticStatus.info.mainLight,
    onInfo: semanticStatus.info.onMain,
    infoContainer: semanticStatus.info.container,
    onInfoContainer: semanticStatus.info.onContainer,
    blueGlow: semanticStatus.info.glow,

    // Overrides especificos de componentes e overlays
    bgGradient: [neutralsLight.n96, neutralsLight.n90],
    cardKPI: neutralsLight.n100,
    cardMenu: neutralsLight.n100,
    inputBorder: neutralsLight.n70,
    borderFocus: brandGreen.t40,
    glowBorder: 'rgba(21, 128, 61, 0.14)',
    glowBorderStrong: 'rgba(21, 128, 61, 0.28)',
    buttonDisabledBg: neutralsLight.n80,
    buttonDisabledText: neutralsDark.n50,
    hideBtnBg: neutralsLight.n80,
    hideBtnText: neutralsDark.n35,
    trustBg: brandGreen.t99,
    trustBorder: semanticStatus.success.lightBorder,
    trustText: semanticStatus.success.trustTextLight,
    logoGlow: 'rgba(34, 197, 94, 0.12)',
    modalOverlay: 'rgba(15, 23, 42, 0.52)',
    shadow: 'rgba(15, 23, 42, 0.08)',
    headerGradient: HERO_FOREST_GRADIENT,
    heroGradientDuo: HERO_FOREST_GRADIENT_DUO,
});

export const themeLight = {
    id: 'light',
    mode: 'light',
    name: 'Claro (Equilibrado)',
    dark: false,
    contrastLevel: 0.0,
    colors,
    metrics: BASE_METRICS,
    spacing: BASE_SPACING,
    touchTarget: BASE_TOUCH_TARGET,
    inputs: buildThemeInputs(neutralsLight.n70, brandGreen.t40),
    typography: buildThemeTypography(neutralsDark.n12, neutralsDark.n40),
};

export default themeLight;
