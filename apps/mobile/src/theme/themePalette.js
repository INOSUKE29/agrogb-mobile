/**
 * AGROGB — PALETA TONAL PRIMITIVA (NORD + HCT)
 * Camada base pura (zero dependencias externas) organizada em 4 blocos:
 * 1. neutralsDark   — superficies do modo escuro e tipografia dos modos claros
 * 2. neutralsLight  — superficies dos modos claros e tipografia do modo escuro
 * 3. brandGreen     — escala tonal do verde oficial #15803D (T10..T99 + hero)
 * 4. semanticStatus — escalas de status, alertas climaticos e 5 estados de tela
 */

export const neutralsDark = Object.freeze({
    n0: '#020617',   // Preto profundo (tipografia AAA no Solar)
    n5: '#06111C',   // Fundo abissal dark (inicio do gradiente)
    n10: '#091829',  // Fundo base dark (surfaceContainerLowest / bg)
    n12: '#0F172A',  // Tipografia principal Light / inputText
    n15: '#102235',  // surfaceContainerLow dark / bgSec dark
    n18: '#142233',  // cardKPI dark
    n20: '#162336',  // surface / card principal dark
    n22: '#1A2B42',  // surfaceContainerHigh dark / cardAlt dark
    n25: '#1E324C',  // surfaceContainerHighest / modal dark
    n30: '#263B56',  // hideBtnBg / buttonDisabledBg dark
    n35: '#334155',  // Tipografia secundaria Solar / outlineVariant dark
    n40: '#475569',  // Tipografia secundaria Light / textMuted Solar
    n50: '#64748B',  // Placeholder / textMuted Light / outline Solar
});

export const neutralsLight = Object.freeze({
    n60: '#94A3B8',  // outline Light / textMuted dark
    n65: '#A7B8C8',  // textSub dark (alto contraste sobre n20)
    n70: '#CBD5E1',  // border Solar / inputBorder / onSurfaceVariant dark
    n80: '#E2E8F0',  // border Light / cardAlt Solar / bgSec Solar
    n85: '#EBF0F5',  // surfaceContainerHigh Light
    n90: '#F1F5F9',  // cardAlt Light / bgSec Light
    n94: '#F4F7FA',  // surfaceContainer Light
    n96: '#F8FAFC',  // bg Light & Solar / onSurface dark
    n100: '#FFFFFF', // card Light & Solar / inputBg / texto sobre escuros
});

export const brandGreen = Object.freeze({
    // Gradiente hero oficial verde-floresta (#166534 -> #114226 -> #0D1B14)
    heroStart: '#166534',
    heroMid: '#114226',
    heroEnd: '#0D1B14',
    heroBase: '#0B3B24',

    // Escala tonal HCT pre-calculada a partir de #15803D
    t10: '#052E16',  // onPrimary no Dark / onPrimaryContainer no Light & Solar
    t20: '#14532D',  // subStripBg / primaryContainer Dark
    t30: '#166534',  // primaryDark / inicio do hero
    t40: '#15803D',  // Verde oficial AgroGB (acao primaria Light & Solar, <= T49)
    t60: '#22C55E',  // Verde acento decorativo/sync (jamais pareado com #FFFFFF)
    t70: '#4ADE80',  // Acao primaria Dark (pareado exclusivamente com t10 #052E16)
    t80: '#86EFAC',  // greenMint / gradiente secundario Dark
    t90: '#BBF7D0',  // weatherSub / onPrimaryContainer Dark
    t95: '#DCFCE7',  // primaryContainer Light & Solar / leafTagBg Light & Solar
    t99: '#ECFDF5',  // trustBg Light & Solar / subStripText
});

export const semanticStatus = Object.freeze({
    success: Object.freeze({
        // Modos claros (<= T49 para suportar texto branco >= 4.5:1)
        main: '#15803D',
        onMain: '#FFFFFF',
        container: '#DCFCE7',
        onContainer: '#052E16',
        // Modo escuro (>= T70 com texto escuro >= 8:1)
        darkMain: '#4ADE80',
        darkOnMain: '#052E16',
        darkContainer: '#123524',
        darkOnContainer: '#BBF7D0',
        darkBorder: '#1E563B',
        lightBorder: '#A7F3D0',
        trustTextLight: '#065F46',
    }),
    warning: Object.freeze({
        // Modos claros (#B45309 garante >= 5.0:1 com #FFFFFF)
        main: '#B45309',
        onMain: '#FFFFFF',
        container: '#FEF3C7',
        onContainer: '#78350F',
        softLight: '#FFFBEB',
        borderLight: '#FDE68A',
        deep: '#92400E',
        // Modo escuro
        darkMain: '#FBBF24',
        darkOnMain: '#451A03',
        darkContainer: '#38230A',
        darkOnContainer: '#FEF3C7',
        darkSoft: '#2C1C08',
        darkBorder: '#78350F',
    }),
    error: Object.freeze({
        // Modos claros
        mainLight: '#DC2626',
        mainSolar: '#B91C1C',
        onMain: '#FFFFFF',
        container: '#FEE2E2',
        onContainer: '#7F1D1D',
        softLight: '#FEF2F2',
        // Modo escuro
        darkMain: '#F87171',
        darkOnMain: '#450A0A',
        darkContainer: '#3B1219',
        darkOnContainer: '#FECACA',
        darkSoft: '#2D0E14',
    }),
    info: Object.freeze({
        // Modos claros
        mainLight: '#2563EB',
        mainSolar: '#1D4ED8',
        onMain: '#FFFFFF',
        container: '#DBEAFE',
        onContainer: '#1E3A8A',
        glow: '#60A5FA',
        // Modo escuro
        darkMain: '#60A5FA',
        darkOnMain: '#0A192F',
        darkContainer: '#102847',
        darkOnContainer: '#DBEAFE',
    }),
    // Alertas climaticos agricolas (geada, sol quente, chuva forte, vento)
    weather: Object.freeze({
        frost: Object.freeze({ light: '#0369A1', dark: '#38BDF8', containerLight: '#E0F2FE', containerDark: '#0C2D48' }),
        heat: Object.freeze({ light: '#B45309', dark: '#FBBF24', containerLight: '#FEF3C7', containerDark: '#38230A' }),
        heavyRain: Object.freeze({ light: '#1D4ED8', dark: '#60A5FA', containerLight: '#DBEAFE', containerDark: '#102847' }),
        wind: Object.freeze({ light: '#475569', dark: '#CBD5E1', containerLight: '#F1F5F9', containerDark: '#1E324C' }),
        sunAccent: '#FBBF24',
    }),
    // 5 Estados canonicos de tela (Loading, Success, Empty, Error acionavel, Offline)
    screenStates: Object.freeze({
        loading: Object.freeze({ light: '#15803D', dark: '#4ADE80' }),
        success: Object.freeze({ light: '#15803D', dark: '#4ADE80' }),
        empty: Object.freeze({ light: '#64748B', dark: '#94A3B8' }),
        error: Object.freeze({ light: '#DC2626', dark: '#F87171' }),
        offline: Object.freeze({ light: '#B45309', dark: '#FBBF24' }),
    }),
});

export const themePalette = Object.freeze({
    neutralsDark,
    neutralsLight,
    brandGreen,
    semanticStatus,
});

export default themePalette;
