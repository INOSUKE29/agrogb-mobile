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
    ADDRESS_TYPES,
    buildNormalizedAddress,
    formatUfInput,
    formatUpperInput,
    isValidCep,
    isValidUf,
    maskCep,
    normalizeUpperText,
    onlyDigits,
    translateFriendlyError,
    validateAddress,
} from '../../utils/formStandard';

export default function FarmDataScreen({ route, navigation }) {
    const { userData } = route.params || {};

    const [tipoEndereco, setTipoEndereco] = useState(ADDRESS_TYPES.RURAL);
    const [farmName, setFarmName] = useState('');
    const [bairroComunidade, setBairroComunidade] = useState('');
    const [referenciaRural, setReferenciaRural] = useState('');
    const [logradouro, setLogradouro] = useState('');
    const [numeroEndereco, setNumeroEndereco] = useState('');
    const [cep, setCep] = useState('');
    const [city, setCity] = useState('');
    const [uf, setUf] = useState('');
    const [areaTotal, setAreaTotal] = useState('');
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);

    const isRural = tipoEndereco === ADDRESS_TYPES.RURAL;

    const validateField = (field, rawValue) => {
        let msg = '';
        if (field === 'farmName') {
            const clean = normalizeUpperText(rawValue);
            setFarmName(clean);
            if (clean.length < 2) msg = 'Informe o nome da propriedade.';
        } else if (field === 'city') {
            const clean = normalizeUpperText(rawValue);
            setCity(clean);
            if (clean.length < 2) msg = 'Informe o nome da cidade.';
        } else if (field === 'uf') {
            const clean = formatUfInput(rawValue);
            setUf(clean);
            if (!isValidUf(clean)) msg = 'UF inválida (2 letras, ex.: MG).';
        } else if (field === 'cep') {
            const digits = onlyDigits(rawValue);
            if (!isRural && !isValidCep(rawValue)) msg = 'CEP obrigatório (00000-000).';
            else if (isRural && digits.length > 0 && !isValidCep(rawValue)) msg = 'CEP inválido (00000-000).';
        } else if (field === 'logradouro') {
            const clean = normalizeUpperText(rawValue);
            setLogradouro(clean);
            if (!isRural && clean.length < 3) msg = 'Informe a rua ou avenida.';
        } else if (field === 'bairroComunidade') {
            const clean = normalizeUpperText(rawValue);
            setBairroComunidade(clean);
            if (!isRural && clean.length < 2) msg = 'Informe o bairro.';
        } else if (field === 'referenciaRural') {
            setReferenciaRural(normalizeUpperText(rawValue));
        }

        setErrors((prev) => {
            const next = { ...prev };
            if (msg) next[field] = msg;
            else delete next[field];
            return next;
        });
    };

    const handleFinish = async () => {
        const cleanFarmName = normalizeUpperText(farmName);
        const addrInput = {
            tipoEndereco,
            propriedadeNome: cleanFarmName,
            bairroComunidade,
            referenciaRural,
            logradouro,
            numeroEndereco,
            cep,
            cidade: city,
            uf,
        };

        const addrValidation = validateAddress(addrInput);
        const nextErrors = { ...addrValidation.errors };
        if (cleanFarmName.length < 2) {
            nextErrors.farmName = 'Informe o nome da propriedade.';
        }

        setErrors(nextErrors);
        const firstError = Object.values(nextErrors)[0];
        if (firstError) {
            Alert.alert('Revise os campos', firstError);
            return;
        }

        setLoading(true);
        try {
            const normalizedAddress = buildNormalizedAddress(addrInput);
            const enrichedUserData = {
                ...(userData || {}),
                farm: {
                    ...normalizedAddress,
                    nome: cleanFarmName,
                    areaTotal: areaTotal.trim(),
                },
            };

            Alert.alert('Sucesso', 'Dados da propriedade validados com sucesso!', [
                {
                    text: 'Avançar',
                    onPress: () => navigation.navigate('LinkAgronomist', { userData: enrichedUserData }),
                },
            ]);
        } catch (error) {
            Alert.alert('Erro', translateFriendlyError(error));
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <View style={styles.header}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color="#1B5E20" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Sua Propriedade</Text>
                    <View style={{ width: 48 }} />
                </View>

                <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
                    <Text style={styles.title}>Dados da Propriedade</Text>
                    <Text style={styles.subtitle}>
                        Informe a localização para manejo de morango, flores e alertas climáticos da sua região.
                    </Text>

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>NOME DA PROPRIEDADE *</Text>
                        <View style={styles.inputContainer}>
                            <MaterialCommunityIcons name="barn" size={20} color="#1B5E20" style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="EX.: SÍTIO BOA VISTA"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                                value={farmName}
                                onChangeText={(t) => setFarmName(formatUpperInput(t))}
                                onBlur={() => validateField('farmName', farmName)}
                            />
                        </View>
                        {errors.farmName ? <Text style={styles.errorText}>{errors.farmName}</Text> : null}
                    </View>

                    <View style={styles.toggleRow}>
                        <TouchableOpacity
                            style={[styles.toggleBtn, isRural && styles.toggleBtnActive]}
                            onPress={() => setTipoEndereco(ADDRESS_TYPES.RURAL)}
                        >
                            <Text style={[styles.toggleText, isRural && styles.toggleTextActive]}>ZONA RURAL</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            style={[styles.toggleBtn, !isRural && styles.toggleBtnActive]}
                            onPress={() => setTipoEndereco(ADDRESS_TYPES.URBANO)}
                        >
                            <Text style={[styles.toggleText, !isRural && styles.toggleTextActive]}>ZONA URBANA</Text>
                        </TouchableOpacity>
                    </View>

                    {isRural ? (
                        <>
                            <View style={styles.inputBox}>
                                <Text style={styles.label}>BAIRRO RURAL / COMUNIDADE</Text>
                                <View style={styles.inputContainer}>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="EX.: BAIRRO DOS RIBEIROS"
                                        placeholderTextColor="#64748B"
                                        autoCapitalize="characters"
                                        value={bairroComunidade}
                                        onChangeText={(t) => setBairroComunidade(formatUpperInput(t))}
                                        onBlur={() => validateField('bairroComunidade', bairroComunidade)}
                                    />
                                </View>
                            </View>
                            <View style={styles.inputBox}>
                                <Text style={styles.label}>REFERÊNCIA DE ACESSO (ESTRADA / KM)</Text>
                                <View style={styles.inputContainer}>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="EX.: ESTRADA MUNICIPAL KM 4"
                                        placeholderTextColor="#64748B"
                                        autoCapitalize="characters"
                                        value={referenciaRural}
                                        onChangeText={(t) => setReferenciaRural(formatUpperInput(t))}
                                        onBlur={() => validateField('referenciaRural', referenciaRural)}
                                    />
                                </View>
                            </View>
                        </>
                    ) : (
                        <>
                            <View style={styles.inputBox}>
                                <Text style={styles.label}>RUA / AVENIDA *</Text>
                                <View style={styles.inputContainer}>
                                    <TextInput
                                        style={styles.input}
                                        placeholder="EX.: AVENIDA BRASIL"
                                        placeholderTextColor="#64748B"
                                        autoCapitalize="characters"
                                        value={logradouro}
                                        onChangeText={(t) => setLogradouro(formatUpperInput(t))}
                                        onBlur={() => validateField('logradouro', logradouro)}
                                    />
                                </View>
                                {errors.logradouro ? <Text style={styles.errorText}>{errors.logradouro}</Text> : null}
                            </View>
                            <View style={styles.row}>
                                <View style={[styles.inputBox, { flex: 1, marginRight: 12 }]}>
                                    <Text style={styles.label}>NÚMERO</Text>
                                    <View style={styles.inputContainer}>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="120 / S/N"
                                            placeholderTextColor="#64748B"
                                            autoCapitalize="characters"
                                            value={numeroEndereco}
                                            onChangeText={(t) => setNumeroEndereco(formatUpperInput(t))}
                                        />
                                    </View>
                                </View>
                                <View style={[styles.inputBox, { flex: 2 }]}>
                                    <Text style={styles.label}>BAIRRO *</Text>
                                    <View style={styles.inputContainer}>
                                        <TextInput
                                            style={styles.input}
                                            placeholder="EX.: CENTRO"
                                            placeholderTextColor="#64748B"
                                            autoCapitalize="characters"
                                            value={bairroComunidade}
                                            onChangeText={(t) => setBairroComunidade(formatUpperInput(t))}
                                            onBlur={() => validateField('bairroComunidade', bairroComunidade)}
                                        />
                                    </View>
                                    {errors.bairroComunidade ? <Text style={styles.errorText}>{errors.bairroComunidade}</Text> : null}
                                </View>
                            </View>
                        </>
                    )}

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>{isRural ? 'CEP (OPCIONAL)' : 'CEP *'}</Text>
                        <View style={styles.inputContainer}>
                            <TextInput
                                style={styles.input}
                                placeholder="00000-000"
                                placeholderTextColor="#64748B"
                                keyboardType="numeric"
                                maxLength={9}
                                value={cep}
                                onChangeText={(t) => setCep(maskCep(t))}
                                onBlur={() => validateField('cep', cep)}
                            />
                        </View>
                        {errors.cep ? <Text style={styles.errorText}>{errors.cep}</Text> : null}
                    </View>

                    <View style={styles.row}>
                        <View style={[styles.inputBox, { flex: 2, marginRight: 12 }]}>
                            <Text style={styles.label}>CIDADE *</Text>
                            <View style={styles.inputContainer}>
                                <Ionicons name="location-outline" size={20} color="#1B5E20" style={styles.icon} />
                                <TextInput
                                    style={styles.input}
                                    placeholder="EX.: MUNHOZ"
                                    placeholderTextColor="#64748B"
                                    autoCapitalize="characters"
                                    value={city}
                                    onChangeText={(t) => setCity(formatUpperInput(t))}
                                    onBlur={() => validateField('city', city)}
                                />
                            </View>
                            {errors.cidade || errors.city ? <Text style={styles.errorText}>{errors.cidade || errors.city}</Text> : null}
                        </View>
                        <View style={[styles.inputBox, { flex: 1 }]}>
                            <Text style={styles.label}>UF *</Text>
                            <View style={styles.inputContainer}>
                                <TextInput
                                    style={styles.input}
                                    placeholder="MG"
                                    placeholderTextColor="#64748B"
                                    maxLength={2}
                                    autoCapitalize="characters"
                                    value={uf}
                                    onChangeText={(t) => setUf(formatUfInput(t))}
                                    onBlur={() => validateField('uf', uf)}
                                />
                            </View>
                            {errors.uf ? <Text style={styles.errorText}>{errors.uf}</Text> : null}
                        </View>
                    </View>

                    <View style={styles.inputBox}>
                        <Text style={styles.label}>ÁREA TOTAL (HECTARES)</Text>
                        <View style={styles.inputContainer}>
                            <MaterialCommunityIcons name="texture-box" size={20} color="#1B5E20" style={styles.icon} />
                            <TextInput
                                style={styles.input}
                                placeholder="EX.: 12"
                                placeholderTextColor="#64748B"
                                keyboardType="numeric"
                                value={areaTotal}
                                onChangeText={setAreaTotal}
                            />
                        </View>
                    </View>
                </ScrollView>

                <View style={styles.footer}>
                    <TouchableOpacity style={styles.btnAction} onPress={handleFinish} activeOpacity={0.9} disabled={loading}>
                        <LinearGradient colors={['#1B5E20', '#166534']} style={styles.btnGrad}>
                            <Text style={styles.btnText}>{loading ? 'SALVANDO...' : 'AVANÇAR'}</Text>
                            {!loading && <Ionicons name="arrow-forward" size={20} color="#FFF" style={{ marginLeft: 10 }} />}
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
    subtitle: { fontSize: 15, color: '#475569', marginBottom: 22, lineHeight: 22 },
    inputBox: { marginBottom: 18 },
    row: { flexDirection: 'row', justifyContent: 'space-between' },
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
    toggleRow: { flexDirection: 'row', gap: 10, marginBottom: 18 },
    toggleBtn: {
        flex: 1,
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
        justifyContent: 'center',
        alignItems: 'center',
    },
    toggleBtnActive: { backgroundColor: '#1B5E20', borderColor: '#1B5E20' },
    toggleText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    toggleTextActive: { color: '#FFFFFF' },
    errorText: { fontSize: 13, color: '#DC2626', marginTop: 6, fontWeight: '600' },
    footer: { padding: 20, borderTopWidth: 1, borderColor: '#E2E8F0' },
    btnAction: { borderRadius: 14, overflow: 'hidden' },
    btnGrad: { height: 56, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
    btnText: { color: '#FFFFFF', fontWeight: '900', fontSize: 16, letterSpacing: 0.8 },
});
