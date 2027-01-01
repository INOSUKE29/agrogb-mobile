import React, { useState } from 'react';
import { StyleSheet, View, Text, ScrollView, Alert, TouchableOpacity, TextInput, SafeAreaView, StatusBar, Platform, KeyboardAvoidingView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import { LinearGradient } from 'expo-linear-gradient';

import { insertCliente, updateCliente } from '../database/database';
import { consumeCadastroCallback } from '../utils/cadastroBridge';
import { showToast } from '../components/ui/Toast';
import { useTheme } from '../theme/ThemeContext';
import {
    formatUfInput,
    formatUpperInput,
    isValidCep,
    isValidCpfCnpj,
    isValidEmail,
    isValidPhone,
    isValidUf,
    maskCep,
    maskCpfCnpj,
    maskPhone,
    normalizeEmail,
    normalizeUpperText,
    onlyDigits,
} from '../utils/formStandard';

export default function ClienteFormScreen({ navigation, route }) {
    const { colors, isDark } = useTheme();
    const { cliente, returnTo } = route.params || {};
    const isEditing = !!cliente;
    const [loading, setLoading] = useState(false);

    const getExtendedData = (clienteObj) => {
        if (!clienteObj) return { tipo: 'CLIENTE', ativo: true };
        return {
            tipo: clienteObj.tipo_cliente || 'CLIENTE',
            ativo: clienteObj.ativo !== 0,
            email: clienteObj.email || '',
            telefone2: clienteObj.telefone_secundario || '',
            cidade: clienteObj.cidade || '',
            estado: clienteObj.estado || '',
            obs: clienteObj.observacao_interna || ''
        };
    };

    const extendedData = getExtendedData(cliente);

    // States
    const [nome, setNome] = useState(normalizeUpperText(cliente?.nome || route.params?.initialSearch || ''));
    const [telefone, setTelefone] = useState(maskPhone(cliente?.telefone || ''));
    const [endereco, setEndereco] = useState(normalizeUpperText(cliente?.endereco || ''));
    const [cpf, setCpf] = useState(maskCpfCnpj(cliente?.cpf_cnpj || ''));
    const [cep, setCep] = useState(maskCep(cliente?.cep || ''));
    const [tipo, setTipo] = useState(extendedData.tipo || 'CLIENTE');
    const [ativo, setAtivo] = useState(extendedData.ativo !== false);
    const [email, setEmail] = useState(normalizeEmail(extendedData.email || ''));
    const [telefone2, setTelefone2] = useState(maskPhone(extendedData.telefone2 || ''));
    const [cidade, setCidade] = useState(normalizeUpperText(extendedData.cidade || ''));
    const [estado, setEstado] = useState(formatUfInput(extendedData.estado || ''));
    const [observacaoInterna, setObservacaoInterna] = useState(normalizeUpperText(extendedData.obs || ''));

    // Focus state for generic input glow
    const [focusedField, setFocusedField] = useState(null);

    const handleSave = async () => {
        const cleanNome = normalizeUpperText(nome);
        const cleanCidade = normalizeUpperText(cidade);
        const cleanUf = formatUfInput(estado);
        const cleanEmail = normalizeEmail(email);

        if (cleanNome.length < 3) {
            Alert.alert('Obrigatório', 'Nome ou Razão Social deve ter pelo menos 3 letras.');
            return;
        }
        if (onlyDigits(cpf).length > 0 && !isValidCpfCnpj(cpf)) {
            Alert.alert('Documento inválido', 'CPF ou CNPJ inválido. Verifique os dígitos informados.');
            return;
        }
        if (onlyDigits(telefone).length > 0 && !isValidPhone(telefone)) {
            Alert.alert('Telefone inválido', 'Informe um WhatsApp/telefone válido com DDD.');
            return;
        }
        if (onlyDigits(telefone2).length > 0 && !isValidPhone(telefone2)) {
            Alert.alert('Telefone secundário inválido', 'Informe um telefone válido com DDD ou deixe em branco.');
            return;
        }
        if (cleanEmail && !isValidEmail(cleanEmail)) {
            Alert.alert('E-mail inválido', 'Informe um endereço de e-mail válido.');
            return;
        }
        if (onlyDigits(cep).length > 0 && !isValidCep(cep)) {
            Alert.alert('CEP inválido', 'Informe um CEP válido no formato 00000-000.');
            return;
        }
        if ((cleanCidade || cleanUf) && (!cleanCidade || !isValidUf(cleanUf))) {
            Alert.alert('Cidade e UF', 'Informe a cidade e uma UF válida com 2 letras (ex.: MG, SP).');
            return;
        }

        setLoading(true);
        try {
            const clientData = {
                id: cliente?.id,
                uuid: cliente?.uuid || uuidv4(),
                nome: cleanNome,
                telefone: maskPhone(telefone),
                endereco: normalizeUpperText(endereco),
                cpf_cnpj: maskCpfCnpj(cpf),
                observacao: '', // Limpo, já que usamos observacao_interna
                tipo_cliente: tipo,
                email: cleanEmail,
                telefone_secundario: maskPhone(telefone2),
                cidade: cleanCidade,
                estado: cleanUf,
                observacao_interna: normalizeUpperText(observacaoInterna),
                ativo: ativo ? 1 : 0,
            };
            
            if (isEditing) {
                await updateCliente(clientData);
            } else {
                await insertCliente(clientData);
            }

            showToast(isEditing ? 'Cadastro editado com sucesso!' : 'Parceiro salvo com sucesso!');

            const callback = consumeCadastroCallback(route.params?.returnCallbackId);
            if (callback) {
                callback(clientData);
                navigation.goBack();
                return;
            }

            if (returnTo === 'Vendas' && !isEditing) {
                navigation.navigate('Vendas', { newClient: clientData });
            } else {
                navigation.goBack();
            }
        } catch (err) { 
            console.error(err); 
            Alert.alert('Erro', 'Falha ao processar o cadastro.'); 
        } finally { 
            setLoading(false); 
        }
    };

    // UI HELPER: Custom Input
    const renderInput = (label, value, onChange, placeholder, fieldKey, multi = false, half = false, keyboardType="default") => {
        const isFocused = focusedField === fieldKey;
        return (
            <View style={[styles.field, half && { flex: 1 }]}>
                <Text style={styles.label}>{label}</Text>
                <View style={[
                    styles.inputContainer,
                    multi && { height: 100, alignItems: 'flex-start' },
                    isFocused && styles.inputContainerFocused
                ]}>
                    <TextInput
                        style={[styles.input, multi && { height: 90, textAlignVertical: 'top', paddingTop: 15 }]}
                        value={value}
                        onChangeText={onChange}
                        placeholder={placeholder}
                        placeholderTextColor="#475569"
                        onFocus={() => setFocusedField(fieldKey)}
                        onBlur={() => setFocusedField(null)}
                        multiline={multi}
                        keyboardType={keyboardType}
                        autoCapitalize={keyboardType === 'email-address' ? 'none' : 'characters'}
                        maxLength={fieldKey === 'estado' ? 2 : undefined}
                    />
                </View>
            </View>
        );
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.container, { backgroundColor: colors.background }]}>
            
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor="transparent" translucent />

            <SafeAreaView style={{ flex: 1 }}>
                
                {/* Header Premium */}
                <View style={[styles.header, { backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.border }]}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={[styles.backButton, { backgroundColor: colors.background, borderColor: colors.border }]}>
                        <Ionicons name="chevron-back" size={28} color={colors.textPrimary} />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.headerTitle, { color: colors.textPrimary }]}>{isEditing ? 'EDITAR DADOS' : 'NOVO REGISTRO'}</Text>
                        <Text style={[styles.headerSub, { color: colors.primary }]}>CRM do Sistema</Text>
                    </View>
                </View>

                <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.scrollContent}>
                    
                    {/* Sessão 1: Controle/Status */}
                    <View style={[styles.groupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>CLASSIFICAÇÃO DO REGISTRO</Text>
                        
                        <View style={styles.pillContainer}>
                            {[
                                { id: 'CLIENTE', label: 'CLIENTE', icon: 'person', color: '#3B82F6' },
                                { id: 'FORNECEDOR', label: 'FORNECEDOR', icon: 'cube', color: '#F59E0B' },
                                { id: 'PARCEIRO', label: 'PARCEIRO', icon: 'briefcase', color: '#10B981' }
                            ].map(m => {
                                const active = tipo === m.id;
                                return (
                                    <TouchableOpacity
                                        key={m.id}
                                        style={[styles.pill, active && { borderColor: m.color, backgroundColor: m.color + '15' }]}
                                        onPress={() => setTipo(m.id)}
                                    >
                                        <Ionicons name={m.icon} size={14} color={active ? m.color : '#64748B'} />
                                        <Text style={[styles.pillText, active && { color: m.color }]}>{m.label}</Text>
                                        {active && <View style={[styles.glowDot, { backgroundColor: m.color }]} />}
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={[styles.toggleRow, { backgroundColor: colors.background, borderWidth: 1, borderColor: colors.border }]}>
                            <Text style={[styles.toggleText, { color: colors.textPrimary }]}>Status Operacional na Base</Text>
                            <TouchableOpacity 
                                style={[styles.toggleBtn, ativo ? styles.toggleActive : styles.toggleInactive]}
                                onPress={() => setAtivo(!ativo)}
                            >
                                <View style={[styles.toggleCircle, ativo ? { alignSelf: 'flex-end' } : { alignSelf: 'flex-start' }]} />
                            </TouchableOpacity>
                        </View>
                    </View>

                    {/* Sessão 2: Informações Principais */}
                    <Text style={styles.groupTitleDivider}>IDENTIFICAÇÃO</Text>
                    {renderInput('NOME COMPLETO / RAZÃO SOCIAL', nome, (t) => setNome(formatUpperInput(t)), 'EX.: JOÃO SILVA OU AGROTECH LTDA', 'nome')}
                    {renderInput('CPF / CNPJ', cpf, (t) => setCpf(maskCpfCnpj(t)), '000.000.000-00 ou 00.000.000/0000-00', 'cpf', false, false, 'numeric')}

                    {/* Sessão 3: Contatos */}
                    <Text style={styles.groupTitleDivider}>CONTATOS DIRETOS</Text>
                    <View style={{ flexDirection: 'row', gap: 15 }}>
                        {renderInput('ATENDIMENTO (WHATSAPP)', telefone, (t) => setTelefone(maskPhone(t)), '(00) 00000-0000', 'tel1', false, true, 'phone-pad')}
                        {renderInput('TELEFONE FIXO/EXTRA', telefone2, (t) => setTelefone2(maskPhone(t)), '(00) 0000-0000', 'tel2', false, true, 'phone-pad')}
                    </View>
                    {renderInput('ENDEREÇO DE E-MAIL', email, setEmail, 'contato@email.com', 'email', false, false, 'email-address')}

                    {/* Sessão 4: Endereçamento */}
                    <Text style={styles.groupTitleDivider}>LOGÍSTICA / ENDEREÇO</Text>
                    {renderInput('LOGRADOURO, NÚMERO E BAIRRO', endereco, setEndereco, 'Rua das Ostras, 10 - Centro', 'end')}
                    <View style={{ flexDirection: 'row', gap: 15 }}>
                        {renderInput('MUNICÍPIO / CIDADE', cidade, setCidade, 'São Paulo', 'cidade', false, true)}
                        <View style={{ width: 80 }}>
                            {renderInput('UF', estado, setEstado, 'SP', 'estado', false)}
                        </View>
                    </View>

                    {renderInput('OBSERVAÇÕES E NOTAS INTERNAS', observacaoInterna, setObservacaoInterna, 'Anotações gerais visíveis com a operação...', 'obs', true)}

                    {/* Ações */}
                    <View style={styles.actionRow}>
                        <TouchableOpacity style={styles.cancelBtn} onPress={() => navigation.goBack()}>
                            <Text style={styles.cancelBtnText}>VOLTAR</Text>
                        </TouchableOpacity>
                        
                        <TouchableOpacity style={styles.saveBtnBox} onPress={handleSave} disabled={loading}>
                            <LinearGradient colors={['#3B82F6', '#2563EB']} style={styles.saveBtnGradient}>
                                <Text style={styles.saveBtnText}>{loading ? 'PROCESSANDO...' : 'SALVAR REGISTRO'}</Text>
                            </LinearGradient>
                        </TouchableOpacity>
                    </View>
                    <View style={{ height: 40 }}/>
                </ScrollView>
            </SafeAreaView>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight + 20 : 30, paddingBottom: 20 },
    backButton: { width: 44, height: 44, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginRight: 15 },
    headerTitle: { color: '#FFF', fontSize: 24, fontWeight: '900', letterSpacing: 0.5 },
    headerSub: { color: '#3B82F6', fontSize: 13, fontWeight: '700', letterSpacing: 1 },

    scrollContent: { paddingHorizontal: 20, paddingTop: 10 },
    
    // Inputs (Copied from AdubacaoForm Screen Premium Style)
    field: { marginBottom: 20 },
    label: { color: '#94A3B8', fontSize: 11, fontWeight: '800', letterSpacing: 1.5, marginBottom: 8 },
    inputContainer: { backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: '#D1D1D6', borderRadius: 16, height: 56, justifyContent: 'center' },
    inputContainerFocused: { borderColor: '#10B981', backgroundColor: '#FFFFFF', elevation: 2 },
    input: { flex: 1, color: '#1C1C1E', fontSize: 15, fontWeight: '600', paddingHorizontal: 16, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) },

    // Sections
    groupTitleDivider: { color: '#3B82F6', fontSize: 13, fontWeight: '900', letterSpacing: 1.5, marginVertical: 20 },
    groupCard: { backgroundColor: 'rgba(255,255,255,0.02)', padding: 20, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)', marginBottom: 10 },
    sectionHeader: { color: '#94A3B8', fontSize: 10, fontWeight: '900', letterSpacing: 1.5, marginBottom: 15 },

    // Pills
    pillContainer: { flexDirection: 'row', gap: 10, marginBottom: 20 },
    pill: { flex: 1, height: 56, borderRadius: 14, backgroundColor: '#E5E5EA', borderWidth: 1, borderColor: '#D1D1D6', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' },
    pillText: { color: '#8E8E93', fontSize: 9, fontWeight: '900', marginTop: 4, letterSpacing: 1 },
    glowDot: { position: 'absolute', bottom: -1, width: 20, height: 3, borderRadius: 2, shadowOpacity: 1, shadowRadius: 5 },

    // Toggle
    toggleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#E5E5EA', padding: 14, borderRadius: 12 },
    toggleText: { color: '#1C1C1E', fontSize: 13, fontWeight: '700' },
    toggleBtn: { width: 46, height: 26, borderRadius: 13, padding: 2, justifyContent: 'center' },
    toggleActive: { backgroundColor: '#10B981' },
    toggleInactive: { backgroundColor: '#475569' },
    toggleCircle: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFF' },

    // Actions
    actionRow: { flexDirection: 'row', gap: 15, marginTop: 25 },
    cancelBtn: { flex: 0.8, height: 60, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.02)' },
    cancelBtnText: { color: '#94A3B8', fontSize: 13, fontWeight: '800', letterSpacing: 1 },
    saveBtnBox: { flex: 1.2, shadowColor: '#3B82F6', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.4, shadowRadius: 15, elevation: 8 },
    saveBtnGradient: { height: 60, borderRadius: 20, justifyContent: 'center', alignItems: 'center' },
    saveBtnText: { color: '#FFF', fontSize: 14, fontWeight: '900', letterSpacing: 1 },
});

