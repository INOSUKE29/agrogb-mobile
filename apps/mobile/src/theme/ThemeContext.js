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

const buildMergedTheme = (themeConfig, effectiveMode) => {
    const activeTheme = THEME_BY_MODE[effectiveMode] || themeLight;
    const isDark = effectiveMode === 'dark';

    // Contrato fechado gerado por buildThemeContract — sem spread de SolarLightTheme no dark
    const mergedColors = {
        ...activeTheme.colors,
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
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        try {
            const [settings, savedFontScale] = await Promise.all([
                getAppSettings(),
                AsyncStorage.getItem(FONT_SCALE_STORAGE_KEY).catch(() => null),
            ]);
            if (settings && settings.theme_mode) {
                setThemeConfig(settings.theme_mode);
            }
            if (savedFontScale && FONT_SCALE_MULTIPLIERS[savedFontScale]) {
                setFontScaleState(savedFontScale);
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

    const effectiveMode = resolveEffectiveMode(themeConfig, systemColorScheme);
    const mergedTheme = buildMergedTheme(themeConfig, effectiveMode);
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
        label: 'Solar (Campo)',
        icon: 'partly-sunny-outline',
        primary: SolarLightTheme.colors.primary,
        colors: { primary: SolarLightTheme.colors.primary },
    },
    {
        id: 'dark',
        value: 'dark',
        name: 'Escuro (Noturno)',
        label: 'Escuro',
        icon: 'moon-outline',
        primary: themeDark.colors.primary,
        colors: { primary: themeDark.colors.primary },
    },
    {
        id: 'system',
        value: 'system',
        name: 'Sistema',
        label: 'Sistema',
        icon: 'settings-outline',
        primary: themeLight.colors.primary,
        colors: { primary: themeLight.colors.primary },
    },
];

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        const fallbackTheme = buildMergedTheme('light', 'light');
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
            setTheme: noop,
            saveTheme: noop,
            isDark: false,
            isDarkMode: false,
        };
    }
    return context;
};
