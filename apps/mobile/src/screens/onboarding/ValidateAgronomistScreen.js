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
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import {
    formatCreaNumber,
    formatUfInput,
    formatUpperInput,
    isValidUf,
    validateCrea,
} from '../../utils/formStandard';

export default function ValidateAgronomistScreen({ navigation }) {
    const [creaNumero, setCreaNumero] = useState('');
    const [creaUf, setCreaUf] = useState('');
    const [token, setToken] = useState('');
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);

    const validateField = (field, rawValue) => {
        let msg = '';
        if (field === 'creaNumero') {
            const clean = formatCreaNumber(rawValue);
            setCreaNumero(clean);
            const check = validateCrea(clean, creaUf);
            if (clean && check.errors.creaNumero) msg = check.errors.creaNumero;
        } else if (field === 'creaUf') {
            const clean = formatUfInput(rawValue);
            setCreaUf(clean);
            if (clean && !isValidUf(clean)) msg = 'UF inválida (2 letras, ex.: MG).';
        }
        setErrors((prev) => {
            const next = { ...prev };
            if (msg) next[field] = msg;
            else delete next[field];
            return next;
        });
    };

    const handleValidate = () => {
        const cleanToken = formatUpperInput(token).trim();
        const creaCheck = validateCrea(creaNumero, creaUf);

        if (!creaCheck.isValid && cleanToken !== 'AGRO-PRO-2026') {
            setErrors(creaCheck.errors);
            const firstError = Object.values(creaCheck.errors)[0] || 'Informe um registro CREA válido (número e UF) ou um Token de Parceria.';
            Alert.alert('Credenciais inválidas', firstError);
            return;
        }

        setLoading(true);
        setTimeout(() => {
            setLoading(false);
            Alert.alert('Sucesso', 'Credenciais validadas. Bem-vindo, Consultor!', [
                {
                    text: 'Avançar',
                    onPress: () =>
                        navigation.navigate('PersonalData', {
                            role: 'AGRONOMO',
                            creaData: {
                                creaNumero: creaCheck.creaNumero,
                                creaUf: creaCheck.creaUf,
                                creaFormatado: creaCheck.creaFormatado,
                            },
                        }),
                },
            ]);
        }, 400);
    };

    return (
        <SafeAreaView style={styles.container}>
            <LinearGradient
                colors={['#0F3D2E', '#1B5E20', '#F8F9FA']}
                style={styles.atmosphere}
                start={{ x: 0.5, y: 0 }}
                end={{ x: 0.5, y: 1 }}
            />
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color="#FFF" />
                    </TouchableOpacity>
                </View>

                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                    <View style={styles.iconCircle}>
                        <MaterialCommunityIcons name="shield-check" size={40} color="#1565C0" />
                    </View>
                    <Text style={styles.title}>Validação Profissional</Text>
                    <Text style={styles.subtitle}>
                        Informe o número e a UF do seu CREA em campos separados para ativar o perfil de Agrônomo.
                    </Text>

                    <View style={styles.formContainer}>
                        <View style={styles.row}>
                            <View style={[styles.inputBox, { flex: 2, marginRight: 10 }]}>
                                <Text style={styles.label}>NÚMERO DO CREA</Text>
                                <View style={styles.inputContainer}>
                                    <MaterialCommunityIcons name="card-account-details-outline" size={20} color="#1565C0" style={styles.icon} />
                                    <TextInput
                                        style={styles.input}
                                        placeholder="EX.: 123456-D"
                                        placeholderTextColor="#64748B"
                                        autoCapitalize="characters"
                                        maxLength={20}
                                        value={creaNumero}
                                        onChangeText={(t) => setCreaNumero(formatCreaNumber(t))}
                                        onBlur={() => validateField('creaNumero', creaNumero)}
                                    />
                                </View>
                                {errors.creaNumero ? <Text style={styles.errorText}>{errors.creaNumero}</Text> : null}
                            </View>

                            <View style={[styles.inputBox, { flex: 1 }]}>
                                <Text style={styles.label}>UF CREA</Text>
                                <View style={styles.inputContainer}>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="MG"
                                        placeholderTextColor="#64748B"
                                        autoCapitalize="characters"
                                        maxLength={2}
                                        value={creaUf}
                                        onChangeText={(t) => setCreaUf(formatUfInput(t))}
                                        onBlur={() => validateField('creaUf', creaUf)}
                                    />
                                </View>
                                {errors.creaUf ? <Text style={styles.errorText}>{errors.creaUf}</Text> : null}
                            </View>
                        </View>

                        <View style={styles.divider}>
                            <Text style={styles.dividerText}>OU</Text>
                        </View>

                        <View style={styles.inputBox}>
                            <Text style={styles.label}>TOKEN DE PARCERIA AGROGB</Text>
                            <View style={styles.inputContainer}>
                                <MaterialCommunityIcons name="key-variant" size={20} color="#1565C0" style={styles.icon} />
                                <TextInput
                                    style={styles.input}
                                    placeholder="EX.: AGRO-PRO-2026"
                                    placeholderTextColor="#64748B"
                                    autoCapitalize="characters"
                                    value={token}
                                    onChangeText={(t) => setToken(formatUpperInput(t))}
                                />
                            </View>
                        </View>
                    </View>
                </ScrollView>

                <View style={styles.footer}>
                    <TouchableOpacity style={styles.btnAction} onPress={handleValidate} activeOpacity={0.9} disabled={loading}>
                        <LinearGradient colors={['#1565C0', '#0D47A1']} style={styles.btnGrad}>
                            <Text style={styles.btnText}>{loading ? 'VALIDANDO...' : 'VALIDAR CREDENCIAIS'}</Text>
                        </LinearGradient>
                    </TouchableOpacity>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F8F9FA' },
    atmosphere: { position: 'absolute', top: 0, left: 0, right: 0, height: '50%' },
    header: { padding: 20 },
    backBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.2)', justifyContent: 'center', alignItems: 'center' },
    content: { padding: 24, flexGrow: 1, alignItems: 'center' },
    iconCircle: { width: 80, height: 80, borderRadius: 40, backgroundColor: '#FFF', justifyContent: 'center', alignItems: 'center', marginBottom: 18, elevation: 5 },
    title: { fontSize: 26, fontWeight: '900', color: '#FFF', marginBottom: 10, textAlign: 'center' },
    subtitle: { fontSize: 15, color: 'rgba(255,255,255,0.92)', marginBottom: 28, textAlign: 'center', lineHeight: 22 },
    formContainer: { width: '100%', backgroundColor: '#FFF', padding: 20, borderRadius: 20, elevation: 3 },
    row: { flexDirection: 'row', alignItems: 'flex-start' },
    inputBox: { width: '100%', marginBottom: 14 },
    label: { fontSize: 13, fontWeight: '800', color: '#0F172A', marginBottom: 8, letterSpacing: 0.4 },
    inputContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        paddingHorizontal: 10,
        minHeight: 52,
    },
    icon: { marginRight: 8 },
    input: { flex: 1, fontSize: 16, color: '#0F172A', minHeight: 48, fontWeight: '700' },
    errorText: { fontSize: 12, color: '#DC2626', marginTop: 4, fontWeight: '600' },
    divider: { alignItems: 'center', marginVertical: 14 },
    dividerText: { fontSize: 13, fontWeight: 'bold', color: '#64748B' },
    footer: { padding: 20, backgroundColor: '#F8F9FA' },
    btnAction: { borderRadius: 14, overflow: 'hidden' },
    btnGrad: { height: 56, justifyContent: 'center', alignItems: 'center' },
    btnText: { color: '#FFF', fontWeight: '900', fontSize: 16, letterSpacing: 0.8 },
});
