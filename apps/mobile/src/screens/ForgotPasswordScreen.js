import React, { useState } from 'react';
import { StyleSheet, View, Text, KeyboardAvoidingView, Platform, Alert, TouchableOpacity, TextInput, ActivityIndicator, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AuthService } from '../services/authService';

/**
 * Tela de recuperação de senha (LGPD Art. 6º e Art. 46):
 * Removida a aba "Descobrir E-mail" por CPF/telefone para impedir enumeração de titulares.
 */
export default function ForgotPasswordScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const backBtnTop = Math.max(insets.top, 16) + 8;

    const [email, setEmail] = useState('');
    const [loadingRecover, setLoadingRecover] = useState(false);

    const handleRecover = async () => {
        const cleanedEmail = (email || '').trim().replace(/\s/g, '').toLowerCase();
        if (!cleanedEmail || !cleanedEmail.includes('@')) {
            return Alert.alert('Ops', 'Informe um e-mail de cadastro válido.');
        }

        setLoadingRecover(true);
        try {
            const res = await AuthService.requestPasswordReset(cleanedEmail);
            if (res.success) {
                Alert.alert(
                    'Solicitação enviada',
                    res.message || 'Se o e-mail estiver cadastrado, enviaremos instruções de recuperação.',
                    [{ text: 'OK', onPress: () => navigation.navigate('VerifyCode', { identifier: cleanedEmail }) }]
                );
            } else {
                Alert.alert('Atenção', res.message || 'Não foi possível solicitar a recuperação.');
            }
        } catch {
            Alert.alert('Erro', 'Ocorreu uma falha inesperada.');
        } finally {
            setLoadingRecover(false);
        }
    };

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.container}
        >
            <LinearGradient
                colors={['#0F3D2E', '#1F7A55']}
                style={styles.background}
            >
                <ScrollView
                    contentContainerStyle={[
                        styles.scroll,
                        {
                            paddingTop: backBtnTop + 56,
                            paddingBottom: Math.max(insets.bottom, 24) + 24,
                        },
                    ]}
                >
                    <TouchableOpacity
                        style={[styles.backBtn, { top: backBtnTop }]}
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Voltar"
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                    >
                        <Ionicons name="arrow-back" size={24} color="#FFF" />
                    </TouchableOpacity>

                    <View style={styles.header}>
                        <Ionicons name="shield-checkmark" size={60} color="#FFF" />
                        <Text style={styles.title}>Recuperar Acesso</Text>
                        <Text style={styles.subtitle}>Informe o e-mail da sua conta para receber as instruções de redefinição.</Text>
                    </View>

                    <View style={styles.card}>
                        <Text style={styles.instructionText}>
                            Por segurança e privacidade (LGPD), não confirmamos publicamente se um CPF, telefone ou e-mail possui cadastro ativo.
                        </Text>

                        <View style={styles.inputWrapper}>
                            <Ionicons name="mail-outline" size={20} color="#7F8C8D" style={styles.inputIcon} />
                            <TextInput
                                style={styles.input}
                                placeholder="seu@email.com"
                                placeholderTextColor="#95A5A6"
                                value={email}
                                onChangeText={setEmail}
                                autoCapitalize="none"
                                keyboardType="email-address"
                            />
                        </View>

                        <TouchableOpacity
                            style={styles.actionBtn}
                            onPress={handleRecover}
                            disabled={loadingRecover}
                        >
                            {loadingRecover ? (
                                <ActivityIndicator color="#FFF" />
                            ) : (
                                <Text style={styles.actionBtnText}>ENVIAR INSTRUÇÕES</Text>
                            )}
                        </TouchableOpacity>
                    </View>
                </ScrollView>
            </LinearGradient>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    background: { flex: 1 },
    scroll: { paddingHorizontal: 24, minHeight: '100%', justifyContent: 'center' },
    backBtn: {
        position: 'absolute',
        left: 16,
        zIndex: 10,
        width: 48,
        height: 48,
        minWidth: 48,
        minHeight: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    header: { alignItems: 'center', marginBottom: 30, marginTop: 12 },
    title: { fontSize: 26, fontWeight: '900', color: '#FFF', marginTop: 16, letterSpacing: 1 },
    subtitle: { fontSize: 13, color: 'rgba(255,255,255,0.85)', textAlign: 'center', marginTop: 8, paddingHorizontal: 20 },
    card: { backgroundColor: '#FFF', borderRadius: 25, padding: 24, elevation: 10, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 15 },
    instructionText: { fontSize: 13, color: '#4B5563', marginBottom: 20, textAlign: 'center', lineHeight: 20 },
    inputWrapper: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#F3F4F6',
        borderRadius: 14,
        marginBottom: 20,
        paddingHorizontal: 16,
        paddingVertical: 16,
    },
    inputIcon: { marginRight: 12 },
    input: { flex: 1, fontSize: 16, color: '#1F2937' },
    actionBtn: {
        backgroundColor: '#10B981',
        borderRadius: 14,
        paddingVertical: 18,
        alignItems: 'center',
        elevation: 4
    },
    actionBtnText: { color: '#FFF', fontWeight: '900', fontSize: 14, letterSpacing: 1 },
});
