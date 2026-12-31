import React, { useState, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    View,
    Text,
    ScrollView,
    Alert,
    TextInput,
    TouchableOpacity,
    Image,
    KeyboardAvoidingView,
    Platform,
    StatusBar,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import NetInfo from '@react-native-community/netinfo';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';

import { useTheme } from '../theme/ThemeContext';
import AppContainer from '../components/ui/AppContainer';
import ScreenHeader from '../components/ui/ScreenHeader';
import { showToast } from '../components/ui/Toast';
import { AuthService } from '../services/authService';
import { getSupabase } from '../services/supabase';
import { SyncWorker } from '../services/SyncWorker';
import { executeQuery } from '../database/database';
import {
    ADDRESS_TYPES,
    buildNormalizedAddress,
    formatCreaNumber,
    formatUfInput,
    formatUpperInput,
    isValidCep,
    isValidCpfCnpj,
    isValidPhone,
    isValidUf,
    maskCep,
    maskCpfCnpj,
    maskPhone,
    normalizeEmail,
    normalizeUpperText,
    onlyDigits,
    splitLegacyCityUf,
    translateFriendlyError,
    validateAddress,
    validateCrea,
} from '../utils/formStandard';

export default function ProfileEditScreen({ navigation }) {
    const { theme, setTheme, colors, isDark } = useTheme();
    const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
    const [loading, setLoading] = useState(false);
    const [errors, setErrors] = useState({});
    const [user, setUser] = useState({
        id: null,
        uuid: null,
        nome: '',
        usuario: '',
        email: '',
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
        creaNumero: '',
        creaUf: '',
        nivel: '',
        role: '',
        avatar: null,
        nova_senha: '',
    });

    const loadProfile = async () => {
        try {
            const session = await AuthService.checkSession();
            if (!session) return;

            const res = await executeQuery(
                'SELECT * FROM usuarios WHERE id = ? OR uuid = ?',
                [session.userId, session.userId]
            );

            let localUser = res.rows.length > 0 ? res.rows.item(0) : null;
            let remoteProfile = null;

            const supabase = getSupabase();
            if (supabase) {
                const { data: sess } = await supabase.auth.getSession();
                if (sess?.session?.user?.id) {
                    const { data } = await supabase
                        .from('profiles')
                        .select('*')
                        .eq('id', sess.session.user.id)
                        .maybeSingle();
                    remoteProfile = data;
                }
            }

            const legacySplit = splitLegacyCityUf(localUser?.endereco || '');

            setUser({
                id: localUser?.id || null,
                uuid: remoteProfile?.id || localUser?.uuid || session.userId,
                nome: normalizeUpperText(remoteProfile?.nome_completo || remoteProfile?.full_name || localUser?.nome_completo || localUser?.usuario || ''),
                usuario: localUser?.usuario || remoteProfile?.username || '',
                email: normalizeEmail(remoteProfile?.email || localUser?.email || session.email || ''),
                cpfCnpj: maskCpfCnpj(remoteProfile?.cpf_cnpj || ''),
                telefone: maskPhone(remoteProfile?.telefone || localUser?.telefone || ''),
                tipoEndereco: remoteProfile?.tipo_endereco === ADDRESS_TYPES.URBANO ? ADDRESS_TYPES.URBANO : ADDRESS_TYPES.RURAL,
                propriedadeNome: normalizeUpperText(remoteProfile?.propriedade_nome || ''),
                bairroComunidade: normalizeUpperText(remoteProfile?.bairro_comunidade || ''),
                referenciaRural: normalizeUpperText(remoteProfile?.referencia_rural || ''),
                logradouro: normalizeUpperText(remoteProfile?.endereco || localUser?.endereco || ''),
                numeroEndereco: normalizeUpperText(remoteProfile?.numero_endereco || ''),
                complemento: normalizeUpperText(remoteProfile?.complemento || ''),
                cep: maskCep(remoteProfile?.cep || ''),
                cidade: normalizeUpperText(remoteProfile?.cidade || legacySplit.cidade || ''),
                uf: formatUfInput(remoteProfile?.uf || legacySplit.uf || ''),
                creaNumero: formatCreaNumber(remoteProfile?.crea_numero || ''),
                creaUf: formatUfInput(remoteProfile?.crea_uf || ''),
                nivel: localUser?.nivel || 'USUARIO',
                role: normalizeUpperText(remoteProfile?.role || localUser?.role || 'AGRICULTOR'),
                isAgronomistFlag: Boolean(remoteProfile?.is_agronomist || localUser?.is_agronomist),
                avatar: localUser?.avatar || null,
                nova_senha: '',
            });
        } catch (e) {
            console.warn('[ProfileEdit] Erro ao carregar perfil:', e?.message || e);
        }
    };

    useFocusEffect(useCallback(() => { loadProfile(); }, []));

    const pickImage = async () => {
        const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
        if (status !== 'granted') {
            return Alert.alert('Permissão', 'Acesso à galeria é necessário para mudar a foto.');
        }

        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
        });

        if (!result.canceled) {
            setUser((prev) => ({ ...prev, avatar: result.assets[0].uri }));
        }
    };

    const isAgronomist = Boolean(
        user.isAgronomistFlag ||
        user.role === 'AGRONOMO' ||
        user.role === 'PENDENTE_AGRONOMO'
    );
    const isRural = user.tipoEndereco === ADDRESS_TYPES.RURAL;

    const validateField = (field, rawValue) => {
        let msg = '';
        if (field === 'nome') {
            const clean = normalizeUpperText(rawValue);
            setUser((prev) => ({ ...prev, nome: clean }));
            if (clean.length < 3) msg = 'Informe o nome completo (mínimo 3 letras).';
        } else if (field === 'cpfCnpj') {
            if (onlyDigits(rawValue).length > 0 && !isValidCpfCnpj(rawValue)) {
                msg = 'CPF ou CNPJ inválido.';
            }
        } else if (field === 'telefone') {
            if (onlyDigits(rawValue).length > 0 && !isValidPhone(rawValue)) {
                msg = 'Telefone/WhatsApp inválido.';
            }
        } else if (field === 'cidade') {
            const clean = normalizeUpperText(rawValue);
            setUser((prev) => ({ ...prev, cidade: clean }));
            if (clean.length < 2) msg = 'Informe a cidade.';
        } else if (field === 'uf') {
            const clean = formatUfInput(rawValue);
            setUser((prev) => ({ ...prev, uf: clean }));
            if (!isValidUf(clean)) msg = 'UF inválida (2 letras, ex.: MG).';
        } else if (field === 'cep') {
            const digits = onlyDigits(rawValue);
            if (!isRural && !isValidCep(rawValue)) msg = 'CEP obrigatório (00000-000).';
            else if (isRural && digits.length > 0 && !isValidCep(rawValue)) msg = 'CEP inválido.';
        } else if (field === 'creaNumero' && isAgronomist) {
            const clean = formatCreaNumber(rawValue);
            setUser((prev) => ({ ...prev, creaNumero: clean }));
            const check = validateCrea(clean, user.creaUf);
            if (check.errors.creaNumero) msg = check.errors.creaNumero;
        } else if (field === 'creaUf' && isAgronomist) {
            const clean = formatUfInput(rawValue);
            setUser((prev) => ({ ...prev, creaUf: clean }));
            if (!isValidUf(clean)) msg = 'UF do CREA inválida (2 letras).';
        }

        setErrors((prev) => {
            const next = { ...prev };
            if (msg) next[field] = msg;
            else delete next[field];
            return next;
        });
    };

    const handleSave = async () => {
        const cleanNome = normalizeUpperText(user.nome);
        const nextErrors = {};

        if (cleanNome.length < 3) nextErrors.nome = 'Informe o nome completo (mínimo 3 letras).';
        if (onlyDigits(user.cpfCnpj).length > 0 && !isValidCpfCnpj(user.cpfCnpj)) {
            nextErrors.cpfCnpj = 'CPF ou CNPJ inválido.';
        }
        if (onlyDigits(user.telefone).length > 0 && !isValidPhone(user.telefone)) {
            nextErrors.telefone = 'Informe um telefone/WhatsApp válido com DDD.';
        }

        if (user.cidade || user.uf) {
            const addrCheck = validateAddress(user);
            Object.assign(nextErrors, addrCheck.errors);
        }

        if (isAgronomist && (user.creaNumero || user.creaUf)) {
            const creaCheck = validateCrea(user.creaNumero, user.creaUf);
            Object.assign(nextErrors, creaCheck.errors);
        }

        setErrors(nextErrors);
        const firstError = Object.values(nextErrors)[0];
        if (firstError) {
            return Alert.alert('Revise os campos', firstError);
        }

        setLoading(true);
        try {
            const now = new Date().toISOString();
            const normalizedAddr = buildNormalizedAddress(user);
            const maskedPhone = maskPhone(user.telefone);
            const maskedDoc = maskCpfCnpj(user.cpfCnpj);
            const cleanEmail = normalizeEmail(user.email);

            if (user.id) {
                if (user.nova_senha) {
                    await executeQuery(
                        `UPDATE usuarios SET nome_completo = ?, email = ?, telefone = ?, endereco = ?, senha = ?, avatar = ?, sync_status = 0, last_updated = ? WHERE id = ?`,
                        [cleanNome, cleanEmail, maskedPhone, normalizedAddr.endereco, user.nova_senha, user.avatar, now, user.id]
                    );
                } else {
                    await executeQuery(
                        `UPDATE usuarios SET nome_completo = ?, email = ?, telefone = ?, endereco = ?, avatar = ?, sync_status = 0, last_updated = ? WHERE id = ?`,
                        [cleanNome, cleanEmail, maskedPhone, normalizedAddr.endereco, user.avatar, now, user.id]
                    );
                }
            }

            const supabase = getSupabase();
            if (supabase) {
                const { data: sess } = await supabase.auth.getSession();
                const authUserId = sess?.session?.user?.id;
                if (authUserId) {
                    const profilePayload = {
                        id: authUserId,
                        nome_completo: cleanNome,
                        full_name: cleanNome,
                        telefone: maskedPhone,
                        cpf_cnpj: maskedDoc || null,
                        cidade: normalizedAddr.cidade || null,
                        uf: normalizedAddr.uf || null,
                        cep: normalizedAddr.cep || null,
                        tipo_endereco: normalizedAddr.tipo_endereco,
                        endereco: normalizedAddr.endereco || null,
                        numero_endereco: normalizedAddr.numero_endereco || null,
                        complemento: normalizedAddr.complemento || null,
                        bairro_comunidade: normalizedAddr.bairro_comunidade || null,
                        referencia_rural: normalizedAddr.referencia_rural || null,
                        propriedade_nome: normalizedAddr.propriedade_nome || null,
                        ...(isAgronomist
                            ? {
                                crea_numero: formatCreaNumber(user.creaNumero) || null,
                                crea_uf: formatUfInput(user.creaUf) || null,
                            }
                            : {}),
                        updated_at: now,
                    };

                    const netState = await NetInfo.fetch();
                    if (netState?.isConnected !== false) {
                        const { error: remoteErr } = await supabase
                            .from('profiles')
                            .upsert(profilePayload, { onConflict: 'id' });
                        if (remoteErr) {
                            const msg = String(remoteErr.message || '').toLowerCase();
                            if (msg.includes('network') || msg.includes('fetch')) {
                                await SyncWorker.enqueue('profiles', 'UPSERT', authUserId, profilePayload);
                            } else {
                                throw remoteErr;
                            }
                        } else if (user.id) {
                            await executeQuery('UPDATE usuarios SET sync_status = 1 WHERE id = ?', [user.id]);
                        }
                    } else {
                        await SyncWorker.enqueue('profiles', 'UPSERT', authUserId, profilePayload);
                    }
                }
            }

            showToast('Perfil atualizado com sucesso!');
            navigation.goBack();
        } catch (e) {
            Alert.alert('Não foi possível salvar', translateFriendlyError(e));
        } finally {
            setLoading(false);
        }
    };

    const InputBlock = ({
        label,
        icon,
        value,
        onChange,
        onBlur,
        error,
        placeholder,
        keyboardType,
        secureTextEntry,
        autoCapitalize = 'characters',
        maxLength,
    }) => (
        <View style={styles.inputBlock}>
            <View style={styles.inputLabelRow}>
                {icon ? <Ionicons name={icon} size={15} color="#15803D" /> : null}
                <Text style={styles.inputLabel}>{label}</Text>
            </View>
            <TextInput
                style={[styles.textInput, error && styles.textInputError]}
                value={value}
                onChangeText={onChange}
                onBlur={onBlur}
                placeholder={placeholder}
                placeholderTextColor="#64748B"
                keyboardType={keyboardType}
                secureTextEntry={secureTextEntry}
                autoCapitalize={autoCapitalize}
                maxLength={maxLength}
                selectionColor="#15803D"
            />
            {error ? <Text style={styles.errorText}>{error}</Text> : null}
        </View>
    );

    const SectionCard = ({ title, children, style }) => (
        <View style={[styles.sectionCard, style]}>
            <Text style={styles.sectionTitle}>{title}</Text>
            {children}
        </View>
    );

    return (
        <AppContainer>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} translucent backgroundColor="transparent" />
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.background }]} />
            <ScreenHeader title="Minha Conta" onBack={() => navigation.goBack()} />

            <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.scrollContent}
                    keyboardShouldPersistTaps="handled"
                >
                    <View style={styles.avatarContainer}>
                        <TouchableOpacity onPress={pickImage} activeOpacity={0.8} style={styles.avatarWrapper}>
                            <View style={styles.avatarBox}>
                                {user.avatar ? (
                                    <Image source={{ uri: user.avatar }} style={styles.avatarImg} />
                                ) : (
                                    <View style={styles.avatarPlaceholder}>
                                        <Text style={styles.avatarLetter}>
                                            {user.nome?.charAt(0).toUpperCase() || 'P'}
                                        </Text>
                                    </View>
                                )}
                                <View style={styles.cameraBadge}>
                                    <Ionicons name="camera" size={14} color="#FFF" />
                                </View>
                            </View>
                        </TouchableOpacity>
                        <Text style={styles.roleText}>
                            {isAgronomist ? 'AGRÔNOMO / CONSULTOR' : user.nivel === 'ADM' ? 'ADMINISTRADOR' : 'PRODUTOR RURAL'}
                        </Text>
                    </View>

                    <SectionCard title="IDENTIFICAÇÃO E CONTATO">
                        <InputBlock
                            label="NOME COMPLETO"
                            icon="person-outline"
                            value={user.nome}
                            onChange={(v) => setUser({ ...user, nome: formatUpperInput(v) })}
                            onBlur={() => validateField('nome', user.nome)}
                            error={errors.nome}
                            placeholder="EX.: JOÃO DA SILVA"
                        />
                        <InputBlock
                            label="CPF OU CNPJ"
                            icon="document-text-outline"
                            value={user.cpfCnpj}
                            onChange={(v) => setUser({ ...user, cpfCnpj: maskCpfCnpj(v) })}
                            onBlur={() => validateField('cpfCnpj', user.cpfCnpj)}
                            error={errors.cpfCnpj}
                            placeholder="000.000.000-00 ou 00.000.000/0000-00"
                            keyboardType="numeric"
                            maxLength={18}
                        />
                        <InputBlock
                            label="TELEFONE / WHATSAPP"
                            icon="call-outline"
                            value={user.telefone}
                            onChange={(v) => setUser({ ...user, telefone: maskPhone(v) })}
                            onBlur={() => validateField('telefone', user.telefone)}
                            error={errors.telefone}
                            placeholder="(00) 00000-0000"
                            keyboardType="phone-pad"
                            maxLength={15}
                        />

                        {isAgronomist && (
                            <View style={styles.rowFields}>
                                <View style={{ flex: 2 }}>
                                    <InputBlock
                                        label="NÚMERO DO CREA"
                                        icon="medal-outline"
                                        value={user.creaNumero}
                                        onChange={(v) => setUser({ ...user, creaNumero: formatCreaNumber(v) })}
                                        onBlur={() => validateField('creaNumero', user.creaNumero)}
                                        error={errors.creaNumero}
                                        placeholder="EX.: 123456-D"
                                        maxLength={20}
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <InputBlock
                                        label="UF CREA"
                                        value={user.creaUf}
                                        onChange={(v) => setUser({ ...user, creaUf: formatUfInput(v) })}
                                        onBlur={() => validateField('creaUf', user.creaUf)}
                                        error={errors.creaUf}
                                        placeholder="MG"
                                        maxLength={2}
                                    />
                                </View>
                            </View>
                        )}
                    </SectionCard>

                    <SectionCard title="ENDEREÇO (RURAL OU URBANO)" style={{ marginTop: 16 }}>
                        <View style={styles.toggleRow}>
                            <TouchableOpacity
                                style={[styles.toggleBtn, isRural && styles.toggleBtnActive]}
                                onPress={() => setUser({ ...user, tipoEndereco: ADDRESS_TYPES.RURAL })}
                            >
                                <Text style={[styles.toggleText, isRural && styles.toggleTextActive]}>ZONA RURAL</Text>
                            </TouchableOpacity>
                            <TouchableOpacity
                                style={[styles.toggleBtn, !isRural && styles.toggleBtnActive]}
                                onPress={() => setUser({ ...user, tipoEndereco: ADDRESS_TYPES.URBANO })}
                            >
                                <Text style={[styles.toggleText, !isRural && styles.toggleTextActive]}>ZONA URBANA</Text>
                            </TouchableOpacity>
                        </View>

                        {isRural ? (
                            <>
                                <InputBlock
                                    label="PROPRIEDADE / SÍTIO / FAZENDA"
                                    icon="home-outline"
                                    value={user.propriedadeNome}
                                    onChange={(v) => setUser({ ...user, propriedadeNome: formatUpperInput(v) })}
                                    placeholder="EX.: SÍTIO BOA VISTA"
                                />
                                <InputBlock
                                    label="BAIRRO RURAL / COMUNIDADE"
                                    icon="location-outline"
                                    value={user.bairroComunidade}
                                    onChange={(v) => setUser({ ...user, bairroComunidade: formatUpperInput(v) })}
                                    placeholder="EX.: BAIRRO DOS RIBEIROS"
                                />
                                <InputBlock
                                    label="REFERÊNCIA DE ACESSO"
                                    icon="navigate-outline"
                                    value={user.referenciaRural}
                                    onChange={(v) => setUser({ ...user, referenciaRural: formatUpperInput(v) })}
                                    error={errors.referenciaRural}
                                    placeholder="EX.: ESTRADA MUNICIPAL KM 4"
                                />
                            </>
                        ) : (
                            <>
                                <InputBlock
                                    label="RUA / AVENIDA"
                                    icon="location-outline"
                                    value={user.logradouro}
                                    onChange={(v) => setUser({ ...user, logradouro: formatUpperInput(v) })}
                                    error={errors.logradouro}
                                    placeholder="EX.: AVENIDA BRASIL"
                                />
                                <View style={styles.rowFields}>
                                    <View style={{ flex: 1 }}>
                                        <InputBlock
                                            label="NÚMERO"
                                            value={user.numeroEndereco}
                                            onChange={(v) => setUser({ ...user, numeroEndereco: formatUpperInput(v) })}
                                            placeholder="120 / S/N"
                                        />
                                    </View>
                                    <View style={{ flex: 2 }}>
                                        <InputBlock
                                            label="BAIRRO"
                                            value={user.bairroComunidade}
                                            onChange={(v) => setUser({ ...user, bairroComunidade: formatUpperInput(v) })}
                                            error={errors.bairroComunidade}
                                            placeholder="EX.: CENTRO"
                                        />
                                    </View>
                                </View>
                            </>
                        )}

                        <InputBlock
                            label={isRural ? 'CEP (OPCIONAL)' : 'CEP'}
                            icon="mail-open-outline"
                            value={user.cep}
                            onChange={(v) => setUser({ ...user, cep: maskCep(v) })}
                            onBlur={() => validateField('cep', user.cep)}
                            error={errors.cep}
                            placeholder="00000-000"
                            keyboardType="numeric"
                            maxLength={9}
                        />

                        <View style={styles.rowFields}>
                            <View style={{ flex: 2 }}>
                                <InputBlock
                                    label="CIDADE"
                                    icon="map-outline"
                                    value={user.cidade}
                                    onChange={(v) => setUser({ ...user, cidade: formatUpperInput(v) })}
                                    onBlur={() => validateField('cidade', user.cidade)}
                                    error={errors.cidade}
                                    placeholder="EX.: MUNHOZ"
                                />
                            </View>
                            <View style={{ flex: 1 }}>
                                <InputBlock
                                    label="UF"
                                    value={user.uf}
                                    onChange={(v) => setUser({ ...user, uf: formatUfInput(v) })}
                                    onBlur={() => validateField('uf', user.uf)}
                                    error={errors.uf}
                                    placeholder="MG"
                                    maxLength={2}
                                />
                            </View>
                        </View>
                    </SectionCard>

                    <SectionCard title="SEGURANÇA" style={{ marginTop: 16 }}>
                        <InputBlock
                            label="NOVA SENHA"
                            icon="lock-closed-outline"
                            value={user.nova_senha}
                            onChange={(v) => setUser({ ...user, nova_senha: v })}
                            placeholder="Deixe em branco para manter"
                            secureTextEntry
                            autoCapitalize="none"
                        />
                        <Text style={styles.infoNote}>
                            A senha deve ser mantida em sigilo. Se alterar, sua sessão será mantida no aparelho local.
                        </Text>
                    </SectionCard>

                    <SectionCard title="APARÊNCIA DO APLICATIVO" style={{ marginTop: 16 }}>
                        <View style={styles.appearanceGrid}>
                            {[
                                { id: 'system', label: 'Auto', icon: 'settings-outline' },
                                { id: 'light', label: 'Claro', icon: 'sunny-outline' },
                                { id: 'dark', label: 'Escuro', icon: 'moon-outline' },
                            ].map((t) => (
                                <TouchableOpacity
                                    key={t.id}
                                    style={[styles.themeBtn, theme === t.id && styles.themeBtnActive]}
                                    onPress={() => setTheme(t.id)}
                                >
                                    <Ionicons
                                        name={t.icon}
                                        size={20}
                                        color={theme === t.id ? '#15803D' : '#64748B'}
                                    />
                                    <Text style={[styles.themeBtnText, theme === t.id && { color: '#0F172A' }]}>
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            ))}
                        </View>
                    </SectionCard>

                    <TouchableOpacity
                        style={styles.saveBtn}
                        onPress={handleSave}
                        disabled={loading}
                        activeOpacity={0.85}
                    >
                        <View style={styles.saveSolid}>
                            <Text style={styles.saveBtnText}>
                                {loading ? 'SALVANDO...' : 'SALVAR ALTERAÇÕES'}
                            </Text>
                        </View>
                    </TouchableOpacity>
                </ScrollView>
            </KeyboardAvoidingView>
        </AppContainer>
    );
}

const createStyles = (colors, isDark) => StyleSheet.create({
    scrollContent: { padding: 20, paddingBottom: 60 },
    avatarContainer: { alignItems: 'center', marginBottom: 24, marginTop: 8 },
    avatarWrapper: {
        width: 100,
        height: 100,
        borderRadius: 50,
        borderWidth: 2,
        borderColor: '#15803D',
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarBox: { width: 88, height: 88, borderRadius: 44, overflow: 'hidden', backgroundColor: '#DCFCE7' },
    avatarImg: { width: '100%', height: '100%' },
    avatarPlaceholder: { width: '100%', height: '100%', justifyContent: 'center', alignItems: 'center' },
    avatarLetter: { color: '#15803D', fontSize: 34, fontWeight: '900' },
    cameraBadge: {
        position: 'absolute',
        bottom: 0,
        right: 0,
        width: 28,
        height: 28,
        borderRadius: 14,
        backgroundColor: '#15803D',
        justifyContent: 'center',
        alignItems: 'center',
        borderWidth: 2,
        borderColor: colors.surface,
    },
    roleText: { color: colors.primary, fontSize: 13, fontWeight: '900', letterSpacing: 1.2, marginTop: 12 },
    sectionCard: {
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
    },
    sectionTitle: { color: colors.primary, fontSize: 13, fontWeight: '900', letterSpacing: 1, marginBottom: 16 },
    inputBlock: { marginBottom: 16 },
    inputLabelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 },
    inputLabel: { color: colors.textPrimary, fontSize: 13, fontWeight: '800', letterSpacing: 0.4 },
    textInput: {
        minHeight: 52,
        borderRadius: 12,
        backgroundColor: colors.inputBg || '#FFFFFF',
        borderWidth: 1.5,
        borderColor: colors.inputBorder || '#CBD5E1',
        paddingHorizontal: 14,
        color: colors.inputText || '#0F172A',
        fontSize: 16,
        fontWeight: '600',
    },
    textInputError: { borderColor: colors.danger },
    errorText: { color: colors.danger, fontSize: 13, fontWeight: '600', marginTop: 6 },
    infoNote: { color: colors.textMuted, fontSize: 13, marginTop: 4, lineHeight: 18 },
    rowFields: { flexDirection: 'row', gap: 10 },
    toggleRow: { flexDirection: 'row', gap: 10, marginBottom: 16 },
    toggleBtn: {
        flex: 1,
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1.5,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        justifyContent: 'center',
        alignItems: 'center',
    },
    toggleBtnActive: { backgroundColor: colors.primary, borderColor: colors.primary },
    toggleText: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
    toggleTextActive: { color: colors.onPrimary || '#FFFFFF' },
    appearanceGrid: { flexDirection: 'row', gap: 10 },
    themeBtn: {
        flex: 1,
        minHeight: 72,
        borderRadius: 14,
        backgroundColor: colors.background,
        borderWidth: 1.5,
        borderColor: colors.border,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 6,
    },
    themeBtnActive: { backgroundColor: isDark ? '#14532D' : '#DCFCE7', borderColor: colors.primary },
    themeBtnText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
    saveBtn: { marginTop: 22, borderRadius: 14, overflow: 'hidden' },
    saveSolid: { minHeight: 56, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.primary },
    saveBtnText: { color: colors.onPrimary || '#FFFFFF', fontSize: 16, fontWeight: '900', letterSpacing: 0.8 },
});
