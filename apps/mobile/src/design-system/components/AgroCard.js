import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { AGRO_RADIUS, AGRO_SHADOWS, AGRO_TYPOGRAPHY, useAgroColors } from '../tokens';

/**
 * AgroCard — Card oficial reativo ao tema ativo (default | accent | amber | danger).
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
  const colors = useAgroColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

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

const createStyles = (colors) =>
  StyleSheet.create({
    base: {
      backgroundColor: colors.surface,
      borderRadius: AGRO_RADIUS.card,
      borderWidth: 1,
      borderColor: colors.border,
      padding: 16,
    },
    default: {},
    accent: {
      borderLeftWidth: 4,
      borderLeftColor: colors.primary,
    },
    amber: {
      backgroundColor: colors.amberBg,
      borderColor: colors.amberBorder,
      borderLeftWidth: 4,
      borderLeftColor: colors.amber,
    },
    danger: {
      backgroundColor: colors.dangerBg,
      borderColor: colors.dangerBorder,
      borderLeftWidth: 4,
      borderLeftColor: colors.danger,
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
      color: colors.textPrimary,
    },
    subtitle: {
      fontSize: AGRO_TYPOGRAPHY.caption,
      fontWeight: '600',
      color: colors.textSecondary,
      marginTop: 4,
      lineHeight: 17,
    },
    subtitleAmber: {
      color: colors.amberDark,
    },
    subtitleDanger: {
      color: colors.danger,
    },
  });

export default AgroCard;
