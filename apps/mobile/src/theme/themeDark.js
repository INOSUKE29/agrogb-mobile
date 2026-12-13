/**
 * AGROGB — THEME DARK (MODO NOTURNO / GALPAO SEM VAZAMENTOS)
 * Todos os ~100 tokens derivados de superficies escuras proprias via buildThemeContract.
 * Verdes luminosos (>= T70) pareados exclusivamente com texto escuro (#052E16, >= 8.9:1).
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
    // Superficies canonicas escuras (zero hex claro vazado)
    surface: neutralsDark.n20,
    surfaceContainerLowest: neutralsDark.n10,
    surfaceContainerLow: neutralsDark.n15,
    surfaceContainer: neutralsDark.n20,
    surfaceContainerHigh: neutralsDark.n22,
    surfaceContainerHighest: neutralsDark.n25,
    background: neutralsDark.n10,

    // Texto e bordas canonicas
    onSurface: neutralsLight.n96,
    onSurfaceVariant: neutralsLight.n70,
    outline: neutralsDark.n50,
    outlineVariant: neutralsDark.n35,
    textMuted: neutralsLight.n60,
    textLight: neutralsLight.n65,
    footerTagline: neutralsLight.n60,

    // Marca e acao canonicas (verde T70 #4ADE80 pareado com onPrimary escuro #052E16)
    primary: brandGreen.t70,
    onPrimary: brandGreen.t10,
    primaryContainer: brandGreen.t20,
    onPrimaryContainer: brandGreen.t95,
    primaryDark: brandGreen.t40,
    accent: brandGreen.t70,
    buttonGradient: [brandGreen.t70, brandGreen.t80],

    // Status estendidos canonicos (containers escuros, contraste >= 4.5:1)
    error: semanticStatus.error.darkMain,
    onError: semanticStatus.error.darkOnMain,
    errorContainer: semanticStatus.error.darkContainer,
    onErrorContainer: semanticStatus.error.darkOnContainer,
    dangerSoftBg: semanticStatus.error.darkSoft,
    dangerGradient: [semanticStatus.error.mainLight, semanticStatus.error.mainSolar],

    success: semanticStatus.success.darkMain,
    onSuccess: semanticStatus.success.darkOnMain,
    successContainer: semanticStatus.success.darkContainer,
    onSuccessContainer: semanticStatus.success.darkOnContainer,

    warning: semanticStatus.warning.darkMain,
    onWarning: semanticStatus.warning.darkOnMain,
    warningContainer: semanticStatus.warning.darkContainer,
    onWarningContainer: semanticStatus.warning.darkOnContainer,
    amberCardBg: semanticStatus.warning.darkSoft,
    amberCardBorder: semanticStatus.warning.darkBorder,
    warningDeep: semanticStatus.warning.darkMain,

    info: semanticStatus.info.darkMain,
    onInfo: semanticStatus.info.darkOnMain,
    infoContainer: semanticStatus.info.darkContainer,
    onInfoContainer: semanticStatus.info.darkOnContainer,
    blueGlow: semanticStatus.info.darkMain,

    // Overrides especificos de componentes e overlays escuros
    bgGradient: [neutralsDark.n5, neutralsDark.n10, neutralsDark.n15],
    cardKPI: neutralsDark.n18,
    cardMenu: neutralsDark.n20,
    inputBorder: neutralsLight.n60,
    borderFocus: brandGreen.t70,
    glowBorder: 'rgba(74, 222, 128, 0.22)',
    glowBorderStrong: 'rgba(74, 222, 128, 0.42)',
    buttonDisabledBg: neutralsDark.n30,
    buttonDisabledText: neutralsLight.n60,
    hideBtnBg: neutralsDark.n30,
    hideBtnText: neutralsLight.n80,
    trustBg: semanticStatus.success.darkContainer,
    trustBorder: semanticStatus.success.darkBorder,
    trustText: semanticStatus.success.darkOnContainer,
    logoGlow: 'rgba(74, 222, 128, 0.16)',
    modalOverlay: 'rgba(2, 6, 23, 0.72)',
    shadow: 'rgba(0, 0, 0, 0.6)',
    headerGradient: HERO_FOREST_GRADIENT,
    heroGradientDuo: HERO_FOREST_GRADIENT_DUO,
});

export const themeDark = {
    id: 'dark',
    mode: 'dark',
    name: 'Escuro (Noturno)',
    dark: true,
    contrastLevel: 0.0,
    colors,
    metrics: BASE_METRICS,
    spacing: BASE_SPACING,
    touchTarget: BASE_TOUCH_TARGET,
    inputs: buildThemeInputs(neutralsLight.n60, brandGreen.t70),
    typography: buildThemeTypography(neutralsLight.n96, neutralsLight.n70),
};

export default themeDark;
