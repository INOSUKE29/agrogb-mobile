import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAppSettings, updateAppSetting } from '../database/database';
import { themeLight } from './themeLight';
import { SolarLightTheme } from './SolarLightTheme';
import { themeDark } from './themeDark';
import {
    BASE_METRICS,
    BASE_SPACING,
    BASE_TOUCH_TARGET,
    INPUT_HIGH_CONTRAST_LOCK,
} from './buildThemeContract';

const ThemeContext = createContext(null);
const FONT_SCALE_STORAGE_KEY = '@agrogb_font_scale';
const ACCENT_STORAGE_KEY = '@agrogb_accent_color';
const INPUT_HIGHLIGHT_STORAGE_KEY = '@agrogb_input_highlight';

export const FONT_SCALE_MULTIPLIERS = {
    compact: 0.9,
    normal: 1,
    large: 1.12,
    xlarge: 1.25,
};

export const FONT_SCALE_LABELS = {
    compact: 'Pequena',
    normal: 'Normal',
    large: 'Grande',
    xlarge: 'Extra Grande',
};

export const AVAILABLE_ACCENTS = [
    {
        id: 'green',
        label: 'Verde AgroGB',
        light: { primary: '#166534', accent: '#15803D', onPrimary: '#FFFFFF', grad: ['#14532D', '#166534'] },
        dark: { primary: '#4ADE80', accent: '#22C55E', onPrimary: '#052E16', grad: ['#4ADE80', '#22C55E'] },
    },
    {
        id: 'emerald',
        label: 'Esmeralda',
        light: { primary: '#047857', accent: '#059669', onPrimary: '#FFFFFF', grad: ['#065F46', '#047857'] },
        dark: { primary: '#34D399', accent: '#10B981', onPrimary: '#022C22', grad: ['#34D399', '#10B981'] },
    },
    {
        id: 'amber',
        label: 'Dourado Safra',
        light: { primary: '#B45309', accent: '#D97706', onPrimary: '#FFFFFF', grad: ['#92400E', '#B45309'] },
        dark: { primary: '#FBBF24', accent: '#F59E0B', onPrimary: '#1E1B18', grad: ['#FBBF24', '#F59E0B'] },
    },
    {
        id: 'sky',
        label: 'Azul Clima',
        light: { primary: '#0369A1', accent: '#0284C7', onPrimary: '#FFFFFF', grad: ['#075985', '#0369A1'] },
        dark: { primary: '#38BDF8', accent: '#0EA5E9', onPrimary: '#082F49', grad: ['#38BDF8', '#0EA5E9'] },
    },
];

const ACCENT_MAP = AVAILABLE_ACCENTS.reduce((acc, item) => {
    acc[item.id] = item;
    return acc;
}, {});

const THEME_BY_MODE = {
    light: themeLight,
    solar: SolarLightTheme,
    dark: themeDark,
};

export const resolveEffectiveMode = (themeConfig, systemColorScheme) => {
    if (themeConfig === 'dark') {
        return 'dark';
    }
    if (themeConfig === 'solar') {
        return 'solar';
    }
    if (themeConfig === 'system') {
        return systemColorScheme === 'dark' ? 'dark' : 'light';
    }
    return 'light';
};

const buildMergedTheme = (themeConfig, effectiveMode, accentColor = 'green', inputHighlight = true) => {
    const activeTheme = THEME_BY_MODE[effectiveMode] || themeLight;
    const isDark = effectiveMode === 'dark';
    const accentSpec = ACCENT_MAP[accentColor] || ACCENT_MAP.green;
    const tone = isDark ? accentSpec.dark : accentSpec.light;

    const inputBorder = inputHighlight
        ? isDark
            ? '#94A3B8'
            : '#64748B'
        : isDark
            ? '#475569'
            : '#CBD5E1';

    // Contrato fechado gerado por buildThemeContract — preserva INPUT_HIGH_CONTRAST_LOCK
    const mergedColors = {
        ...activeTheme.colors,
        ...(accentColor !== 'green'
            ? {
                  primary: tone.primary,
                  onPrimary: tone.onPrimary,
                  accent: tone.accent,
                  active: tone.accent,
                  green: tone.primary,
                  greenPrimary: tone.primary,
                  borderFocus: tone.primary,
                  buttonGradient: tone.grad,
              }
            : {}),
        inputBorder,
        ...INPUT_HIGH_CONTRAST_LOCK,
    };

    const mergedMetrics = {
        ...BASE_METRICS,
        ...(activeTheme.metrics || {}),
    };

    const mergedInputs = {
        ...(activeTheme.inputs || {}),
        backgroundColor: INPUT_HIGH_CONTRAST_LOCK.inputBg,
        color: INPUT_HIGH_CONTRAST_LOCK.inputText,
        placeholderTextColor: INPUT_HIGH_CONTRAST_LOCK.placeholder,
        borderColor: inputBorder,
        focusBorderColor: mergedColors.primary,
        fontSize: BASE_METRICS.inputFontSize,
        minHeight: BASE_METRICS.minTouchTarget,
        minWidth: BASE_METRICS.minTouchTarget,
    };

    return {
        ...activeTheme,
        id: themeConfig,
        name: activeTheme.name,
        mode: effectiveMode,
        dark: isDark,
        contrastLevel: activeTheme.contrastLevel ?? 0.0,
        theme_mode: themeConfig,
        resolved_theme_mode: effectiveMode,
        accent_color: accentSpec.id,
        input_highlight: Boolean(inputHighlight),
        primary_color: mergedColors.primary,
        colors: mergedColors,
        metrics: mergedMetrics,
        spacing: activeTheme.spacing || BASE_SPACING,
        inputs: mergedInputs,
        touchTarget: activeTheme.touchTarget || BASE_TOUCH_TARGET,
        typography: activeTheme.typography,
    };
};

export const ThemeProvider = ({ children }) => {
    const systemColorScheme = useColorScheme();
    const [themeConfig, setThemeConfig] = useState('light');
    const [fontScale, setFontScaleState] = useState('normal');
    const [accentColor, setAccentColorState] = useState('green');
    const [inputHighlight, setInputHighlightState] = useState(true);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        try {
            const [settings, savedFontScale, savedAccent, savedInputHighlight] = await Promise.all([
                getAppSettings(),
                AsyncStorage.getItem(FONT_SCALE_STORAGE_KEY).catch(() => null),
                AsyncStorage.getItem(ACCENT_STORAGE_KEY).catch(() => null),
                AsyncStorage.getItem(INPUT_HIGHLIGHT_STORAGE_KEY).catch(() => null),
            ]);
            if (settings && settings.theme_mode) {
                setThemeConfig(settings.theme_mode);
            }
            if (savedFontScale && FONT_SCALE_MULTIPLIERS[savedFontScale]) {
                setFontScaleState(savedFontScale);
            }
            if (savedAccent && ACCENT_MAP[savedAccent]) {
                setAccentColorState(savedAccent);
            }
            if (savedInputHighlight !== null) {
                setInputHighlightState(savedInputHighlight === 'true');
            }
        } catch (error) {
            console.error('Erro ao carregar configurações de tema:', error);
        } finally {
            setLoading(false);
        }
    };

    const setTheme = async (mode) => {
        const normalizedMode = mode || 'light';
        try {
            await updateAppSetting('theme_mode', normalizedMode);
            setThemeConfig(normalizedMode);
        } catch (error) {
            console.error('Erro ao salvar tema:', error);
        }
    };

    const setFontScale = async (scale) => {
        const normalized = FONT_SCALE_MULTIPLIERS[scale] ? scale : 'normal';
        try {
            await AsyncStorage.setItem(FONT_SCALE_STORAGE_KEY, normalized);
            setFontScaleState(normalized);
        } catch (error) {
            console.error('Erro ao salvar tamanho da fonte:', error);
        }
    };

    const setAccentColor = async (nextAccent) => {
        const normalized = ACCENT_MAP[nextAccent] ? nextAccent : 'green';
        try {
            await AsyncStorage.setItem(ACCENT_STORAGE_KEY, normalized);
            setAccentColorState(normalized);
        } catch (error) {
            console.error('Erro ao salvar cor de destaque:', error);
        }
    };

    const setInputHighlight = async (enabled) => {
        const normalized = Boolean(enabled);
        try {
            await AsyncStorage.setItem(INPUT_HIGHLIGHT_STORAGE_KEY, String(normalized));
            setInputHighlightState(normalized);
        } catch (error) {
            console.error('Erro ao salvar contraste das caixas de texto:', error);
        }
    };

    const effectiveMode = resolveEffectiveMode(themeConfig, systemColorScheme);
    const mergedTheme = buildMergedTheme(themeConfig, effectiveMode, accentColor, inputHighlight);
    const isDark = effectiveMode === 'dark';
    const fontScaleMultiplier = FONT_SCALE_MULTIPLIERS[fontScale] || 1;

    return (
        <ThemeContext.Provider
            value={{
                theme: mergedTheme,
                mode: effectiveMode,
                contrastLevel: mergedTheme.contrastLevel,
                themeMode: themeConfig,
                effectiveTheme: effectiveMode,
                colors: mergedTheme.colors,
                metrics: mergedTheme.metrics,
                inputs: mergedTheme.inputs,
                touchTarget: mergedTheme.touchTarget,
                typography: mergedTheme.typography,
                fontScale,
                fontScaleMultiplier,
                setFontScale,
                accentColor,
                setAccentColor,
                inputHighlight,
                setInputHighlight,
                setTheme,
                saveTheme: setTheme,
                isDark,
                isDarkMode: isDark,
            }}
        >
            {!loading && children}
        </ThemeContext.Provider>
    );
};

export const AVAILABLE_THEMES = [
    {
        id: 'light',
        value: 'light',
        name: 'Claro (Equilibrado)',
        label: 'Claro',
        icon: 'sunny-outline',
        primary: themeLight.colors.primary,
        colors: { primary: themeLight.colors.primary },
    },
    {
        id: 'solar',
        value: 'solar',
        name: 'Solar (Alto Contraste)',
        label: 'Claro Solar',
        icon: 'partly-sunny-outline',
        primary: SolarLightTheme.colors.primary,
        colors: { primary: SolarLightTheme.colors.primary },
    },
    {
        id: 'dark',
        value: 'dark',
        name: 'Escuro (Noturno)',
        label: 'Escuro Campo',
        icon: 'moon-outline',
        primary: themeDark.colors.primary,
        colors: { primary: themeDark.colors.primary },
    },
    {
        id: 'system',
        value: 'system',
        name: 'Sistema',
        label: 'Automático',
        icon: 'settings-outline',
        primary: themeLight.colors.primary,
        colors: { primary: themeLight.colors.primary },
    },
];

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        const fallbackTheme = buildMergedTheme('light', 'light', 'green', true);
        const noop = () => {};
        return {
            theme: fallbackTheme,
            mode: 'light',
            contrastLevel: fallbackTheme.contrastLevel,
            themeMode: 'light',
            effectiveTheme: 'light',
            colors: fallbackTheme.colors,
            metrics: fallbackTheme.metrics,
            inputs: fallbackTheme.inputs,
            touchTarget: fallbackTheme.touchTarget,
            typography: fallbackTheme.typography,
            fontScale: 'normal',
            fontScaleMultiplier: 1,
            setFontScale: noop,
            accentColor: 'green',
            setAccentColor: noop,
            inputHighlight: true,
            setInputHighlight: noop,
            setTheme: noop,
            saveTheme: noop,
            isDark: false,
            isDarkMode: false,
        };
    }
    return context;
};
