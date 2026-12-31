import React, { useMemo } from 'react';
import { View, Text, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AGRO_RADIUS, AGRO_TYPOGRAPHY, useAgroColors } from '../tokens';
import { AgroButton } from './AgroButton';
import { AgroAddButton } from './AgroAddButton';

/**
 * AgroStateView — Padroniza os estados Loading, Empty, Error e Offline com suporte a Claro/Solar/Escuro.
 */
export function AgroStateView({
  state = 'empty',
  title,
  description,
  actionLabel,
  onAction,
}) {
  const colors = useAgroColors();
  const styles = useMemo(() => createStyles(colors), [colors]);

  const stateConfig = {
    empty: {
      icon: 'leaf-outline',
      color: colors.primary,
      bg: colors.primarySoftBg,
      title: 'Nenhum registro ainda',
      description: 'Adicione o primeiro item para começar.',
    },
    error: {
      icon: 'alert-circle-outline',
      color: colors.danger,
      bg: colors.dangerBg,
      title: 'Não foi possível carregar',
      description: 'Verifique os dados e tente novamente.',
    },
    offline: {
      icon: 'cloud-offline-outline',
      color: colors.amberDark,
      bg: colors.amberSoft,
      title: 'Modo Offline Ativo',
      description: 'Seus registros serão salvos localmente e sincronizados quando voltar a conexão.',
    },
  };

  if (state === 'loading') {
    return (
      <View style={styles.wrap}>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text style={styles.title}>{title || 'Carregando dados...'}</Text>
      </View>
    );
  }

  const cfg = stateConfig[state] || stateConfig.empty;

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

const createStyles = (colors) =>
  StyleSheet.create({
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
      color: colors.textPrimary,
      textAlign: 'center',
    },
    desc: {
      fontSize: AGRO_TYPOGRAPHY.body,
      color: colors.textSecondary,
      textAlign: 'center',
      lineHeight: 20,
    },
    actionBtn: {
      marginTop: 8,
      minWidth: 180,
    },
  });

export default AgroStateView;
