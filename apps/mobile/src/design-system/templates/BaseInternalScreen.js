import React, { useMemo } from 'react';
import { View, ScrollView, StyleSheet, StatusBar } from 'react-native';
import { AGRO_SPACING, useAgroColors } from '../tokens';
import { AgroHeader } from '../components/AgroHeader';
import { AgroStateView } from '../components/AgroStateView';

/**
 * BaseInternalScreen — Molde oficial para todas as +40 telas internas do AgroGB.
 * Reativo ao tema ativo (Claro / Solar / Escuro) via useAgroColors().
 */
export function BaseInternalScreen({
  title,
  subtitle,
  roleLabel,
  onBack,
  rightSlot,
  scrollable = true,
  state = 'success',
  stateTitle,
  stateDescription,
  stateActionLabel,
  onStateAction,
  footer,
  contentContainerStyle,
  children,
}) {
  const colors = useAgroColors();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const showStateView = state && state !== 'success';

  const bodyContent = showStateView ? (
    <AgroStateView
      state={state}
      title={stateTitle}
      description={stateDescription}
      actionLabel={stateActionLabel}
      onAction={onStateAction}
    />
  ) : (
    children
  );

  return (
    <View style={styles.screen}>
      <StatusBar barStyle="light-content" backgroundColor={colors.forestDark} />

      <AgroHeader
        title={title}
        subtitle={subtitle}
        roleLabel={roleLabel}
        onBack={onBack}
        rightSlot={rightSlot}
        waveColor={colors.background}
      />

      {scrollable ? (
        <ScrollView
          style={styles.flex}
          contentContainerStyle={[styles.body, contentContainerStyle]}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {bodyContent}
        </ScrollView>
      ) : (
        <View style={[styles.flex, styles.body, contentContainerStyle]}>
          {bodyContent}
        </View>
      )}

      {footer ? <View style={styles.footer}>{footer}</View> : null}
    </View>
  );
}

const createStyles = (colors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    body: {
      paddingHorizontal: AGRO_SPACING.screenX,
      paddingTop: 14,
      paddingBottom: 32,
      gap: 14,
    },
    footer: {
      backgroundColor: colors.surface,
      borderTopWidth: 1,
      borderColor: colors.border,
    },
  });

export default BaseInternalScreen;
