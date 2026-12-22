import React, { useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    KeyboardAvoidingView,
    Platform,
    ImageBackground,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import NetInfo from '@react-native-community/netinfo';
import { getSupabase } from '../services/supabase';
import { executeQuery } from '../database/database';
import { SyncWorker } from '../services/SyncWorker';
import { useAuth } from '../context/AuthContext';
import FEATURE_FLAGS from '../config/featureFlags';
import AgroInput from '../components/common/AgroInput';
import AgroButton from '../components/common/AgroButton';
import Card from '../components/common/Card';
import FriendlyModal from '../components/common/FriendlyModal';
import {
    ADDRESS_TYPES,
    buildNormalizedAddress,
    formatCreaNumber,
    formatUfInput,
    formatUpperInput,
    isValidCep,
    isValidCpf,
    isValidCpfCnpj,
    isValidPhone,
    isValidUf,
    maskCep,
    maskCpf,
    maskCpfCnpj,
    maskPhone,
    normalizeUpperText,
    onlyDigits,
    translateFriendlyError,
    validateAddress,
    validateCrea,
} from '../utils/formStandard';

const RURAL_BG = require('../../assets/farm_bg.png');

export default function OnboardingProfileScreen({ navigation }) {
    const { login } = useAuth();
    const [step, setStep] = useState(1); // 1 = Escolha, 2 = Formulário
    const [role, setRole] = useState(''); // 'AGRICULTOR' ou 'AGRONOMO'
    const [loading, setLoading] = useState(false);
    const [fieldErrors, setFieldErrors] = useState({});

    // Formulário Produtor / Cliente
    const [clientForm, setClientForm] = useState({
        nomeCompleto: '',
        cpfCnpj: '',
        telefone: '',
        tipoEndereco: ADDRESS_TYPES.RURAL,
        propriedadeNome: '',
        bairroComunidade: '',
        referenciaRural: '',
        logradouro: '',
        numeroEndereco: '',
        complemento: '',
        cep: '',
        cidade: '',
        uf: '',
    });

    // Formulário Agrônomo / Consultor
    const [agroForm, setAgroForm] = useState({
        nomeCompleto: '',
        cpf: '',
        creaNumero: '',
        creaUf: '',
        telefone: '',
        creaTermAccepted: false,
        tipoEndereco: ADDRESS_TYPES.URBANO,
        propriedadeNome: '',
        bairroComunidade: '',
        referenciaRural: '',
        logradouro: '',
        numeroEndereco: '',
        complemento: '',
        cep: '',
        cidade: '',
        uf: '',
    });

    const [alertConfig, setAlertConfig] = useState({
        visible: false,
        emoji: '🧐',
        title: 'Atenção',
        message: '',
        buttonText: 'Entendi',
        shouldNavigateHome: false,
    });

    const showAlert = (emoji, title, message, shouldNavigateHome = false) => {
        setAlertConfig({
            visible: true,
            emoji,
            title,
            message,
            buttonText: shouldNavigateHome ? 'Ir para o Início' : 'Entendi',
            shouldNavigateHome,
        });
    };

    const handleSelectRole = (selectedRole) => {
        setRole(selectedRole);
        setFieldErrors({});
        setStep(2);
    };

    const updateCurrentForm = (patch) => {
        if (role === 'AGRICULTOR') {
            setClientForm((prev) => ({ ...prev, ...patch }));
        } else {
            setAgroForm((prev) => ({ ...prev, ...patch }));
        }
    };

    const currentForm = role === 'AGRICULTOR' ? clientForm : agroForm;

    const clearFieldError = (field) => {
        setFieldErrors((prev) => {
            if (!prev[field]) return prev;
            const next = { ...prev };
            delete next[field];
            return next;
        });
    };

    // Validação não invasiva: disparada apenas em onBlur
    const validateSingleField = (field, rawValue) => {
        let errorMsg = '';

        if (field === 'nomeCompleto') {
            const clean = normalizeUpperText(rawValue);
            updateCurrentForm({ nomeCompleto: clean });
            if (clean.length < 3) errorMsg = 'Informe o nome completo (mínimo 3 letras).';
        } else if (field === 'cpfCnpj') {
            if (!isValidCpfCnpj(rawValue)) errorMsg = 'CPF ou CNPJ inválido. Verifique os números.';
        } else if (field === 'cpf') {
            if (!isValidCpf(rawValue)) errorMsg = 'CPF inválido. Verifique os dígitos.';
        } else if (field === 'telefone') {
            if (!isValidPhone(rawValue)) errorMsg = 'Informe um telefone/WhatsApp válido com DDD.';
        } else if (field === 'creaNumero') {
            const clean = formatCreaNumber(rawValue);
            updateCurrentForm({ creaNumero: clean });
            const check = validateCrea(clean, agroForm.creaUf);
            if (check.errors.creaNumero) errorMsg = check.errors.creaNumero;
        } else if (field === 'creaUf') {
            const clean = formatUfInput(rawValue);
            updateCurrentForm({ creaUf: clean });
            if (!isValidUf(clean)) errorMsg = 'Informe uma UF válida (2 letras, ex.: MG).';
        } else if (field === 'cidade') {
            const clean = normalizeUpperText(rawValue);
            updateCurrentForm({ cidade: clean });
            if (clean.length < 2) errorMsg = 'Informe o nome da cidade.';
        } else if (field === 'uf') {
            const clean = formatUfInput(rawValue);
            updateCurrentForm({ uf: clean });
            if (!isValidUf(clean)) errorMsg = 'UF inválida (2 letras, ex.: MG).';
        } else if (field === 'cep') {
            const digits = onlyDigits(rawValue);
            if (currentForm.tipoEndereco === ADDRESS_TYPES.URBANO) {
                if (!isValidCep(rawValue)) errorMsg = 'CEP obrigatório no formato 00000-000.';
            } else if (digits.length > 0 && !isValidCep(rawValue)) {
                errorMsg = 'CEP inválido. Use 00000-000 ou deixe em branco.';
            }
        } else if (
            ['propriedadeNome', 'bairroComunidade', 'referenciaRural', 'logradouro', 'numeroEndereco', 'complemento'].includes(field)
        ) {
            const clean = normalizeUpperText(rawValue);
            updateCurrentForm({ [field]: clean });
            if (field === 'logradouro' && currentForm.tipoEndereco === ADDRESS_TYPES.URBANO && clean.length < 3) {
                errorMsg = 'Informe a rua ou avenida.';
            }
            if (field === 'bairroComunidade' && currentForm.tipoEndereco === ADDRESS_TYPES.URBANO && clean.length < 2) {
                errorMsg = 'Informe o bairro.';
            }
        }

        setFieldErrors((prev) => {
            const next = { ...prev };
            if (errorMsg) next[field] = errorMsg;
            else delete next[field];
            return next;
        });
    };

    const validateAll = () => {
        const errors = {};
        const cleanNome = normalizeUpperText(currentForm.nomeCompleto);
        if (cleanNome.length < 3) {
            errors.nomeCompleto = 'Informe o nome completo (mínimo 3 letras).';
        }

        if (role === 'AGRICULTOR') {
            if (!isValidCpfCnpj(clientForm.cpfCnpj)) {
                errors.cpfCnpj = 'CPF ou CNPJ inválido. Verifique os dígitos informados.';
            }
            if (!isValidPhone(clientForm.telefone)) {
                errors.telefone = 'Informe um telefone/WhatsApp válido com DDD.';
            }
        } else {
            if (!isValidCpf(agroForm.cpf)) {
                errors.cpf = 'CPF do agrônomo inválido. Verifique os dígitos.';
            }
            const creaCheck = validateCrea(agroForm.creaNumero, agroForm.creaUf);
            Object.assign(errors, creaCheck.errors);
            if (!isValidPhone(agroForm.telefone)) {
                errors.telefone = 'Informe um telefone/WhatsApp válido com DDD.';
            }
            if (!agroForm.creaTermAccepted) {
                errors.creaTermAccepted =
                    'Confirme a declaração de veracidade do CREA e responsabilidade técnica para continuar.';
            }
        }

        const addrCheck = validateAddress(currentForm);
        Object.assign(errors, addrCheck.errors);

        setFieldErrors(errors);
        return errors;
    };

    const handleFinishOnboarding = async () => {
        const errors = validateAll();
        const firstError = Object.values(errors)[0];
        if (firstError) {
            showAlert('✍️', 'Revise os Campos', firstError);
            return;
        }

        setLoading(true);
        try {
            const supabase = getSupabase();
            if (!supabase) {
                throw new Error('Serviço indisponível no momento.');
            }

            // Garante sessão autenticada válida antes de salvar na tabela profiles
            const { data: sessionDataResult, error: sessionError } = await supabase.auth.getSession();
            if (sessionError || !sessionDataResult?.session?.user) {
                showAlert(
                    '🔐',
                    'Sessão Expirada',
                    'Sua sessão expirou por segurança. Faça login novamente para concluir seu cadastro.'
                );
                return;
            }

            const authUser = sessionDataResult.session.user;
            const nowIso = new Date().toISOString();
            const finalNome = normalizeUpperText(currentForm.nomeCompleto);
            const finalUsername = (authUser.email || '').split('@')[0].toLowerCase();
            const actualRole = role === 'AGRONOMO' ? 'AGRONOMO' : 'AGRICULTOR';
            const normalizedAddress = buildNormalizedAddress(currentForm);
            const maskedPhone = maskPhone(currentForm.telefone);
            const maskedDoc =
                role === 'AGRICULTOR' ? maskCpfCnpj(clientForm.cpfCnpj) : maskCpf(agroForm.cpf);
            const creaData =
                role === 'AGRONOMO'
                    ? validateCrea(agroForm.creaNumero, agroForm.creaUf)
                    : { creaNumero: '', creaUf: '', creaFormatado: '' };

            const profilePayload = {
                id: authUser.id,
                email: (authUser.email || '').trim().toLowerCase(),
                username: finalUsername,
                nome_completo: finalNome,
                full_name: finalNome,
                role: actualRole,
                telefone: maskedPhone,
                cpf_cnpj: maskedDoc,
                cidade: normalizedAddress.cidade,
                uf: normalizedAddress.uf,
                cep: normalizedAddress.cep,
                tipo_endereco: normalizedAddress.tipo_endereco,
                endereco: normalizedAddress.endereco,
                numero_endereco: normalizedAddress.numero_endereco,
                complemento: normalizedAddress.complemento,
                bairro_comunidade: normalizedAddress.bairro_comunidade,
                referencia_rural: normalizedAddress.referencia_rural,
                propriedade_nome: normalizedAddress.propriedade_nome,
                crea_numero: creaData.creaNumero || null,
                crea_uf: creaData.creaUf || null,
                is_producer: actualRole === 'AGRICULTOR',
                is_agronomist: actualRole === 'AGRONOMO',
                active_mode: actualRole === 'AGRONOMO' ? 'AGRONOMO' : 'PRODUTOR',
                crea_status: actualRole === 'AGRONOMO' ? 'SELF_DECLARED' : 'PENDING',
                crea_termo_aceito_em: actualRole === 'AGRONOMO' ? nowIso : null,
                crea_termo_versao: actualRole === 'AGRONOMO' ? 'v1.0-2026-12-20' : null,
                updated_at: nowIso,
            };

            // 1. Persistência Offline-First no SQLite local
            const nivelLocal = actualRole === 'AGRONOMO' ? 'AGRONOMO' : 'USUARIO';
            const existingLocal = await executeQuery(
                'SELECT id FROM usuarios WHERE uuid = ?',
                [authUser.id]
            );

            if (existingLocal?.rows?.length > 0) {
                await executeQuery(
                    `UPDATE usuarios
                     SET nivel = ?, role = ?, nome_completo = ?, telefone = ?, endereco = ?, sync_status = 0, last_updated = ?
                     WHERE uuid = ?`,
                    [
                        nivelLocal,
                        actualRole,
                        finalNome,
                        maskedPhone,
                        normalizedAddress.endereco,
                        nowIso,
                        authUser.id,
                    ]
                );
            } else {
                await executeQuery(
                    `INSERT INTO usuarios (uuid, usuario, senha, nivel, role, nome_completo, email, telefone, endereco, sync_status, last_updated)
                     VALUES (?, ?, '', ?, ?, ?, ?, ?, ?, 0, ?)`,
                    [
                        authUser.id,
                        finalUsername,
                        nivelLocal,
                        actualRole,
                        finalNome,
                        profilePayload.email,
                        maskedPhone,
                        normalizedAddress.endereco,
                        nowIso,
                    ]
                );
            }

            // 2. Verifica conexão para envio imediato ou enfileiramento no SyncWorker
            const netState = await NetInfo.fetch();
            const isOnline = netState?.isConnected !== false;
            let savedOfflineOnly = false;

            if (isOnline) {
                const { error: profileError } = await supabase
                    .from('profiles')
                    .upsert(profilePayload, { onConflict: 'id' });

                if (profileError) {
                    const errText = String(profileError.message || '').toLowerCase();
                    const isNetworkFailure =
                        errText.includes('network') ||
                        errText.includes('fetch') ||
                        errText.includes('timeout');

                    if (isNetworkFailure) {
                        await SyncWorker.enqueue('profiles', 'UPSERT', authUser.id, profilePayload);
                        savedOfflineOnly = true;
                    } else {
                        throw profileError;
                    }
                } else {
                    await executeQuery(
                        'UPDATE usuarios SET sync_status = 1 WHERE uuid = ?',
                        [authUser.id]
                    );

                    if (role === 'AGRONOMO' && creaData.creaFormatado) {
                        await supabase.auth
                            .updateUser({
                                data: {
                                    role: 'AGRONOMO',
                                    nome_completo: finalNome,
                                    crea_numero: creaData.creaNumero,
                                    crea_uf: creaData.creaUf,
                                    crea_termo_aceito_em: nowIso,
                                },
                            })
                            .catch(() => {});

                        const { error: codeError } = await supabase
                            .from('agronomist_codes')
                            .upsert(
                                [
                                    {
                                        agronomist_id: authUser.id,
                                        code: creaData.creaFormatado,
                                        is_active: 1,
                                        last_updated: nowIso,
                                    },
                                ],
                                { onConflict: 'agronomist_id' }
                            );
                        if (codeError) {
                            console.warn('[Onboarding] Aviso ao registrar código CREA:', codeError.message);
                        }
                    }
                }
            } else {
                await SyncWorker.enqueue('profiles', 'UPSERT', authUser.id, profilePayload);
                savedOfflineOnly = true;
            }

            // 3. Atualiza sessão local ativa
            await login({
                id: authUser.id,
                email: profilePayload.email,
                usuario: finalUsername,
                nome: finalNome,
                nome_completo: finalNome,
                nivel: nivelLocal,
                role: actualRole,
                is_producer: actualRole === 'AGRICULTOR',
                is_agronomist: actualRole === 'AGRONOMO',
                active_mode: actualRole === 'AGRONOMO' ? 'AGRONOMO' : 'PRODUTOR',
                crea_status: actualRole === 'AGRONOMO' ? 'SELF_DECLARED' : 'PENDING',
                crea_numero: creaData.creaNumero || null,
                crea_uf: creaData.creaUf || null,
                timestamp: Date.now(),
            });

            if (savedOfflineOnly) {
                showAlert(
                    '📱',
                    'Salvo no Aparelho',
                    'Seu cadastro foi salvo no aparelho com sucesso e será sincronizado automaticamente assim que houver conexão com a internet.',
                    true
                );
            } else {
                showAlert(
                    '🎉',
                    'Cadastro Concluído',
                    'Seu perfil foi configurado com sucesso! Bem-vindo ao AgroGB para manejo de morango, flores e alertas climáticos no campo.',
                    true
                );
            }
        } catch (error) {
            console.warn('[OnboardingProfile] Falha ao salvar perfil:', error?.message || error);
            showAlert('🧐', 'Não foi possível salvar', translateFriendlyError(error), false);
        } finally {
            setLoading(false);
        }
    };

    const isRural = currentForm.tipoEndereco === ADDRESS_TYPES.RURAL;

    return (
        <ImageBackground source={RURAL_BG} style={styles.container} resizeMode="cover">
            <View style={styles.overlay} />
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={styles.inner}
            >
                <ScrollView
                    contentContainerStyle={styles.scroll}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.header}>
                        <Text style={styles.title}>BEM-VINDO AO AGROGB</Text>
                        <Text style={styles.subtitle}>
                            {FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO
                                ? 'Configure seu perfil de Produtor ou Agrônomo para começar.'
                                : 'Configure seu perfil de Produtor para começar.'}
                        </Text>
                    </View>

                    {step === 1 ? (
                        <View style={styles.cardsContainer}>
                            <Text style={styles.sectionTitle}>SELECIONE SEU PERFIL DE ACESSO</Text>

                            <TouchableOpacity
                                activeOpacity={0.85}
                                style={styles.roleCard}
                                onPress={() => handleSelectRole('AGRICULTOR')}
                            >
                                <LinearGradient
                                    colors={['rgba(255,255,255,0.97)', 'rgba(240,253,244,0.97)']}
                                    style={styles.cardGradient}
                                >
                                    <View style={styles.cardHeaderRow}>
                                        <Text style={styles.cardEmoji}>🧑‍🌾</Text>
                                        <Ionicons name="chevron-forward-circle-outline" size={26} color="#10B981" />
                                    </View>
                                    <Text style={styles.cardTitle}>AGRICULTOR / PRODUTOR</Text>
                                    <Text style={styles.cardDesc}>
                                        Acompanhe cultivos de morango e flores, alertas simples de geada, sol muito quente, chuva forte e vento, estoque e caderno de campo.
                                    </Text>
                                </LinearGradient>
                            </TouchableOpacity>

                            {FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO ? (
                                <TouchableOpacity
                                    activeOpacity={0.85}
                                    style={styles.roleCard}
                                    onPress={() => handleSelectRole('AGRONOMO')}
                                >
                                    <LinearGradient
                                        colors={['rgba(255,255,255,0.97)', 'rgba(239,246,255,0.97)']}
                                        style={styles.cardGradient}
                                    >
                                        <View style={styles.cardHeaderRow}>
                                            <Text style={styles.cardEmoji}>🎓</Text>
                                            <Ionicons name="chevron-forward-circle-outline" size={26} color="#2563EB" />
                                        </View>
                                        <Text style={styles.cardTitle}>AGRÔNOMO / CONSULTOR</Text>
                                        <Text style={styles.cardDesc}>
                                            Atenda produtores, registre visitas técnicas, recomende manejos e acompanhe lavouras com registro CREA validado.
                                        </Text>
                                    </LinearGradient>
                                </TouchableOpacity>
                            ) : null}
                        </View>
                    ) : (
                        <Card style={styles.formCard}>
                            <TouchableOpacity
                                style={styles.backBtn}
                                onPress={() => {
                                    setFieldErrors({});
                                    setStep(1);
                                }}
                            >
                                <Ionicons name="arrow-back" size={20} color="#10B981" />
                                <Text style={styles.backBtnText}>Voltar e trocar perfil</Text>
                            </TouchableOpacity>

                            <View style={styles.formTitleRow}>
                                <Ionicons
                                    name={role === 'AGRICULTOR' ? 'leaf' : 'ribbon'}
                                    size={22}
                                    color="#10B981"
                                />
                                <Text style={styles.formTitle}>
                                    {role === 'AGRICULTOR' ? 'CADASTRO DE AGRICULTOR' : 'CADASTRO DE AGRÔNOMO'}
                                </Text>
                            </View>

                            <AgroInput
                                label={role === 'AGRICULTOR' ? 'NOME COMPLETO DO AGRICULTOR' : 'NOME COMPLETO DO PROFISSIONAL'}
                                placeholder="EX.: JOÃO DA SILVA"
                                value={currentForm.nomeCompleto}
                                autoCapitalize="characters"
                                onChangeText={(t) => {
                                    clearFieldError('nomeCompleto');
                                    updateCurrentForm({ nomeCompleto: formatUpperInput(t) });
                                }}
                                onBlur={() => validateSingleField('nomeCompleto', currentForm.nomeCompleto)}
                                error={fieldErrors.nomeCompleto}
                                icon="person-outline"
                            />

                            {role === 'AGRICULTOR' ? (
                                <AgroInput
                                    label="CPF OU CNPJ"
                                    placeholder="000.000.000-00 ou 00.000.000/0000-00"
                                    value={clientForm.cpfCnpj}
                                    keyboardType="numeric"
                                    maxLength={18}
                                    onChangeText={(t) => {
                                        clearFieldError('cpfCnpj');
                                        updateCurrentForm({ cpfCnpj: maskCpfCnpj(t) });
                                    }}
                                    onBlur={() => validateSingleField('cpfCnpj', clientForm.cpfCnpj)}
                                    error={fieldErrors.cpfCnpj}
                                    icon="document-text-outline"
                                />
                            ) : (
                                <>
                                    <AgroInput
                                        label="CPF DO AGRÔNOMO"
                                        placeholder="000.000.000-00"
                                        value={agroForm.cpf}
                                        keyboardType="numeric"
                                        maxLength={14}
                                        onChangeText={(t) => {
                                            clearFieldError('cpf');
                                            updateCurrentForm({ cpf: maskCpf(t) });
                                        }}
                                        onBlur={() => validateSingleField('cpf', agroForm.cpf)}
                                        error={fieldErrors.cpf}
                                        icon="document-text-outline"
                                    />

                                    <View style={styles.rowFields}>
                                        <View style={styles.flexTwo}>
                                            <AgroInput
                                                label="NÚMERO DO CREA"
                                                placeholder="EX.: 123456-D"
                                                value={agroForm.creaNumero}
                                                autoCapitalize="characters"
                                                maxLength={20}
                                                onChangeText={(t) => {
                                                    clearFieldError('creaNumero');
                                                    updateCurrentForm({ creaNumero: formatCreaNumber(t) });
                                                }}
                                                onBlur={() => validateSingleField('creaNumero', agroForm.creaNumero)}
                                                error={fieldErrors.creaNumero}
                                                icon="medal-outline"
                                            />
                                        </View>
                                        <View style={styles.flexOne}>
                                            <AgroInput
                                                label="UF CREA"
                                                placeholder="MG"
                                                value={agroForm.creaUf}
                                                autoCapitalize="characters"
                                                maxLength={2}
                                                onChangeText={(t) => {
                                                    clearFieldError('creaUf');
                                                    updateCurrentForm({ creaUf: formatUfInput(t) });
                                                }}
                                                onBlur={() => validateSingleField('creaUf', agroForm.creaUf)}
                                                error={fieldErrors.creaUf}
                                            />
                                        </View>
                                    </View>
                                </>
                            )}

                            <AgroInput
                                label="TELEFONE / WHATSAPP"
                                placeholder="(00) 00000-0000"
                                value={currentForm.telefone}
                                keyboardType="phone-pad"
                                maxLength={15}
                                onChangeText={(t) => {
                                    clearFieldError('telefone');
                                    updateCurrentForm({ telefone: maskPhone(t) });
                                }}
                                onBlur={() => validateSingleField('telefone', currentForm.telefone)}
                                error={fieldErrors.telefone}
                                icon="logo-whatsapp"
                            />

                            {/* Seletor de Tipo de Endereço: RURAL vs URBANO */}
                            <Text style={styles.groupLabel}>TIPO DE ENDEREÇO</Text>
                            <View style={styles.toggleRow}>
                                <TouchableOpacity
                                    style={[styles.toggleBtn, isRural && styles.toggleBtnActive]}
                                    onPress={() => {
                                        setFieldErrors((prev) => {
                                            const next = { ...prev };
                                            delete next.logradouro;
                                            delete next.cep;
                                            delete next.bairroComunidade;
                                            delete next.referenciaRural;
                                            return next;
                                        });
                                        updateCurrentForm({ tipoEndereco: ADDRESS_TYPES.RURAL });
                                    }}
                                >
                                    <Ionicons
                                        name="leaf-outline"
                                        size={18}
                                        color={isRural ? '#FFFFFF' : '#0F172A'}
                                    />
                                    <Text style={[styles.toggleText, isRural && styles.toggleTextActive]}>
                                        ZONA RURAL
                                    </Text>
                                </TouchableOpacity>

                                <TouchableOpacity
                                    style={[styles.toggleBtn, !isRural && styles.toggleBtnActive]}
                                    onPress={() => {
                                        setFieldErrors((prev) => {
                                            const next = { ...prev };
                                            delete next.referenciaRural;
                                            delete next.cep;
                                            return next;
                                        });
                                        updateCurrentForm({ tipoEndereco: ADDRESS_TYPES.URBANO });
                                    }}
                                >
                                    <Ionicons
                                        name="business-outline"
                                        size={18}
                                        color={!isRural ? '#FFFFFF' : '#0F172A'}
                                    />
                                    <Text style={[styles.toggleText, !isRural && styles.toggleTextActive]}>
                                        ZONA URBANA
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            {isRural ? (
                                <>
                                    <AgroInput
                                        label="PROPRIEDADE / SÍTIO / FAZENDA"
                                        placeholder="EX.: SÍTIO BOA VISTA"
                                        value={currentForm.propriedadeNome}
                                        autoCapitalize="characters"
                                        onChangeText={(t) => {
                                            clearFieldError('referenciaRural');
                                            updateCurrentForm({ propriedadeNome: formatUpperInput(t) });
                                        }}
                                        onBlur={() => validateSingleField('propriedadeNome', currentForm.propriedadeNome)}
                                        icon="home-outline"
                                    />
                                    <AgroInput
                                        label="BAIRRO RURAL / COMUNIDADE"
                                        placeholder="EX.: BAIRRO DOS RIBEIROS"
                                        value={currentForm.bairroComunidade}
                                        autoCapitalize="characters"
                                        onChangeText={(t) => {
                                            clearFieldError('referenciaRural');
                                            updateCurrentForm({ bairroComunidade: formatUpperInput(t) });
                                        }}
                                        onBlur={() => validateSingleField('bairroComunidade', currentForm.bairroComunidade)}
                                        icon="location-outline"
                                    />
                                    <AgroInput
                                        label="ESTRADA / KM / PONTO DE REFERÊNCIA"
                                        placeholder="EX.: ESTRADA MUNICIPAL KM 4"
                                        value={currentForm.referenciaRural}
                                        autoCapitalize="characters"
                                        onChangeText={(t) => {
                                            clearFieldError('referenciaRural');
                                            updateCurrentForm({ referenciaRural: formatUpperInput(t) });
                                        }}
                                        onBlur={() => validateSingleField('referenciaRural', currentForm.referenciaRural)}
                                        error={fieldErrors.referenciaRural}
                                        icon="navigate-outline"
                                    />
                                    <AgroInput
                                        label="CEP (OPCIONAL NA ZONA RURAL)"
                                        placeholder="00000-000"
                                        value={currentForm.cep}
                                        keyboardType="numeric"
                                        maxLength={9}
                                        onChangeText={(t) => {
                                            clearFieldError('cep');
                                            updateCurrentForm({ cep: maskCep(t) });
                                        }}
                                        onBlur={() => validateSingleField('cep', currentForm.cep)}
                                        error={fieldErrors.cep}
                                        icon="mail-open-outline"
                                    />
                                </>
                            ) : (
                                <>
                                    <AgroInput
                                        label="CEP"
                                        placeholder="00000-000"
                                        value={currentForm.cep}
                                        keyboardType="numeric"
                                        maxLength={9}
                                        onChangeText={(t) => {
                                            clearFieldError('cep');
                                            updateCurrentForm({ cep: maskCep(t) });
                                        }}
                                        onBlur={() => validateSingleField('cep', currentForm.cep)}
                                        error={fieldErrors.cep}
                                        icon="mail-open-outline"
                                    />
                                    <AgroInput
                                        label="RUA / AVENIDA"
                                        placeholder="EX.: AVENIDA BRASIL"
                                        value={currentForm.logradouro}
                                        autoCapitalize="characters"
                                        onChangeText={(t) => {
                                            clearFieldError('logradouro');
                                            updateCurrentForm({ logradouro: formatUpperInput(t) });
                                        }}
                                        onBlur={() => validateSingleField('logradouro', currentForm.logradouro)}
                                        error={fieldErrors.logradouro}
                                        icon="location-outline"
                                    />
                                    <View style={styles.rowFields}>
                                        <View style={styles.flexOne}>
                                            <AgroInput
                                                label="NÚMERO"
                                                placeholder="120 ou S/N"
                                                value={currentForm.numeroEndereco}
                                                autoCapitalize="characters"
                                                onChangeText={(t) =>
                                                    updateCurrentForm({ numeroEndereco: formatUpperInput(t) })
                                                }
                                                onBlur={() => validateSingleField('numeroEndereco', currentForm.numeroEndereco)}
                                            />
                                        </View>
                                        <View style={styles.flexTwo}>
                                            <AgroInput
                                                label="BAIRRO"
                                                placeholder="EX.: CENTRO"
                                                value={currentForm.bairroComunidade}
                                                autoCapitalize="characters"
                                                onChangeText={(t) => {
                                                    clearFieldError('bairroComunidade');
                                                    updateCurrentForm({ bairroComunidade: formatUpperInput(t) });
                                                }}
                                                onBlur={() => validateSingleField('bairroComunidade', currentForm.bairroComunidade)}
                                                error={fieldErrors.bairroComunidade}
                                            />
                                        </View>
                                    </View>
                                    <AgroInput
                                        label="COMPLEMENTO (OPCIONAL)"
                                        placeholder="EX.: SALA 2"
                                        value={currentForm.complemento}
                                        autoCapitalize="characters"
                                        onChangeText={(t) =>
                                            updateCurrentForm({ complemento: formatUpperInput(t) })
                                        }
                                        onBlur={() => validateSingleField('complemento', currentForm.complemento)}
                                    />
                                </>
                            )}

                            {/* CIDADE e UF sempre separados em MAIÚSCULAS */}
                            <View style={styles.rowFields}>
                                <View style={styles.flexTwo}>
                                    <AgroInput
                                        label="CIDADE"
                                        placeholder="EX.: MUNHOZ"
                                        value={currentForm.cidade}
                                        autoCapitalize="characters"
                                        onChangeText={(t) => {
                                            clearFieldError('cidade');
                                            updateCurrentForm({ cidade: formatUpperInput(t) });
                                        }}
                                        onBlur={() => validateSingleField('cidade', currentForm.cidade)}
                                        error={fieldErrors.cidade}
                                        icon="map-outline"
                                    />
                                </View>
                                <View style={styles.flexOne}>
                                    <AgroInput
                                        label="UF"
                                        placeholder="MG"
                                        value={currentForm.uf}
                                        autoCapitalize="characters"
                                        maxLength={2}
                                        onChangeText={(t) => {
                                            clearFieldError('uf');
                                            updateCurrentForm({ uf: formatUfInput(t) });
                                        }}
                                        onBlur={() => validateSingleField('uf', currentForm.uf)}
                                        error={fieldErrors.uf}
                                    />
                                </View>
                            </View>

                            {role === 'AGRONOMO' && (
                                <View style={styles.creaTermBox}>
                                    <TouchableOpacity
                                        style={styles.creaTermRow}
                                        activeOpacity={0.8}
                                        onPress={() => {
                                            clearFieldError('creaTermAccepted');
                                            updateCurrentForm({
                                                creaTermAccepted: !agroForm.creaTermAccepted,
                                            });
                                        }}
                                    >
                                        <Ionicons
                                            name={agroForm.creaTermAccepted ? 'checkbox' : 'square-outline'}
                                            size={24}
                                            color={agroForm.creaTermAccepted ? '#15803D' : '#64748B'}
                                        />
                                        <Text style={styles.creaTermText}>
                                            Declaro, sob as penas da lei, que meu registro CREA está ativo e regular, assumindo total responsabilidade técnica pelas recomendações enviadas pelo AgroGB.
                                        </Text>
                                    </TouchableOpacity>
                                    {fieldErrors.creaTermAccepted ? (
                                        <Text style={styles.creaTermError}>{fieldErrors.creaTermAccepted}</Text>
                                    ) : null}
                                </View>
                            )}

                            <AgroButton
                                title="CONCLUIR MEU CADASTRO"
                                onPress={handleFinishOnboarding}
                                loading={loading}
                            />
                        </Card>
                    )}
                </ScrollView>
            </KeyboardAvoidingView>

            <FriendlyModal
                visible={alertConfig.visible}
                emoji={alertConfig.emoji}
                title={alertConfig.title}
                message={alertConfig.message}
                buttonText={alertConfig.buttonText}
                onClose={() => {
                    const goHome = alertConfig.shouldNavigateHome;
                    setAlertConfig((prev) => ({ ...prev, visible: false }));
                    if (goHome) {
                        navigation.replace('Dashboard');
                    }
                }}
            />
        </ImageBackground>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(11,31,53,0.78)' },
    inner: { flex: 1 },
    scroll: { padding: 20, paddingTop: 56, paddingBottom: 60 },
    header: { alignItems: 'center', marginBottom: 24 },
    title: { fontSize: 24, fontWeight: '900', color: '#FFFFFF', letterSpacing: 1.5, textAlign: 'center' },
    subtitle: { fontSize: 15, color: '#D1FAE5', textAlign: 'center', marginTop: 8, paddingHorizontal: 16 },
    cardsContainer: { gap: 18 },
    sectionTitle: { fontSize: 13, fontWeight: '900', color: '#34D399', letterSpacing: 1.2, alignSelf: 'center', marginBottom: 4 },
    roleCard: { borderRadius: 22, overflow: 'hidden', elevation: 8 },
    cardGradient: { padding: 22 },
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    cardEmoji: { fontSize: 34 },
    cardTitle: { fontSize: 17, fontWeight: '900', color: '#0F172A', letterSpacing: 0.4 },
    cardDesc: { fontSize: 14, color: '#334155', marginTop: 8, lineHeight: 20 },
    formCard: { padding: 20, borderRadius: 24, elevation: 10 },
    backBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 16, minHeight: 48 },
    backBtnText: { fontSize: 15, fontWeight: '700', color: '#10B981' },
    formTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 18 },
    formTitle: { fontSize: 16, fontWeight: '900', color: '#0F172A', letterSpacing: 0.6 },
    groupLabel: { fontSize: 14, fontWeight: '800', color: '#0F172A', marginTop: 6, marginBottom: 8 },
    toggleRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    toggleBtn: {
        flex: 1,
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: '#CBD5E1',
        backgroundColor: '#FFFFFF',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        paddingHorizontal: 10,
    },
    toggleBtnActive: {
        backgroundColor: '#15803D',
        borderColor: '#15803D',
    },
    toggleText: { fontSize: 14, fontWeight: '800', color: '#0F172A' },
    toggleTextActive: { color: '#FFFFFF' },
    rowFields: { flexDirection: 'row', gap: 10 },
    flexTwo: { flex: 2 },
    flexOne: { flex: 1 },
    creaTermBox: {
        marginTop: 4,
        marginBottom: 16,
        padding: 12,
        borderRadius: 12,
        backgroundColor: '#F8FAFC',
        borderWidth: 1,
        borderColor: '#CBD5E1',
    },
    creaTermRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 10,
        minHeight: 48,
    },
    creaTermText: {
        flex: 1,
        fontSize: 14,
        color: '#0F172A',
        lineHeight: 20,
        fontWeight: '600',
    },
    creaTermError: {
        marginTop: 6,
        fontSize: 13,
        color: '#DC2626',
        fontWeight: '700',
    },
});
