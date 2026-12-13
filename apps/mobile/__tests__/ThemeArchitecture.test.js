import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { render, waitFor, fireEvent } from '@testing-library/react-native';
import { ThemeProvider, useTheme, FONT_SCALE_MULTIPLIERS } from '../src/theme/ThemeContext';
import { themeLight } from '../src/theme/themeLight';
import { SolarLightTheme } from '../src/theme/SolarLightTheme';
import { themeDark } from '../src/theme/themeDark';
import { themePalette } from '../src/theme/themePalette';
import { getAppSettings, updateAppSetting } from '../src/database/database';

jest.mock('../src/database/database', () => ({
    getAppSettings: jest.fn(() => Promise.resolve({})),
    updateAppSetting: jest.fn(() => Promise.resolve()),
}));

// ============================================================
// FUNCOES PURAS DE LUMINANCIA RELATIVA E CONTRASTE WCAG 2.1
// ============================================================

function parseHexToRgb(hex) {
    if (typeof hex !== 'string' || !/^#([0-9A-Fa-f]{6})$/.test(hex)) {
        throw new Error(`Hex invalido para calculo WCAG: ${String(hex)}`);
    }
    const clean = hex.slice(1);
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
    };
}

function linearizeChannel(channel255) {
    const srgb = channel255 / 255;
    return srgb <= 0.03928 ? srgb / 12.92 : Math.pow((srgb + 0.055) / 1.055, 2.4);
}

function getRelativeLuminance(hex) {
    const { r, g, b } = parseHexToRgb(hex);
    return (
        0.2126 * linearizeChannel(r) +
        0.7152 * linearizeChannel(g) +
        0.0722 * linearizeChannel(b)
    );
}

function getContrastRatio(hexA, hexB) {
    const lumA = getRelativeLuminance(hexA);
    const lumB = getRelativeLuminance(hexB);
    const lighter = Math.max(lumA, lumB);
    const darker = Math.min(lumA, lumB);
    return (lighter + 0.05) / (darker + 0.05);
}

// ============================================================
// CONTRATO DE CHAVES LEGADAS OBRIGATORIAS DO SOLARLIGHTTHEME
// ============================================================

const REQUIRED_LEGACY_KEYS = [
    'headerGradient', 'heroGradient', 'heroGradientDuo', 'headerBg', 'headerGrad',
    'heroStart', 'heroMid', 'heroEnd', 'heroLight', 'heroMain', 'heroDark',
    'heroBgBase', 'loginBg', 'primaryDeep', 'subStripBg', 'subStripText',
    'subStripBorder', 'roleBadgeBg', 'roleBadgeText', 'miniLogoGrad',
    'miniLogoBorder', 'syncPillBg', 'syncPillBorder', 'bellBadgeText',
    'weatherCardBg', 'weatherCardBorder', 'weatherIcoBg', 'weatherIcoBorder',
    'weatherSun', 'weatherSub', 'alertPillBg', 'alertPillBorder', 'alertPillText',
    'circleBtnGrad', 'circleBtnBorder', 'circleBtnAltGrad', 'circleBtnAltBorder',
    'drawerEditBg', 'drawerEditBorder',
    'bg', 'background', 'bodyBg', 'bgSec', 'container', 'bgGradient',
    'card', 'cardBg', 'bgCard', 'surface', 'modal', 'cardKPI', 'cardMenu', 'cardAlt',
    'border', 'borderSubtle', 'glassBorder', 'glowBorder', 'glowBorderStrong', 'borderFocus',
    'primary', 'green', 'greenPrimary', 'primaryDark', 'greenDark', 'accent',
    'active', 'sync', 'greenVibrant', 'primaryGlow', 'greenGlow', 'glow',
    'glowSoft', 'greenMint', 'buttonGradient',
    'textPrimary', 'text', 'textMain', 'textDark', 'textSecondary', 'textSub',
    'textMuted', 'textLight', 'textOnPrimary', 'white', 'footerTagline',
    'inputBg', 'bgInput', 'inputBackground', 'inputText', 'textInput',
    'placeholder', 'textPlaceholder', 'inputBorder',
    'success', 'warning', 'amber', 'amberBg', 'amberCardBg', 'amberCardBorder',
    'warningDeep', 'error', 'danger', 'dangerBg', 'dangerSoftBg', 'dangerGradient',
    'info', 'blue', 'blueGlow', 'icon', 'buttonDisabledBg', 'buttonDisabledText',
    'hideBtnBg', 'hideBtnText', 'leafTagBg', 'trustBg', 'trustBorder', 'trustText',
    'logoGlow', 'loginGlowInner', 'splashTrackBg', 'modalOverlay', 'shadow',
];

const REQUIRED_CANONICAL_KEYS = [
    'surface', 'surfaceContainerLowest', 'surfaceContainerLow',
    'surfaceContainer', 'surfaceContainerHigh', 'surfaceContainerHighest',
    'onSurface', 'onSurfaceVariant', 'outline', 'outlineVariant',
    'primary', 'onPrimary', 'primaryContainer', 'onPrimaryContainer',
    'error', 'onError', 'errorContainer', 'onErrorContainer',
    'success', 'onSuccess', 'successContainer', 'onSuccessContainer',
    'warning', 'onWarning', 'warningContainer', 'onWarningContainer',
    'info', 'onInfo', 'infoContainer', 'onInfoContainer',
];

const ALL_THEMES = [
    { name: 'light', theme: themeLight },
    { name: 'solar', theme: SolarLightTheme },
    { name: 'dark', theme: themeDark },
];

function ArchitectureProbe() {
    const {
        mode,
        contrastLevel,
        colors,
        inputs,
        metrics,
        fontScale,
        fontScaleMultiplier,
        setTheme,
        setFontScale,
    } = useTheme();

    return (
        <>
            <Text testID="mode">{mode}</Text>
            <Text testID="contrastLevel">{String(contrastLevel)}</Text>
            <Text testID="border">{colors.border}</Text>
            <Text testID="outline">{colors.outline}</Text>
            <Text testID="onSurface">{colors.onSurface}</Text>
            <Text testID="cardAlt">{colors.cardAlt}</Text>
            <Text testID="inputLock">
                {`${colors.inputBg}|${colors.inputText}|${colors.placeholder}|${inputs.fontSize}|${metrics.minTouchTarget}`}
            </Text>
            <Text testID="fontScale">{`${fontScale}|${fontScaleMultiplier}`}</Text>
            <TouchableOpacity testID="btn-light" onPress={() => setTheme('light')}>
                <Text>Light</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="btn-solar" onPress={() => setTheme('solar')}>
                <Text>Solar</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="btn-dark" onPress={() => setTheme('dark')}>
                <Text>Dark</Text>
            </TouchableOpacity>
            <TouchableOpacity testID="btn-font-large" onPress={() => setFontScale('large')}>
                <Text>FontLarge</Text>
            </TouchableOpacity>
        </>
    );
}

jest.setTimeout(15000);

describe('Theme Architecture — Paleta Tonal, Paridade 100% e Contraste WCAG 2.1', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        getAppSettings.mockResolvedValue({});
    });

    it('organiza themePalette em exatamente 4 blocos primitivos', () => {
        expect(Object.keys(themePalette).sort()).toEqual([
            'brandGreen',
            'neutralsDark',
            'neutralsLight',
            'semanticStatus',
        ]);
    });

    it('garante paridade 100% de chaves em colors entre light, solar e dark sem tokens undefined', () => {
        const lightKeys = Object.keys(themeLight.colors).sort();
        const solarKeys = Object.keys(SolarLightTheme.colors).sort();
        const darkKeys = Object.keys(themeDark.colors).sort();

        expect(solarKeys).toEqual(lightKeys);
        expect(darkKeys).toEqual(lightKeys);

        ALL_THEMES.forEach(({ name, theme }) => {
            REQUIRED_LEGACY_KEYS.forEach((key) => {
                expect(theme.colors[key]).toBeDefined();
            });
            REQUIRED_CANONICAL_KEYS.forEach((key) => {
                expect(theme.colors[key]).toBeDefined();
            });
            Object.entries(theme.colors).forEach(([key, value]) => {
                expect({ theme: name, key, defined: value !== undefined && value !== null }).toEqual({
                    theme: name,
                    key,
                    defined: true,
                });
            });
        });
    });

    it('separa light (contrastLevel 0.0) e solar (contrastLevel 1.0) com diferencas reais de superficies, bordas e tipografia', () => {
        expect(themeLight.contrastLevel).toBe(0.0);
        expect(SolarLightTheme.contrastLevel).toBe(1.0);
        expect(themeLight.colors).not.toEqual(SolarLightTheme.colors);
        expect(themeLight.colors.border).not.toBe(SolarLightTheme.colors.border);
        expect(themeLight.colors.outline).not.toBe(SolarLightTheme.colors.outline);
        expect(themeLight.colors.cardAlt).not.toBe(SolarLightTheme.colors.cardAlt);
        expect(themeLight.colors.onSurface).not.toBe(SolarLightTheme.colors.onSurface);
    });

    it('impede qualquer vazamento de fundo claro (L > 0.35) nos tokens criticos de superficie/alerta do dark mode', () => {
        const criticalDarkBackgrounds = [
            'cardAlt',
            'bgSec',
            'modal',
            'amberBg',
            'dangerBg',
            'trustBg',
            'leafTagBg',
            'hideBtnBg',
            'buttonDisabledBg',
        ];

        criticalDarkBackgrounds.forEach((token) => {
            const hex = themeDark.colors[token];
            const lum = getRelativeLuminance(hex);
            expect({ token, hex, isDark: lum <= 0.35 }).toEqual({
                token,
                hex,
                isDark: true,
            });
        });
    });

    it('garante contraste WCAG >= 4.5:1 em todos os pares canonicos nos 3 temas e >= 7.0:1 em surface/onSurface no solar', () => {
        const canonicalPairs = [
            ['primary', 'onPrimary'],
            ['primaryContainer', 'onPrimaryContainer'],
            ['surface', 'onSurface'],
            ['surface', 'onSurfaceVariant'],
            ['error', 'onError'],
            ['errorContainer', 'onErrorContainer'],
            ['success', 'onSuccess'],
            ['successContainer', 'onSuccessContainer'],
            ['warning', 'onWarning'],
            ['warningContainer', 'onWarningContainer'],
            ['info', 'onInfo'],
            ['infoContainer', 'onInfoContainer'],
        ];

        ALL_THEMES.forEach(({ name, theme }) => {
            canonicalPairs.forEach(([bgKey, fgKey]) => {
                const ratio = getContrastRatio(theme.colors[bgKey], theme.colors[fgKey]);
                expect({
                    theme: name,
                    pair: `${bgKey}/${fgKey}`,
                    passesAA: ratio >= 4.5,
                    ratio: Number(ratio.toFixed(2)),
                }).toEqual({
                    theme: name,
                    pair: `${bgKey}/${fgKey}`,
                    passesAA: true,
                    ratio: Number(ratio.toFixed(2)),
                });
            });
        });

        const solarSurfaceRatio = getContrastRatio(
            SolarLightTheme.colors.surface,
            SolarLightTheme.colors.onSurface
        );
        expect(solarSurfaceRatio).toBeGreaterThanOrEqual(7.0);
    });

    it('proibe qualquer verde vibrante (#18B34A, #19B34A, #22C55E, #2BD76D) pareado com texto branco (#FFFFFF)', () => {
        const vibrantGreens = ['#18B34A', '#19B34A', '#22C55E', '#2BD76D'];

        ALL_THEMES.forEach(({ theme }) => {
            const { colors } = theme;
            const pairsWithText = [
                [colors.primary, colors.onPrimary],
                [colors.primary, colors.textOnPrimary],
                [colors.success, colors.onSuccess],
                ...(Array.isArray(colors.buttonGradient)
                    ? colors.buttonGradient.map((stop) => [stop, colors.onPrimary])
                    : []),
                ...(Array.isArray(colors.headerGradient)
                    ? colors.headerGradient.map((stop) => [stop, colors.white])
                    : []),
            ];

            pairsWithText.forEach(([bgHex, fgHex]) => {
                const bgUpper = String(bgHex).toUpperCase();
                const fgUpper = String(fgHex).toUpperCase();
                const isForbiddenPair = vibrantGreens.includes(bgUpper) && fgUpper === '#FFFFFF';
                expect(isForbiddenPair).toBe(false);
            });
        });
    });

    it('resolve separadamente light, solar e dark no ThemeContext preservando trava de inputs e fontScale', async () => {
        const { getByTestId } = render(
            <ThemeProvider>
                <ArchitectureProbe />
            </ThemeProvider>
        );

        await waitFor(() => {
            expect(getByTestId('mode').props.children).toBe('light');
        });
        expect(getByTestId('contrastLevel').props.children).toBe('0');
        const lightBorder = getByTestId('border').props.children;
        const lightOnSurface = getByTestId('onSurface').props.children;
        expect(getByTestId('inputLock').props.children).toBe('#FFFFFF|#0F172A|#64748B|16|48');

        // Trocar para solar
        fireEvent.press(getByTestId('btn-solar'));
        await waitFor(() => {
            expect(getByTestId('mode').props.children).toBe('solar');
        });
        expect(updateAppSetting).toHaveBeenCalledWith('theme_mode', 'solar');
        expect(getByTestId('contrastLevel').props.children).toBe('1');
        expect(getByTestId('border').props.children).not.toBe(lightBorder);
        expect(getByTestId('onSurface').props.children).not.toBe(lightOnSurface);
        expect(getByTestId('inputLock').props.children).toBe('#FFFFFF|#0F172A|#64748B|16|48');

        // Trocar para dark
        fireEvent.press(getByTestId('btn-dark'));
        await waitFor(() => {
            expect(getByTestId('mode').props.children).toBe('dark');
        });
        expect(updateAppSetting).toHaveBeenCalledWith('theme_mode', 'dark');
        expect(getByTestId('cardAlt').props.children).toBe(themeDark.colors.cardAlt);
        expect(getByTestId('inputLock').props.children).toBe('#FFFFFF|#0F172A|#64748B|16|48');

        // Alterar fontScale
        fireEvent.press(getByTestId('btn-font-large'));
        await waitFor(() => {
            expect(getByTestId('fontScale').props.children).toBe(
                `large|${FONT_SCALE_MULTIPLIERS.large}`
            );
        });
    });
});
