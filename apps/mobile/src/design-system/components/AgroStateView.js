import React from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AGRO_COLORS, AGRO_RADIUS, AGRO_TYPOGRAPHY } from '../tokens';
import { AgroButton } from './AgroButton';
import { AgroAddButton } from './AgroAddButton';

const STATE_CONFIG = {
  empty: {
    icon: 'leaf-outline',
    color: AGRO_COLORS.primary,
    bg: AGRO_COLORS.primarySoftBg,
    title: 'Nenhum registro ainda',
    description: 'Adicione o primeiro item para começar.',
  },
  error: {
    icon: 'alert-circle-outline',
    color: AGRO_COLORS.danger,
    bg: AGRO_COLORS.dangerBg,
    title: 'Não foi possível carregar',
    description: 'Verifique os dados e tente novamente.',
  },
  offline: {
    icon: 'cloud-offline-outline',
    color: AGRO_COLORS.amberDark,
    bg: AGRO_COLORS.amberSoft,
    title: 'Modo Offline Ativo',
    description: 'Seus registros serão salvos localmente e sincronizados quando voltar a conexão.',
  },
};

/**
 * AgroStateView — Padroniza os estados Loading, Empty, Error e Offline nas +40 telas.
 */
export function AgroStateView({
  state = 'empty',
  title,
  description,
  actionLabel,
  onAction,
}) {
  if (state === 'loading') {
    return (
      <View style={styles.wrap}>
        <ActivityIndicator size="large" color={AGRO_COLORS.primary} />
        <Text style={styles.title}>{title || 'Carregando dados...'}</Text>
      </View>
    );
  }

  const cfg = STATE_CONFIG[state] || STATE_CONFIG.empty;

  return (
    <View style={styles.wrap}>
      <View style={[styles.iconCircle, { backgroundColor: cfg.bg }]}>
        <Ionicons name={cfg.icon} size={30} color={cfg.color} />
      </View>
      <Text style={styles.title}>{title || cfg.title}</Text>
      <Text style={styles.desc}>{description || cfg.description}</Text>
      {actionLabel && onAction ? (
        state === 'empty' ? (
          <AgroAddButton
            title={actionLabel}
            onPress={onAction}
            style={styles.actionBtn}
          />
        ) : (
          <AgroButton
            title={actionLabel}
            onPress={onAction}
            variant={state === 'error' ? 'primary' : 'ghost'}
            style={styles.actionBtn}
          />
        )
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 24,
    gap: 10,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: AGRO_RADIUS.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  title: {
    fontSize: AGRO_TYPOGRAPHY.sectionTitle,
    fontWeight: '800',
    color: AGRO_COLORS.textPrimary,
    textAlign: 'center',
  },
  desc: {
    fontSize: AGRO_TYPOGRAPHY.body,
    color: AGRO_COLORS.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
  },
  actionBtn: {
    marginTop: 8,
    minWidth: 180,
  },
});

export default AgroStateView;
