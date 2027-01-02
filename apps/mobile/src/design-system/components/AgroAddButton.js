import React from 'react';
import { TouchableOpacity, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';

/**
 * AgroAddButton — Botão oficial único no padrão "quadradinho arredondado" (SolarLightTheme).
 * Substitui definitivamente as bolinhas flutuantes (FAB circular) e evita redundância.
 *
 * - compact={true}: quadradinho 48x48dp apenas com ícone `+` (uso inline em seletores).
 * - compact={false}: retângulo arredondado minHeight 48dp com ícone `+` e rótulo.
 */
export function AgroAddButton({
    title,
    label,
    onPress,
    compact = false,
    disabled = false,
    accessibilityLabel,
    style,
    testID = 'agro-add-button',
}) {
    const { colors, theme } = useTheme();
    const safeColors = colors || theme?.colors || {};
    const displayLabel = title || label || '';
    const isIconOnly = compact || !displayLabel;

    return (
        <TouchableOpacity
            testID={testID}
            activeOpacity={0.8}
            disabled={disabled}
            onPress={onPress}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel || displayLabel || 'Adicionar'}
            style={[
                styles.base,
                isIconOnly ? styles.compact : styles.labeled,
                {
                    backgroundColor: safeColors.mintSoft || safeColors.trustBg || '#ECFDF5',
                    borderColor: safeColors.mintBorder || safeColors.trustBorder || '#A7F3D0',
                },
                disabled && styles.disabled,
                style,
            ]}
        >
            <Ionicons
                name="add"
                size={isIconOnly ? 24 : 20}
                color={safeColors.primary || '#15803D'}
            />
            {!isIconOnly ? (
                <Text
                    numberOfLines={1}
                    style={[styles.label, { color: safeColors.primary || '#15803D' }]}
                >
                    {displayLabel}
                </Text>
            ) : null}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    base: {
        minHeight: 48,
        minWidth: 48,
        borderRadius: 12,
        borderWidth: 1.5,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    compact: {
        width: 48,
        height: 48,
        paddingHorizontal: 0,
    },
    labeled: {
        paddingHorizontal: 18,
        paddingVertical: 12,
        gap: 8,
    },
    label: {
        fontSize: 16,
        fontWeight: '700',
    },
    disabled: {
        opacity: 0.55,
    },
});

export default AgroAddButton;
