import React from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AGRO_COLORS, AGRO_RADIUS, AGRO_SIZES, AGRO_TYPOGRAPHY } from '../tokens';

/**
 * AgroInput — Input oficial de alto contraste sob sol forte (SolarLightTheme)
 * Fundo #FFFFFF, texto #0F172A, placeholder #64748B, fonte >= 16px, minHeight >= 50dp.
 */
export function AgroInput({
  label,
  value,
  onChangeText,
  onBlur,
  placeholder,
  icon,
  error,
  helperText,
  rightSlot,
  containerStyle,
  inputStyle,
  ...rest
}) {
  return (
    <View style={[styles.group, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <View style={[styles.box, error && styles.boxError]}>
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={error ? AGRO_COLORS.danger : AGRO_COLORS.textMuted}
          />
        ) : null}

        <TextInput
          value={value}
          onChangeText={onChangeText}
          onBlur={onBlur}
          placeholder={placeholder}
          placeholderTextColor={AGRO_COLORS.textMuted}
          style={[styles.input, inputStyle]}
          {...rest}
        />

        {rightSlot}
      </View>

      {error ? (
        <Text style={styles.errorText}>{error}</Text>
      ) : helperText ? (
        <Text style={styles.helperText}>{helperText}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: {
    gap: 6,
  },
  label: {
    fontSize: AGRO_TYPOGRAPHY.label,
    fontWeight: '700',
    color: AGRO_COLORS.textLabel,
  },
  box: {
    minHeight: AGRO_SIZES.inputHeight,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: AGRO_COLORS.surface,
    borderWidth: 1.5,
    borderColor: AGRO_COLORS.borderInput,
    borderRadius: AGRO_RADIUS.input,
    paddingHorizontal: 14,
  },
  boxError: {
    borderColor: AGRO_COLORS.danger,
  },
  input: {
    flex: 1,
    fontSize: AGRO_TYPOGRAPHY.input,
    color: AGRO_COLORS.textPrimary,
    paddingVertical: 10,
  },
  errorText: {
    fontSize: AGRO_TYPOGRAPHY.caption,
    fontWeight: '600',
    color: AGRO_COLORS.danger,
  },
  helperText: {
    fontSize: AGRO_TYPOGRAPHY.caption,
    color: AGRO_COLORS.textMuted,
  },
});

export default AgroInput;
