import React from 'react';
import { Text, TouchableOpacity } from 'react-native';
import { render, waitFor, fireEvent } from '@testing-library/react-native';
import { ThemeProvider, useTheme } from '../src/theme/ThemeContext';
import { SolarLightTheme } from '../src/theme/SolarLightTheme';
import { getAppSettings, updateAppSetting } from '../src/database/database';

jest.mock('../src/database/database', () => ({
    getAppSettings: jest.fn(() => Promise.resolve({})),
    updateAppSetting: jest.fn(() => Promise.resolve()),
}));

function ThemeConsumerProbe() {
    const { colors, theme, metrics, inputs, touchTarget, isDark, saveTheme } = useTheme();
    return (
        <>
            <Text testID="mode">{isDark ? 'DARK' : 'LIGHT'}</Text>
            <Text testID="bg">{colors.bg}</Text>
            <Text testID="card">{colors.card}</Text>
            <Text testID="border">{colors.border}</Text>
            <Text testID="primary">{colors.primary}</Text>
            <Text testID="accent">{colors.accent}</Text>
            <Text testID="textPrimary">{colors.textPrimary}</Text>
            <Text testID="textSecondary">{colors.textSecondary}</Text>
            <Text testID="textMuted">{colors.textMuted}</Text>
            <Text testID="headerGradient">{(colors.headerGradient || []).join(',')}</Text>
            <Text testID="inputSpec">
                {`${colors.inputBg}|${colors.inputText}|${colors.placeholder}|${inputs.fontSize}|${touchTarget.minHeight}|${metrics.minTouchTarget}`}
            </Text>
            <Text testID="legacyCompat">{`${theme.theme_mode}|${theme.resolved_theme_mode}|${String(theme.dark)}`}</Text>
            <TouchableOpacity testID="switch-dark" onPress={() => saveTheme('dark')}>
                <Text>Switch</Text>
            </TouchableOpacity>
        </>
    );
}

jest.setTimeout(15000);

describe('SolarLightTheme & ThemeContext', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        getAppSettings.mockResolvedValue({});
    });

    it('exposes approved high-contrast field tokens by default without breaking legacy token names', async () => {
        const { getByTestId } = render(
            <ThemeProvider>
                <ThemeConsumerProbe />
            </ThemeProvider>
        );

        await waitFor(() => {
            expect(getByTestId('mode').props.children).toBe('LIGHT');
        });

        expect(getByTestId('bg').props.children).toBe('#F8FAFC');
        expect(getByTestId('card').props.children).toBe('#FFFFFF');
        expect(getByTestId('border').props.children).toBe('#E2E8F0');
        expect(getByTestId('primary').props.children).toBe('#15803D');
        expect(getByTestId('accent').props.children).toBe('#22C55E');
        expect(getByTestId('textPrimary').props.children).toBe('#0F172A');
        expect(getByTestId('textSecondary').props.children).toBe('#475569');
        expect(getByTestId('textMuted').props.children).toBe('#64748B');
        expect(getByTestId('headerGradient').props.children).toBe('#166534,#114226,#0D1B14');
        expect(getByTestId('inputSpec').props.children).toBe('#FFFFFF|#0F172A|#64748B|16|48|48');
        expect(getByTestId('legacyCompat').props.children).toBe('light|light|false');
        expect(SolarLightTheme.inputs.fontSize).toBeGreaterThanOrEqual(16);
        expect(SolarLightTheme.touchTarget.minWidth).toBeGreaterThanOrEqual(48);
        expect(SolarLightTheme.touchTarget.minHeight).toBeGreaterThanOrEqual(48);
    });

    it('persists theme changes via saveTheme/setTheme and preserves high-contrast white inputs in dark mode', async () => {
        const { getByTestId } = render(
            <ThemeProvider>
                <ThemeConsumerProbe />
            </ThemeProvider>
        );

        await waitFor(() => {
            expect(getByTestId('mode').props.children).toBe('LIGHT');
        });

        fireEvent.press(getByTestId('switch-dark'));

        await waitFor(() => {
            expect(getByTestId('mode').props.children).toBe('DARK');
        });

        expect(updateAppSetting).toHaveBeenCalledWith('theme_mode', 'dark');
        expect(getByTestId('legacyCompat').props.children).toBe('dark|dark|true');
        expect(getByTestId('inputSpec').props.children).toBe('#FFFFFF|#0F172A|#64748B|16|48|48');
    });
});
