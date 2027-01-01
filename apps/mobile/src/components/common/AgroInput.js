import React, { useState } from 'react';
import { View, TextInput, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { formatUpperInput } from '../../utils/formStandard';

export default function AgroInput({
    label,
    value,
    onChangeText,
    onBlur,
    onFocus,
    placeholder,
    secureTextEntry,
    keyboardType,
    error,
    autoCapitalize = 'sentences',
    maxLength,
    style,
    icon,
    editable = true,
    uppercaseLabel = true,
    uppercase = false,
    inputTestID,
    togglePasswordTestID,
    ...props
}) {
    const { colors, inputs, touchTarget, isDark } = useTheme();
    const [isFocused, setIsFocused] = useState(false);
    const [isPasswordVisible, setIsPasswordVisible] = useState(false);

    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;
    const resolvedFontSize = Math.max(inputs?.fontSize || 16, 16);
    const resolvedInputHeight = Math.max(inputs?.height || 52, minTouchHeight);

    const borderColor = error
        ? colors.error
        : isFocused
            ? colors.primary
            : colors.inputBorder;

    const backgroundColor = !editable
        ? colors.cardAlt
        : colors.inputBg;

    const labelColor = isDark ? colors.textSecondary : colors.textPrimary;
    const actualSecureTextEntry = Boolean(secureTextEntry) && !isPasswordVisible;

    const handleFocus = (event) => {
        setIsFocused(true);
        if (onFocus) {
            onFocus(event);
        }
    };

    const handleBlur = (event) => {
        setIsFocused(false);
        if (onBlur) {
            onBlur(event);
        }
    };

    const handleChangeText = (text) => {
        if (!onChangeText) return;
        onChangeText(uppercase ? formatUpperInput(text) : text);
    };

    return (
        <View style={[styles.container, style]}>
            {label ? (
                <Text
                    style={[
                        styles.label,
                        {
                            color: labelColor,
                            fontSize: resolvedFontSize,
                        },
                    ]}
                >
                    {uppercaseLabel ? label.toUpperCase() : label}
                </Text>
            ) : null}

            <View
                style={[
                    styles.inputContainer,
                    {
                        borderColor,
                        backgroundColor,
                        borderWidth: isFocused ? 2 : 1.5,
                        minHeight: resolvedInputHeight,
                        borderRadius: inputs?.borderRadius || 12,
                    },
                ]}
            >
                {icon ? (
                    <Ionicons
                        name={icon}
                        size={20}
                        color={isFocused ? colors.primary : colors.placeholder}
                        style={styles.icon}
                    />
                ) : null}

                <TextInput
                    {...props}
                    testID={inputTestID || props.testID}
                    style={[
                        styles.input,
                        {
                            color: colors.inputText,
                            fontSize: resolvedFontSize,
                            minHeight: minTouchHeight,
                        },
                    ]}
                    value={value}
                    onChangeText={handleChangeText}
                    placeholder={placeholder}
                    placeholderTextColor={colors.placeholder}
                    secureTextEntry={actualSecureTextEntry}
                    keyboardType={keyboardType}
                    autoCapitalize={uppercase ? 'characters' : autoCapitalize}
                    maxLength={maxLength}
                    editable={editable}
                    onFocus={handleFocus}
                    onBlur={handleBlur}
                />

                {secureTextEntry ? (
                    <TouchableOpacity
                        testID={togglePasswordTestID}
                        accessibilityRole="button"
                        accessibilityLabel={isPasswordVisible ? 'Ocultar senha' : 'Mostrar senha'}
                        onPress={() => setIsPasswordVisible((prev) => !prev)}
                        style={[
                            styles.eyeIcon,
                            {
                                minWidth: minTouchWidth,
                                minHeight: minTouchHeight,
                            },
                        ]}
                    >
                        <Ionicons
                            name={isPasswordVisible ? 'eye-outline' : 'eye-off-outline'}
                            size={20}
                            color={colors.placeholder}
                        />
                    </TouchableOpacity>
                ) : null}
            </View>

            {error ? (
                <Text style={[styles.errorText, { color: colors.error }]}>
                    {error}
                </Text>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginBottom: 14,
        width: '100%',
    },
    label: {
        fontWeight: '600',
        marginBottom: 6,
    },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingLeft: 14,
        paddingRight: 4,
    },
    icon: {
        marginRight: 10,
    },
    input: {
        flex: 1,
        paddingVertical: 10,
        paddingRight: 8,
    },
    eyeIcon: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    errorText: {
        fontSize: 13,
        fontWeight: '600',
        marginTop: 5,
        lineHeight: 18,
    },
});
