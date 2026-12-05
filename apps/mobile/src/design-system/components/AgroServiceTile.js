import React from 'react';
import { TouchableOpacity, View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AGRO_COLORS, AGRO_RADIUS, AGRO_SHADOWS, AGRO_SIZES } from '../tokens';

/**
 * AgroServiceTile — Botão de atalho de 64x64dp para uso no campo.
 * - variant="tile" (padrão 04-servicos.css): card branco arredondado (18px) para telas claras.
 * - variant="circle" (padrão 02-home-produtor.css): botão circular translúcido verde para o hero escuro.
 */
export function AgroServiceTile({
  label,
  icon,
  iconColor,
  onPress,
  variant = 'tile',
  badgeText,
  style,
}) {
  const isCircle = variant === 'circle';
  const resolvedIconColor =
    iconColor || (isCircle ? AGRO_COLORS.textOnDark : AGRO_COLORS.primary);

  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={[styles.item, style]}
    >
      <View
        style={[
          isCircle ? styles.circleBox : styles.tileBox,
          !isCircle && AGRO_SHADOWS.card,
        ]}
      >
        <Ionicons name={icon} size={26} color={resolvedIconColor} />
        {badgeText ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badgeText}</Text>
          </View>
        ) : null}
      </View>

      <Text
        style={[styles.label, isCircle && styles.labelOnDark]}
        numberOfLines={2}
      >
        {label}
      </Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  item: {
    alignItems: 'center',
    gap: 7,
    width: 78,
  },
  tileBox: {
    width: AGRO_SIZES.serviceTile,
    height: AGRO_SIZES.serviceTile,
    borderRadius: AGRO_RADIUS.tile,
    backgroundColor: AGRO_COLORS.surface,
    borderWidth: 1,
    borderColor: AGRO_COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  circleBox: {
    width: AGRO_SIZES.circleAction,
    height: AGRO_SIZES.circleAction,
    borderRadius: AGRO_RADIUS.pill,
    backgroundColor: 'rgba(34,197,94,0.28)',
    borderWidth: 1.5,
    borderColor: 'rgba(134,239,172,0.58)',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  label: {
    fontSize: 11.5,
    fontWeight: '700',
    color: AGRO_COLORS.textBody,
    textAlign: 'center',
    lineHeight: 14,
  },
  labelOnDark: {
    fontSize: 12,
    fontWeight: '600',
    color: AGRO_COLORS.background,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    backgroundColor: AGRO_COLORS.primaryBright,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: AGRO_RADIUS.pill,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '800',
    color: AGRO_COLORS.forestDark,
  },
});

export default AgroServiceTile;
