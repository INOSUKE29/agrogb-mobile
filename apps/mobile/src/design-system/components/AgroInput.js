import React, { useMemo } from 'react';
import { View, Text, TextInput, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AGRO_RADIUS, AGRO_SIZES, AGRO_TYPOGRAPHY, useAgroColors } from '../tokens';
import { formatUpperInput } from '../../utils/formStandard';

/**
 * AgroInput — Input oficial de alto contraste sob sol forte (SolarLightTheme).
 * Labels/helpers adaptam-se ao tema; caixa preserva INPUT_HIGH_CONTRAST_LOCK (#FFFFFF / #0F172A / #64748B).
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
  uppercase = false,
  autoCapitalize,
  ...rest
}) {
  const colors = useAgroColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const handleChangeText = (text) => {
    if (!onChangeText) return;
    onChangeText(uppercase ? formatUpperInput(text) : text);
  };

  return (
    <View style={[styles.group, containerStyle]}>
      {label ? <Text style={styles.label}>{label}</Text> : null}

      <View style={[styles.box, error && styles.boxError]}>
        {icon ? (
          <Ionicons
            name={icon}
            size={20}
            color={error ? colors.danger : colors.inputPlaceholder || '#64748B'}
          />
        ) : null}

        <TextInput
          value={value}
          onChangeText={handleChangeText}
          onBlur={onBlur}
          placeholder={placeholder}
          placeholderTextColor={colors.inputPlaceholder || '#64748B'}
          style={[styles.input, inputStyle]}
          autoCapitalize={uppercase ? 'characters' : autoCapitalize}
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

const createStyles = (colors) =>
  StyleSheet.create({
    group: {
      gap: 6,
    },
    label: {
      fontSize: AGRO_TYPOGRAPHY.label,
      fontWeight: '700',
      color: colors.textLabel,
    },
    box: {
      minHeight: AGRO_SIZES.inputHeight,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      backgroundColor: colors.inputBg || '#FFFFFF',
      borderWidth: 1.5,
      borderColor: colors.borderInput,
      borderRadius: AGRO_RADIUS.input,
      paddingHorizontal: 14,
    },
    boxError: {
      borderColor: colors.danger,
    },
    input: {
      flex: 1,
      fontSize: AGRO_TYPOGRAPHY.input,
      color: colors.inputText || '#0F172A',
      paddingVertical: 10,
    },
    errorText: {
      fontSize: AGRO_TYPOGRAPHY.caption,
      fontWeight: '600',
      color: colors.danger,
    },
    helperText: {
      fontSize: AGRO_TYPOGRAPHY.caption,
      color: colors.textMuted,
    },
  });

export default AgroInput;
