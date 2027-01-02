import React, { useState, useEffect, useRef } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Alert,
    KeyboardAvoidingView,
    ScrollView,
    Platform,
    Image,
    StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

import AgroInput from '../components/common/AgroInput';
import AgroButton from '../components/common/AgroButton';
import { executeQuery } from '../database/database';
import { AuthService } from '../services/authService';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/ThemeContext';

const LOGIN_LOGO = require('../../assets/logo_agrogb_nome.png');
const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;
const AGROGB_BIO_STORAGE = 'agrogb_biometric_credentials';
const REMEMBER_ACCESS_KEY = '@agrogb_remember_access';
const REMEMBERED_EMAIL_KEY = '@agrogb_remembered_email';
const LOGIN_TIMEOUT_MS = 15000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const withTimeout = (promise, ms) =>
    new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            reject(new Error('LOGIN_TIMEOUT'));
        }, ms);
        promise
            .then((value) => {
                clearTimeout(timer);
                resolve(value);
            })
            .catch((reason) => {
                clearTimeout(timer);
                reject(reason);
            });
    });

export function validateLoginEmail(rawEmail) {
    const trimmed = (rawEmail || '').trim();
    if (!trimmed) {
        return 'E-mail obrigatório. Digite o e-mail cadastrado na sua conta (ex.: nome@fazenda.com.br).';
    }
    if (!EMAIL_REGEX.test(trimmed)) {
        return 'Formato de e-mail inválido. Verifique se o endereço contém "@" e domínio (ex.: nome@dominio.com).';
    }
    return '';
}

export function validateLoginPassword(rawPassword) {
    const trimmed = (rawPassword || '').trim();
    if (!trimmed) {
        return 'Senha obrigatória. Digite sua senha de acesso para entrar no sistema.';
    }
    if (trimmed.length < 6) {
        return 'Senha muito curta. Digite pelo menos 6 caracteres ou toque em "Esqueci minha senha".';
    }
    return '';
}

export function buildActionableLoginError(rawError) {
    const msg = String(rawError?.message || rawError || '').toLowerCase();

    if (msg.includes('invalid login credentials') || msg.includes('invalid credentials')) {
        return {
            icon: 'alert-circle-outline',
            title: 'E-mail ou senha incorretos',
            message:
                'Os dados informados não conferem com nenhuma conta ativa. Revise a digitação ou use "Esqueci minha senha" para redefinir seu acesso.',
        };
    }

    if (msg.includes('email not confirmed')) {
        return {
            icon: 'mail-unread-outline',
            title: 'Confirmação de e-mail pendente',
            message:
                'Sua conta aguarda confirmação de cadastro. Abra sua caixa de entrada e clique no link enviado pelo AgroGB antes de entrar.',
        };
    }

    if (msg.includes('rate limit')) {
        return {
            icon: 'time-outline',
            title: 'Muitas tentativas em sequência',
            message:
                'Por proteção da sua conta, aguarde alguns minutos antes de tentar entrar novamente ou redefina sua senha.',
        };
    }

    if (
        msg.includes('login_timeout') ||
        msg.includes('network request failed') ||
        msg.includes('failed to fetch') ||
        msg.includes('offline')
    ) {
        return {
            icon: 'cloud-offline-outline',
            title: 'Falha de conexão com o servidor',
            message:
                'Não foi possível validar suas credenciais devido à falta ou oscilação de internet. Conecte-se a uma rede Wi-Fi ou móvel e tente novamente.',
        };
    }

    return {
        icon: 'alert-circle-outline',
        title: 'Não foi possível concluir o acesso',
        message:
            'O serviço de autenticação não respondeu no momento. Verifique sua conexão com a internet e tente entrar novamente.',
    };
}

export default function LoginScreen({ navigation }) {
    const { login, loadSession } = useAuth();
    const { colors, metrics, touchTarget, isDark, setTheme } = useTheme();

    const [email, setEmail] = useState('');
    const [senha, setSenha] = useState('');
    const [rememberAccess, setRememberAccess] = useState(true);
    const [emailError, setEmailError] = useState('');
    const [passwordError, setPasswordError] = useState('');
    const [feedback, setFeedback] = useState(null);
    const [loading, setLoading] = useState(false);
    const [loadingState, setLoadingState] = useState('');
    const [isBiometricSupported, setIsBiometricSupported] = useState(false);
    const [hasBiometricKey, setHasBiometricKey] = useState(false);

    const isSubmittingRef = useRef(false);
    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;

    useEffect(() => {
        let isMounted = true;

        const bootstrapPreferencesAndBiometrics = async () => {
            try {
                const [savedRemember, savedEmail] = await Promise.all([
                    AsyncStorage.getItem(REMEMBER_ACCESS_KEY),
                    AsyncStorage.getItem(REMEMBERED_EMAIL_KEY),
                ]);

                if (!isMounted) return;

                const shouldRemember = savedRemember !== 'false';
                setRememberAccess(shouldRemember);
                if (shouldRemember && savedEmail) {
                    setEmail(savedEmail);
                }
            } catch (prefErr) {
                console.warn('[LoginScreen] Falha ao restaurar preferência de e-mail:', prefErr?.message || prefErr);
            }

            try {
                const compatible = await LocalAuthentication.hasHardwareAsync();
                const enrolled = compatible ? await LocalAuthentication.isEnrolledAsync() : false;
                const storedBio = enrolled ? await SecureStore.getItemAsync(AGROGB_BIO_STORAGE) : null;

                if (!isMounted) return;

                setIsBiometricSupported(Boolean(compatible && enrolled));
                setHasBiometricKey(Boolean(storedBio));
            } catch (bioErr) {
                console.warn('[LoginScreen] Biometria indisponível na inicialização:', bioErr?.message || bioErr);
            }
        };

        bootstrapPreferencesAndBiometrics();

        return () => {
            isMounted = false;
        };
    }, []);

    const handleEmailBlur = () => {
        const sanitized = email.trim();
        if (sanitized !== email) {
            setEmail(sanitized);
        }
        setEmailError(validateLoginEmail(sanitized));
    };

    const handlePasswordBlur = () => {
        setPasswordError(validateLoginPassword(senha));
    };

    const syncLocalOperationalUserCache = async (authSession, cleanEmail) => {
        const finalEmail = (authSession.email || cleanEmail || '').trim().toLowerCase();
        const role = authSession.role || 'PENDENTE';
        const nivel = role === 'AGRONOMO' || role === 'ADMIN' ? 'AGRONOMO' : 'USUARIO';
        const nomeCompleto = authSession.nome_completo || 'USUÁRIO AGROGB';
        const nowIso = new Date().toISOString();

        const localCheck = await executeQuery('SELECT uuid FROM usuarios WHERE uuid = ?', [authSession.id]);

        if (localCheck?.rows?.length > 0) {
            await executeQuery(
                'UPDATE usuarios SET senha = NULL, nivel = ?, role = ?, email = ?, nome_completo = ?, last_updated = ?, sync_status = 1 WHERE uuid = ?',
                [nivel, role, finalEmail, nomeCompleto, nowIso, authSession.id]
            );
        } else {
            await executeQuery(
                'INSERT INTO usuarios (uuid, usuario, senha, nivel, role, email, nome_completo, telefone, endereco, last_updated, sync_status) VALUES (?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, 1)',
                [
                    authSession.id,
                    authSession.usuario || finalEmail.split('@')[0],
                    nivel,
                    role,
                    finalEmail,
                    nomeCompleto,
                    '',
                    '',
                    nowIso,
                ]
            );
        }
    };

    const persistRememberPreference = async (cleanEmail) => {
        await AsyncStorage.setItem(REMEMBER_ACCESS_KEY, rememberAccess ? 'true' : 'false');
        if (rememberAccess) {
            await AsyncStorage.setItem(REMEMBERED_EMAIL_KEY, cleanEmail);
        } else {
            await AsyncStorage.removeItem(REMEMBERED_EMAIL_KEY);
        }
    };

    const promptBiometricEnrollmentIfEligible = async (userId) => {
        if (!rememberAccess || !isBiometricSupported || hasBiometricKey) {
            return;
        }

        try {
            const existingKey = await SecureStore.getItemAsync(AGROGB_BIO_STORAGE);
            if (existingKey) {
                return;
            }

            Alert.alert(
                'Desbloqueio Rápido',
                'Deseja usar sua biometria nos próximos acessos para desbloquear sua sessão com segurança?',
                [
                    { text: 'Agora não', style: 'cancel' },
                    {
                        text: 'Ativar biometria',
                        onPress: async () => {
                            try {
                                const auth = await LocalAuthentication.authenticateAsync({
                                    promptMessage: 'Confirme sua biometria para ativar',
                                });
                                if (auth.success) {
                                    await SecureStore.setItemAsync(
                                        AGROGB_BIO_STORAGE,
                                        JSON.stringify({ uuid: userId }),
                                        { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
                                    );
                                    setHasBiometricKey(true);
                                }
                            } catch (enrollErr) {
                                console.warn('[LoginScreen] Falha ao vincular biometria:', enrollErr?.message || enrollErr);
                            }
                        },
                    },
                ]
            );
        } catch (readErr) {
            console.warn('[LoginScreen] Não foi possível verificar chave biométrica:', readErr?.message || readErr);
        }
    };

    const handleLogin = async () => {
        if (isSubmittingRef.current || loading) {
            return;
        }

        const cleanEmail = email.trim().toLowerCase();
        const cleanPassword = senha.trim();

        if (cleanEmail !== email) {
            setEmail(cleanEmail);
        }

        const nextEmailError = validateLoginEmail(cleanEmail);
        const nextPasswordError = validateLoginPassword(cleanPassword);

        setEmailError(nextEmailError);
        setPasswordError(nextPasswordError);

        if (nextEmailError || nextPasswordError) {
            setFeedback({
                icon: 'alert-circle-outline',
                title: 'Campos pendentes de revisão',
                message: 'Corrija as orientações destacadas em E-mail ou Senha antes de tocar em Entrar.',
            });
            return;
        }

        setFeedback(null);
        isSubmittingRef.current = true;
        setLoading(true);
        setLoadingState('Verificando conexão...');

        try {
            // Checagem rápida de rede (máx. 1,5s) para não atrasar o login
            const netState = await Promise.race([
                NetInfo.fetch(),
                new Promise((resolve) => setTimeout(() => resolve(null), 1500)),
            ]);
            if (netState && netState.isConnected === false) {
                setFeedback({
                    icon: 'cloud-offline-outline',
                    title: 'Sem conexão com a internet',
                    message:
                        'O login inicial com senha exige conexão para validar seu acesso no servidor. Conecte-se à internet; depois de autenticado, seus dados funcionam offline.',
                });
                return;
            }

            setLoadingState('Validando acesso...');
            const loginResult = await withTimeout(
                AuthService.loginWithEmail(cleanEmail, cleanPassword),
                LOGIN_TIMEOUT_MS
            );

            const authSession = loginResult.session;
            setLoadingState('Entrando...');

            // Libera a entrada imediata na Home; cache operacional SQLite e preferências rodam em paralelo sem bloquear
            await login({
                id: authSession.id,
                email: authSession.email || cleanEmail,
                usuario: authSession.usuario,
                nome: authSession.nome_completo,
                role: authSession.role,
                timestamp: Date.now(),
            });

            Promise.allSettled([
                syncLocalOperationalUserCache(authSession, cleanEmail),
                persistRememberPreference(cleanEmail),
            ]).catch(() => {});

            if (authSession.role !== 'PENDENTE') {
                promptBiometricEnrollmentIfEligible(authSession.id).catch(() => {});
            }
        } catch (err) {
            setFeedback(buildActionableLoginError(err));
        } finally {
            isSubmittingRef.current = false;
            setLoading(false);
            setLoadingState('');
        }
    };

    const handleBiometricUnlock = async () => {
        if (isSubmittingRef.current || loading) {
            return;
        }

        setFeedback(null);
        isSubmittingRef.current = true;
        setLoading(true);
        setLoadingState('Desbloqueando sessão...');

        try {
            const rawCreds = await SecureStore.getItemAsync(AGROGB_BIO_STORAGE);
            if (!rawCreds) {
                setFeedback({
                    icon: 'finger-print-outline',
                    title: 'Biometria ainda não vinculada',
                    message: 'Entre primeiro com seu e-mail e senha para vincular o desbloqueio biométrico neste aparelho.',
                });
                return;
            }

            const auth = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Desbloquear acesso AgroGB',
                fallbackLabel: 'Usar PIN do aparelho',
                disableDeviceFallback: false,
            });

            if (!auth.success) {
                return;
            }

            const parsedCreds = JSON.parse(rawCreds);
            if (!parsedCreds?.uuid) {
                setFeedback({
                    icon: 'key-outline',
                    title: 'Sessão biométrica expirada',
                    message: 'Faça login com seu e-mail e senha conectados à internet para renovar seu token de segurança.',
                });
                return;
            }

            await loadSession();
        } catch (bioErr) {
            setFeedback({
                icon: 'alert-circle-outline',
                title: 'Não foi possível ler a biometria',
                message: 'Use seu e-mail e senha abaixo para acessar normalmente sua conta.',
            });
            console.warn('[LoginScreen] Erro no desbloqueio biométrico:', bioErr?.message || bioErr);
        } finally {
            isSubmittingRef.current = false;
            setLoading(false);
            setLoadingState('');
        }
    };

    return (
        <SafeAreaView
            edges={['top', 'bottom', 'left', 'right']}
            style={[styles.safeArea, { backgroundColor: colors.loginBg }]}
        >
            <StatusBar barStyle="light-content" backgroundColor={colors.loginBg} />

            <View pointerEvents="none" style={styles.bgArtContainer}>
                <Svg width="100%" height="300" viewBox="0 0 412 300" fill="none">
                    <Path d="M0 240 Q 100 190 210 225 T 412 210" stroke={colors.accent} strokeWidth="2" opacity={0.14} />
                    <Path d="M0 265 Q 120 215 240 245 T 412 235" stroke={colors.accent} strokeWidth="1.5" opacity={0.14} />
                    <Path d="M0 290 Q 140 240 260 270 T 412 260" stroke={colors.accent} strokeWidth="1.5" opacity={0.14} />
                </Svg>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.keyboardContainer}
            >
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.scrollContent}
                >
                    {/* 1. TOPO COM LOGO AGROGB (SEM REPETIR NOME/SLOGAN EM JSX) */}
                    <View style={styles.headerSection}>
                        {navigation?.canGoBack?.() ? (
                            <TouchableOpacity
                                testID="login-back-button"
                                accessibilityRole="button"
                                accessibilityLabel="Voltar para tela inicial"
                                onPress={() => navigation.goBack()}
                                style={styles.quickBackBtn}
                            >
                                <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                            </TouchableOpacity>
                        ) : null}
                        <TouchableOpacity
                            testID="login-theme-toggle"
                            accessibilityRole="button"
                            accessibilityLabel="Alternar tema claro ou escuro"
                            onPress={() => setTheme(isDark ? 'solar' : 'dark')}
                            style={styles.quickThemeBtn}
                        >
                            <Ionicons
                                name={isDark ? 'sunny-outline' : 'moon-outline'}
                                size={22}
                                color="#FFFFFF"
                            />
                        </TouchableOpacity>
                        <View pointerEvents="none" style={[styles.logoGlow, { backgroundColor: colors.logoGlow }]} />
                        <View pointerEvents="none" style={[styles.logoGlowInner, { backgroundColor: colors.loginGlowInner }]} />
                        <Image
                            testID="login-official-logo"
                            source={LOGIN_LOGO}
                            style={styles.logoImage}
                            resizeMode="contain"
                            accessibilityLabel="Logotipo AgroGB"
                        />
                    </View>

                    {/* 2. CARD BRANCO DE ALTO CONTRASTE */}
                    <View
                        style={[
                            styles.loginCard,
                            {
                                backgroundColor: colors.surface,
                                borderColor: colors.border,
                                borderRadius: metrics?.heroRadius || 26,
                                shadowColor: colors.textPrimary,
                            },
                        ]}
                    >
                        <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>
                            Bem-vindo de volta!
                        </Text>
                        <Text style={[styles.cardSubtitle, { color: colors.textSecondary }]}>
                            Faça login para continuar
                        </Text>

                        {feedback ? (
                            <View
                                testID="login-feedback-banner"
                                accessibilityRole="alert"
                                style={[
                                    styles.feedbackBanner,
                                    {
                                        backgroundColor: colors.dangerBg,
                                        borderColor: colors.error,
                                    },
                                ]}
                            >
                                <Ionicons
                                    name={feedback.icon}
                                    size={22}
                                    color={colors.error}
                                    style={styles.feedbackIcon}
                                />
                                <View style={styles.feedbackTextWrap}>
                                    <Text style={[styles.feedbackTitle, { color: colors.error }]}>
                                        {feedback.title}
                                    </Text>
                                    <Text style={[styles.feedbackMessage, { color: colors.textPrimary }]}>
                                        {feedback.message}
                                    </Text>
                                </View>
                            </View>
                        ) : null}

                        <AgroInput
                            label="E-mail"
                            uppercaseLabel={false}
                            placeholder="seu@email.com"
                            value={email}
                            onChangeText={setEmail}
                            onBlur={handleEmailBlur}
                            error={emailError}
                            icon="mail-outline"
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            editable={!loading}
                            inputTestID="login-email-input"
                        />

                        <AgroInput
                            label="Senha"
                            uppercaseLabel={false}
                            placeholder="Digite sua senha"
                            value={senha}
                            onChangeText={setSenha}
                            onBlur={handlePasswordBlur}
                            error={passwordError}
                            icon="lock-closed-outline"
                            secureTextEntry
                            autoCapitalize="none"
                            autoCorrect={false}
                            editable={!loading}
                            inputTestID="login-password-input"
                            togglePasswordTestID="login-toggle-password"
                        />

                        <View style={styles.optionsRow}>
                            <TouchableOpacity
                                testID="login-remember-checkbox"
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: rememberAccess }}
                                onPress={() => setRememberAccess((prev) => !prev)}
                                disabled={loading}
                                style={[
                                    styles.rememberTouch,
                                    {
                                        minHeight: minTouchHeight,
                                        minWidth: minTouchWidth,
                                    },
                                ]}
                            >
                                <Ionicons
                                    name={rememberAccess ? 'checkbox' : 'square-outline'}
                                    size={22}
                                    color={rememberAccess ? colors.primary : colors.placeholder}
                                />
                                <Text style={[styles.rememberLabel, { color: colors.textSecondary }]}>
                                    Lembrar acesso
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                testID="login-forgot-password-link"
                                accessibilityRole="link"
                                onPress={() => navigation.navigate('ForgotPassword')}
                                disabled={loading}
                                style={[
                                    styles.forgotTouch,
                                    {
                                        minHeight: minTouchHeight,
                                        minWidth: minTouchWidth,
                                    },
                                ]}
                            >
                                <Text style={[styles.forgotLabel, { color: colors.primary }]}>
                                    Esqueci minha senha
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <AgroButton
                            testID="login-submit-button"
                            title="Entrar"
                            uppercase={false}
                            loading={loading}
                            loadingText={loadingState || 'Validando acesso...'}
                            disabled={loading}
                            onPress={handleLogin}
                            style={styles.primaryBtn}
                        />

                        {isBiometricSupported && hasBiometricKey ? (
                            <AgroButton
                                testID="login-biometric-button"
                                title="Desbloquear com biometria"
                                variant="secondary"
                                iconName="finger-print-outline"
                                uppercase={false}
                                disabled={loading}
                                onPress={handleBiometricUnlock}
                            />
                        ) : null}

                        <View style={styles.dividerRow}>
                            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                            <Text style={[styles.dividerText, { color: colors.textMuted }]}>ou</Text>
                            <View style={[styles.dividerLine, { backgroundColor: colors.border }]} />
                        </View>

                        <AgroButton
                            testID="login-register-button"
                            title="Criar conta"
                            variant="secondaryOutline"
                            uppercase={false}
                            disabled={loading}
                            onPress={() => navigation.navigate('Register')}
                            style={styles.secondaryBtn}
                        />

                        {/* SELO DE CONFIANÇA OFFLINE-FIRST */}
                        <View
                            testID="login-offline-trust-badge"
                            style={[
                                styles.trustBadge,
                                {
                                    backgroundColor: colors.trustBg,
                                    borderColor: colors.trustBorder,
                                },
                            ]}
                        >
                            <Ionicons
                                name="shield-checkmark-outline"
                                size={22}
                                color={colors.primary}
                                style={styles.trustIcon}
                            />
                            <Text style={[styles.trustText, { color: colors.trustText }]}>
                                Seus dados ficam salvos offline e sincronizam com segurança
                            </Text>
                        </View>
                    </View>

                    {/* 3. RODAPÉ DISCRETO */}
                    <View style={styles.footerSection}>
                        <Text style={[styles.footerTagline, { color: colors.footerTagline }]}>
                            Gestão inteligente para o campo
                        </Text>
                        <Text style={[styles.footerVersion, { color: colors.textMuted }]}>
                            {APP_VERSION}
                        </Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    bgArtContainer: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
    },
    keyboardContainer: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        justifyContent: 'space-between',
        paddingHorizontal: 20,
        paddingTop: 8,
        paddingBottom: 28,
    },
    headerSection: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingTop: 4,
        paddingBottom: 4,
        position: 'relative',
    },
    quickBackBtn: {
        position: 'absolute',
        top: 0,
        left: 0,
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.24)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
    },
    quickThemeBtn: {
        position: 'absolute',
        top: 0,
        right: 0,
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255, 255, 255, 0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.24)',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 10,
    },
    logoGlow: {
        position: 'absolute',
        width: 210,
        height: 210,
        borderRadius: 105,
    },
    logoGlowInner: {
        position: 'absolute',
        width: 150,
        height: 150,
        borderRadius: 75,
    },
    logoImage: {
        width: 172,
        height: 172,
    },
    loginCard: {
        paddingHorizontal: 22,
        paddingVertical: 22,
        borderWidth: 1,
        shadowOffset: { width: 0, height: 18 },
        shadowOpacity: 0.35,
        shadowRadius: 28,
        elevation: 10,
    },
    cardTitle: {
        fontSize: 22,
        fontWeight: '800',
        marginBottom: 4,
    },
    cardSubtitle: {
        fontSize: 14,
        fontWeight: '400',
        marginBottom: 16,
    },
    feedbackBanner: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
        marginBottom: 16,
    },
    feedbackIcon: {
        marginRight: 10,
        marginTop: 1,
    },
    feedbackTextWrap: {
        flex: 1,
    },
    feedbackTitle: {
        fontSize: 15,
        fontWeight: '700',
        marginBottom: 3,
    },
    feedbackMessage: {
        fontSize: 14,
        lineHeight: 20,
        fontWeight: '500',
    },
    optionsRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        marginTop: -4,
        marginBottom: 8,
    },
    rememberTouch: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingRight: 8,
    },
    rememberLabel: {
        fontSize: 13.5,
        fontWeight: '500',
        marginLeft: 6,
    },
    forgotTouch: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'flex-end',
        paddingLeft: 8,
    },
    forgotLabel: {
        fontSize: 13.5,
        fontWeight: '700',
    },
    primaryBtn: {
        marginTop: 4,
        marginBottom: 4,
    },
    dividerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        marginVertical: 10,
    },
    dividerLine: {
        flex: 1,
        height: 1,
    },
    dividerText: {
        fontSize: 14,
        fontWeight: '500',
        paddingHorizontal: 12,
    },
    secondaryBtn: {
        marginTop: 2,
        marginBottom: 14,
    },
    trustBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
    },
    trustIcon: {
        marginRight: 10,
    },
    trustText: {
        flex: 1,
        fontSize: 13,
        fontWeight: '600',
        lineHeight: 18,
    },
    footerSection: {
        alignItems: 'center',
        marginTop: 14,
        paddingBottom: 8,
    },
    footerTagline: {
        fontSize: 14,
        fontWeight: '500',
        marginBottom: 4,
        textAlign: 'center',
    },
    footerVersion: {
        fontSize: 12,
        fontWeight: '600',
        textAlign: 'center',
    },
});
