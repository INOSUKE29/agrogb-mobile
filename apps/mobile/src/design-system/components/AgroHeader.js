import React, { useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AGRO_GRADIENTS, AGRO_RADIUS, AGRO_SPACING, AGRO_TYPOGRAPHY, useAgroColors } from '../tokens';

/**
 * AgroHeader — Cabeçalho oficial das telas internas (gradiente verde-floresta + onda SVG dupla).
 * O waveColor adapta-se automaticamente ao tema ativo (Claro / Solar / Escuro).
 */
export function AgroHeader({
  title,
  subtitle,
  roleLabel,
  onBack,
  rightSlot,
  showWave = true,
  waveColor,
}) {
  const insets = useSafeAreaInsets();
  const colors = useAgroColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const resolvedWaveColor = waveColor || colors.background;

  return (
    <LinearGradient
      colors={AGRO_GRADIENTS.hero}
      start={{ x: 0, y: 0 }}
      end={{ x: 0.85, y: 1 }}
      style={[
        styles.headerWrap,
        {
          paddingTop: Math.max(insets.top, 14) + 8,
          paddingBottom: showWave ? 34 : 18,
        },
      ]}
    >
      <View style={styles.row}>
        <View style={styles.left}>
          {onBack ? (
            <TouchableOpacity
              onPress={onBack}
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              style={styles.backBtn}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="chevron-back" size={24} color={colors.textOnDark} />
            </TouchableOpacity>
          ) : null}

          <View style={styles.titleWrap}>
            <Text style={styles.title} numberOfLines={1}>
              {title}
            </Text>
            {subtitle ? (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            ) : null}
          </View>
        </View>

        <View style={styles.right}>
          {rightSlot}
          {roleLabel ? (
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>{roleLabel}</Text>
            </View>
          ) : null}
        </View>
      </View>

      {showWave ? (
        <View pointerEvents="none" style={styles.waveWrap}>
          <Svg width="100%" height={26} viewBox="0 0 412 26" preserveAspectRatio="none">
            <Path
              d="M0,12 C120,28 280,-4 412,14 L412,26 L0,26 Z"
              fill="rgba(255,255,255,0.14)"
            />
            <Path
              d="M0,17 C140,2 300,28 412,12 L412,26 L0,26 Z"
              fill={resolvedWaveColor}
            />
          </Svg>
        </View>
      ) : null}
    </LinearGradient>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    headerWrap: {
      paddingHorizontal: AGRO_SPACING.screenX,
      position: 'relative',
      overflow: 'hidden',
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
    },
    left: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
    },
    backBtn: {
      width: 44,
      height: 44,
      marginLeft: -10,
      borderRadius: AGRO_RADIUS.pill,
      alignItems: 'center',
      justifyContent: 'center',
    },
    titleWrap: {
      flex: 1,
    },
    title: {
      fontSize: AGRO_TYPOGRAPHY.headerTitle,
      fontWeight: '800',
      color: colors.textOnDark,
    },
    subtitle: {
      fontSize: AGRO_TYPOGRAPHY.caption,
      fontWeight: '600',
      color: colors.heroSubtext,
      marginTop: 2,
    },
    right: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    roleBadge: {
      backgroundColor: 'rgba(255,255,255,0.16)',
      paddingHorizontal: 10,
      paddingVertical: 4,
      borderRadius: AGRO_RADIUS.pill,
    },
    roleBadgeText: {
      fontSize: AGRO_TYPOGRAPHY.badge,
      fontWeight: '700',
      color: '#DCFCE7',
    },
    waveWrap: {
      position: 'absolute',
      bottom: -1,
      left: 0,
      right: 0,
      height: 26,
    },
  });

export default AgroHeader;
