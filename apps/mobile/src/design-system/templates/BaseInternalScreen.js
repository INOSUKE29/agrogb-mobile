import React from 'react';
import { View, ScrollView, StyleSheet, StatusBar } from 'react-native';
import { AGRO_COLORS, AGRO_SPACING } from '../tokens';
import { AgroHeader } from '../components/AgroHeader';
import { AgroStateView } from '../components/AgroStateView';

/**
 * BaseInternalScreen — Molde oficial para todas as +40 telas internas do AgroGB.
 * Implementa fielmente 00-tela-interna-base.html:
 *   - AgroHeader verde-floresta + onda SVG dupla
 *   - Corpo claro de alto contraste (#F8FAFC) com rolagem vertical única
 *   - Suporte nativo aos 5 estados: loading | success | empty | error | offline
 *   - Slot opcional para footer ou BottomDock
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
      <StatusBar barStyle="light-content" backgroundColor={AGRO_COLORS.forestDark} />

      <AgroHeader
        title={title}
        subtitle={subtitle}
        roleLabel={roleLabel}
        onBack={onBack}
        rightSlot={rightSlot}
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

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: AGRO_COLORS.background,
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
    backgroundColor: AGRO_COLORS.surface,
    borderTopWidth: 1,
    borderColor: AGRO_COLORS.border,
  },
});

export default BaseInternalScreen;
