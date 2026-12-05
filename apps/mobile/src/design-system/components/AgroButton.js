import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AGRO_COLORS, AGRO_RADIUS, AGRO_SIZES, AGRO_TYPOGRAPHY } from '../tokens';

/**
 * AgroButton — Botão oficial de alta legibilidade sob sol forte (minHeight >= 52dp)
 * Variantes: primary (#15803D) | secondary (borda #0F172A) | danger (#DC2626) | ghost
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
      ? AGRO_COLORS.textPrimary
      : variant === 'ghost'
        ? AGRO_COLORS.primary
        : AGRO_COLORS.textOnDark;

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

const styles = StyleSheet.create({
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
    backgroundColor: AGRO_COLORS.primary,
  },
  secondary: {
    backgroundColor: AGRO_COLORS.surface,
    borderWidth: 1.5,
    borderColor: AGRO_COLORS.textPrimary,
  },
  danger: {
    backgroundColor: AGRO_COLORS.danger,
  },
  ghost: {
    backgroundColor: AGRO_COLORS.primarySoftBg,
    borderWidth: 1,
    borderColor: AGRO_COLORS.primarySoftBorder,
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
