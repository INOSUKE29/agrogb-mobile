import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { AGRO_COLORS, AGRO_RADIUS, AGRO_SHADOWS, AGRO_TYPOGRAPHY } from '../tokens';

/**
 * AgroCard — Card oficial SolarLight (variantes: default | accent | amber | danger)
 * Baseado em .agro-card / .leaf-card das telas aprovadas.
 */
export function AgroCard({
  title,
  subtitle,
  variant = 'default',
  onPress,
  headerRight,
  children,
  style,
}) {
  const variantStyle =
    variant === 'accent'
      ? styles.accent
      : variant === 'amber'
        ? styles.amber
        : variant === 'danger'
          ? styles.danger
          : styles.default;

  const Container = onPress ? TouchableOpacity : View;

  return (
    <Container
      onPress={onPress}
      activeOpacity={onPress ? 0.85 : 1}
      accessibilityRole={onPress ? 'button' : undefined}
      style={[styles.base, variantStyle, AGRO_SHADOWS.card, style]}
    >
      {title || headerRight ? (
        <View style={styles.header}>
          <View style={styles.headerText}>
            {title ? <Text style={styles.title}>{title}</Text> : null}
            {subtitle ? (
              <Text
                style={[
                  styles.subtitle,
                  variant === 'amber' && styles.subtitleAmber,
                  variant === 'danger' && styles.subtitleDanger,
                ]}
              >
                {subtitle}
              </Text>
            ) : null}
          </View>
          {headerRight}
        </View>
      ) : null}
      {children}
    </Container>
  );
}

const styles = StyleSheet.create({
  base: {
    backgroundColor: AGRO_COLORS.surface,
    borderRadius: AGRO_RADIUS.card,
    borderWidth: 1,
    borderColor: AGRO_COLORS.border,
    padding: 16,
  },
  default: {},
  accent: {
    borderLeftWidth: 4,
    borderLeftColor: AGRO_COLORS.primary,
  },
  amber: {
    backgroundColor: AGRO_COLORS.amberBg,
    borderColor: AGRO_COLORS.amberBorder,
    borderLeftWidth: 4,
    borderLeftColor: AGRO_COLORS.amber,
  },
  danger: {
    backgroundColor: AGRO_COLORS.dangerBg,
    borderColor: AGRO_COLORS.dangerBorder,
    borderLeftWidth: 4,
    borderLeftColor: AGRO_COLORS.danger,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerText: {
    flex: 1,
  },
  title: {
    fontSize: AGRO_TYPOGRAPHY.cardTitle,
    fontWeight: '800',
    color: AGRO_COLORS.textPrimary,
  },
  subtitle: {
    fontSize: AGRO_TYPOGRAPHY.caption,
    fontWeight: '600',
    color: AGRO_COLORS.textSecondary,
    marginTop: 4,
    lineHeight: 17,
  },
  subtitleAmber: {
    color: AGRO_COLORS.amberDark,
  },
  subtitleDanger: {
    color: AGRO_COLORS.danger,
  },
});

export default AgroCard;
