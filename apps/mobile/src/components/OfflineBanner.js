import React from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useNetworkStatus } from '../hooks/useNetworkStatus';
import { useSyncStatus } from '../hooks/useSyncStatus';

function formatPendingLabel(count) {
    return count === 1
        ? '1 registro salvo no aparelho'
        : `${count} registros salvos no aparelho`;
}

/**
 * OfflineBanner
 * Banner reativo de alto contraste (SolarLightTheme) para leitura sob sol forte.
 * Fica oculto quando o aparelho está online e sem pendências de envio.
 */
export default function OfflineBanner({ style, isOnline: isOnlineProp }) {
    const { colors, touchTarget } = useTheme();
    const hasExternalNetworkState = typeof isOnlineProp === 'boolean';
    const { isOnline: hookIsOnline } = useNetworkStatus(!hasExternalNetworkState);
    const isOnline = hasExternalNetworkState ? isOnlineProp : hookIsOnline;
    const {
        isSyncing,
        pendingCount,
        failedCount,
        syncNow,
        retryFailedAndSync,
    } = useSyncStatus();

    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;

    const shouldShow = !isOnline || isSyncing || pendingCount > 0 || failedCount > 0;
    if (!shouldShow) {
        return null;
    }

    let variant = 'offline';
    if (isSyncing) {
        variant = 'syncing';
    } else if (failedCount > 0) {
        variant = 'failed';
    } else if (!isOnline) {
        variant = 'offline';
    } else if (pendingCount > 0) {
        variant = 'pending';
    }

    const paletteByVariant = {
        offline: {
            bg: colors.amberCardBg,
            border: colors.amberCardBorder,
            iconColor: colors.warningDeep,
            titleColor: colors.warningDeep,
            icon: 'cloud-offline-outline',
        },
        syncing: {
            bg: colors.trustBg,
            border: colors.trustBorder,
            iconColor: colors.trustText,
            titleColor: colors.trustText,
            icon: 'sync-outline',
        },
        pending: {
            bg: colors.amberCardBg,
            border: colors.amberCardBorder,
            iconColor: colors.warningDeep,
            titleColor: colors.warningDeep,
            icon: 'cloud-upload-outline',
        },
        failed: {
            bg: colors.dangerSoftBg,
            border: colors.danger,
            iconColor: colors.error,
            titleColor: colors.error,
            icon: 'alert-circle-outline',
        },
    };

    const palette = paletteByVariant[variant];

    let title = '';
    let subtitle = '';
    let actionLabel = null;
    let onAction = null;

    if (variant === 'syncing') {
        title = 'Atualizando dados...';
        subtitle =
            pendingCount > 0
                ? `${formatPendingLabel(pendingCount)} sendo enviados.`
                : 'Verificando atualizações da fazenda.';
    } else if (variant === 'failed') {
        title =
            failedCount === 1
                ? '1 registro não pôde ser enviado'
                : `${failedCount} registros não puderam ser enviados`;
        subtitle = isOnline
            ? 'Toque no botão abaixo para tentar enviar novamente.'
            : 'Os dados continuam salvos no aparelho. Tente novamente quando o sinal voltar.';
        if (isOnline) {
            actionLabel = 'Tentar novamente';
            onAction = retryFailedAndSync;
        }
    } else if (variant === 'offline') {
        title = 'Sem sinal de internet';
        subtitle =
            pendingCount > 0
                ? `${formatPendingLabel(pendingCount)} — serão enviados ao reconectar.`
                : 'Você pode continuar registrando normalmente no aparelho.';
    } else {
        title = formatPendingLabel(pendingCount);
        subtitle = 'Sinal disponível para envio agora.';
        actionLabel = 'Enviar agora';
        onAction = syncNow;
    }

    return (
        <View
            testID="offline-banner"
            accessibilityRole="summary"
            style={[
                styles.container,
                {
                    backgroundColor: palette.bg,
                    borderColor: palette.border,
                },
                style,
            ]}
        >
            <View style={styles.row}>
                <View style={styles.iconWrap}>
                    {variant === 'syncing' ? (
                        <ActivityIndicator size="small" color={palette.iconColor} />
                    ) : (
                        <Ionicons name={palette.icon} size={22} color={palette.iconColor} />
                    )}
                </View>

                <View style={styles.textWrap}>
                    <Text style={[styles.title, { color: palette.titleColor }]}>
                        {title}
                    </Text>
                    <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
                        {subtitle}
                    </Text>
                </View>
            </View>

            {actionLabel && onAction ? (
                <TouchableOpacity
                    testID="offline-banner-action"
                    accessibilityRole="button"
                    accessibilityLabel={actionLabel}
                    onPress={onAction}
                    activeOpacity={0.8}
                    style={[
                        styles.actionBtn,
                        {
                            minHeight: minTouchHeight,
                            minWidth: minTouchWidth,
                            backgroundColor: variant === 'failed' ? colors.error : colors.primary,
                        },
                    ]}
                >
                    <Text style={[styles.actionText, { color: colors.textOnPrimary }]}>
                        {actionLabel}
                    </Text>
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        marginHorizontal: 16,
        marginTop: 12,
        padding: 14,
        borderRadius: 14,
        borderWidth: 1,
        gap: 10,
    },
    row: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
    },
    iconWrap: {
        paddingTop: 2,
    },
    textWrap: {
        flex: 1,
        gap: 2,
    },
    title: {
        fontSize: 16,
        fontWeight: '700',
    },
    subtitle: {
        fontSize: 14,
        lineHeight: 20,
    },
    actionBtn: {
        borderRadius: 10,
        paddingHorizontal: 16,
        paddingVertical: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionText: {
        fontSize: 16,
        fontWeight: '700',
    },
});
