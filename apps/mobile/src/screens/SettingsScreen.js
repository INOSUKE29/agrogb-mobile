import React, { useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, Alert, TouchableOpacity, Image, Switch, Modal, Linking } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import Constants from 'expo-constants';

import { useTheme, FONT_SCALE_LABELS } from '../theme/ThemeContext';
import { showToast } from '../components/ui/Toast';
import { AuthService } from '../services/authService';
import { executeQuery, getAppSettings, updateAppSetting } from '../database/database';
import { getSupabase } from '../services/supabase';
import { pushLocalChanges, pullServerChanges } from '../services/SyncService';
import { StorageHelper } from '../services/storageHelper';
import { useAuth } from '../context/AuthContext';
import { ExportService } from '../services/ExportService';
import { SUPABASE_URL } from '../config/env';
import { getCreaTransparencyBadge } from '../utils/formStandard';
import { PRIVACY_POLICY_TEXT, TERMS_OF_USE_TEXT } from '../constants/legalDocuments';

import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const BIO_STORE_ID = 'agrogb_biometric_credentials';

export default function SettingsScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { theme, fontScale, setFontScale } = useTheme();
    const {
        user: authUser,
        logout,
        activeMode = 'PRODUTOR',
        canSwitchMode = false,
        switchMode,
        activateSecondProfile,
        linkOwnFarmAsSelf,
        isOfflineFallbackSession = false,
    } = useAuth();
    const [loading, setLoading] = useState(false);
    const [creaNumeroInput, setCreaNumeroInput] = useState('');
    const [creaUfInput, setCreaUfInput] = useState('');
    const [especialidadeInput, setEspecialidadeInput] = useState('');
    const [creaTermSecondProfile, setCreaTermSecondProfile] = useState(false);
    const [deleteConfirmWord, setDeleteConfirmWord] = useState('');
    const [propCidadeInput, setPropCidadeInput] = useState('');
    const [propUfInput, setPropUfInput] = useState('');
    const [user, setUser] = useState({
        nome: authUser?.nome || authUser?.usuario || 'Produtor AgroGB',
        email: authUser?.email || '',
        avatar: null,
        empresa: 'Minha Propriedade',
    });

    const [settings, setSettings] = useState({});
    const [activeModal, setActiveModal] = useState(null);
    const [lixeiraCount, setLixeiraCount] = useState(0);
    const [storageSize, setStorageSize] = useState('Calculando...');
    const [biometryInfo, setBiometryInfo] = useState({ available: false, enrolled: false });

    const [idioma, setIdioma] = useState('Português');
    const [unidade, setUnidade] = useState('kg');
    const [safra, setSafra] = useState('2024/25');
    const [autoSync, setAutoSync] = useState(true);
    const [isOnline, setIsOnline] = useState(true);
    const [pingMs, setPingMs] = useState(null);

    const [fazendaNome, setFazendaNome] = useState('');
    const [fazendaProdutor, setFazendaProdutor] = useState('');
    const [fazendaDocumento, setFazendaDocumento] = useState('');
    const [fazendaTelefone, setFazendaTelefone] = useState('');
    const [fazendaEmail, setFazendaEmail] = useState('');

    const [currentPassword, setCurrentPassword] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');

    const checkPing = async () => {
        const startTime = Date.now();
        try {
            if (!SUPABASE_URL) {
                setIsOnline(false);
                setPingMs(null);
                return;
            }
            const res = await fetch(SUPABASE_URL, { method: 'HEAD', cache: 'no-store' });
            if (res.ok || res.status) {
                setPingMs(Date.now() - startTime);
                setIsOnline(true);
            } else {
                setIsOnline(false);
                setPingMs(null);
            }
        } catch {
            setIsOnline(false);
            setPingMs(null);
        }
    };

    const loadLixeiraCount = async () => {
        try {
            let total = 0;
            const tabelas = ['vendas', 'compras', 'colheitas', 'custos', 'talhoes', 'fornecedores', 'irrigacao'];
            for (const t of tabelas) {
                const res = await executeQuery(`SELECT COUNT(*) as c FROM ${t} WHERE is_deleted = 1`);
                total += res.rows.item(0).c;
            }
            setLixeiraCount(total);
        } catch {
            // silent
        }
    };

    const loadStorageStats = async () => {
        try {
            let count = 0;
            const tables = ['vendas', 'compras', 'colheitas', 'custos', 'talhoes', 'fornecedores', 'irrigacao', 'usuarios', 'produtos', 'clientes'];
            for (const t of tables) {
                const res = await executeQuery(`SELECT COUNT(*) as c FROM ${t}`);
                count += res.rows.item(0).c;
            }
            const estimatedSize = (1.2 + (count * 0.5) / 1024).toFixed(2);
            setStorageSize(`${estimatedSize} MB`);
        } catch {
            setStorageSize('1.20 MB');
        }
    };

    const loadData = async () => {
        setLoading(true);
        try {
            const session = await AuthService.checkSession();
            const userId = session?.userId || authUser?.id || authUser?.uuid || null;
            const userData = {
                nome: authUser?.nome || authUser?.nome_completo || session?.usuario || 'Produtor AgroGB',
                email: authUser?.email || session?.email || '',
                avatar: null,
                empresa: 'Minha Propriedade',
            };

            if (userId) {
                try {
                    const res = await executeQuery('SELECT * FROM usuarios WHERE uuid = ? OR id = ? LIMIT 1', [userId, userId]);
                    if (res?.rows?.length > 0) {
                        const dbUser = res.rows.item(0);
                        userData.nome = dbUser.nome_completo || dbUser.usuario || userData.nome;
                        userData.email = dbUser.email || userData.email;
                        userData.avatar = dbUser.avatar || null;
                    }
                } catch (_) {
                    // Mantém fallback da sessão autenticada
                }

                try {
                    const resFazenda = await executeQuery(
                        'SELECT nome FROM farms WHERE (is_deleted = 0 OR is_deleted IS NULL) ORDER BY rowid ASC LIMIT 1'
                    );
                    if (resFazenda?.rows?.length > 0 && resFazenda.rows.item(0)?.nome) {
                        userData.empresa = resFazenda.rows.item(0).nome;
                    }
                } catch (_) {
                    // Fallback será preenchido por app_settings abaixo
                }
            }

            const appSet = await getAppSettings();
            if (appSet) {
                setUnidade(appSet.unidade_padrao || 'kg');
                setSafra(appSet.safra_ativa || '2024/25');
                setSettings(appSet);
                if (appSet.fazenda_nome && userData.empresa === 'Minha Propriedade') {
                    userData.empresa = appSet.fazenda_nome;
                }
            }

            setUser(userData);

            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            const asked = await StorageHelper.get('@asked_biometrics');
            setBiometryInfo({
                available: hasHardware,
                enrolled: asked === 'true' && isEnrolled,
            });

            const lang = (await AsyncStorage.getItem('@agrogb_language')) || 'Português';
            setIdioma(lang);

            const auto = (await AsyncStorage.getItem('@agrogb_autosync')) !== 'false';
            setAutoSync(auto);

            await loadLixeiraCount();
            await loadStorageStats();
            await checkPing();
        } catch (e) {
            console.error('[Settings] Erro ao carregar dados:', e);
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(useCallback(() => { loadData(); }, []));

    const cycleFontScale = async () => {
        const order = ['compact', 'normal', 'large', 'xlarge'];
        const currentIdx = order.indexOf(fontScale || 'normal');
        const nextScale = order[(currentIdx + 1) % order.length];
        try {
            await setFontScale(nextScale);
            showToast(`Tamanho da fonte: ${FONT_SCALE_LABELS[nextScale]}`);
        } catch {
            showToast('Erro ao alterar tamanho da fonte');
        }
    };

    const THEME_LABELS = {
        light: 'Claro',
        solar: 'Claro Solar',
        dark: 'Escuro Campo',
        system: 'Automático',
    };

    const handleToggleBiometry = async () => {
        const hasHardware = await LocalAuthentication.hasHardwareAsync();
        if (!hasHardware) {
            Alert.alert('Indisponível', 'Este dispositivo não suporta ou não possui sensor biométrico.');
            return;
        }

        const isEnrolled = await LocalAuthentication.isEnrolledAsync();
        if (!isEnrolled) {
            Alert.alert('Configuração Necessária', 'Acesse as configurações do seu aparelho e cadastre uma impressão ou Face ID.');
            return;
        }

        if (biometryInfo.enrolled) {
            await StorageHelper.remove('@asked_biometrics');
            await SecureStore.deleteItemAsync(BIO_STORE_ID).catch(() => {});
            showToast('Biometria desativada');
            loadData();
        } else {
            Alert.alert(
                'Segurança',
                'Para ativar a biometria, saia da sua conta e faça login novamente usando seu e-mail e senha. O sistema pedirá para você vinculá-la.'
            );
        }
    };

    const handleToggleAutoSync = async () => {
        const nextVal = !autoSync;
        setAutoSync(nextVal);
        await AsyncStorage.setItem('@agrogb_autosync', nextVal ? 'true' : 'false');
        showToast(nextVal ? 'Envio Online Imediato ativado!' : 'Sincronização em tempo real pausada.');
    };

    const runManualSync = async () => {
        setLoading(true);
        try {
            showToast('Sincronizando...');
            const push = await pushLocalChanges();
            const pull = await pullServerChanges();
            showToast(`Sincronizado! ↑${push.pushed || 0} ↓${pull.pulled || 0}`);
            await loadData();
        } catch (e) {
            Alert.alert('Erro no Sincronismo', e.message);
        } finally {
            setLoading(false);
        }
    };

    const handleOpenFazendaModal = () => {
        setFazendaNome(settings.fazenda_nome || '');
        setFazendaProdutor(settings.fazenda_produtor || '');
        setFazendaDocumento(settings.fazenda_documento || '');
        setFazendaTelefone(settings.fazenda_telefone || '');
        setFazendaEmail(settings.fazenda_email || '');
        setActiveModal('fazenda');
    };

    const handleSaveFazenda = async () => {
        try {
            await updateAppSetting('fazenda_nome', fazendaNome);
            await updateAppSetting('fazenda_produtor', fazendaProdutor);
            await updateAppSetting('fazenda_documento', fazendaDocumento);
            await updateAppSetting('fazenda_telefone', fazendaTelefone);
            await updateAppSetting('fazenda_email', fazendaEmail);

            setUser((prev) => ({ ...prev, empresa: fazendaNome || 'Fazenda AgroGB' }));
            showToast('Dados da fazenda salvos!');

            const appSet = await getAppSettings();
            if (appSet) setSettings(appSet);
            setActiveModal(null);
        } catch (e) {
            Alert.alert('Erro ao salvar', e.message);
        }
    };

    const handleChangePassword = async () => {
        if (!currentPassword || !newPassword || !confirmPassword) {
            Alert.alert('Aviso', 'Preencha todos os campos.');
            return;
        }
        if (newPassword !== confirmPassword) {
            Alert.alert('Erro', 'A nova senha e a confirmação não coincidem.');
            return;
        }
        setLoading(true);
        try {
            const session = await AuthService.checkSession();
            if (session) {
                const res = await executeQuery('SELECT senha FROM usuarios WHERE id = ? OR uuid = ?', [session.userId, session.userId]);
                if (res.rows.length > 0) {
                    const dbPass = res.rows.item(0).senha;
                    if (dbPass !== currentPassword) {
                        Alert.alert('Erro', 'Senha atual incorreta.');
                        setLoading(false);
                        return;
                    }

                    await executeQuery('UPDATE usuarios SET senha = ? WHERE id = ? OR uuid = ?', [newPassword, session.userId, session.userId]);

                    const supabase = getSupabase();
                    if (supabase) {
                        await supabase.auth.updateUser({ password: newPassword });
                    }

                    showToast('Senha atualizada com sucesso!');
                    setCurrentPassword('');
                    setNewPassword('');
                    setConfirmPassword('');
                    setActiveModal(null);
                }
            }
        } catch (e) {
            Alert.alert('Erro', 'Falha ao atualizar senha: ' + e.message);
        } finally {
            setLoading(false);
        }
    };

    const optimizeDatabase = async () => {
        setLoading(true);
        try {
            await executeQuery('VACUUM');
            showToast('Banco SQLite otimizado e compactado!');
            await loadStorageStats();
        } catch (e) {
            Alert.alert('Erro de Otimização', e.message);
        } finally {
            setLoading(false);
        }
    };

    const handleExport = async (type) => {
        setLoading(true);
        try {
            const data = await executeQuery('SELECT * FROM vendas WHERE is_deleted = 0 ORDER BY data DESC LIMIT 100');
            const relData = data.rows._array.map((v) => ({
                Data: v.data,
                Cliente: v.cliente_nome || 'Consumidor',
                Valor: `R$ ${v.valor.toFixed(2)}`,
                Status: v.status || 'FINALIZADO',
            }));

            if (relData.length === 0) {
                Alert.alert('Aviso', 'Nenhuma venda encontrada para gerar relatório.');
                return;
            }

            if (type === 'pdf') {
                await ExportService.exportToPDF('Relatório de Vendas AgroGB', relData, 'RelatorioVendas_AgroGB');
            } else if (type === 'excel') {
                await ExportService.exportToExcel(relData, 'RelatorioVendas_AgroGB');
            }
            setActiveModal(null);
        } catch {
            Alert.alert('Erro', 'Falha ao exportar relatório.');
        } finally {
            setLoading(false);
        }
    };

    const emptyLixeira = async () => {
        setLoading(true);
        try {
            const tabelas = ['vendas', 'compras', 'colheitas', 'custos', 'talhoes', 'fornecedores', 'irrigacao'];
            for (const t of tabelas) {
                await executeQuery(`DELETE FROM ${t} WHERE is_deleted = 1`);
            }
            await loadLixeiraCount();
            showToast('Lixeira esvaziada com sucesso!');
            setActiveModal(null);
        } catch (e) {
            Alert.alert('Erro ao esvaziar lixeira', e.message);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectPreference = async (type, val) => {
        try {
            if (type === 'idioma') {
                await AsyncStorage.setItem('@agrogb_language', val);
                setIdioma(val);
                showToast(`Idioma alterado para: ${val}`);
            } else if (type === 'unidade') {
                await updateAppSetting('unidade_padrao', val);
                setUnidade(val);
                showToast(`Unidade padrão alterada para: ${val}`);
            } else if (type === 'safra') {
                await updateAppSetting('safra_ativa', val);
                setSafra(val);
                showToast(`Safra operacional ativa: ${val}`);
            }
            setActiveModal(null);
            loadData();
        } catch {
            showToast('Erro ao salvar preferência');
        }
    };

    const handleSwitchMode = async () => {
        if (!canSwitchMode || typeof switchMode !== 'function') return;
        const target = activeMode === 'AGRONOMO' ? 'PRODUTOR' : 'AGRONOMO';
        setLoading(true);
        try {
            await switchMode(target);
            showToast(`Modo alterado para: ${target === 'AGRONOMO' ? 'Agrônomo' : 'Agricultor'}`);
            if (typeof navigation?.reset === 'function') {
                navigation.reset({
                    index: 0,
                    routes: [{ name: 'Dashboard' }],
                });
            }
        } catch (e) {
            Alert.alert('Alternância de Modo', e?.message || 'Não foi possível alternar o modo.');
        } finally {
            setLoading(false);
        }
    };

    const handleSubmitSecondProfile = async (targetProfile) => {
        if (typeof activateSecondProfile !== 'function') return;
        if (targetProfile === 'AGRONOMO' && !creaTermSecondProfile) {
            Alert.alert(
                'Declaração obrigatória',
                'Marque a declaração legal de responsabilidade sobre a regularidade do seu registro CREA.'
            );
            return;
        }
        setLoading(true);
        try {
            await activateSecondProfile({
                targetProfile,
                crea_numero: creaNumeroInput,
                crea_uf: creaUfInput,
                especialidade: especialidadeInput,
                propriedade_nome: fazendaNome,
                cidade: propCidadeInput,
                uf: propUfInput,
            });
            setActiveModal(null);
            showToast('Segundo perfil ativado com sucesso!');
        } catch (e) {
            Alert.alert('Erro ao ativar perfil', e?.message || 'Verifique os dados informados.');
        } finally {
            setLoading(false);
        }
    };

    const handleDeleteOwnAccount = async () => {
        if (String(deleteConfirmWord || '').trim().toUpperCase() !== 'EXCLUIR') {
            Alert.alert('Confirmação necessária', 'Digite a palavra EXCLUIR para confirmar a remoção permanente.');
            return;
        }
        setLoading(true);
        try {
            await AuthService.deleteOwnAccount('EXCLUIR');
            setActiveModal(null);
            setDeleteConfirmWord('');
            await logout();
        } catch (e) {
            Alert.alert('Erro ao excluir conta', e?.message || 'Conecte-se à internet e tente novamente.');
        } finally {
            setLoading(false);
        }
    };

    const handleLinkOwnFarm = async () => {
        if (typeof linkOwnFarmAsSelf !== 'function') return;
        setLoading(true);
        try {
            await linkOwnFarmAsSelf();
            showToast('Própria fazenda vinculada explicitamente (mesma pessoa).');
        } catch (e) {
            Alert.alert('Vínculo Própria Fazenda', e?.message || 'Não foi possível concluir o vínculo.');
        } finally {
            setLoading(false);
        }
    };

    const handleLogout = async () => {
        let pendingCount = 0;
        try {
            const res = await executeQuery(
                "SELECT COUNT(*) as c FROM sync_outbox WHERE status IN ('PENDENTE', 'FAILED')"
            );
            if (res?.rows?.length > 0) {
                pendingCount = Number(res.rows.item(0)?.c) || 0;
            }
        } catch {
            pendingCount = 0;
        }

        if (pendingCount > 0) {
            Alert.alert(
                'Dados pendentes offline',
                `Você tem ${pendingCount} registro(s) ainda não sincronizados. Se sair agora, os dados locais serão limpos para proteger sua conta.`,
                [
                    { text: 'CANCELAR', style: 'cancel' },
                    { text: 'SINCRONIZAR AGORA', onPress: () => { runManualSync(); } },
                    { text: 'SAIR E DESCARTAR', style: 'destructive', onPress: async () => { await logout(); } },
                ]
            );
            return;
        }

        Alert.alert('Sair', 'Deseja encerrar a sessão?', [
            { text: 'MANTER CONECTADO', style: 'cancel' },
            { text: 'SAIR AGORA', style: 'destructive', onPress: async () => { await logout(); } },
        ]);
    };

    const SettingsItem = ({ icon, label, value, onPress, type = 'chevron', danger, isLast, iconColor = AGRO_COLORS.primary }) => (
        <View>
            <TouchableOpacity
                onPress={onPress}
                disabled={!onPress}
                activeOpacity={0.75}
                style={styles.itemWrapper}
            >
                <View style={styles.itemMain}>
                    <View
                        style={[
                            styles.iconBox,
                            { backgroundColor: danger ? 'rgba(220, 38, 38, 0.1)' : AGRO_COLORS.primarySoftBg },
                        ]}
                    >
                        <Ionicons name={icon} size={18} color={danger ? AGRO_COLORS.danger : iconColor} />
                    </View>
                    <Text style={[styles.itemLabel, danger && { color: AGRO_COLORS.danger }]}>{label}</Text>
                </View>

                <View style={styles.itemRight}>
                    {type === 'switch' ? (
                        <Switch
                            value={!!value}
                            onValueChange={onPress}
                            trackColor={{ false: AGRO_COLORS.border, true: AGRO_COLORS.primary }}
                            thumbColor="#FFF"
                        />
                    ) : (
                        <View style={styles.chevronGroup}>
                            {value ? <Text style={styles.itemValue}>{value}</Text> : null}
                            {onPress ? <Ionicons name="chevron-forward" size={16} color={AGRO_COLORS.textMuted} /> : null}
                        </View>
                    )}
                </View>
            </TouchableOpacity>
            {!isLast && <View style={styles.itemDivider} />}
        </View>
    );

    const SettingsGroup = ({ icon, title, children }) => (
        <View style={styles.groupContainer}>
            <View style={styles.groupHeader}>
                <Ionicons name={icon} size={16} color={AGRO_COLORS.primary} />
                <Text style={styles.groupTitle}>{title}</Text>
            </View>
            <AgroCard style={styles.groupCard}>{children}</AgroCard>
        </View>
    );

    const getSecurityScore = () => {
        let score = 0;
        if (biometryInfo.enrolled) score += 50;
        if (user.nome && user.nome !== 'Carregando...') score += 50;

        if (score >= 100) return { label: 'Protegida', color: AGRO_COLORS.primary };
        if (score >= 50) return { label: 'Média', color: AGRO_COLORS.warning };
        return { label: 'Fraca', color: AGRO_COLORS.danger };
    };

    const security = getSecurityScore();
    const creaBadge = authUser?.is_agronomist
        ? getCreaTransparencyBadge(authUser?.crea_status, authUser?.crea_numero, authUser?.crea_uf)
        : null;

    return (
        <BaseInternalScreen
            title="Configurações"
            subtitle="Preferências, sincronismo e segurança"
            onBack={() => navigation.goBack()}
            scrollable
        >
            {/* PERFIL RESUMO */}
            <AgroCard style={styles.profileCard}>
                <View style={styles.profileContent}>
                    <View style={styles.avatarWrapper}>
                        <View style={styles.avatarInner}>
                            {user.avatar ? (
                                <Image source={{ uri: user.avatar }} style={styles.avatarImg} />
                            ) : (
                                <View style={[styles.avatarImg, styles.avatarPlaceholder]}>
                                    <Text style={styles.avatarLetter}>{user.nome?.charAt(0).toUpperCase()}</Text>
                                </View>
                            )}
                        </View>
                    </View>

                    <View style={styles.userTextContent}>
                        <Text style={styles.profileName} numberOfLines={1}>{user.nome}</Text>
                        <Text style={styles.profileEmail} numberOfLines={1}>{user.email}</Text>
                        <View style={styles.farmBadge}>
                            <Ionicons name="leaf" size={12} color={AGRO_COLORS.primary} />
                            <Text style={styles.profileCompany}>{user.empresa}</Text>
                        </View>
                    </View>
                </View>
            </AgroCard>

            {/* BLOCO 0: PERFIS & MODO DE USO (FATIA 2 + CREA AUTODECLARADO) */}
            <SettingsGroup icon="swap-horizontal-outline" title="Perfis & Modo de Uso">
                <SettingsItem
                    icon="person-circle-outline"
                    label="Modo Ativo"
                    value={activeMode === 'AGRONOMO' ? 'Agrônomo' : 'Agricultor'}
                    iconColor={AGRO_COLORS.primary}
                />
                {creaBadge ? (
                    <SettingsItem
                        icon="ribbon-outline"
                        label={creaBadge.badgeLabel}
                        value="Consultar CONFEA"
                        onPress={() => Linking.openURL(creaBadge.publicLookupUrl).catch(() => {})}
                        iconColor="#0284C7"
                    />
                ) : null}
                {canSwitchMode ? (
                    <>
                        <SettingsItem
                            icon="swap-horizontal-outline"
                            label="Alternar Modo"
                            value={activeMode === 'AGRONOMO' ? 'Ir para Agricultor' : 'Ir para Agrônomo'}
                            onPress={handleSwitchMode}
                            iconColor="#0284C7"
                        />
                        <SettingsItem
                            icon="home-outline"
                            label="Atender Própria Fazenda"
                            value="Mesma pessoa"
                            isLast
                            onPress={handleLinkOwnFarm}
                            iconColor={AGRO_COLORS.primary}
                        />
                    </>
                ) : (
                    <SettingsItem
                        icon="add-circle-outline"
                        label={authUser?.is_agronomist ? 'Ativar Perfil Agricultor' : 'Ativar Perfil Agrônomo (CREA)'}
                        value={authUser?.crea_numero && !authUser?.is_agronomist ? 'Em análise' : 'Configurar'}
                        isLast
                        onPress={() => setActiveModal(authUser?.is_agronomist ? 'ativar_produtor' : 'ativar_agronomo')}
                        iconColor="#0284C7"
                    />
                )}
            </SettingsGroup>

            {/* BLOCO 1: FAZENDA & PREFERÊNCIAS */}
            <SettingsGroup icon="person-outline" title="Ajustes da Fazenda & Preferências">
                <SettingsItem icon="business-outline" label="Dados da Fazenda" value={user.empresa} onPress={handleOpenFazendaModal} />
                <SettingsItem
                    icon={theme?.theme_mode === 'dark' ? 'moon-outline' : theme?.theme_mode === 'solar' ? 'partly-sunny-outline' : theme?.theme_mode === 'system' ? 'phone-portrait-outline' : 'sunny-outline'}
                    label="Aparência e Tema"
                    value={THEME_LABELS[theme?.theme_mode] || 'Claro'}
                    onPress={() => navigation.navigate('ThemeSettings')}
                    iconColor={AGRO_COLORS.primary}
                />
                <SettingsItem
                    icon="notifications-outline"
                    label="Notificações e Alertas"
                    value="Central"
                    onPress={() => navigation.navigate('NotificacoesAlertas')}
                    iconColor={AGRO_COLORS.warning}
                />
                <SettingsItem
                    icon="headset-outline"
                    label="Suporte Técnico"
                    value="FAQ e Chamados"
                    onPress={() => navigation.navigate('SuporteTecnico')}
                    iconColor={AGRO_COLORS.primary}
                />
                <SettingsItem
                    icon="text-outline"
                    label="Tamanho da Fonte"
                    value={FONT_SCALE_LABELS[fontScale] || 'Normal'}
                    onPress={cycleFontScale}
                    iconColor="#0284C7"
                />
                <SettingsItem icon="globe-outline" label="Idioma" value={idioma} onPress={() => setActiveModal('idioma')} iconColor="#2563EB" />
                <SettingsItem icon="layers-outline" label="Unidade Padrão" value={unidade} onPress={() => setActiveModal('unidade')} />
                <SettingsItem icon="calendar-outline" label="Safra Ativa" value={safra} isLast onPress={() => setActiveModal('safra')} iconColor={AGRO_COLORS.warning} />
            </SettingsGroup>

            {/* BLOCO 2: CONECTIVIDADE & SINCRONISMO */}
            <SettingsGroup icon="sync-outline" title="Conectividade & Sincronismo Online">
                <SettingsItem icon="infinite-outline" label="Auto-Sync em Tempo Real" type="switch" value={autoSync} onPress={handleToggleAutoSync} />
                <SettingsItem
                    icon="wifi-outline"
                    label="Status da Nuvem"
                    value={isOnline ? `Online (${pingMs ? `${pingMs}ms` : 'OK'})` : 'Desconectado'}
                    iconColor={isOnline ? AGRO_COLORS.primary : AGRO_COLORS.danger}
                />
                <SettingsItem icon="cloud-done-outline" label="Sincronizar Agora" value="Enviar/Puxar" isLast onPress={runManualSync} />
            </SettingsGroup>

            {/* BLOCO 3: FERRAMENTAS & SEGURANÇA */}
            <SettingsGroup icon="construct-outline" title="Ferramentas & Segurança">
                <SettingsItem icon="finger-print-outline" label="Login por Biometria" type="switch" value={biometryInfo.enrolled} onPress={handleToggleBiometry} />
                {isOfflineFallbackSession && !biometryInfo.enrolled ? (
                    <SettingsItem
                        icon="alert-circle-outline"
                        label="Modo Offline Ativo"
                        value="Ative a Biometria"
                        onPress={handleToggleBiometry}
                        iconColor={AGRO_COLORS.warning}
                    />
                ) : null}
                <SettingsItem icon="lock-closed-outline" label="Alterar Senha" onPress={() => setActiveModal('senha')} iconColor="#7C3AED" />
                <SettingsItem icon="shield-checkmark-outline" label="Nível de Segurança" value={security.label} iconColor={security.color} />
                <SettingsItem icon="pie-chart-outline" label="Uso de Armazenamento" value={storageSize} iconColor="#0891B2" />
                <SettingsItem icon="document-text-outline" label="Exportar Relatórios" value="PDF/Excel" onPress={() => setActiveModal('relatorios')} iconColor="#2563EB" />
                <SettingsItem icon="flash-outline" label="Otimizar Banco SQLite" value="Compactar" onPress={optimizeDatabase} iconColor={AGRO_COLORS.warning} />
                <SettingsItem icon="trash-bin-outline" label="Lixeira Inteligente" value={`${lixeiraCount} registros`} onPress={() => setActiveModal('lixeira')} iconColor={AGRO_COLORS.danger} />
                <SettingsItem
                    icon="list-outline"
                    label="Log de Auditoria e Erros"
                    iconColor={AGRO_COLORS.warning}
                    isLast
                    onPress={() => navigation.navigate('AuditScreen')}
                />
            </SettingsGroup>

            {/* BLOCO 4: PRIVACIDADE, TERMOS & EXCLUSÃO DE CONTA (LGPD / GOOGLE PLAY) */}
            <SettingsGroup icon="shield-outline" title="Privacidade & Conta (LGPD)">
                <SettingsItem
                    icon="document-lock-outline"
                    label="Política de Privacidade"
                    value="Ler v1.0"
                    onPress={() => setActiveModal('lgpd_privacy')}
                    iconColor={AGRO_COLORS.primary}
                />
                <SettingsItem
                    icon="reader-outline"
                    label="Termos de Uso & CREA"
                    value="Ler v1.0"
                    onPress={() => setActiveModal('lgpd_terms')}
                    iconColor="#0284C7"
                />
                <SettingsItem
                    icon="person-remove-outline"
                    label="Excluir Minha Conta e Dados"
                    value="Permanente"
                    danger
                    isLast
                    onPress={() => {
                        setDeleteConfirmWord('');
                        setActiveModal('excluir_conta');
                    }}
                />
            </SettingsGroup>

            {/* SAIR */}
            <AgroButton
                title="Sair da Conta"
                variant="danger"
                icon="log-out-outline"
                onPress={handleLogout}
                loading={loading}
            />

            <View style={styles.versionInfo}>
                <Text style={styles.versionText}>AgroGB Diamond Pro • v{Constants.expoConfig?.version || '6.2.0'}</Text>
                <Text style={styles.versionSub}>SISTEMA DE GESTÃO RURAL</Text>
            </View>

            {/* MODAL 1: DADOS DA FAZENDA */}
            <Modal visible={activeModal === 'fazenda'} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Dados da Fazenda</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalForm}>
                            <AgroInput label="Nome da Fazenda / Propriedade" value={fazendaNome} onChangeText={setFazendaNome} />
                            <AgroInput label="Produtor Responsável" value={fazendaProdutor} onChangeText={setFazendaProdutor} />
                            <AgroInput label="CPF / CNPJ Fiscal" value={fazendaDocumento} keyboardType="numeric" onChangeText={setFazendaDocumento} />
                            <View style={styles.row}>
                                <View style={styles.col}>
                                    <AgroInput label="Telefone" value={fazendaTelefone} keyboardType="phone-pad" onChangeText={setFazendaTelefone} />
                                </View>
                                <View style={styles.col}>
                                    <AgroInput label="E-mail" value={fazendaEmail} keyboardType="email-address" autoCapitalize="none" onChangeText={setFazendaEmail} />
                                </View>
                            </View>
                            <AgroButton title="Salvar na Fazenda" onPress={handleSaveFazenda} style={{ marginTop: 8 }} />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 2: IDIOMA */}
            <Modal visible={activeModal === 'idioma'} animationType="fade" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlayCenter}>
                    <AgroCard style={styles.optionSelectorCard}>
                        <Text style={styles.selectorTitle}>Selecione o Idioma</Text>
                        {['Português', 'English', 'Español'].map((lang) => (
                            <TouchableOpacity
                                key={lang}
                                style={[styles.selectorRow, idioma === lang && styles.selectorSelectedRow]}
                                onPress={() => handleSelectPreference('idioma', lang)}
                            >
                                <Text style={[styles.selectorRowText, idioma === lang && styles.selectorRowTextActive]}>{lang}</Text>
                                {idioma === lang && <Ionicons name="checkmark-circle" size={20} color={AGRO_COLORS.primary} />}
                            </TouchableOpacity>
                        ))}
                        <TouchableOpacity style={styles.cancelBtn} onPress={() => setActiveModal(null)}>
                            <Text style={styles.cancelBtnText}>Cancelar</Text>
                        </TouchableOpacity>
                    </AgroCard>
                </View>
            </Modal>

            {/* MODAL 3: UNIDADE */}
            <Modal visible={activeModal === 'unidade'} animationType="fade" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlayCenter}>
                    <AgroCard style={styles.optionSelectorCard}>
                        <Text style={styles.selectorTitle}>Unidade Métrica Padrão</Text>
                        {['kg', 'g', 'l', 'ml', 'sc (Sacas)'].map((u) => (
                            <TouchableOpacity
                                key={u}
                                style={[styles.selectorRow, unidade === u && styles.selectorSelectedRow]}
                                onPress={() => handleSelectPreference('unidade', u)}
                            >
                                <Text style={[styles.selectorRowText, unidade === u && styles.selectorRowTextActive]}>{u}</Text>
                                {unidade === u && <Ionicons name="checkmark-circle" size={20} color={AGRO_COLORS.primary} />}
                            </TouchableOpacity>
                        ))}
                        <TouchableOpacity style={styles.cancelBtn} onPress={() => setActiveModal(null)}>
                            <Text style={styles.cancelBtnText}>Cancelar</Text>
                        </TouchableOpacity>
                    </AgroCard>
                </View>
            </Modal>

            {/* MODAL 4: SAFRA */}
            <Modal visible={activeModal === 'safra'} animationType="fade" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlayCenter}>
                    <AgroCard style={styles.optionSelectorCard}>
                        <Text style={styles.selectorTitle}>Safra Operacional Ativa</Text>
                        {['2024/25', '2025/26', '2026/27'].map((s) => (
                            <TouchableOpacity
                                key={s}
                                style={[styles.selectorRow, safra === s && styles.selectorSelectedRow]}
                                onPress={() => handleSelectPreference('safra', s)}
                            >
                                <Text style={[styles.selectorRowText, safra === s && styles.selectorRowTextActive]}>{s}</Text>
                                {safra === s && <Ionicons name="checkmark-circle" size={20} color={AGRO_COLORS.primary} />}
                            </TouchableOpacity>
                        ))}
                        <TouchableOpacity style={styles.cancelBtn} onPress={() => setActiveModal(null)}>
                            <Text style={styles.cancelBtnText}>Cancelar</Text>
                        </TouchableOpacity>
                    </AgroCard>
                </View>
            </Modal>

            {/* MODAL 5: ALTERAR SENHA */}
            <Modal visible={activeModal === 'senha'} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlay}>
                    <View style={[styles.modalContent, { height: '65%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Alterar Senha de Acesso</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalForm}>
                            <AgroInput label="Senha Atual" secureTextEntry value={currentPassword} onChangeText={setCurrentPassword} />
                            <AgroInput label="Nova Senha" secureTextEntry value={newPassword} onChangeText={setNewPassword} />
                            <AgroInput label="Confirmar Nova Senha" secureTextEntry value={confirmPassword} onChangeText={setConfirmPassword} />
                            <AgroButton title="Confirmar Nova Senha" onPress={handleChangePassword} loading={loading} style={{ marginTop: 8 }} />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 6: LIXEIRA */}
            <Modal visible={activeModal === 'lixeira'} animationType="fade" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlayCenter}>
                    <AgroCard style={styles.lixeiraCard}>
                        <View style={styles.lixeiraIconBox}>
                            <Ionicons name="trash-bin" size={38} color={AGRO_COLORS.danger} />
                        </View>
                        <Text style={styles.lixeiraTitle}>{lixeiraCount} registros guardados</Text>
                        <Text style={styles.lixeiraDesc}>
                            Estes registros foram deletados logicamente por agrônomos ou operadores. Esvaziar a lixeira liberará espaço de forma definitiva no SQLite local do seu aparelho.
                        </Text>

                        <View style={styles.lixeiraActionRow}>
                            <AgroButton title="Esvaziar" variant="danger" onPress={emptyLixeira} style={{ flex: 1 }} />
                            <AgroButton title="Fechar" variant="secondary" onPress={() => setActiveModal(null)} style={{ flex: 1 }} />
                        </View>
                    </AgroCard>
                </View>
            </Modal>

            {/* MODAL 7: RELATÓRIOS */}
            <Modal visible={activeModal === 'relatorios'} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlay}>
                    <View style={[styles.modalContent, { height: '48%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Exportar Relatórios</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalForm}>
                            <Text style={styles.modalDesc}>
                                Selecione o formato desejado para exportar a base de dados local atual (Safras, Custos, Colheitas e Vendas).
                            </Text>
                            <Text style={{ fontSize: 12, color: AGRO_COLORS.textSecondary, marginBottom: 12, lineHeight: 17 }}>
                                Aviso LGPD: o arquivo exportado pode conter dados pessoais e comerciais (ex.: clientes, fornecedores e registros da fazenda). Armazene e compartilhe apenas com pessoas autorizadas.
                            </Text>
                            <AgroButton title="Gerar Relatório PDF" icon="document-outline" onPress={() => handleExport('pdf')} />
                            <AgroButton title="Exportar para Excel (.XLSX)" variant="secondary" icon="grid-outline" onPress={() => handleExport('excel')} />
                        </ScrollView>
                    </View>
                </View>
            </Modal>
            {/* MODAL 8: ATIVAR PERFIL AGRÔNOMO (100% AUTODECLARADO) */}
            <Modal visible={activeModal === 'ativar_agronomo'} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlay}>
                    <View style={[styles.modalContent, { height: '74%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Ativar Perfil Agrônomo</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalForm}>
                            <Text style={styles.modalDesc}>
                                Informe seu CREA Regional ou RNP (10 dígitos). Seu perfil será exibido aos produtores como CREA Autodeclarado sob sua responsabilidade legal.
                            </Text>
                            <AgroInput label="Número do CREA ou RNP" value={creaNumeroInput} onChangeText={setCreaNumeroInput} placeholder="Ex.: 145892-D ou 0511311788" />
                            <AgroInput label="UF do CREA" value={creaUfInput} onChangeText={setCreaUfInput} placeholder="Ex.: MG" maxLength={2} autoCapitalize="characters" />
                            <AgroInput label="Especialidade" value={especialidadeInput} onChangeText={setEspecialidadeInput} placeholder="Ex.: Morango, Flores e Ornamentais" />
                            <TouchableOpacity
                                onPress={() => setCreaTermSecondProfile((v) => !v)}
                                style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, minHeight: 48, marginVertical: 8 }}
                            >
                                <Ionicons
                                    name={creaTermSecondProfile ? 'checkbox' : 'square-outline'}
                                    size={24}
                                    color={AGRO_COLORS.primary}
                                />
                                <Text style={{ flex: 1, fontSize: 13, color: AGRO_COLORS.textPrimary, lineHeight: 19 }}>
                                    Declaro, sob as penas da lei, que meu registro CREA está ativo e regular, assumindo total responsabilidade técnica pelas orientações registradas no AgroGB.
                                </Text>
                            </TouchableOpacity>
                            <AgroButton title="Ativar Modo Agrônomo" onPress={() => handleSubmitSecondProfile('AGRONOMO')} loading={loading} />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 10: DOCUMENTOS LEGAIS LGPD */}
            <Modal visible={activeModal === 'lgpd_privacy' || activeModal === 'lgpd_terms'} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlay}>
                    <View style={[styles.modalContent, { height: '82%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>
                                {activeModal === 'lgpd_terms' ? 'Termos de Uso (v1.0)' : 'Política de Privacidade (v1.0)'}
                            </Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalForm}>
                            <Text style={{ fontSize: 15, color: AGRO_COLORS.textPrimary, lineHeight: 22 }}>
                                {activeModal === 'lgpd_terms' ? TERMS_OF_USE_TEXT : PRIVACY_POLICY_TEXT}
                            </Text>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 11: EXCLUIR CONTA E DADOS (ART. 18 LGPD / GOOGLE PLAY) */}
            <Modal visible={activeModal === 'excluir_conta'} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlay}>
                    <View style={[styles.modalContent, { height: '62%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: AGRO_COLORS.danger }]}>Excluir Minha Conta</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalForm}>
                            <Text style={styles.modalDesc}>
                                Esta ação é irreversível: remove sua conta de acesso, registros sincronizados e fotos privadas na nuvem, além de limpar os dados locais deste aparelho. Para confirmar, digite EXCLUIR abaixo:
                            </Text>
                            <AgroInput
                                label="Confirmação de Exclusão"
                                value={deleteConfirmWord}
                                onChangeText={setDeleteConfirmWord}
                                placeholder="Digite EXCLUIR"
                                autoCapitalize="characters"
                            />
                            <AgroButton
                                title="Confirmar Exclusão Permanente"
                                variant="danger"
                                onPress={handleDeleteOwnAccount}
                                loading={loading}
                            />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            {/* MODAL 9: ATIVAR PERFIL AGRICULTOR */}
            <Modal visible={activeModal === 'ativar_produtor'} animationType="slide" transparent onRequestClose={() => setActiveModal(null)}>
                <View style={styles.overlay}>
                    <View style={[styles.modalContent, { height: '62%' }]}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Ativar Perfil Agricultor</Text>
                            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textPrimary} />
                            </TouchableOpacity>
                        </View>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalForm}>
                            <Text style={styles.modalDesc}>
                                Cadastre os dados básicos da sua propriedade para liberar o Modo Agricultor na mesma conta.
                            </Text>
                            <AgroInput label="Nome da Propriedade" value={fazendaNome} onChangeText={setFazendaNome} placeholder="Ex.: Sítio Boa Vista" />
                            <AgroInput label="Município" value={propCidadeInput} onChangeText={setPropCidadeInput} placeholder="Ex.: Atibaia" />
                            <AgroInput label="UF" value={propUfInput} onChangeText={setPropUfInput} placeholder="Ex.: SP" maxLength={2} autoCapitalize="characters" />
                            <AgroButton title="Ativar Perfil Agricultor" onPress={() => handleSubmitSecondProfile('PRODUTOR')} loading={loading} />
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    profileCard: {
        padding: 16,
    },
    profileContent: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    avatarWrapper: {
        width: 64,
        height: 64,
        borderRadius: 32,
        padding: 2,
        borderWidth: 2,
        borderColor: AGRO_COLORS.primary,
        backgroundColor: AGRO_COLORS.primarySoftBg,
    },
    avatarInner: {
        width: '100%',
        height: '100%',
        borderRadius: 30,
        overflow: 'hidden',
    },
    avatarImg: {
        width: '100%',
        height: '100%',
    },
    avatarPlaceholder: {
        backgroundColor: AGRO_COLORS.primary,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarLetter: {
        color: '#FFF',
        fontSize: 26,
        fontWeight: '900',
    },
    userTextContent: {
        flex: 1,
        marginLeft: 14,
    },
    profileName: {
        color: AGRO_COLORS.textPrimary,
        fontSize: 18,
        fontWeight: '800',
    },
    profileEmail: {
        color: AGRO_COLORS.textMuted,
        fontSize: 13,
        marginTop: 2,
    },
    farmBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        marginTop: 4,
    },
    profileCompany: {
        color: AGRO_COLORS.primary,
        fontSize: 12,
        fontWeight: '700',
    },
    groupContainer: {
        gap: 8,
    },
    groupHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginLeft: 4,
    },
    groupTitle: {
        color: AGRO_COLORS.textLabel,
        fontSize: 13,
        fontWeight: '800',
    },
    groupCard: {
        padding: 0,
        overflow: 'hidden',
    },
    itemWrapper: {
        minHeight: 54,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 13,
    },
    itemMain: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        paddingRight: 10,
    },
    iconBox: {
        width: 34,
        height: 34,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 12,
    },
    itemLabel: {
        color: AGRO_COLORS.textPrimary,
        fontSize: 15,
        fontWeight: '600',
        flexShrink: 1,
    },
    itemRight: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    chevronGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    itemValue: {
        color: AGRO_COLORS.textMuted,
        fontSize: 13,
        fontWeight: '600',
    },
    itemDivider: {
        height: 1,
        backgroundColor: AGRO_COLORS.border,
        marginHorizontal: 16,
    },
    versionInfo: {
        alignItems: 'center',
        marginTop: 8,
        marginBottom: 16,
    },
    versionText: {
        color: AGRO_COLORS.textMuted,
        fontSize: 12,
        fontWeight: '700',
    },
    versionSub: {
        color: AGRO_COLORS.primary,
        fontSize: 10,
        fontWeight: '800',
        marginTop: 4,
        letterSpacing: 1.5,
    },
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'flex-end',
    },
    overlayCenter: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.55)',
        justifyContent: 'center',
        padding: 20,
    },
    modalContent: {
        backgroundColor: AGRO_COLORS.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        height: '80%',
        padding: 22,
    },
    modalHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 16,
        paddingBottom: 12,
        borderBottomWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    modalTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
    },
    modalDesc: {
        color: AGRO_COLORS.textMuted,
        fontSize: 14,
        lineHeight: 20,
    },
    modalForm: {
        gap: 14,
        paddingBottom: 30,
    },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: 10,
        backgroundColor: AGRO_COLORS.background,
        justifyContent: 'center',
        alignItems: 'center',
    },
    row: {
        flexDirection: 'row',
        gap: 10,
    },
    col: {
        flex: 1,
    },
    optionSelectorCard: {
        gap: 4,
    },
    selectorTitle: {
        fontSize: 17,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
        textAlign: 'center',
        marginBottom: 12,
    },
    selectorRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        paddingHorizontal: 12,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.border,
    },
    selectorSelectedRow: {
        backgroundColor: AGRO_COLORS.primarySoftBg,
        borderRadius: AGRO_RADIUS.input,
        borderBottomWidth: 0,
    },
    selectorRowText: {
        fontSize: 15,
        color: AGRO_COLORS.textPrimary,
        fontWeight: '600',
    },
    selectorRowTextActive: {
        color: AGRO_COLORS.primary,
        fontWeight: '800',
    },
    cancelBtn: {
        marginTop: 10,
        paddingVertical: 12,
        alignItems: 'center',
    },
    cancelBtnText: {
        color: AGRO_COLORS.textMuted,
        fontSize: 14,
        fontWeight: '700',
    },
    lixeiraCard: {
        alignItems: 'center',
        gap: 10,
    },
    lixeiraIconBox: {
        width: 72,
        height: 72,
        borderRadius: 36,
        backgroundColor: 'rgba(220, 38, 38, 0.1)',
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    lixeiraTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
    },
    lixeiraDesc: {
        fontSize: 14,
        color: AGRO_COLORS.textMuted,
        textAlign: 'center',
        lineHeight: 20,
    },
    lixeiraActionRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 12,
        width: '100%',
    },
});
