import React from 'react';
import { TouchableOpacity, Text, StyleSheet, ActivityIndicator, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';

export default function AgroButton({
    title,
    onPress,
    variant = 'primary', // primary, secondary, secondaryOutline, outline, danger, icon
    iconName,
    icon,
    iconPosition = 'left',
    loading = false,
    loadingText,
    disabled = false,
    uppercase = true,
    testID,
    style,
    textStyle,
}) {
    const { colors, metrics, touchTarget, isDark } = useTheme();
    const resolvedIcon = iconName || icon;

    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;
    const standardHeight = Math.max(metrics?.buttonHeight || 52, minTouchHeight);
    const standardRadius = metrics?.radius || 12;

    let bg = colors.primary;
    let txt = colors.textOnPrimary;
    let border = 'transparent';
    let borderWidth = 0;

    switch (variant) {
        case 'secondary':
            bg = colors.cardAlt;
            txt = colors.textSecondary;
            border = colors.border;
            borderWidth = 1;
            break;
        case 'secondaryOutline':
            bg = colors.surface;
            txt = colors.textPrimary;
            border = colors.textPrimary;
            borderWidth = 1.5;
            break;
        case 'outline':
            bg = 'transparent';
            txt = colors.primary;
            border = colors.primary;
            borderWidth = 1.5;
            break;
        case 'danger':
            bg = colors.dangerBg;
            txt = colors.error;
            border = 'transparent';
            break;
        case 'icon':
            bg = colors.cardAlt;
            txt = isDark ? colors.textOnPrimary : colors.textPrimary;
            border = 'transparent';
            break;
        case 'primary':
        default:
            bg = colors.primary;
            txt = colors.textOnPrimary;
            border = 'transparent';
            break;
    }

    if (disabled) {
        bg = colors.buttonDisabledBg;
        txt = colors.buttonDisabledText;
        border = variant === 'outline' || variant === 'secondaryOutline' ? colors.border : 'transparent';
        borderWidth = variant === 'outline' || variant === 'secondaryOutline' ? 1.5 : 0;
    }

    const containerStyle = [
        styles.container,
        {
            backgroundColor: bg,
            borderColor: border,
            borderWidth,
            borderRadius: variant === 'icon' && !title ? standardHeight / 2 : standardRadius,
            minHeight: standardHeight,
            minWidth: minTouchWidth,
            width: variant === 'icon' && !title ? standardHeight : 'auto',
            paddingHorizontal: variant === 'icon' && !title ? 0 : 20,
            shadowColor: colors.textPrimary,
        },
        style,
    ];

    const formattedTitle = title
        ? uppercase
            ? title.toUpperCase()
            : title
        : '';

    const renderContent = () => {
        if (loading) {
            return (
                <View style={styles.contentRow}>
                    <ActivityIndicator color={txt} size="small" />
                    {loadingText ? (
                        <Text style={[styles.text, { color: txt }, styles.loadingLabel, textStyle]}>
                            {uppercase ? loadingText.toUpperCase() : loadingText}
                        </Text>
                    ) : null}
                </View>
            );
        }

        if (variant === 'icon' && !title) {
            return <Ionicons name={resolvedIcon} size={24} color={txt} />;
        }

        return (
            <View style={styles.contentRow}>
                {resolvedIcon && iconPosition === 'left' ? (
                    <Ionicons name={resolvedIcon} size={20} color={txt} style={styles.iconLeft} />
                ) : null}
                <Text style={[styles.text, { color: txt }, textStyle]}>
                    {formattedTitle}
                </Text>
                {resolvedIcon && iconPosition === 'right' ? (
                    <Ionicons name={resolvedIcon} size={20} color={txt} style={styles.iconRight} />
                ) : null}
            </View>
        );
    };

    return (
        <TouchableOpacity
            testID={testID}
            accessibilityRole="button"
            accessibilityState={{ disabled: Boolean(disabled || loading), busy: Boolean(loading) }}
            style={containerStyle}
            onPress={onPress}
            activeOpacity={0.82}
            disabled={disabled || loading}
        >
            {renderContent()}
        </TouchableOpacity>
    );
}

const styles = StyleSheet.create({
    container: {
        marginVertical: 6,
        justifyContent: 'center',
        alignItems: 'center',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 4,
        elevation: 2,
    },
    contentRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
    },
    text: {
        fontSize: 16,
        fontWeight: '700',
        letterSpacing: 0.3,
    },
    loadingLabel: {
        marginLeft: 10,
    },
    iconLeft: {
        marginRight: 8,
    },
    iconRight: {
        marginLeft: 8,
    },
});
