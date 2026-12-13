/**
 * AGROGB — SOLAR LIGHT THEME (ALTO CONTRASTE PARA CAMPO SOB SOL FORTE)
 * contrastLevel: 1.0 — separacao reforcada fundo/card (#F8FAFC / #FFFFFF),
 * bordas nitidas (outline/outlineVariant), tipografia WCAG AAA (>= 7:1)
 * e hero verde-floresta #166534 -> #114226 -> #0D1B14 com acao #15803D.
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

export const SOLAR_HEADER_GRADIENT = HERO_FOREST_GRADIENT;
export const SOLAR_HERO_GRADIENT_DUO = HERO_FOREST_GRADIENT_DUO;

const colors = buildThemeContract({
    // Superficies canonicas (separacao reforcada para sol forte)
    surface: neutralsLight.n100,
    surfaceContainerLowest: neutralsLight.n100,
    surfaceContainerLow: neutralsLight.n96,
    surfaceContainer: neutralsLight.n90,
    surfaceContainerHigh: neutralsLight.n80,
    surfaceContainerHighest: neutralsLight.n100,
    background: neutralsLight.n96,

    // Texto e bordas canonicas (WCAG AAA >= 7:1 em textos principais e secundarios)
    onSurface: neutralsDark.n0,
    onSurfaceVariant: neutralsDark.n35,
    outline: neutralsDark.n50,
    outlineVariant: neutralsLight.n70,
    textMuted: neutralsDark.n40,
    textLight: neutralsDark.n50,
    footerTagline: neutralsLight.n70,

    // Marca e acao canonicas
    primary: brandGreen.t40,
    onPrimary: neutralsLight.n100,
    primaryContainer: brandGreen.t95,
    onPrimaryContainer: brandGreen.t10,
    primaryDark: brandGreen.t30,
    accent: brandGreen.t60,
    buttonGradient: [brandGreen.t30, brandGreen.t40],

    // Status estendidos canonicos (alto contraste para leitura em campo)
    error: semanticStatus.error.mainSolar,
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

    info: semanticStatus.info.mainSolar,
    onInfo: semanticStatus.info.onMain,
    infoContainer: semanticStatus.info.container,
    onInfoContainer: semanticStatus.info.onContainer,
    blueGlow: semanticStatus.info.glow,

    // Overrides especificos de componentes e overlays
    bgGradient: [neutralsLight.n96, neutralsLight.n80],
    cardKPI: neutralsLight.n100,
    cardMenu: neutralsLight.n100,
    inputBorder: neutralsLight.n60,
    borderFocus: brandGreen.t40,
    glowBorder: 'rgba(21, 128, 61, 0.22)',
    glowBorderStrong: 'rgba(21, 128, 61, 0.40)',
    buttonDisabledBg: neutralsLight.n80,
    buttonDisabledText: neutralsDark.n40,
    hideBtnBg: neutralsLight.n80,
    hideBtnText: neutralsDark.n12,
    trustBg: brandGreen.t99,
    trustBorder: semanticStatus.success.lightBorder,
    trustText: semanticStatus.success.trustTextLight,
    logoGlow: 'rgba(34, 197, 94, 0.14)',
    modalOverlay: 'rgba(2, 6, 23, 0.60)',
    shadow: 'rgba(2, 6, 23, 0.14)',
    headerGradient: SOLAR_HEADER_GRADIENT,
    heroGradientDuo: SOLAR_HERO_GRADIENT_DUO,
});

export const SolarLightTheme = {
    id: 'solar',
    mode: 'solar',
    name: 'Solar (Alto Contraste)',
    dark: false,
    contrastLevel: 1.0,
    colors,
    metrics: BASE_METRICS,
    spacing: BASE_SPACING,
    touchTarget: BASE_TOUCH_TARGET,
    inputs: buildThemeInputs(neutralsLight.n60, brandGreen.t40),
    typography: buildThemeTypography(neutralsDark.n0, neutralsDark.n35),
};

export default SolarLightTheme;
