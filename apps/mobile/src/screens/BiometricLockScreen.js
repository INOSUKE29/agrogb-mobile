import React, { useEffect, useRef, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';

export default function BiometricLockScreen() {
    const { colors } = useTheme();
    const { user, unlockWithBiometrics, logout } = useAuth();
    const [authenticating, setAuthenticating] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const autoPromptedRef = useRef(false);

    const palette = {
        bg: colors?.background ?? colors?.bg ?? '#F8FAFC',
        surface: colors?.surface ?? colors?.card ?? '#FFFFFF',
        border: colors?.border ?? '#E2E8F0',
        primary: colors?.primary ?? '#15803D',
        textPrimary: colors?.textPrimary ?? '#0F172A',
        textSecondary: colors?.textSecondary ?? '#475569',
        danger: colors?.danger ?? '#DC2626',
        dangerBg: colors?.dangerBg ?? '#FEF2F2',
        dangerBorder: colors?.dangerBorder ?? '#FECACA',
    };

    const handleUnlock = async () => {
        if (authenticating) return;
        setAuthenticating(true);
        setErrorMessage('');
        try {
            const result = await unlockWithBiometrics();
            if (!result?.success) {
                setErrorMessage(
                    result?.error || 'Não foi possível validar sua biometria. Tente novamente.'
                );
            }
        } catch {
            setErrorMessage('Falha ao validar biometria. Tente novamente ou saia da conta.');
        } finally {
            setAuthenticating(false);
        }
    };

    const handleLogout = async () => {
        if (authenticating) return;
        await logout();
    };

    useEffect(() => {
        if (!autoPromptedRef.current) {
            autoPromptedRef.current = true;
            handleUnlock();
        }
    }, []);

    const displayName = user?.nome || user?.email || 'Usuário AgroGB';

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: palette.bg }]} testID="biometric-lock-screen">
            <View style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                <View style={styles.iconCircle}>
                    <Ionicons name="finger-print" size={44} color={palette.primary} />
                </View>

                <Text style={[styles.title, { color: palette.textPrimary }]}>
                    AgroGB Protegido
                </Text>

                <Text style={[styles.subtitle, { color: palette.textSecondary }]}>
                    Confirme sua biometria para continuar como {displayName}.
                </Text>

                {errorMessage ? (
                    <View
                        style={[
                            styles.errorBox,
                            { backgroundColor: palette.dangerBg, borderColor: palette.dangerBorder },
                        ]}
                        testID="biometric-error-box"
                    >
                        <Ionicons name="alert-circle-outline" size={20} color={palette.danger} />
                        <Text style={[styles.errorText, { color: palette.danger }]}>
                            {errorMessage}
                        </Text>
                    </View>
                ) : null}

                <TouchableOpacity
                    testID="biometric-unlock-button"
                    accessibilityRole="button"
                    accessibilityLabel="Desbloquear com biometria"
                    style={[styles.primaryButton, { backgroundColor: palette.primary }]}
                    onPress={handleUnlock}
                    disabled={authenticating}
                    activeOpacity={0.85}
                >
                    {authenticating ? (
                        <ActivityIndicator color="#FFFFFF" />
                    ) : (
                        <>
                            <Ionicons name="lock-open-outline" size={20} color="#FFFFFF" />
                            <Text style={styles.primaryButtonText}>Desbloquear com Biometria</Text>
                        </>
                    )}
                </TouchableOpacity>

                <TouchableOpacity
                    testID="biometric-logout-button"
                    accessibilityRole="button"
                    accessibilityLabel="Sair e trocar conta"
                    style={[styles.secondaryButton, { borderColor: palette.border }]}
                    onPress={handleLogout}
                    disabled={authenticating}
                    activeOpacity={0.85}
                >
                    <Ionicons name="log-out-outline" size={20} color={palette.textSecondary} />
                    <Text style={[styles.secondaryButtonText, { color: palette.textPrimary }]}>
                        Sair e trocar conta
                    </Text>
                </TouchableOpacity>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 20,
    },
    card: {
        width: '100%',
        maxWidth: 420,
        borderRadius: 18,
        borderWidth: 1,
        padding: 24,
        alignItems: 'center',
    },
    iconCircle: {
        width: 80,
        height: 80,
        borderRadius: 40,
        backgroundColor: '#ECFDF5',
        borderWidth: 1,
        borderColor: '#A7F3D0',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 16,
    },
    title: {
        fontSize: 22,
        fontWeight: '800',
        textAlign: 'center',
        marginBottom: 8,
    },
    subtitle: {
        fontSize: 16,
        lineHeight: 22,
        textAlign: 'center',
        marginBottom: 20,
    },
    errorBox: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 16,
    },
    errorText: {
        flex: 1,
        fontSize: 14,
        fontWeight: '600',
        lineHeight: 20,
    },
    primaryButton: {
        width: '100%',
        minHeight: 52,
        borderRadius: 12,
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
        marginBottom: 12,
    },
    primaryButtonText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    secondaryButton: {
        width: '100%',
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1,
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 8,
        paddingHorizontal: 16,
    },
    secondaryButtonText: {
        fontSize: 16,
        fontWeight: '600',
    },
});
