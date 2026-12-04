import React from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import ScreenHeader from '../common/ScreenHeader';
import BottomDock from '../BottomDock';

/**
 * Card padrão interno do molde `00-tela-interna-base` (borda lateral verde ou âmbar).
 */
export function AgroInternalCard({ variant = 'accent', style, children, testID }) {
    const { colors, metrics } = useTheme();
    const isAmber = variant === 'amber';
    const isAccent = variant === 'accent';

    return (
        <View
            testID={testID}
            style={[
                styles.internalCard,
                {
                    backgroundColor: isAmber ? colors.amberCardBg : colors.card,
                    borderColor: isAmber ? colors.amberCardBorder : colors.border,
                    borderLeftWidth: isAmber || isAccent ? 4 : 1,
                    borderLeftColor: isAmber
                        ? colors.warning
                        : isAccent
                        ? colors.primary
                        : colors.border,
                    borderRadius: metrics?.cardRadius || 18,
                    shadowColor: colors.textPrimary,
                },
                style,
            ]}
        >
            {children}
        </View>
    );
}

/**
 * Molde padrão para todas as telas internas do AgroGB (`tela-interna-base`).
 * Consome exclusivamente `SolarLightTheme` via `ThemeContext` (zero hex hardcoded),
 * garante rolagem única com cabeçalho rolando junto, trata os 5 estados obrigatórios
 * (Loading, Success, Empty, Error acionável e Offline) e mantém apenas BottomDock fixo.
 */
export default function BaseInternalScreen({
    title,
    subtitle,
    roleBadge = 'Produtor',
    onBack,
    rightActions,
    activeTab = 'campo',
    onSelectTab,
    showBottomDock = true,
    useKeyboardAvoiding = false,
    status = 'success', // 'loading' | 'success' | 'empty' | 'error'
    isOffline = false,
    pendingSyncCount = 0,
    emptyTitle = 'Nenhum registro encontrado',
    emptyDescription = 'Cadastre um novo item para começar a acompanhar seus dados aqui.',
    emptyActionLabel,
    onEmptyAction,
    errorTitle = 'Não foi possível carregar os dados',
    errorDescription = 'Ocorreu uma falha ao ler os registros locais. Tente novamente.',
    onRetry,
    children,
}) {
    const { colors, metrics, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;

    const scrollBody = (
        <ScrollView
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={[
                styles.scrollContent,
                showBottomDock ? styles.withDockPadding : styles.withoutDockPadding,
            ]}
        >
            <ScreenHeader
                title={title}
                subtitle={subtitle}
                roleBadge={roleBadge}
                onBack={onBack}
                rightActions={rightActions}
                variant="hero"
            />

            <View style={styles.body}>
                {isOffline ? (
                    <View
                        testID="base-screen-offline-banner"
                        style={[
                            styles.offlineBanner,
                            {
                                backgroundColor: colors.amberCardBg,
                                borderColor: colors.amberCardBorder,
                                borderLeftColor: colors.warning,
                            },
                        ]}
                    >
                        <Ionicons name="cloud-offline-outline" size={20} color={colors.warningDeep} />
                        <Text style={[styles.offlineText, { color: colors.warningDeep }]}>
                            Modo Offline • {pendingSyncCount} registro(s) na fila de sincronização
                        </Text>
                    </View>
                ) : null}

                {status === 'loading' ? (
                    <View
                        testID="base-screen-loading"
                        style={[
                            styles.stateCard,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.border,
                                borderLeftColor: colors.primary,
                                borderRadius: metrics?.cardRadius || 18,
                            },
                        ]}
                    >
                        <ActivityIndicator size="large" color={colors.primary} />
                        <Text style={[styles.stateDescription, { color: colors.textSecondary }]}>
                            Carregando dados locais...
                        </Text>
                    </View>
                ) : null}

                {status === 'error' ? (
                    <View
                        testID="base-screen-error"
                        style={[
                            styles.stateCard,
                            {
                                backgroundColor: colors.dangerBg,
                                borderColor: colors.error,
                                borderLeftColor: colors.error,
                                borderRadius: metrics?.cardRadius || 18,
                            },
                        ]}
                    >
                        <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
                        <Text style={[styles.stateTitle, { color: colors.error }]}>
                            {errorTitle}
                        </Text>
                        <Text style={[styles.stateDescription, { color: colors.textPrimary }]}>
                            {errorDescription}
                        </Text>
                        {onRetry ? (
                            <TouchableOpacity
                                testID="base-screen-retry"
                                accessibilityRole="button"
                                onPress={onRetry}
                                style={[
                                    styles.actionBtn,
                                    {
                                        backgroundColor: colors.primary,
                                        minHeight: minTouchHeight,
                                    },
                                ]}
                            >
                                <Text style={[styles.actionBtnText, { color: colors.textOnPrimary }]}>
                                    Tentar novamente
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}

                {status === 'empty' ? (
                    <View
                        testID="base-screen-empty"
                        style={[
                            styles.stateCard,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.border,
                                borderLeftColor: colors.primary,
                                borderRadius: metrics?.cardRadius || 18,
                            },
                        ]}
                    >
                        <Ionicons name="leaf-outline" size={30} color={colors.primary} />
                        <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
                            {emptyTitle}
                        </Text>
                        <Text style={[styles.stateDescription, { color: colors.textSecondary }]}>
                            {emptyDescription}
                        </Text>
                        {emptyActionLabel && onEmptyAction ? (
                            <TouchableOpacity
                                testID="base-screen-empty-cta"
                                accessibilityRole="button"
                                onPress={onEmptyAction}
                                style={[
                                    styles.actionBtn,
                                    {
                                        backgroundColor: colors.primary,
                                        minHeight: minTouchHeight,
                                    },
                                ]}
                            >
                                <Text style={[styles.actionBtnText, { color: colors.textOnPrimary }]}>
                                    {emptyActionLabel}
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                    </View>
                ) : null}

                {status === 'success' ? children : null}
            </View>
        </ScrollView>
    );

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]}>
            <StatusBar barStyle="light-content" backgroundColor={colors.heroStart} />

            {useKeyboardAvoiding ? (
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                    style={styles.flex}
                >
                    {scrollBody}
                </KeyboardAvoidingView>
            ) : (
                scrollBody
            )}

            {showBottomDock ? (
                <BottomDock activeTab={activeTab} onSelectTab={onSelectTab} />
            ) : null}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    flex: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
    },
    withDockPadding: {
        paddingBottom: 108,
    },
    withoutDockPadding: {
        paddingBottom: 28,
    },
    body: {
        paddingHorizontal: 18,
        paddingTop: 12,
        gap: 14,
    },
    internalCard: {
        borderWidth: 1,
        padding: 16,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.06,
        shadowRadius: 8,
        elevation: 2,
    },
    offlineBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderRadius: 16,
        borderWidth: 1,
        borderLeftWidth: 4,
    },
    offlineText: {
        flex: 1,
        fontSize: 14,
        fontWeight: '700',
    },
    stateCard: {
        borderWidth: 1,
        borderLeftWidth: 4,
        padding: 20,
        alignItems: 'center',
        gap: 10,
    },
    stateTitle: {
        fontSize: 16,
        fontWeight: '800',
        textAlign: 'center',
    },
    stateDescription: {
        fontSize: 14,
        lineHeight: 20,
        textAlign: 'center',
    },
    actionBtn: {
        marginTop: 6,
        paddingHorizontal: 22,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    actionBtnText: {
        fontSize: 15,
        fontWeight: '800',
    },
});
