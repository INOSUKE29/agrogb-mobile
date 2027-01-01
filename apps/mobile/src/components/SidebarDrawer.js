import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
    Alert,
    Animated,
    Dimensions,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';
import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { executeQuery, getAppSettings } from '../database/database';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { PermissionService } from '../services/PermissionService';
import { SyncWorker } from '../services/SyncWorker';

const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;
const AGROGB_BIO_STORAGE = 'agrogb_biometric_credentials';
const { width } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(Math.round(width * 0.78), 320);

function getInitials(name) {
    const parts = String(name || 'AG')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return 'AG';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getRoleLabel(role) {
    const normalized = String(role || '').trim().toUpperCase();
    if (normalized === 'AGRONOMO') return 'Agrônomo';
    if (normalized === 'ADMIN' || normalized === 'ADM') return 'Administrador';
    if (normalized === 'STAFF') return 'Equipe de Campo';
    return 'Produtor';
}

export default function SidebarDrawer({ visible, onClose, navigation: navigationProp }) {
    const navigationInternal = useNavigation();
    const navigation = navigationProp || navigationInternal;
    const { colors, touchTarget, theme } = useTheme();
    const { user, role, logout } = useAuth();

    const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;

    const [loadingMeta, setLoadingMeta] = useState(false);
    const [profile, setProfile] = useState({
        nome: user?.nome || user?.name || 'Produtor AgroGB',
        email: user?.email || '',
        avatar: null,
    });
    const [farmName, setFarmName] = useState('');
    const [pendingSyncCount, setPendingSyncCount] = useState(0);
    const [failedSyncCount, setFailedSyncCount] = useState(0);
    const [isOnline, setIsOnline] = useState(true);
    const [unitSummary, setUnitSummary] = useState('Caixas, kg e hectares');
    const [biometricEnabled, setBiometricEnabled] = useState(false);
    const [biometricSupported, setBiometricSupported] = useState(false);

    const isSettingsAllowed = PermissionService.isSettingsVisible(role);
    const isAgronomist = String(role || '').trim().toUpperCase() === 'AGRONOMO';

    const loadDrawerState = useCallback(async () => {
        setLoadingMeta(true);
        try {
            const netState = await NetInfo.fetch();
            setIsOnline(netState?.isConnected !== false);
        } catch (netErr) {
            console.warn('[SidebarDrawer] Falha ao checar rede:', netErr?.message || netErr);
        }

        try {
            const userId = user?.id || user?.uuid;
            if (userId) {
                const userRes = await executeQuery(
                    'SELECT nome_completo, usuario, email, avatar FROM usuarios WHERE uuid = ? OR id = ? LIMIT 1',
                    [userId, userId]
                );
                if (userRes?.rows?.length > 0) {
                    const row = userRes.rows.item(0);
                    setProfile({
                        nome: row.nome_completo || row.usuario || user?.nome || 'Produtor AgroGB',
                        email: row.email || user?.email || '',
                        avatar: row.avatar || null,
                    });
                } else {
                    setProfile({
                        nome: user?.nome || user?.name || 'Produtor AgroGB',
                        email: user?.email || '',
                        avatar: null,
                    });
                }
            }
        } catch (profileErr) {
            console.warn('[SidebarDrawer] Falha ao carregar perfil local:', profileErr?.message || profileErr);
            setProfile({
                nome: user?.nome || user?.name || 'Produtor AgroGB',
                email: user?.email || '',
                avatar: null,
            });
        }

        try {
            const farmRes = await executeQuery(
                'SELECT nome FROM farms WHERE is_deleted IS NULL OR is_deleted = 0 ORDER BY rowid ASC LIMIT 1'
            );
            if (farmRes?.rows?.length > 0 && farmRes.rows.item(0)?.nome) {
                setFarmName(farmRes.rows.item(0).nome);
            } else {
                const appSet = await getAppSettings();
                setFarmName(appSet?.fazenda_nome || '');
            }
        } catch (farmErr) {
            console.warn('[SidebarDrawer] Falha ao ler propriedade ativa:', farmErr?.message || farmErr);
            setFarmName('');
        }

        try {
            const outboxRes = await executeQuery(
                "SELECT status, COUNT(*) as total FROM sync_outbox WHERE status != 'CONCLUIDO' GROUP BY status"
            );
            let pending = 0;
            let failed = 0;
            if (outboxRes?.rows?.length > 0) {
                for (let i = 0; i < outboxRes.rows.length; i += 1) {
                    const item = outboxRes.rows.item(i);
                    const st = String(item.status || '').toUpperCase();
                    if (st === 'FALHA' || st === 'FAILED' || st === 'REVIEW_REQUIRED') {
                        failed += Number(item.total || 0);
                    } else {
                        pending += Number(item.total || 0);
                    }
                }
            }
            setPendingSyncCount(pending);
            setFailedSyncCount(failed);
        } catch (outboxErr) {
            console.warn('[SidebarDrawer] Falha ao consultar sync_outbox:', outboxErr?.message || outboxErr);
        }

        try {
            const compatible = await LocalAuthentication.hasHardwareAsync();
            const enrolled = compatible ? await LocalAuthentication.isEnrolledAsync() : false;
            const storedBio = enrolled ? await SecureStore.getItemAsync(AGROGB_BIO_STORAGE) : null;
            setBiometricSupported(Boolean(compatible && enrolled));
            setBiometricEnabled(Boolean(storedBio));
        } catch (bioErr) {
            console.warn('[SidebarDrawer] Biometria indisponível:', bioErr?.message || bioErr);
            setBiometricSupported(false);
            setBiometricEnabled(false);
        }

        try {
            const settings = await getAppSettings();
            const unidade = settings?.unidade_padrao || 'kg';
            const safra = settings?.safra_ativa ? ` • ${settings.safra_ativa}` : '';
            setUnitSummary(`Caixas, ${unidade} e hectares${safra}`);
        } catch (settingsErr) {
            console.warn('[SidebarDrawer] Falha ao ler preferências:', settingsErr?.message || settingsErr);
        } finally {
            setLoadingMeta(false);
        }
    }, [theme?.name, user?.email, user?.id, user?.name, user?.nome, user?.uuid]);

    useEffect(() => {
        if (visible) {
            Animated.timing(slideAnim, {
                toValue: 0,
                duration: 280,
                useNativeDriver: true,
            }).start();
            loadDrawerState();
        } else {
            Animated.timing(slideAnim, {
                toValue: -DRAWER_WIDTH,
                duration: 220,
                useNativeDriver: true,
            }).start();
        }
    }, [visible, slideAnim, loadDrawerState]);

    const handleNavigation = (screen, params = {}) => {
        onClose?.();
        setTimeout(() => {
            if (navigation?.navigate) {
                navigation.navigate(screen, params);
            }
        }, 160);
    };

    const handleToggleBiometric = async () => {
        if (!biometricSupported) {
            Alert.alert(
                'Biometria indisponível',
                'Seu aparelho não possui biometria cadastrada ou suportada no momento.'
            );
            return;
        }

        try {
            if (biometricEnabled) {
                await SecureStore.deleteItemAsync(AGROGB_BIO_STORAGE);
                setBiometricEnabled(false);
                return;
            }

            const auth = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Confirme sua biometria para ativar o desbloqueio rápido',
            });
            if (auth.success) {
                const userId = user?.id || user?.uuid;
                await SecureStore.setItemAsync(
                    AGROGB_BIO_STORAGE,
                    JSON.stringify({ uuid: userId }),
                    { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY }
                );
                setBiometricEnabled(true);
            }
        } catch (bioErr) {
            console.warn('[SidebarDrawer] Erro ao alternar biometria:', bioErr?.message || bioErr);
        }
    };

    const handleSecurityPress = async () => {
        try {
            const netState = await NetInfo.fetch();
            if (netState?.isConnected === false) {
                Alert.alert(
                    'Conexão necessária para credenciais',
                    'Por segurança, alterar senha ou e-mail exige conexão com a internet (Regra 10). Conecte-se a uma rede para alterar sua senha ou acesse apenas para gerenciar a biometria local.',
                    [
                        { text: 'Fechar', style: 'cancel' },
                        {
                            text: 'Abrir Perfil (Biometria)',
                            onPress: () => handleNavigation('Profile', { offlineSecurityNotice: true }),
                        },
                    ]
                );
                return;
            }
        } catch (err) {
            console.warn('[SidebarDrawer] Erro ao verificar conectividade em Segurança:', err?.message || err);
        }
        handleNavigation('Profile');
    };

    const handleSupportPress = () => {
        const totalQueue = pendingSyncCount + failedSyncCount;
        Alert.alert(
            'Ajuda e Suporte AgroGB',
            `Versão: ${APP_VERSION}\nStatus de rede: ${isOnline ? 'Online' : 'Modo Offline'}\nFila de sincronização: ${totalQueue} registro(s) pendente(s).\n\nTodos os seus lançamentos ficam protegidos localmente no aparelho até a sincronização com o servidor.`,
            [
                { text: 'Fechar', style: 'cancel' },
                {
                    text: 'Abrir Sincronização',
                    onPress: () => handleNavigation('Sync'),
                },
            ]
        );
    };

    const handleLogout = async () => {
        let pendingTotal = pendingSyncCount + failedSyncCount;
        try {
            const res = await executeQuery(
                "SELECT COUNT(*) as total FROM sync_outbox WHERE status != 'CONCLUIDO'"
            );
            if (res?.rows?.length > 0) {
                pendingTotal = Number(res.rows.item(0).total || 0);
            }
        } catch (err) {
            console.warn('[SidebarDrawer] Não foi possível validar pendências no logout:', err?.message || err);
        }

        const warningMessage =
            pendingTotal > 0
                ? `Existem ${pendingTotal} registro(s) aguardando sincronização na fila offline. Recomendamos sincronizar antes de sair. Seus dados locais permanecerão preservados no aparelho.`
                : 'Deseja encerrar sua sessão atual no AgroGB?';

        Alert.alert('Sair da conta', warningMessage, [
            { text: 'Cancelar', style: 'cancel' },
            ...(pendingTotal > 0
                ? [
                      {
                          text: 'Sincronizar agora',
                          onPress: () => handleNavigation('Sync'),
                      },
                  ]
                : []),
            {
                text: 'Sair da conta',
                style: 'destructive',
                onPress: async () => {
                    onClose?.();
                    try {
                        await logout();
                    } catch (logoutErr) {
                        console.error('[SidebarDrawer] Erro ao encerrar sessão:', logoutErr?.message || logoutErr);
                    }
                },
            },
        ]);
    };

    const totalPending = pendingSyncCount + failedSyncCount;
    const syncBadge = (() => {
        if (!isOnline) {
            return {
                label: totalPending > 0 ? `Offline (${totalPending})` : 'Offline',
                bg: colors.amberBg,
                text: colors.warningDeep,
            };
        }
        if (SyncWorker?.isSyncing) {
            return {
                label: 'Sincronizando',
                bg: colors.amberBg,
                text: colors.warningDeep,
            };
        }
        if (failedSyncCount > 0) {
            return {
                label: `${failedSyncCount} falha(s)`,
                bg: colors.dangerBg,
                text: colors.error,
            };
        }
        if (pendingSyncCount > 0) {
            return {
                label: `${pendingSyncCount} pendente(s)`,
                bg: colors.amberBg,
                text: colors.warningDeep,
            };
        }
        return {
            label: 'Em dia',
            bg: colors.leafTagBg,
            text: colors.primary,
        };
    })();

    const renderMenuItem = ({
        testID,
        icon,
        title,
        subtitle,
        subtitleColor,
        onPress,
        badge,
        rightElement,
        danger = false,
    }) => (
        <TouchableOpacity
            testID={testID}
            accessibilityRole="button"
            onPress={onPress}
            activeOpacity={0.75}
            style={[
                styles.menuItem,
                {
                    minHeight: Math.max(minTouchHeight, 52),
                },
            ]}
        >
            <View
                style={[
                    styles.itemIconWrap,
                    {
                        backgroundColor: danger ? colors.dangerSoftBg : colors.trustBg,
                    },
                ]}
            >
                <Ionicons
                    name={icon}
                    size={18}
                    color={danger ? colors.error : colors.primary}
                />
            </View>

            <View style={styles.itemTextWrap}>
                <Text
                    style={[
                        styles.itemTitle,
                        { color: danger ? colors.error : colors.textPrimary },
                    ]}
                    numberOfLines={1}
                >
                    {title}
                </Text>
                {subtitle ? (
                    <Text
                        style={[
                            styles.itemSubtitle,
                            { color: subtitleColor || colors.textMuted },
                        ]}
                        numberOfLines={1}
                    >
                        {subtitle}
                    </Text>
                ) : null}
            </View>

            {rightElement ? (
                rightElement
            ) : badge ? (
                <View style={[styles.statusPill, { backgroundColor: badge.bg }]}>
                    <Text style={[styles.statusPillText, { color: badge.text }]}>
                        {badge.label}
                    </Text>
                </View>
            ) : !danger ? (
                <Ionicons name="chevron-forward" size={16} color={colors.textLight} />
            ) : null}
        </TouchableOpacity>
    );

    if (!visible) return null;

    return (
        <Modal transparent visible={visible} onRequestClose={onClose} animationType="fade">
            <View style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}>
                <TouchableOpacity
                    testID="sidebar-backdrop"
                    style={styles.backdrop}
                    onPress={onClose}
                    activeOpacity={1}
                />

                <Animated.View
                    testID="sidebar-drawer-panel"
                    style={[
                        styles.drawer,
                        {
                            width: DRAWER_WIDTH,
                            backgroundColor: colors.surface,
                            shadowColor: colors.textPrimary,
                            transform: [{ translateX: slideAnim }],
                        },
                    ]}
                >
                    <LinearGradient
                        colors={colors.heroGradientDuo}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0.9, y: 1 }}
                        style={styles.drawerHeader}
                    >
                        <View style={styles.headerTopRow}>
                            <View style={styles.profileRow}>
                                <View
                                    style={[
                                        styles.avatar,
                                        {
                                            backgroundColor: colors.loginBg,
                                            borderColor: colors.accent,
                                        },
                                    ]}
                                >
                                    {profile.avatar ? (
                                        <Image
                                            source={{ uri: profile.avatar }}
                                            style={styles.avatarImage}
                                        />
                                    ) : (
                                        <Text style={[styles.avatarInitials, { color: colors.greenMint }]}>
                                            {getInitials(profile.nome)}
                                        </Text>
                                    )}
                                </View>

                                <View style={styles.profileInfo}>
                                    <Text
                                        style={[styles.userName, { color: colors.white }]}
                                        numberOfLines={1}
                                    >
                                        {profile.nome}
                                    </Text>
                                    <Text
                                        style={[styles.userFarm, { color: colors.weatherSub }]}
                                        numberOfLines={1}
                                    >
                                        {farmName
                                            ? `${farmName} • ${getRoleLabel(role)}`
                                            : getRoleLabel(role)}
                                    </Text>
                                    {profile.email ? (
                                        <Text
                                            style={[styles.userEmail, { color: colors.textLight }]}
                                            numberOfLines={1}
                                        >
                                            {profile.email}
                                        </Text>
                                    ) : null}
                                </View>
                            </View>

                            <TouchableOpacity
                                testID="sidebar-close-button"
                                accessibilityRole="button"
                                accessibilityLabel="Fechar menu de configurações"
                                onPress={onClose}
                                style={[
                                    styles.closeBtn,
                                    {
                                        minWidth: minTouchWidth,
                                        minHeight: minTouchHeight,
                                    },
                                ]}
                            >
                                <Ionicons name="close" size={22} color={colors.white} />
                            </TouchableOpacity>
                        </View>

                        <TouchableOpacity
                            testID="sidebar-edit-profile"
                            accessibilityRole="button"
                            onPress={() => handleNavigation('Profile')}
                            style={[
                                styles.editProfileBtn,
                                {
                                    backgroundColor: colors.drawerEditBg,
                                    borderColor: colors.drawerEditBorder,
                                },
                            ]}
                            activeOpacity={0.8}
                        >
                            <Ionicons name="create-outline" size={14} color={colors.white} />
                            <Text style={[styles.editProfileText, { color: colors.white }]}>
                                Editar perfil
                            </Text>
                        </TouchableOpacity>
                    </LinearGradient>

                    <ScrollView
                        style={styles.menuBody}
                        contentContainerStyle={styles.menuBodyContent}
                        showsVerticalScrollIndicator={false}
                    >
                        <Text style={[styles.sectionLabel, { color: colors.primary }]}>
                            CONTA E PROPRIEDADE
                        </Text>

                        {isSettingsAllowed && !isAgronomist
                            ? renderMenuItem({
                                  testID: 'sidebar-item-propriedade',
                                  icon: 'home-outline',
                                  title: 'Minha Propriedade',
                                  subtitle: loadingMeta
                                      ? 'Carregando propriedade...'
                                      : farmName || 'Toque para cadastrar sua propriedade',
                                  subtitleColor: farmName ? colors.textSecondary : colors.primary,
                                  onPress: () => handleNavigation('Propriedades'),
                              })
                            : renderMenuItem({
                                  testID: 'sidebar-item-perfil-tecnico',
                                  icon: 'person-outline',
                                  title: 'Meu Perfil Técnico',
                                  subtitle: 'Dados profissionais e vínculo',
                                  onPress: () => handleNavigation('Profile'),
                              })}

                        {renderMenuItem({
                            testID: 'sidebar-item-sync',
                            icon: 'sync-outline',
                            title: 'Sincronização Offline',
                            subtitle: !isOnline
                                ? `Modo Offline • ${totalPending} aguardando rede`
                                : 'Envio automático via SyncWorker',
                            badge: syncBadge,
                            onPress: () => handleNavigation('Sync'),
                        })}

                        <View style={[styles.divider, { backgroundColor: colors.bgSec }]} />

                        <Text style={[styles.sectionLabel, { color: colors.primary }]}>
                            CAMPO E CONHECIMENTO
                        </Text>

                        {renderMenuItem({
                            testID: 'sidebar-item-caderno',
                            icon: 'book-outline',
                            title: 'Caderno de Campo',
                            subtitle: 'Diário de colheitas, notas e manejos',
                            onPress: () => handleNavigation('CadernoCampo'),
                        })}

                        {renderMenuItem({
                            testID: 'sidebar-item-biblioteca',
                            icon: 'library-outline',
                            title: 'Biblioteca Global',
                            subtitle: 'Produtos, culturas, pragas e doenças',
                            onPress: () => handleNavigation('BibliotecaGlobal'),
                        })}

                        {renderMenuItem({
                            testID: 'sidebar-item-recomendacoes',
                            icon: 'document-text-outline',
                            title: 'Recomendações Técnicas',
                            subtitle: 'Prescrições recebidas do agrônomo',
                            onPress: () => handleNavigation('RecommendationsList'),
                        })}

                        {renderMenuItem({
                            testID: 'sidebar-item-historico-aplicacoes',
                            icon: 'time-outline',
                            title: 'Histórico de Aplicações',
                            subtitle: 'Pulverizações e fertirrigações',
                            onPress: () => handleNavigation('HistoricoAplicacoes'),
                        })}

                        <View style={[styles.divider, { backgroundColor: colors.bgSec }]} />

                        <Text style={[styles.sectionLabel, { color: colors.primary }]}>
                            PREFERÊNCIAS E SEGURANÇA
                        </Text>

                        {renderMenuItem({
                            testID: 'sidebar-item-notificacoes',
                            icon: 'notifications-outline',
                            title: 'Notificações e Alertas',
                            subtitle: 'Clima e recomendações',
                            onPress: () => handleNavigation('Pendencias'),
                        })}

                        {renderMenuItem({
                            testID: 'sidebar-item-preferencias',
                            icon: 'settings-outline',
                            title: 'Preferências e Unidades',
                            subtitle: loadingMeta ? 'Carregando...' : unitSummary,
                            onPress: () => handleNavigation('Settings'),
                        })}

                        {renderMenuItem({
                            testID: 'sidebar-item-biometria',
                            icon: 'finger-print-outline',
                            title: 'Desbloqueio com Biometria',
                            subtitle: 'Acesso rápido no aparelho',
                            onPress: handleToggleBiometric,
                            rightElement: (
                                <View
                                    testID="sidebar-biometric-toggle"
                                    style={[
                                        styles.bioToggleTrack,
                                        {
                                            backgroundColor: biometricEnabled
                                                ? colors.primary
                                                : colors.inputBorder,
                                        },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.bioToggleThumb,
                                            {
                                                backgroundColor: colors.card,
                                                alignSelf: biometricEnabled
                                                    ? 'flex-end'
                                                    : 'flex-start',
                                            },
                                        ]}
                                    />
                                </View>
                            ),
                        })}

                        {renderMenuItem({
                            testID: 'sidebar-item-seguranca',
                            icon: 'lock-closed-outline',
                            title: 'Alterar Senha',
                            subtitle: 'Requer conexão com internet',
                            subtitleColor: isOnline ? colors.textMuted : colors.warningDeep,
                            onPress: handleSecurityPress,
                        })}

                        <View style={[styles.divider, { backgroundColor: colors.bgSec }]} />

                        <Text style={[styles.sectionLabel, { color: colors.primary }]}>
                            SUPORTE
                        </Text>

                        {renderMenuItem({
                            testID: 'sidebar-item-ajuda',
                            icon: 'help-circle-outline',
                            title: 'Ajuda e Suporte',
                            subtitle: 'Guia rápido e diagnóstico local',
                            onPress: handleSupportPress,
                        })}

                        {renderMenuItem({
                            testID: 'sidebar-item-logout',
                            icon: 'log-out-outline',
                            title: 'Sair da conta',
                            subtitle: totalPending > 0 ? `${totalPending} pendência(s) na fila offline` : undefined,
                            danger: true,
                            onPress: handleLogout,
                        })}
                    </ScrollView>

                    <View
                        style={[
                            styles.drawerFooter,
                            {
                                backgroundColor: colors.bg,
                                borderTopColor: colors.border,
                            },
                        ]}
                    >
                        <Text style={[styles.footerBrand, { color: colors.textSecondary }]}>
                            AgroGB
                        </Text>
                        <Text style={[styles.footerVersion, { color: colors.textMuted }]}>
                            {APP_VERSION}
                        </Text>
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
    },
    drawer: {
        height: '100%',
        position: 'absolute',
        left: 0,
        top: 0,
        bottom: 0,
        borderTopRightRadius: 24,
        borderBottomRightRadius: 24,
        overflow: 'hidden',
        shadowOffset: { width: 8, height: 0 },
        shadowOpacity: 0.25,
        shadowRadius: 20,
        elevation: 12,
    },
    drawerHeader: {
        paddingTop: 48,
        paddingBottom: 18,
        paddingHorizontal: 18,
    },
    headerTopRow: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        marginBottom: 14,
    },
    profileRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 8,
    },
    avatar: {
        width: 48,
        height: 48,
        borderRadius: 24,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 12,
        overflow: 'hidden',
    },
    avatarImage: {
        width: 44,
        height: 44,
        borderRadius: 22,
    },
    avatarInitials: {
        fontSize: 16,
        fontWeight: '800',
    },
    profileInfo: {
        flex: 1,
    },
    userName: {
        fontSize: 16,
        fontWeight: '800',
    },
    userFarm: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 2,
    },
    userEmail: {
        fontSize: 11,
        marginTop: 2,
    },
    closeBtn: {
        alignItems: 'center',
        justifyContent: 'center',
        marginTop: -6,
        marginRight: -8,
    },
    editProfileBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        alignSelf: 'flex-start',
        gap: 6,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: 10,
        borderWidth: 1,
    },
    editProfileText: {
        fontSize: 12,
        fontWeight: '700',
    },
    menuBody: {
        flex: 1,
    },
    menuBodyContent: {
        paddingHorizontal: 12,
        paddingVertical: 10,
    },
    sectionLabel: {
        fontSize: 10.5,
        fontWeight: '800',
        letterSpacing: 0.7,
        paddingHorizontal: 10,
        paddingTop: 10,
        paddingBottom: 4,
    },
    menuItem: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 10,
        paddingVertical: 9,
        borderRadius: 12,
        gap: 12,
    },
    itemIconWrap: {
        width: 34,
        height: 34,
        borderRadius: 10,
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemTextWrap: {
        flex: 1,
    },
    itemTitle: {
        fontSize: 13.5,
        fontWeight: '700',
    },
    itemSubtitle: {
        fontSize: 11,
        fontWeight: '500',
        marginTop: 1,
    },
    bioToggleTrack: {
        width: 40,
        height: 22,
        borderRadius: 999,
        padding: 3,
        justifyContent: 'center',
    },
    bioToggleThumb: {
        width: 16,
        height: 16,
        borderRadius: 8,
    },
    statusPill: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    statusPillText: {
        fontSize: 10.5,
        fontWeight: '800',
    },
    divider: {
        height: 1,
        marginVertical: 4,
        marginHorizontal: 10,
    },
    drawerFooter: {
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderTopWidth: 1,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    footerBrand: {
        fontSize: 13,
        fontWeight: '800',
    },
    footerVersion: {
        fontSize: 12,
        fontWeight: '700',
    },
});
