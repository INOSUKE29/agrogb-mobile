import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Modal,
    Image,
    KeyboardAvoidingView,
    Platform,
    StatusBar,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

import { validateRegisterExpress, getPasswordStrength } from '../utils/validation';
import { translateAuthError } from '../utils/errorHelpers';
import {
    LEGAL_DOCUMENTS_VERSION,
    PRIVACY_POLICY_TEXT,
    TERMS_OF_USE_TEXT,
} from '../constants/legalDocuments';
import { useTheme } from '../theme/ThemeContext';
import AgroInput from '../components/common/AgroInput';
import AgroButton from '../components/common/AgroButton';
import FriendlyModal from '../components/common/FriendlyModal';

const OFFICIAL_LOGO = require('../../assets/logo_agrogb_oficial.png');
const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;

export default function RegisterScreen({ navigation }) {
    const { colors, isDark, setTheme } = useTheme();

    const [form, setForm] = useState({
        roleIntent: 'AGRICULTOR',
        fullName: '',
        crea: '',
        email: '',
        password: '',
        confirmPassword: '',
        acceptTerms: false,
    });
    const [loading, setLoading] = useState(false);
    const [legalDocModal, setLegalDocModal] = useState(null); // 'TERMS' | 'PRIVACY' | null
    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        emoji: '🧐',
        title: 'Atenção',
        message: '',
        buttonText: 'Entendi',
    });

    const isAgronomist = form.roleIntent === 'AGRONOMO';

    const showAlert = (emoji, title, message, buttonText = 'Entendi') => {
        setAlertConfig({ visible: true, emoji, title, message, buttonText });
    };

    const handleRegister = async () => {
        const cleanedEmail = (form.email || '').trim().replace(/\s/g, '').toLowerCase();
        const cleanedName = (form.fullName || '').trim().toUpperCase();
        const cleanedCrea = (form.crea || '').trim().toUpperCase();
        const cleanedForm = { ...form, email: cleanedEmail };

        const { isValid, errors } = validateRegisterExpress(cleanedForm);
        if (!isValid) {
            const firstError = Object.values(errors)[0];
            showAlert('✍️', 'Ajuste de Campo', firstError);
            return;
        }

        setLoading(true);
        try {
            const { AuthService } = require('../services/authService');
            await AuthService.registerWithEmail(cleanedEmail, cleanedForm.password, {
                acceptedAt: new Date().toISOString(),
                version: LEGAL_DOCUMENTS_VERSION,
                fullName: cleanedName,
                roleIntent: form.roleIntent,
                crea: isAgronomist ? cleanedCrea : '',
            });

            showAlert(
                '🎉',
                'Conta criada!',
                'Sua conta foi criada com sucesso. Faça login com seu e-mail e senha para concluir os dados da sua fazenda ou registro CREA.',
                'Fazer Login'
            );
        } catch (error) {
            const friendlyMsg = translateAuthError(error);
            showAlert('🧐', 'Erro no Cadastro', friendlyMsg);
        } finally {
            setLoading(false);
        }
    };

    const strength = getPasswordStrength(form.password);
    const strengthColor =
        strength > 0.7 ? '#16A34A' : strength > 0.4 ? '#F59E0B' : '#EF4444';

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
                                    <Text style={styles.badgeText}>Novo Acesso</Text>
                                </View>
                                <TouchableOpacity
                                    testID="register-theme-toggle"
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

                    {/* Card Principal */}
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
                            Criar conta
                        </Text>
                        <Text style={[styles.subtitle, { color: colors.onSurfaceVariant }]}>
                            Selecione seu perfil e informe seus dados de acesso.
                        </Text>

                        {/* Seletor RBAC de intenção de perfil */}
                        <View style={styles.roleRow}>
                            <TouchableOpacity
                                testID="register-role-produtor"
                                onPress={() =>
                                    setForm((prev) => ({ ...prev, roleIntent: 'AGRICULTOR' }))
                                }
                                accessibilityRole="button"
                                accessibilityState={{ selected: !isAgronomist }}
                                style={[
                                    styles.roleBtn,
                                    {
                                        backgroundColor: !isAgronomist
                                            ? colors.primary
                                            : colors.surfaceContainerLow,
                                        borderColor: !isAgronomist
                                            ? colors.primary
                                            : colors.outline,
                                    },
                                ]}
                            >
                                <Ionicons
                                    name="leaf-outline"
                                    size={18}
                                    color={!isAgronomist ? colors.onPrimary : colors.onSurface}
                                />
                                <Text
                                    style={[
                                        styles.roleBtnText,
                                        {
                                            color: !isAgronomist
                                                ? colors.onPrimary
                                                : colors.onSurface,
                                        },
                                    ]}
                                >
                                    Produtor
                                </Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                testID="register-role-agronomo"
                                onPress={() =>
                                    setForm((prev) => ({ ...prev, roleIntent: 'AGRONOMO' }))
                                }
                                accessibilityRole="button"
                                accessibilityState={{ selected: isAgronomist }}
                                style={[
                                    styles.roleBtn,
                                    {
                                        backgroundColor: isAgronomist
                                            ? colors.primary
                                            : colors.surfaceContainerLow,
                                        borderColor: isAgronomist
                                            ? colors.primary
                                            : colors.outline,
                                    },
                                ]}
                            >
                                <Ionicons
                                    name="flask-outline"
                                    size={18}
                                    color={isAgronomist ? colors.onPrimary : colors.onSurface}
                                />
                                <Text
                                    style={[
                                        styles.roleBtnText,
                                        {
                                            color: isAgronomist
                                                ? colors.onPrimary
                                                : colors.onSurface,
                                        },
                                    ]}
                                >
                                    Agrônomo
                                </Text>
                            </TouchableOpacity>
                        </View>

                        <AgroInput
                            label="Nome completo (opcional)"
                            uppercaseLabel={false}
                            placeholder="Ex.: Carlos Eduardo Silva"
                            value={form.fullName}
                            onChangeText={(t) => setForm((prev) => ({ ...prev, fullName: t }))}
                            onBlur={() =>
                                setForm((prev) => ({
                                    ...prev,
                                    fullName: (prev.fullName || '').trim().toUpperCase(),
                                }))
                            }
                            icon="person-outline"
                            autoCapitalize="words"
                        />

                        {isAgronomist ? (
                            <AgroInput
                                label="Registro CREA / UF (opcional)"
                                uppercaseLabel={false}
                                placeholder="Ex.: 145892-D/MG"
                                value={form.crea}
                                onChangeText={(t) => setForm((prev) => ({ ...prev, crea: t }))}
                                autoCapitalize="characters"
                                icon="ribbon-outline"
                            />
                        ) : null}

                        <AgroInput
                            label="E-mail"
                            uppercaseLabel={false}
                            placeholder="seu@email.com"
                            value={form.email}
                            keyboardType="email-address"
                            autoCapitalize="none"
                            autoCorrect={false}
                            onChangeText={(t) => setForm((prev) => ({ ...prev, email: t }))}
                            icon="mail-outline"
                        />

                        <AgroInput
                            label="Senha"
                            uppercaseLabel={false}
                            placeholder="Mín. 8 caracteres, maiúscula e número"
                            value={form.password}
                            secureTextEntry
                            onChangeText={(t) => setForm((prev) => ({ ...prev, password: t }))}
                            icon="lock-closed-outline"
                        />

                        <View
                            style={[
                                styles.strengthTrack,
                                { backgroundColor: colors.outlineVariant },
                            ]}
                        >
                            <View
                                style={[
                                    styles.strengthBar,
                                    {
                                        width: `${Math.min(100, Math.max(0, strength * 100))}%`,
                                        backgroundColor: strengthColor,
                                    },
                                ]}
                            />
                        </View>
                        <Text style={[styles.passwordHint, { color: colors.onSurfaceVariant }]}>
                            Use pelo menos 8 caracteres com maiúscula, minúscula, número e símbolo (!@#).
                        </Text>

                        <AgroInput
                            label="Confirmar senha"
                            uppercaseLabel={false}
                            placeholder="Repita sua senha"
                            value={form.confirmPassword}
                            secureTextEntry
                            onChangeText={(t) =>
                                setForm((prev) => ({ ...prev, confirmPassword: t }))
                            }
                            icon="shield-checkmark-outline"
                        />

                        <View style={styles.termsRow}>
                            <TouchableOpacity
                                onPress={() =>
                                    setForm((prev) => ({ ...prev, acceptTerms: !prev.acceptTerms }))
                                }
                                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked: form.acceptTerms }}
                            >
                                <Ionicons
                                    name={form.acceptTerms ? 'checkbox' : 'square-outline'}
                                    size={24}
                                    color={colors.primary}
                                />
                            </TouchableOpacity>
                            <Text style={[styles.termsText, { color: colors.onSurfaceVariant }]}>
                                Li e aceito os{' '}
                                <Text
                                    style={[styles.legalLink, { color: colors.primary }]}
                                    onPress={() => setLegalDocModal('TERMS')}
                                >
                                    Termos de Uso
                                </Text>{' '}
                                e a{' '}
                                <Text
                                    style={[styles.legalLink, { color: colors.primary }]}
                                    onPress={() => setLegalDocModal('PRIVACY')}
                                >
                                    Política de Privacidade
                                </Text>
                                .
                            </Text>
                        </View>

                        <AgroButton
                            testID="register-submit-button"
                            title="Criar conta AgroGB"
                            uppercase={false}
                            onPress={handleRegister}
                            loading={loading}
                            style={styles.submitBtn}
                        />

                        <AgroButton
                            title="Já tenho conta"
                            variant="secondaryOutline"
                            uppercase={false}
                            disabled={loading}
                            onPress={() => navigation.navigate('Login')}
                        />
                    </View>

                    <View style={styles.footer}>
                        <Text style={styles.footerTagline}>Gestão inteligente para o campo</Text>
                        <Text style={styles.footerVersion}>{APP_VERSION}</Text>
                    </View>
                </ScrollView>
            </KeyboardAvoidingView>

            <Modal
                visible={Boolean(legalDocModal)}
                animationType="slide"
                transparent
                onRequestClose={() => setLegalDocModal(null)}
            >
                <View style={styles.legalOverlay}>
                    <View
                        style={[
                            styles.legalSheet,
                            { backgroundColor: colors.surface, borderColor: colors.outline },
                        ]}
                    >
                        <View style={styles.legalHeader}>
                            <Text style={[styles.legalTitle, { color: colors.onSurface }]}>
                                {legalDocModal === 'TERMS'
                                    ? 'Termos de Uso'
                                    : 'Política de Privacidade'}
                            </Text>
                            <TouchableOpacity
                                onPress={() => setLegalDocModal(null)}
                                style={styles.legalCloseBtn}
                            >
                                <Ionicons name="close" size={24} color={colors.onSurface} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView style={styles.legalBodyScroll}>
                            <Text style={[styles.legalBodyText, { color: colors.onSurface }]}>
                                {legalDocModal === 'TERMS'
                                    ? TERMS_OF_USE_TEXT
                                    : PRIVACY_POLICY_TEXT}
                            </Text>
                        </ScrollView>
                        <AgroButton
                            title="LI E CONCORDO"
                            onPress={() => {
                                setForm((prev) => ({ ...prev, acceptTerms: true }));
                                setLegalDocModal(null);
                            }}
                        />
                    </View>
                </View>
            </Modal>

            <FriendlyModal
                visible={alertConfig.visible}
                emoji={alertConfig.emoji}
                title={alertConfig.title}
                message={alertConfig.message}
                buttonText={alertConfig.buttonText}
                onClose={() => {
                    const isSuccess = alertConfig.emoji === '🎉';
                    setAlertConfig((prev) => ({ ...prev, visible: false }));
                    if (isSuccess) {
                        navigation.navigate('Login');
                    }
                }}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1 },
    flex: { flex: 1 },
    waveBg: { position: 'absolute', top: 0, left: 0, right: 0 },
    waveSvg: { width: '100%', height: 200 },
    scroll: { flexGrow: 1, paddingHorizontal: 20, paddingBottom: 32, justifyContent: 'space-between' },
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
    logo: { width: 140, height: 110, marginTop: 4 },
    card: {
        borderRadius: 24,
        borderWidth: 1,
        padding: 20,
        gap: 6,
    },
    title: { fontSize: 24, fontWeight: '800' },
    subtitle: { fontSize: 14, marginBottom: 8 },
    roleRow: { flexDirection: 'row', gap: 10, marginBottom: 12 },
    roleBtn: {
        flex: 1,
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
    },
    roleBtnText: { fontSize: 14, fontWeight: '700' },
    strengthTrack: { height: 5, borderRadius: 3, marginTop: -6, marginBottom: 4, overflow: 'hidden' },
    strengthBar: { height: '100%', borderRadius: 3 },
    passwordHint: { fontSize: 12, marginBottom: 10, lineHeight: 16 },
    termsRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 14, minHeight: 48 },
    termsText: { marginLeft: 10, fontSize: 13, fontWeight: '600', flex: 1, lineHeight: 19 },
    legalLink: { fontWeight: '800', textDecorationLine: 'underline' },
    submitBtn: { marginBottom: 8 },
    footer: { alignItems: 'center', marginTop: 18, gap: 2 },
    footerTagline: { color: '#FFFFFF', fontSize: 13, fontWeight: '600' },
    footerVersion: { color: 'rgba(255,255,255,0.65)', fontSize: 12 },
    legalOverlay: { flex: 1, backgroundColor: 'rgba(15, 23, 42, 0.72)', justifyContent: 'flex-end' },
    legalSheet: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderWidth: 1,
        padding: 20,
        maxHeight: '85%',
    },
    legalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 12,
    },
    legalTitle: { fontSize: 18, fontWeight: '900' },
    legalCloseBtn: { minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
    legalBodyScroll: { marginBottom: 16 },
    legalBodyText: { fontSize: 15, lineHeight: 22 },
});
