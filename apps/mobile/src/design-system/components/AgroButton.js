import React, { useMemo } from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AGRO_RADIUS, AGRO_SIZES, AGRO_TYPOGRAPHY, useAgroColors } from '../tokens';

/**
 * AgroButton — Botão oficial reativo ao tema com contraste WCAG AA (>= 4.5:1).
 * Variantes: primary | secondary | danger | ghost
 */
export function AgroButton({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
  textStyle,
}) {
  const colors = useAgroColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const isDisabled = disabled || loading;

  const containerVariant =
    variant === 'secondary'
      ? styles.secondary
      : variant === 'danger'
        ? styles.danger
        : variant === 'ghost'
          ? styles.ghost
          : styles.primary;

  const labelColor =
    variant === 'secondary'
      ? colors.textPrimary
      : variant === 'ghost'
        ? colors.primary
        : variant === 'danger'
          ? colors.onDanger || '#FFFFFF'
          : colors.textOnPrimary || '#FFFFFF';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={isDisabled}
      activeOpacity={0.82}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled: isDisabled, busy: loading }}
      style={[
        styles.base,
        containerVariant,
        isDisabled && styles.disabled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={labelColor} size="small" />
      ) : (
        <View style={styles.content}>
          {icon ? <Ionicons name={icon} size={20} color={labelColor} /> : null}
          <Text style={[styles.label, { color: labelColor }, textStyle]}>{title}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    base: {
      minHeight: AGRO_SIZES.buttonHeight,
      borderRadius: AGRO_RADIUS.button,
      paddingHorizontal: 18,
      paddingVertical: 14,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 8,
    },
    primary: {
      backgroundColor: colors.primary,
    },
    secondary: {
      backgroundColor: colors.surface,
      borderWidth: 1.5,
      borderColor: colors.border,
    },
    danger: {
      backgroundColor: colors.danger,
    },
    ghost: {
      backgroundColor: colors.primarySoftBg,
      borderWidth: 1,
      borderColor: colors.primarySoftBorder,
    },
    disabled: {
      opacity: 0.55,
    },
    label: {
      fontSize: AGRO_TYPOGRAPHY.button,
      fontWeight: '700',
    },
  });

export default AgroButton;
