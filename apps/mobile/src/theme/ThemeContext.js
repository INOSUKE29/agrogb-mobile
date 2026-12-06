import React, { createContext, useContext, useState, useEffect } from 'react';
import { useColorScheme } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { getAppSettings, updateAppSetting } from '../database/database';
import { SolarLightTheme } from './SolarLightTheme';
import { themeDark } from './themeDark';
import { theme as legacyTheme } from './styles/theme';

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

const resolveEffectiveMode = (themeConfig, systemColorScheme) => {
    if (themeConfig === 'dark') {
        return 'dark';
    }
    if (themeConfig === 'system') {
        return systemColorScheme === 'dark' ? 'dark' : 'light';
    }
    return 'light';
};

const buildMergedTheme = (themeConfig, effectiveMode) => {
    const isDark = effectiveMode === 'dark';
    const activeTheme = isDark ? themeDark : SolarLightTheme;
    const baseModeTokens = isDark ? legacyTheme.dark : legacyTheme.light;

    const mergedColors = {
        ...SolarLightTheme.colors,
        ...legacyTheme.colors,
        ...baseModeTokens,
        ...activeTheme.colors,
        // Regra de Ouro de Contraste em Inputs (sempre fundo #FFFFFF, texto #0F172A, placeholder #64748B)
        inputBg: '#FFFFFF',
        bgInput: '#FFFFFF',
        inputBackground: '#FFFFFF',
        inputText: '#0F172A',
        textInput: '#0F172A',
        placeholder: '#64748B',
        textPlaceholder: '#64748B',
    };

    const mergedMetrics = {
        ...legacyTheme.metrics,
        ...SolarLightTheme.metrics,
        ...(activeTheme.metrics || {}),
    };

    const mergedInputs = {
        ...SolarLightTheme.inputs,
        ...(activeTheme.inputs || {}),
    };

    const mergedTypography = {
        ...legacyTheme.typography,
        ...SolarLightTheme.typography,
        ...(activeTheme.typography || {}),
    };

    return {
        ...legacyTheme,
        ...activeTheme,
        id: themeConfig,
        name: activeTheme.name || (isDark ? 'Escuro' : SolarLightTheme.name),
        mode: effectiveMode,
        dark: isDark,
        theme_mode: themeConfig,
        resolved_theme_mode: effectiveMode,
        primary_color: mergedColors.primary,
        colors: mergedColors,
        metrics: mergedMetrics,
        inputs: mergedInputs,
        touchTarget: SolarLightTheme.touchTarget,
        typography: mergedTypography,
    };
};

export const ThemeProvider = ({ children }) => {
    const systemColorScheme = useColorScheme();
    // Padrão aprovado para leitura sob sol forte no campo (SolarLightTheme)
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
        name: 'Alto Contraste (Campo)',
        label: 'Claro (Campo)',
        icon: 'sunny-outline',
        primary: '#15803D',
        colors: { primary: '#15803D' },
    },
    {
        id: 'solar',
        value: 'solar',
        name: 'Solar (Campo)',
        label: 'Solar (Campo)',
        icon: 'partly-sunny-outline',
        primary: '#15803D',
        colors: { primary: '#15803D' },
    },
    {
        id: 'dark',
        value: 'dark',
        name: 'Escuro',
        label: 'Escuro',
        icon: 'moon-outline',
        primary: '#18B34A',
        colors: { primary: '#18B34A' },
    },
    {
        id: 'system',
        value: 'system',
        name: 'Sistema',
        label: 'Sistema',
        icon: 'settings-outline',
        primary: '#15803D',
        colors: { primary: '#15803D' },
    },
];

export const useTheme = () => {
    const context = useContext(ThemeContext);
    if (!context) {
        const fallbackTheme = buildMergedTheme('light', 'light');
        const noop = () => {};
        return {
            theme: fallbackTheme,
            themeMode: 'light',
            effectiveTheme: 'light',
            colors: fallbackTheme.colors,
            metrics: fallbackTheme.metrics,
            inputs: fallbackTheme.inputs,
            touchTarget: fallbackTheme.touchTarget,
            typography: fallbackTheme.typography,
            setTheme: noop,
            saveTheme: noop,
            isDark: false,
            isDarkMode: false,
        };
    }
    return context;
};
