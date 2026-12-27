import React, { useState } from 'react';
import {
    StyleSheet,
    View,
    Text,
    KeyboardAvoidingView,
    Platform,
    Alert,
    TouchableOpacity,
    ScrollView,
    Image,
    StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

import { AuthService } from '../services/authService';
import { useTheme } from '../theme/ThemeContext';
import AgroInput from '../components/common/AgroInput';
import AgroButton from '../components/common/AgroButton';

const OFFICIAL_LOGO = require('../../assets/logo_agrogb_oficial.png');
const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Tela de recuperação de senha (LGPD Art. 6º e Art. 46):
 * Aceita estritamente e-mail (sem CPF/telefone/WhatsApp) para impedir enumeração de titulares.
 */
export default function ForgotPasswordScreen({ navigation }) {
    const { colors, isDark, setTheme } = useTheme();

    const [email, setEmail] = useState('');
    const [emailError, setEmailError] = useState('');
    const [loadingRecover, setLoadingRecover] = useState(false);

    const handleEmailBlur = () => {
        const cleaned = (email || '').trim().toLowerCase();
        if (cleaned && !EMAIL_REGEX.test(cleaned)) {
            setEmailError('Informe um endereço de e-mail válido.');
        } else {
            setEmailError('');
        }
    };

    const handleRecover = async () => {
        const cleanedEmail = (email || '').trim().replace(/\s/g, '').toLowerCase();
        if (!cleanedEmail || !EMAIL_REGEX.test(cleanedEmail)) {
            setEmailError('Informe um e-mail de cadastro válido.');
            return;
        }
        setEmailError('');

        setLoadingRecover(true);
        try {
            const res = await AuthService.requestPasswordReset(cleanedEmail);
            if (res.success) {
                Alert.alert(
                    'Solicitação enviada',
                    res.message ||
                        'Se o e-mail estiver cadastrado, enviaremos instruções de recuperação.',
                    [
                        {
                            text: 'OK',
                            onPress: () =>
                                navigation.navigate('VerifyCode', { identifier: cleanedEmail }),
                        },
                    ]
                );
            } else {
                Alert.alert(
                    'Atenção',
                    res.message || 'Não foi possível solicitar a recuperação.'
                );
            }
        } catch {
            Alert.alert('Erro', 'Ocorreu uma falha inesperada.');
        } finally {
            setLoadingRecover(false);
        }
    };

    return (
        <SafeAreaView
            style={[styles.safeArea, { backgroundColor: colors.loginBg }]}
            edges={['top', 'bottom']}
        >
            <StatusBar barStyle="light-content" backgroundColor={colors.heroStart} />
            <LinearGradient colors={colors.heroGradient} style={StyleSheet.absoluteFill} />

            <View pointerEvents="none" style={styles.waveBg}>
                <Svg viewBox="0 0 412 220" style={styles.waveSvg} preserveAspectRatio="none">
                    <Path
                        d="M0,160 C110,120 280,200 412,150"
                        fill="none"
                        stroke="#A7F3D0"
                        strokeWidth="1.5"
                        strokeOpacity="0.22"
                    />
                    <Path
                        d="M0,185 C130,145 260,220 412,175"
                        fill="none"
                        stroke="#A7F3D0"
                        strokeWidth="1.2"
                        strokeOpacity="0.18"
                    />
                </Svg>
            </View>

            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={styles.flex}
            >
                <ScrollView
                    contentContainerStyle={styles.scroll}
                    keyboardShouldPersistTaps="handled"
                    showsVerticalScrollIndicator={false}
                >
                    {/* Cabeçalho */}
                    <View style={styles.header}>
                        <View style={styles.topBar}>
                            <TouchableOpacity
                                onPress={() => navigation.goBack()}
                                accessibilityRole="button"
                                accessibilityLabel="Voltar para o login"
                                style={styles.iconBtn}
                            >
                                <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                            </TouchableOpacity>
                            <View style={styles.headerRight}>
                                <View style={styles.badgePill}>
                                    <Text style={styles.badgeText}>Segurança</Text>
                                </View>
                                <TouchableOpacity
                                    testID="forgot-theme-toggle"
                                    onPress={() => setTheme(isDark ? 'solar' : 'dark')}
                                    accessibilityRole="button"
                                    accessibilityLabel="Alternar tema claro ou escuro"
                                    style={styles.iconBtn}
                                >
                                    <Ionicons
                                        name={isDark ? 'sunny-outline' : 'moon-outline'}
                                        size={20}
                                        color="#FFFFFF"
                                    />
                                </TouchableOpacity>
                            </View>
                        </View>
                        <Image
                            source={OFFICIAL_LOGO}
                            style={styles.logo}
                            resizeMode="contain"
                            accessibilityLabel="AgroGB"
                        />
                    </View>

                    {/* Cartão Principal */}
                    <View
                        style={[
                            styles.card,
                            {
                                backgroundColor: colors.surface,
                                borderColor: colors.outline,
                            },
                        ]}
                    >
                        <Text style={[styles.title, { color: colors.onSurface }]}>
                            Recuperar senha
                        </Text>
                        <Text style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>
                            Informe o e-mail cadastrado para receber o código de 6 dígitos e redefinir seu acesso.
                        </Text>

                        <AgroInput
                            label="E-mail cadastrado"
                            uppercaseLabel={false}
                            placeholder="seu@email.com"
                            value={email}
                            onChangeText={setEmail}
                            onBlur={handleEmailBlur}
                            error={emailError}
                            icon="mail-outline"
                            autoCapitalize="none"
                            autoCorrect={false}
                            keyboardType="email-address"
                            editable={!loadingRecover}
                            inputTestID="forgot-email-input"
                        />

                        <AgroButton
                            testID="forgot-submit-button"
                            title="Enviar código"
                            uppercase={false}
                            loading={loadingRecover}
                            loadingText="Enviando instruções..."
                            disabled={loadingRecover}
                            onPress={handleRecover}
                            style={styles.submitBtn}
                        />

                        <AgroButton
                            title="Voltar para o login"
                            variant="secondaryOutline"
                            uppercase={false}
                            disabled={loadingRecover}
                            onPress={() => navigation.goBack()}
                        />

                        {/* Aviso LGPD + Suporte */}
                        <View
                            style={[
                                styles.supportBox,
                                {
                                    backgroundColor: colors.primaryContainer,
                                    borderColor: colors.trustBorder,
                                },
                            ]}
                        >
                            <Ionicons
                                name="shield-checkmark-outline"
                                size={22}
                                color={colors.primary}
                            />
                            <Text
                                style={[
                                    styles.supportText,
                                    { color: colors.onPrimaryContainer },
                                ]}
                            >
                                Por privacidade (LGPD), não confirmamos publicamente se um e-mail possui cadastro. Sem acesso ao e-mail? O administrador da fazenda pode auxiliar no painel.
                            </Text>
                        </View>
                    </View>

                    {/* Rodapé */}
                    <View style={styles.footer}>
                        <Text style={styles.footerTagline}>Gestão inteligente para o campo</Text>
                        <Text style={styles.footerVersion}>{APP_VERSION}</Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1 },
    flex: { flex: 1 },
    waveBg: { position: 'absolute', top: 0, left: 0, right: 0 },
    waveSvg: { width: '100%', height: 200 },
    scroll: {
        flexGrow: 1,
        paddingHorizontal: 20,
        paddingBottom: 32,
        justifyContent: 'space-between',
    },
    header: { alignItems: 'center', paddingTop: 8, paddingBottom: 14 },
    topBar: {
        width: '100%',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    iconBtn: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.14)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.24)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    badgePill: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.15)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.25)',
    },
    badgeText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
    logo: { width: 148, height: 118, marginTop: 4 },
    card: {
        borderRadius: 24,
        borderWidth: 1,
        padding: 20,
        gap: 12,
    },
    title: { fontSize: 24, fontWeight: '800' },
    subtitle: { fontSize: 14, lineHeight: 20, marginBottom: 4 },
    submitBtn: { marginTop: 4 },
    supportBox: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        borderRadius: 14,
        borderWidth: 1,
        padding: 12,
        marginTop: 4,
    },
    supportText: { flex: 1, fontSize: 13, lineHeight: 18, fontWeight: '600' },
    footer: { alignItems: 'center', marginTop: 18, gap: 2 },
    footerTagline: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
    footerVersion: { color: 'rgba(255,255,255,0.65)', fontSize: 12 },
});
