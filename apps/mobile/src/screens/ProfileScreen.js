import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity, Image } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { executeQuery } from '../database/database';
import { useAuth } from '../context/AuthContext';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const formatRoleLabel = (rawRole, rawNivel) => {
    const normalized = String(rawRole || rawNivel || '').trim().toUpperCase();
    if (normalized === 'ADMIN' || normalized === 'ADM' || normalized === 'ADMINISTRADOR') return 'Administrador';
    if (normalized === 'AGRONOMO' || normalized === 'AGRÔNOMO') return 'Agrônomo';
    if (normalized === 'STAFF') return 'Equipe de Campo';
    return 'Produtor';
};

export default function ProfileScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const {
        user: authUser,
        role: authRole,
        activeMode,
        canSwitchMode = false,
        switchMode,
        logout,
    } = useAuth();
    const [loading, setLoading] = useState(true);
    const [isEditing, setIsEditing] = useState(false);
    const [saving, setSaving] = useState(false);
    const [switchingMode, setSwitchingMode] = useState(false);

    const [user, setUser] = useState({
        id: null,
        uuid: null,
        nome: authUser?.nome || authUser?.usuario || '',
        usuario: authUser?.usuario || '',
        email: authUser?.email || '',
        telefone: '',
        endereco: '',
        nivel: authRole || 'AGRICULTOR',
        provider: 'supabase',
        senha_atual: '',
        nova_senha: '',
        avatar: null,
    });

    const loadProfile = async () => {
        setLoading(true);
        try {
            const jsonUser = await AsyncStorage.getItem('user_session');
            const session = jsonUser ? JSON.parse(jsonUser) : authUser;
            const lookupId = session?.id || authUser?.id || null;

            let loadedFromDb = false;
            if (lookupId) {
                try {
                    const res = await executeQuery(
                        'SELECT * FROM usuarios WHERE uuid = ? OR id = ? LIMIT 1',
                        [lookupId, lookupId]
                    );
                    if (res?.rows?.length > 0) {
                        const u = res.rows.item(0);
                        setUser({
                            id: u.id,
                            uuid: u.uuid || lookupId,
                            nome: u.nome_completo || u.usuario || session?.nome || 'Produtor AgroGB',
                            usuario: u.usuario || session?.usuario || '',
                            email: u.email || session?.email || '',
                            telefone: u.telefone || '',
                            endereco: u.endereco || '',
                            nivel: authRole || u.role || u.nivel || 'AGRICULTOR',
                            provider: u.provider || 'supabase',
                            senha_atual: '',
                            nova_senha: '',
                            avatar: u.avatar || null,
                        });
                        loadedFromDb = true;
                    }
                } catch (_) {
                    // Usa fallback da sessão abaixo
                }
            }

            if (!loadedFromDb && session) {
                setUser({
                    id: session.id || null,
                    uuid: session.id || null,
                    nome: session.nome || session.nome_completo || session.usuario || 'Produtor AgroGB',
                    usuario: session.usuario || (session.email ? session.email.split('@')[0] : ''),
                    email: session.email || '',
                    telefone: '',
                    endereco: '',
                    nivel: authRole || session.role || 'AGRICULTOR',
                    provider: 'supabase',
                    senha_atual: '',
                    nova_senha: '',
                    avatar: null,
                });
            }
        } catch {
            // silent fallback
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(useCallback(() => { loadProfile(); }, []));

    const handleSave = async () => {
        setSaving(true);
        try {
            const { getSupabase, testConnection } = require('../services/supabase');
            const supabase = getSupabase();
            const isOnline = await testConnection();

            let wantsToChangeEmail = false;
            if (user.email) {
                const resEmail = await executeQuery('SELECT email FROM usuarios WHERE id = ?', [user.id]);
                if (resEmail.rows.length > 0 && resEmail.rows.item(0).email !== user.email.toLowerCase()) {
                    wantsToChangeEmail = true;
                }
            }

            if ((user.nova_senha && user.nova_senha.length > 0) || wantsToChangeEmail) {
                if (!isOnline) {
                    setSaving(false);
                    return Alert.alert(
                        'Ação Não Permitida',
                        'Alteração de E-mail ou Senha exigem conexão com a internet por motivos de segurança.'
                    );
                }
            }

            if (user.nova_senha && user.nova_senha.length > 0 && user.nova_senha.length < 3) {
                setSaving(false);
                return Alert.alert('Atenção', 'A nova senha deve ter pelo menos 3 caracteres.');
            }

            if (supabase && user.uuid && user.uuid.length > 10) {
                const profilePayload = {
                    nome_completo: user.nome.toUpperCase(),
                    email: user.email.toLowerCase(),
                    updated_at: new Date().toISOString(),
                };
                const { error: profileError } = await supabase.from('profiles').update(profilePayload).eq('id', user.uuid);
                if (profileError) {
                    console.log('Erro ao salvar profile remoto:', profileError);
                }

                const authPayload = {};
                if (user.nova_senha && user.nova_senha.length > 0) authPayload.password = user.nova_senha;
                if (user.email && user.email.includes('@')) authPayload.email = user.email.toLowerCase();

                if (Object.keys(authPayload).length > 0) {
                    const { error: authError } = await supabase.auth.updateUser(authPayload);
                    if (authError) {
                        console.log('Erro ao atualizar auth remoto (email/senha):', authError);
                    }
                }
            }

            await executeQuery(
                `UPDATE usuarios SET nome_completo = ?, email = ?, telefone = ?, endereco = ?, avatar = ?, last_updated = ? WHERE id = ?`,
                [
                    user.nome.toUpperCase(),
                    user.email.toLowerCase(),
                    user.telefone,
                    user.endereco.toUpperCase(),
                    user.avatar,
                    new Date().toISOString(),
                    user.id,
                ]
            );

            Alert.alert('Sucesso', 'Perfil atualizado!');
            setIsEditing(false);
            loadProfile();
        } catch (e) {
            console.log('Erro Profile:', e);
            Alert.alert('Erro', 'Falha ao salvar perfil.');
        } finally {
            setSaving(false);
        }
    };

    const pickAvatar = async () => {
        const result = await ImagePicker.launchImageLibraryAsync({
            mediaTypes: ImagePicker.MediaTypeOptions.Images,
            allowsEditing: true,
            aspect: [1, 1],
            quality: 0.5,
        });

        if (!result.canceled) {
            setUser({ ...user, avatar: result.assets[0].uri });
        }
    };

    const roleDisplayLabel = formatRoleLabel(authRole, user.nivel);
    const isAdmin = roleDisplayLabel === 'Administrador';
    const isAgronomoActive = String(activeMode || '').toUpperCase() === 'AGRONOMO';
    const showModeSwitcher = isAdmin || Boolean(canSwitchMode);

    const handleSwitchMode = async () => {
        if (isAdmin) {
            navigation.navigate('AdminSelector');
            return;
        }
        if (!canSwitchMode || typeof switchMode !== 'function') return;
        const target = activeMode === 'AGRONOMO' ? 'PRODUTOR' : 'AGRONOMO';
        setSwitchingMode(true);
        try {
            await switchMode(target);
            if (typeof navigation?.reset === 'function') {
                navigation.reset({
                    index: 0,
                    routes: [{ name: 'Dashboard' }],
                });
            }
        } catch (e) {
            Alert.alert(
                'Alternância de Modo',
                e?.message || 'Não foi possível alternar o modo de acesso agora.'
            );
        } finally {
            setSwitchingMode(false);
        }
    };

    const handleLogout = async () => {
        Alert.alert('Sair', 'Deseja realmente sair da conta?', [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Sair Agora',
                style: 'destructive',
                onPress: async () => {
                    await logout();
                },
            },
        ]);
    };

    return (
        <BaseInternalScreen
            title="Meu Perfil"
            subtitle={user.email || 'Dados da conta AgroGB'}
            roleLabel={roleDisplayLabel}
            onBack={() => navigation.goBack()}
            state={loading ? 'loading' : 'success'}
            rightSlot={
                <TouchableOpacity
                    onPress={() => setIsEditing(!isEditing)}
                    style={styles.editHeaderBtn}
                    accessibilityLabel={isEditing ? 'Cancelar edição' : 'Editar perfil'}
                >
                    <Ionicons name={isEditing ? 'close' : 'create-outline'} size={22} color="#FFF" />
                </TouchableOpacity>
            }
            scrollable
        >
            {/* AVATAR & IDENTIDADE */}
            <AgroCard style={styles.identityCard}>
                <TouchableOpacity
                    onPress={isEditing ? pickAvatar : null}
                    style={styles.avatarWrapper}
                    activeOpacity={isEditing ? 0.8 : 1}
                >
                    <View style={styles.avatarBorder}>
                        {user.avatar ? (
                            <Image source={{ uri: user.avatar }} style={styles.avatarImg} />
                        ) : (
                            <View style={styles.avatarPlaceholder}>
                                <Text style={styles.avatarChar}>{user.nome?.charAt(0).toUpperCase() || 'A'}</Text>
                            </View>
                        )}
                    </View>
                    {isEditing && (
                        <View style={styles.cameraBadge}>
                            <Ionicons name="camera" size={14} color="#FFF" />
                        </View>
                    )}
                </TouchableOpacity>

                <Text style={styles.userName}>{user.nome || user.usuario}</Text>
                <View style={styles.levelBadge}>
                    <MaterialCommunityIcons
                        name={isAdmin ? 'shield-check' : 'account-outline'}
                        size={15}
                        color={AGRO_COLORS.primary}
                    />
                    <Text style={styles.levelText}>{roleDisplayLabel.toUpperCase()}</Text>
                </View>
            </AgroCard>

            {/* MODO DE ACESSO (PERFIL DUPLO / ADM) */}
            {showModeSwitcher && (
                <AgroCard style={styles.infoCard}>
                    <View style={styles.sectionHeader}>
                        <Text style={styles.sectionTitle}>MODO DE ACESSO</Text>
                        <Ionicons name="swap-horizontal-outline" size={18} color={AGRO_COLORS.primary} />
                    </View>
                    <Text style={styles.modeHelperText}>
                        {isAdmin
                            ? 'Sua conta administradora pode alternar entre as áreas de Agricultor e Agrônomo no celular.'
                            : `Você está acessando como ${isAgronomoActive ? 'Agrônomo' : 'Agricultor'}. Alterne quando precisar usar a outra área.`}
                    </Text>
                    <AgroButton
                        title={
                            isAdmin
                                ? 'Escolher Seção (Agricultor / Agrônomo)'
                                : switchingMode
                                    ? 'Alternando modo...'
                                    : isAgronomoActive
                                        ? 'Trocar para Agricultor'
                                        : 'Trocar para Agrônomo'
                        }
                        variant="secondary"
                        icon="swap-horizontal-outline"
                        onPress={handleSwitchMode}
                        loading={switchingMode}
                        disabled={switchingMode}
                    />
                </AgroCard>
            )}

            {/* DADOS DA CONTA */}
            <AgroCard style={styles.infoCard}>
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>DADOS DA CONTA</Text>
                    <Ionicons name="person-outline" size={18} color={AGRO_COLORS.primary} />
                </View>

                {isEditing ? (
                    <View style={styles.editForm}>
                        <AgroInput
                            label="Nome Completo"
                            value={user.nome}
                            onChangeText={(t) => setUser({ ...user, nome: t })}
                        />
                        <AgroInput
                            label="E-mail"
                            value={user.email}
                            onChangeText={(t) => setUser({ ...user, email: t })}
                            keyboardType="email-address"
                            autoCapitalize="none"
                        />
                        <AgroInput
                            label="Telefone"
                            value={user.telefone}
                            onChangeText={(t) => setUser({ ...user, telefone: t })}
                            keyboardType="phone-pad"
                        />
                        <AgroInput
                            label="Endereço / Localidade"
                            value={user.endereco}
                            onChangeText={(t) => setUser({ ...user, endereco: t })}
                        />
                    </View>
                ) : (
                    <View>
                        <InfoRow label="Nome" value={user.nome} icon="person-outline" styles={styles} colors={AGRO_COLORS} />
                        <InfoRow label="E-mail" value={user.email || 'Não informado'} icon="mail-outline" styles={styles} colors={AGRO_COLORS} />
                        <InfoRow label="Telefone" value={user.telefone || 'Não informado'} icon="call-outline" styles={styles} colors={AGRO_COLORS} />
                        <InfoRow label="Local" value={user.endereco || 'Não informado'} icon="location-outline" isLast styles={styles} colors={AGRO_COLORS} />
                    </View>
                )}
            </AgroCard>

            {/* ALTERAR SENHA */}
            {isEditing && user.provider === 'local' && (
                <AgroCard style={styles.infoCard}>
                    <View style={styles.sectionHeader}>
                        <Text style={[styles.sectionTitle, { color: AGRO_COLORS.warning }]}>SEGURANÇA (ALTERAR SENHA)</Text>
                        <Ionicons name="key-outline" size={18} color={AGRO_COLORS.warning} />
                    </View>
                    <View style={styles.editForm}>
                        <AgroInput
                            label="Senha Atual"
                            value={user.senha_atual}
                            onChangeText={(t) => setUser({ ...user, senha_atual: t })}
                            secureTextEntry
                        />
                        <AgroInput
                            label="Nova Senha"
                            value={user.nova_senha}
                            onChangeText={(t) => setUser({ ...user, nova_senha: t })}
                            secureTextEntry
                            placeholder="Mínimo 3 caracteres"
                        />
                    </View>
                </AgroCard>
            )}

            {/* SISTEMA */}
            <AgroCard style={styles.infoCard}>
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>SISTEMA</Text>
                    <Ionicons name="settings-outline" size={18} color={AGRO_COLORS.primary} />
                </View>
                <InfoRow label="Usuário" value={user.usuario} icon="at-outline" styles={styles} colors={AGRO_COLORS} />
                <InfoRow
                    label="Provedor"
                    value={user.provider === 'google' ? 'Google Account' : 'Database Local'}
                    icon="cloud-outline"
                    isLast
                    styles={styles}
                    colors={AGRO_COLORS}
                />
            </AgroCard>

            {isEditing && (
                <AgroButton
                    title={saving ? 'Salvando...' : 'Confirmar Alterações'}
                    icon="checkmark-circle-outline"
                    onPress={handleSave}
                    loading={saving}
                />
            )}

            <View style={styles.footer}>
                <AgroButton
                    title="Encerrar Sessão"
                    variant="danger"
                    icon="log-out-outline"
                    onPress={handleLogout}
                    style={styles.logoutBtn}
                />
                <Text style={styles.version}>AgroGB v6.2.0 • Premium Edition</Text>
            </View>
        </BaseInternalScreen>
    );
}

const InfoRow = ({ label, value, icon, isLast, styles, colors }) => (
    <View style={[styles.infoRow, isLast && { borderBottomWidth: 0 }]}>
        <View style={styles.infoContent}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={styles.infoValue}>{value}</Text>
        </View>
        <Ionicons name={icon} size={18} color={colors.textMuted} />
    </View>
);

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    editHeaderBtn: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.16)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    identityCard: {
        alignItems: 'center',
        paddingVertical: 22,
    },
    avatarWrapper: {
        width: 104,
        height: 104,
        marginBottom: 12,
    },
    avatarBorder: {
        width: 104,
        height: 104,
        borderRadius: 52,
        borderWidth: 3,
        borderColor: AGRO_COLORS.primary,
        padding: 3,
        backgroundColor: AGRO_COLORS.primarySoftBg,
    },
    avatarImg: {
        width: '100%',
        height: '100%',
        borderRadius: 48,
    },
    avatarPlaceholder: {
        width: '100%',
        height: '100%',
        borderRadius: 48,
        backgroundColor: AGRO_COLORS.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarChar: {
        fontSize: 38,
        fontWeight: '900',
        color: '#FFF',
    },
    cameraBadge: {
        position: 'absolute',
        bottom: 4,
        right: 4,
        width: 30,
        height: 30,
        borderRadius: 15,
        borderWidth: 2,
        borderColor: '#FFF',
        backgroundColor: AGRO_COLORS.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    userName: {
        fontSize: 20,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
    },
    levelBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: AGRO_RADIUS.chip,
        marginTop: 8,
        gap: 6,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        borderWidth: 1,
        borderColor: AGRO_COLORS.primarySoftBorder,
    },
    levelText: {
        color: AGRO_COLORS.primary,
        fontSize: 11,
        fontWeight: '800',
        letterSpacing: 0.8,
    },
    infoCard: {
        gap: 4,
    },
    modeHelperText: {
        fontSize: 13,
        lineHeight: 19,
        color: AGRO_COLORS.textSecondary,
        marginBottom: 12,
    },
    editForm: {
        gap: 14,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 10,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '800',
        color: AGRO_COLORS.textLabel,
        letterSpacing: 0.8,
    },
    infoRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 13,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.border,
    },
    infoContent: {
        flex: 1,
        paddingRight: 10,
    },
    infoLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: AGRO_COLORS.textMuted,
        textTransform: 'uppercase',
        marginBottom: 2,
    },
    infoValue: {
        fontSize: 15,
        fontWeight: '600',
        color: AGRO_COLORS.textPrimary,
    },
    footer: {
        marginTop: 8,
        alignItems: 'center',
        gap: 14,
    },
    logoutBtn: {
        width: '100%',
    },
    version: {
        fontSize: 12,
        color: AGRO_COLORS.textMuted,
        fontWeight: '600',
    },
});
