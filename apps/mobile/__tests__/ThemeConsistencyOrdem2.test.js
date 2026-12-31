import { buildAgroColors } from '../src/design-system/tokens';
import { themeLight } from '../src/theme/themeLight';
import { SolarLightTheme } from '../src/theme/SolarLightTheme';
import { themeDark } from '../src/theme/themeDark';

function parseHexToRgb(hex) {
    if (typeof hex !== 'string' || !/^#([0-9A-Fa-f]{6})$/.test(hex)) {
        throw new Error(`Hex inválido para contraste WCAG: ${String(hex)}`);
    }
    const clean = hex.slice(1);
    return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16),
    };
}

function linearize(c) {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}

function luminance(hex) {
    const { r, g, b } = parseHexToRgb(hex);
    return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(a, b) {
    const la = luminance(a);
    const lb = luminance(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

describe('Ordem 2 — Consistência de Tema Escuro e Contraste WCAG AA (buildAgroColors)', () => {
    const darkAgro = buildAgroColors(themeDark.colors, true);
    const lightAgro = buildAgroColors(themeLight.colors, false);
    const solarAgro = buildAgroColors(SolarLightTheme.colors, false);

    it('impede superfícies claras vazadas (luminância <= 0.35) no modo escuro', () => {
        const darkSurfaces = [
            'background',
            'surface',
            'surfaceMuted',
            'surfaceSoft',
            'primarySoftBg',
            'amberBg',
            'amberSoft',
            'dangerBg',
            'infoBg',
        ];
        darkSurfaces.forEach((key) => {
            const hex = darkAgro[key];
            expect({ key, hex, isDark: luminance(hex) <= 0.35 }).toEqual({
                key,
                hex,
                isDark: true,
            });
        });
    });

    it('garante contraste WCAG AA (>= 4.5:1) em pares críticos no tema escuro', () => {
        const pairs = [
            ['surface', 'textPrimary'],
            ['surface', 'textSecondary'],
            ['surface', 'textMuted'],
            ['background', 'textPrimary'],
            ['background', 'textSecondary'],
            ['background', 'textMuted'],
            ['primary', 'textOnPrimary'],
            ['surface', 'primary'],
            ['primarySoftBg', 'primaryDarkText'],
            ['amberBg', 'amberDark'],
            ['dangerBg', 'danger'],
            ['danger', 'onDanger'],
            ['infoBg', 'info'],
            ['inputBg', 'inputText'],
            ['inputBg', 'inputPlaceholder'],
        ];
        pairs.forEach(([bg, fg]) => {
            const ratio = contrastRatio(darkAgro[bg], darkAgro[fg]);
            expect({ pair: `${bg}/${fg}`, ratio: Number(ratio.toFixed(2)), ok: ratio >= 4.5 }).toEqual({
                pair: `${bg}/${fg}`,
                ratio: Number(ratio.toFixed(2)),
                ok: true,
            });
        });
    });

    it('garante contraste WCAG AA (>= 4.5:1) em pares críticos nos temas Claro e Solar', () => {
        [
            { name: 'light', tokens: lightAgro },
            { name: 'solar', tokens: solarAgro },
        ].forEach(({ name, tokens }) => {
            [
                ['surface', 'textPrimary'],
                ['surface', 'textSecondary'],
                ['background', 'textPrimary'],
                ['primary', 'textOnPrimary'],
                ['inputBg', 'inputText'],
                ['inputBg', 'inputPlaceholder'],
            ].forEach(([bg, fg]) => {
                const ratio = contrastRatio(tokens[bg], tokens[fg]);
                expect({ theme: name, pair: `${bg}/${fg}`, ok: ratio >= 4.5 }).toEqual({
                    theme: name,
                    pair: `${bg}/${fg}`,
                    ok: true,
                });
            });
        });
    });

    it('garante texto branco legível (>= 4.5:1) sobre o gradiente do hero escuro', () => {
        expect(contrastRatio('#166534', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio('#0D1B14', '#FFFFFF')).toBeGreaterThanOrEqual(4.5);
    });
});
