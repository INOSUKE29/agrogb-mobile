import React, { useState } from 'react';
import {
    View,
    Text,
    TextInput,
    TouchableOpacity,
    StyleSheet,
    SafeAreaView,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
    formatUpperInput,
    isValidCpf,
    isValidCpfCnpj,
    isValidEmail,
    isValidPhone,
    maskCpf,
    maskCpfCnpj,
    maskPhone,
    normalizeEmail,
    normalizeUpperText,
} from '../../utils/formStandard';

export default function PersonalDataScreen({ route, navigation }) {
    const { role, creaData } = route.params || { role: 'CLIENTE' };
    const [name, setName] = useState('');
    const [document, setDocument] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [password, setPassword] = useState('');
    const [errors, setErrors] = useState({});

    const validateField = (field, rawValue) => {
        let msg = '';
        if (field === 'name') {
            const clean = normalizeUpperText(rawValue);
            setName(clean);
            if (clean.length < 3) msg = 'Informe o nome completo (mínimo 3 letras).';
        } else if (field === 'document') {
            const valid = role === 'AGRONOMO' ? isValidCpf(rawValue) : isValidCpfCnpj(rawValue);
            if (!valid) msg = role === 'AGRONOMO' ? 'CPF inválido.' : 'CPF ou CNPJ inválido.';
        } else if (field === 'email') {
            const clean = normalizeEmail(rawValue);
            setEmail(clean);
            if (!isValidEmail(clean)) msg = 'Informe um e-mail válido.';
        } else if (field === 'phone') {
            if (!isValidPhone(rawValue)) msg = 'Informe um telefone/WhatsApp válido com DDD.';
        } else if (field === 'password') {
            if (!rawValue || rawValue.length < 8) msg = 'A senha deve ter no mínimo 8 caracteres.';
        }

        setErrors((prev) => {
            const next = { ...prev };
            if (msg) next[field] = msg;
            else delete next[field];
            return next;
        });
    };

    const handleNext = () => {
        const cleanName = normalizeUpperText(name);
        const cleanEmail = normalizeEmail(email);
        const cleanPhone = maskPhone(phone);
        const cleanDoc = role === 'AGRONOMO' ? maskCpf(document) : maskCpfCnpj(document);

        const nextErrors = {};
        if (cleanName.length < 3) nextErrors.name = 'Informe o nome completo (mínimo 3 letras).';
        if (!(role === 'AGRONOMO' ? isValidCpf(cleanDoc) : isValidCpfCnpj(cleanDoc))) {
            nextErrors.document = role === 'AGRONOMO' ? 'CPF inválido.' : 'CPF ou CNPJ inválido.';
        }
        if (!isValidEmail(cleanEmail)) nextErrors.email = 'Informe um e-mail válido.';
        if (!isValidPhone(cleanPhone)) nextErrors.phone = 'Informe um telefone/WhatsApp válido com DDD.';
        if (!password || password.length < 8) nextErrors.password = 'A senha deve ter no mínimo 8 caracteres.';

        setErrors(nextErrors);
        const firstError = Object.values(nextErrors)[0];
        if (firstError) {
            Alert.alert('Revise os campos', firstError);
            return;
        }

        const userData = {
            role,
            name: cleanName,
            cpfCnpj: cleanDoc,
            email: cleanEmail,
            phone: cleanPhone,
            password,
            ...(creaData || {}),
        };

        if (['CLIENTE', 'AGRICULTOR', 'PRODUTOR'].includes(String(role || '').toUpperCase())) {
            navigation.navigate('FarmData', { userData });
        } else {
            navigation.navigate('LinkAgronomist', { userData });
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color="#1B5E20" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Dados Pessoais</Text>
                    <View style={{ width: 48 }} />
                </View>

                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                    <Text style={styles.title}>Crie sua conta</Text>
                    <Text style={styles.subtitle}>
                        Cadastro como{' '}
                        <Text style={{ fontWeight: 'bold', color: '#1B5E20' }}>
                            {role === 'AGRONOMO' ? 'AGRÔNOMO' : 'PRODUTOR'}
                        </Text>
                        .
                    </Text>

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>NOME COMPLETO *</Text>
                        <View style={styles.inputContainer}>
                            <Ionicons name="person-outline" size={20} color="#1B5E20" style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="EX.: JOÃO DA SILVA"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                                value={name}
                                onChangeText={(t) => setName(formatUpperInput(t))}
                                onBlur={() => validateField('name', name)}
                            />
                        </View>
                        {errors.name ? <Text style={styles.errorText}>{errors.name}</Text> : null}
                    </View>

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>{role === 'AGRONOMO' ? 'CPF *' : 'CPF OU CNPJ *'}</Text>
                        <View style={styles.inputContainer}>
                            <Ionicons name="card-outline" size={20} color="#1B5E20" style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder={role === 'AGRONOMO' ? '000.000.000-00' : '000.000.000-00 ou CNPJ'}
                                placeholderTextColor="#64748B"
                                keyboardType="numeric"
                                maxLength={role === 'AGRONOMO' ? 14 : 18}
                                value={document}
                                onChangeText={(t) => setDocument(role === 'AGRONOMO' ? maskCpf(t) : maskCpfCnpj(t))}
                                onBlur={() => validateField('document', document)}
                            />
                        </View>
                        {errors.document ? <Text style={styles.errorText}>{errors.document}</Text> : null}
                    </View>

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>E-MAIL *</Text>
                        <View style={styles.inputContainer}>
                            <Ionicons name="mail-outline" size={20} color="#1B5E20" style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="seu@email.com"
                                placeholderTextColor="#64748B"
                                keyboardType="email-address"
                                autoCapitalize="none"
                                value={email}
                                onChangeText={setEmail}
                                onBlur={() => validateField('email', email)}
                            />
                        </View>
                        {errors.email ? <Text style={styles.errorText}>{errors.email}</Text> : null}
                    </View>

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>TELEFONE / WHATSAPP *</Text>
                        <View style={styles.inputContainer}>
                            <Ionicons name="call-outline" size={20} color="#1B5E20" style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="(00) 00000-0000"
                                placeholderTextColor="#64748B"
                                keyboardType="phone-pad"
                                maxLength={15}
                                value={phone}
                                onChangeText={(t) => setPhone(maskPhone(t))}
                                onBlur={() => validateField('phone', phone)}
                            />
                        </View>
                        {errors.phone ? <Text style={styles.errorText}>{errors.phone}</Text> : null}
                    </View>

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>SENHA *</Text>
                        <View style={styles.inputContainer}>
                            <Ionicons name="lock-closed-outline" size={20} color="#1B5E20" style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="Mínimo 8 caracteres"
                                placeholderTextColor="#64748B"
                                secureTextEntry
                                value={password}
                                onChangeText={setPassword}
                                onBlur={() => validateField('password', password)}
                            />
                        </View>
                        {errors.password ? <Text style={styles.errorText}>{errors.password}</Text> : null}
                    </View>
                </ScrollView>

                <View style={styles.footer}>
                    <TouchableOpacity style={styles.btnAction} onPress={handleNext} activeOpacity={0.9}>
                        <LinearGradient colors={['#1B5E20', '#166534']} style={styles.btnGrad}>
                            <Text style={styles.btnText}>CONTINUAR</Text>
                            <Ionicons name="arrow-forward" size={20} color="#FFF" style={{ marginLeft: 10 }} />
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#FFFFFF' },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20 },
    backBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#F1F8E9', justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 16, fontWeight: 'bold', color: '#1B5E20' },
    content: { padding: 24, flexGrow: 1 },
    title: { fontSize: 26, fontWeight: '900', color: '#0F172A', marginBottom: 6 },
    subtitle: { fontSize: 15, color: '#475569', marginBottom: 24 },
    inputBox: { marginBottom: 20 },
    label: { fontSize: 13, fontWeight: '800', color: '#0F172A', marginBottom: 8, letterSpacing: 0.4 },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 12,
        minHeight: 52,
    },
    icon: { marginRight: 10 },
    input: { flex: 1, fontSize: 16, color: '#0F172A', minHeight: 48 },
    errorText: { fontSize: 13, color: '#DC2626', marginTop: 6, fontWeight: '600' },
    footer: { padding: 20, borderTopWidth: 1, borderColor: '#E2E8F0' },
    btnAction: { borderRadius: 14, overflow: 'hidden' },
    btnGrad: { height: 56, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
    btnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16, letterSpacing: 0.8 },
});
