import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
    InteractionManager,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import NetInfo from '@react-native-community/netinfo';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { executeQuery, getDashboardStats } from '../database/database';
import { SyncWorker } from '../services/SyncWorker';
import { PermissionService } from '../services/PermissionService';
import PermissionGuard from '../components/common/PermissionGuard';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useWeather } from '../context/WeatherContext';
import { MODULE_ICONS } from '../constants/iconMap';
import SidebarDrawer from '../components/SidebarDrawer';
import BottomDock from '../components/BottomDock';
import ServicesSheet from '../components/ui/ServicesSheet';

const CARD_WIDTH = 168;
const CARD_GAP = 12;

function getInitials(name) {
    const parts = String(name || 'BP')
        .trim()
        .split(/\s+/)
        .filter(Boolean);
    if (parts.length === 0) return 'BP';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function resolveGeneralWeatherAlert(weather, fallbackAlertCount = 0) {
    if (Array.isArray(weather?.alerts) && weather.alerts.length > 0) {
        const rawEvent = String(weather.alerts[0]?.event || '').trim();
        const lower = rawEvent.toLowerCase();
        if (lower.includes('geada') || lower.includes('frost')) return 'Alerta de Geada';
        if (lower.includes('calor') || lower.includes('heat') || lower.includes('sol')) return 'Sol Muito Quente';
        if (lower.includes('chuva') || lower.includes('tempestade') || lower.includes('rain')) return 'Chuva Forte';
        if (lower.includes('vento') || lower.includes('wind')) return 'Vento Forte';
        if (rawEvent) return rawEvent;
    }

    const temp = Number(weather?.temp);
    if (Number.isFinite(temp)) {
        if (temp <= 4) return 'Alerta de Geada';
        if (temp >= 34) return 'Sol Muito Quente';
    }

    const rain = Number(weather?.rainChance);
    if (Number.isFinite(rain) && rain >= 70) return 'Chuva Forte';

    const wind = Number(weather?.windSpeed);
    if (Number.isFinite(wind) && wind >= 35) return 'Vento Forte';

    if (fallbackAlertCount > 0) return `${fallbackAlertCount} Alerta(s)`;
    if (Number.isFinite(temp)) return 'Clima Estável';
    return 'Sem previsão';
}

export default function HomeAgricultorScreen({ navigation }) {
    const { colors, metrics, touchTarget } = useTheme();
    const { user, role } = useAuth();
    const { weather } = useWeather() || {};

    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;
    const canViewFinancial = PermissionService.isFinancialVisible(role);
    const normalizedRole = PermissionService.normalizeRole(role);
    const showSyncQueueToUser = normalizedRole === 'ADMIN';
    const isMountedRef = useRef(true);

    const [status, setStatus] = useState('loading'); // 'loading' | 'success' | 'empty' | 'error'
    const [errorMessage, setErrorMessage] = useState('');
    const [refreshing, setRefreshing] = useState(false);
    const [isOnline, setIsOnline] = useState(true);
    const [pendingSyncCount, setPendingSyncCount] = useState(0);
    const [farmName, setFarmName] = useState('');
    const [showSummarySheet, setShowSummarySheet] = useState(true);
    const [activeCarouselIdx, setActiveCarouselIdx] = useState(0);
    const [drawerVisible, setDrawerVisible] = useState(false);
    const [servicesVisible, setServicesVisible] = useState(false);

    const [stats, setStats] = useState({
        saldo: 0,
        colheitaHoje: 0,
        vendasHoje: 0,
        plantioAtivo: 0,
        pendentes: 0,
        alertasPendentes: 0,
    });

    useEffect(() => {
        isMountedRef.current = true;
        const unsubscribe = NetInfo.addEventListener((netState) => {
            if (isMountedRef.current) {
                setIsOnline(netState?.isConnected !== false);
            }
        });

        return () => {
            isMountedRef.current = false;
            unsubscribe?.();
        };
    }, []);

    const loadDashboardData = useCallback(async ({ isPullRefresh = false } = {}) => {
        if (!isMountedRef.current) return;

        if (isPullRefresh) {
            setRefreshing(true);
        } else {
            setStatus((prev) => (prev === 'success' ? prev : 'loading'));
        }
        setErrorMessage('');

        try {
            const [netState, dashboardStats] = await Promise.all([
                NetInfo.fetch(),
                getDashboardStats(),
            ]);

            if (!isMountedRef.current) return;

            setIsOnline(netState?.isConnected !== false);

            const normalizedStats = {
                saldo: canViewFinancial ? Number(dashboardStats?.saldo || 0) : 0,
                colheitaHoje: Number(dashboardStats?.colheitaHoje || 0),
                vendasHoje: canViewFinancial ? Number(dashboardStats?.vendasHoje || 0) : 0,
                plantioAtivo: Number(dashboardStats?.plantioAtivo || 0),
                pendentes: Number(dashboardStats?.pendentes || 0),
                alertasPendentes: Number(dashboardStats?.alertasPendentes || 0),
            };
            setStats(normalizedStats);

            try {
                const outboxRes = await executeQuery(
                    "SELECT COUNT(*) as total FROM sync_outbox WHERE status = 'PENDENTE'"
                );
                if (isMountedRef.current && outboxRes?.rows?.length > 0) {
                    setPendingSyncCount(Number(outboxRes.rows.item(0).total || 0));
                }
            } catch (outboxErr) {
                console.warn('[HomeAgricultorScreen] Falha ao ler pendências locais:', outboxErr?.message || outboxErr);
            }

            try {
                const farmRes = await executeQuery(
                    'SELECT nome FROM v2_fazendas WHERE is_deleted IS NULL OR is_deleted = 0 ORDER BY id ASC LIMIT 1'
                );
                if (!isMountedRef.current) return;
                if (farmRes?.rows?.length > 0) {
                    setFarmName(farmRes.rows.item(0).nome || '');
                } else {
                    const legacyFarmRes = await executeQuery('SELECT nome FROM fazendas ORDER BY id ASC LIMIT 1');
                    if (isMountedRef.current) {
                        setFarmName(legacyFarmRes?.rows?.length > 0 ? legacyFarmRes.rows.item(0).nome || '' : '');
                    }
                }
            } catch (farmErr) {
                console.warn('[HomeAgricultorScreen] Falha ao ler propriedade:', farmErr?.message || farmErr);
            }

            if (!isMountedRef.current) return;

            const hasOperationalData =
                normalizedStats.plantioAtivo > 0 ||
                normalizedStats.colheitaHoje > 0 ||
                normalizedStats.pendentes > 0 ||
                (canViewFinancial && (normalizedStats.vendasHoje > 0 || normalizedStats.saldo !== 0));

            setStatus(hasOperationalData ? 'success' : 'empty');

            if (isPullRefresh && netState?.isConnected !== false) {
                SyncWorker.run().catch((syncErr) => {
                    console.warn('[HomeAgricultorScreen] Falha ao acionar sincronização:', syncErr?.message || syncErr);
                });
            }
        } catch (err) {
            console.error('[HomeAgricultorScreen] Erro ao carregar resumo:', err?.message || err);
            if (isMountedRef.current) {
                setErrorMessage(
                    'Não foi possível carregar o resumo do campo agora. Toque em "Tentar novamente" para atualizar.'
                );
                setStatus('error');
            }
        } finally {
            if (isMountedRef.current) {
                setRefreshing(false);
            }
        }
    }, [canViewFinancial]);

    useFocusEffect(
        useCallback(() => {
            const task = InteractionManager.runAfterInteractions(() => {
                loadDashboardData();
            });
            return () => task.cancel();
        }, [loadDashboardData])
    );

    const handleSyncPillPress = () => {
        if (isOnline && pendingSyncCount > 0) {
            SyncWorker.run().catch((err) => {
                console.warn('[HomeAgricultorScreen] Erro ao disparar sync manual:', err?.message || err);
            });
        }
        navigation.navigate('Sync');
    };

    const handleDockSelect = (tabId) => {
        if (tabId === 'inicio') return;
        if (tabId === 'campo') {
            navigation.navigate('Plantio');
            return;
        }
        if (tabId === 'monitorar') {
            navigation.navigate('Monitoramento');
            return;
        }
        if (tabId === 'financeiro' || tabId === 'extrato') {
            if (!canViewFinancial) return;
            navigation.navigate('FinanceiroDashboard');
            return;
        }
        if (tabId === 'talhoes') {
            navigation.navigate('Areas');
            return;
        }
        if (tabId === 'servicos') {
            setServicesVisible(true);
        }
    };

    const producerName = user?.nome || user?.name || 'Produtor';
    const upperRole = String(role || '').trim().toUpperCase();
    const roleLabel =
        upperRole === 'AGRONOMO' || upperRole === 'AGRÔNOMO'
            ? 'Agrônomo'
            : upperRole === 'STAFF'
            ? 'Equipe'
            : upperRole === 'ADMIN'
            ? 'Administrador'
            : 'Produtor';

    const hasWeatherData =
        Boolean(weather) &&
        weather.temp !== undefined &&
        weather.temp !== null &&
        Number.isFinite(Number(weather.temp));
    const tempValue = hasWeatherData ? `${Math.round(Number(weather.temp))}°C` : '--°C';
    const weatherCondition = hasWeatherData
        ? (weather.description || weather.condition || 'Clima de campo')
        : 'Clima indisponível offline';
    const rainChance =
        hasWeatherData && weather?.rainChance !== undefined && weather?.rainChance !== null
            ? `${Math.round(Number(weather.rainChance))}%`
            : hasWeatherData && weather?.humidity !== undefined && weather?.humidity !== null
            ? `${Math.round(Number(weather.humidity))}%`
            : '--%';
    const windSpeed =
        hasWeatherData && weather?.windSpeed !== undefined && weather?.windSpeed !== null
            ? `${Math.round(Number(weather.windSpeed))} km/h`
            : '-- km/h';
    const primaryWeatherAlert = resolveGeneralWeatherAlert(weather, stats.alertasPendentes);

    const pendingBannerText =
        showSyncQueueToUser && pendingSyncCount > 0
            ? `${pendingSyncCount} ${pendingSyncCount === 1 ? 'registro aguardando conexão' : 'registros aguardando conexão'}`
            : 'Seus dados ficam salvos com segurança no aparelho';

    const mostAccessedShortcuts = [
        { id: 'plantio', label: 'Plantio', icon: MODULE_ICONS.plantio, screen: 'Plantio' },
        { id: 'colheita', label: 'Colheita', icon: MODULE_ICONS.colheita, screen: 'Colheita' },
        { id: 'pedidos', label: 'Pedidos', icon: MODULE_ICONS.pedidos, screen: 'Encomendas' },
        { id: 'talhoes', label: 'Talhões', icon: MODULE_ICONS.talhoes, screen: 'Areas' },
        { id: 'estoque', label: 'Estoque', icon: MODULE_ICONS.estoque, screen: 'Estoque' },
        { id: 'agenda', label: 'Agenda', icon: MODULE_ICONS.agenda, screen: 'Tasks' },
        { id: 'insumos', label: 'Insumos', icon: MODULE_ICONS.insumos, screen: 'Cadastro' },
        {
            id: 'personalizar',
            label: 'Personalizar',
            icon: MODULE_ICONS.personalizar,
            isAlt: true,
            onPress: () => setServicesVisible(true),
        },
    ];

    const summaryCards = [
        {
            id: 'talhoes',
            icon: MODULE_ICONS.talhoes,
            tag: 'Ativos',
            title: `${stats.plantioAtivo} talhões ativos`,
            subtitle: 'Acompanhamento em dia',
            footer: 'Abrir talhões',
            amber: false,
            onPress: () => navigation.navigate('Areas'),
        },
        {
            id: 'colheita',
            icon: MODULE_ICONS.colheita,
            tag: 'Hoje',
            title: `${stats.colheitaHoje} kg`,
            subtitle: 'Colheita registrada hoje',
            footer: 'Ver colheita',
            amber: false,
            onPress: () => navigation.navigate('Colheita'),
        },
        {
            id: 'agenda',
            icon: 'water-outline',
            tag: 'Agenda',
            title: `${stats.pendentes} atividades`,
            subtitle: 'Manejo e pulverização',
            footer: 'Ver agenda',
            amber: false,
            onPress: () => navigation.navigate('Tasks'),
        },
        {
            id: 'alertas',
            icon: 'warning-outline',
            tag: stats.alertasPendentes > 0 ? 'Alerta' : 'Em dia',
            title:
                stats.alertasPendentes > 0
                    ? `${stats.alertasPendentes} aviso(s)`
                    : 'Tudo em dia',
            subtitle:
                stats.alertasPendentes > 0
                    ? 'Atenção recomendada'
                    : isOnline
                    ? 'Dados atualizados'
                    : 'Salvo no aparelho',
            footer: stats.alertasPendentes > 0 ? 'Ler aviso' : 'Ver clima',
            amber: true,
            onPress: () =>
                navigation.navigate(stats.alertasPendentes > 0 ? 'Pendencias' : 'Clima'),
        },
    ];

    const handleCarouselScroll = (event) => {
        const offsetX = event?.nativeEvent?.contentOffset?.x || 0;
        const idx = Math.round(offsetX / (CARD_WIDTH + CARD_GAP));
        const clamped = Math.max(0, Math.min(summaryCards.length - 1, idx));
        if (clamped !== activeCarouselIdx) {
            setActiveCarouselIdx(clamped);
        }
    };

    const renderShortcutButton = (item) => (
        <TouchableOpacity
            key={item.id}
            testID={`home-shortcut-${item.id}`}
            accessibilityRole="button"
            onPress={() => (item.onPress ? item.onPress() : navigation.navigate(item.screen))}
            activeOpacity={0.78}
            style={styles.shortcutItem}
        >
            <LinearGradient
                colors={item.isAlt ? colors.circleBtnAltGrad : colors.circleBtnGrad}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={[
                    styles.shortcutCircle,
                    {
                        borderColor: item.isAlt ? colors.circleBtnAltBorder : colors.circleBtnBorder,
                        shadowColor: colors.loginBg,
                    },
                ]}
            >
                <Ionicons
                    name={item.icon}
                    size={item.isAlt ? 24 : 26}
                    color={item.isAlt ? colors.greenMint : colors.textOnPrimary}
                />
            </LinearGradient>
            <Text style={[styles.shortcutLabel, { color: colors.textOnPrimary }]} numberOfLines={1}>
                {item.label}
            </Text>
        </TouchableOpacity>
    );

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.loginBg }]}>
            <StatusBar barStyle="light-content" backgroundColor={colors.loginBg} />

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { backgroundColor: colors.bg }]}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => loadDashboardData({ isPullRefresh: true })}
                        tintColor={colors.accent}
                        colors={[colors.primary]}
                    />
                }
            >
                {/* 1. FAIXA SUPERIOR (#0D1B14) */}
                <View style={[styles.topStrip, { backgroundColor: colors.loginBg }]}>
                    <TouchableOpacity
                        testID="home-open-sidebar"
                        accessibilityRole="button"
                        accessibilityLabel="Abrir menu de conta e configurações"
                        onPress={() => setDrawerVisible(true)}
                        activeOpacity={0.8}
                        style={[
                            styles.profileTrigger,
                            { minWidth: minTouchWidth, minHeight: minTouchHeight },
                        ]}
                    >
                        <View
                            style={[
                                styles.avatarCircle,
                                {
                                    backgroundColor: colors.subStripBg,
                                    borderColor: colors.accent,
                                    shadowColor: colors.accent,
                                },
                            ]}
                        >
                            <Text style={[styles.avatarText, { color: colors.greenMint }]}>
                                {getInitials(producerName)}
                            </Text>
                        </View>
                        <View style={styles.brandRow}>
                            <LinearGradient
                                colors={colors.miniLogoGrad}
                                start={{ x: 0, y: 0 }}
                                end={{ x: 1, y: 1 }}
                                style={[
                                    styles.miniLogo,
                                    { borderColor: colors.miniLogoBorder },
                                ]}
                            >
                                <Ionicons name="leaf" size={14} color={colors.textOnPrimary} />
                            </LinearGradient>
                            <Text style={[styles.brandText, { color: colors.textOnPrimary }]}>
                                Agro
                                <Text style={{ color: colors.accent }}>GB</Text>
                            </Text>
                        </View>
                    </TouchableOpacity>

                    <View style={styles.topRightActions}>
                        {showSyncQueueToUser ? (
                            <TouchableOpacity
                                testID="home-sync-pill"
                                accessibilityRole="button"
                                accessibilityLabel="Status de sincronização"
                                onPress={handleSyncPillPress}
                                style={[
                                    styles.syncPill,
                                    {
                                        minHeight: minTouchHeight,
                                        backgroundColor: isOnline ? colors.syncPillBg : colors.amberBg,
                                        borderColor: isOnline ? colors.syncPillBorder : colors.warning,
                                    },
                                ]}
                            >
                                <View
                                    style={[
                                        styles.syncDot,
                                        {
                                            backgroundColor: !isOnline
                                                ? colors.warning
                                                : pendingSyncCount > 0
                                                ? colors.warning
                                                : colors.accent,
                                        },
                                    ]}
                                />
                                <Text
                                    style={[
                                        styles.syncPillText,
                                        { color: isOnline ? colors.greenMint : colors.warningDeep },
                                    ]}
                                >
                                    {!isOnline
                                        ? pendingSyncCount > 0
                                            ? `Offline (${pendingSyncCount})`
                                            : 'Offline'
                                        : pendingSyncCount > 0
                                        ? `${pendingSyncCount} aguardando`
                                        : 'Online'}
                                </Text>
                            </TouchableOpacity>
                        ) : null}

                        <TouchableOpacity
                            testID="home-notifications-button"
                            accessibilityRole="button"
                            accessibilityLabel="Notificações e pendências"
                            onPress={() => navigation.navigate('Pendencias')}
                            style={[
                                styles.bellBtn,
                                { minWidth: minTouchWidth, minHeight: minTouchHeight },
                            ]}
                        >
                            <Ionicons
                                name={stats.alertasPendentes > 0 ? 'notifications' : 'notifications-outline'}
                                size={22}
                                color={colors.textOnPrimary}
                            />
                            {stats.alertasPendentes > 0 ? (
                                <View style={[styles.bellBadge, { backgroundColor: colors.accent }]}>
                                    <Text style={[styles.bellBadgeText, { color: colors.bellBadgeText }]}>
                                        {stats.alertasPendentes > 9 ? '9+' : stats.alertasPendentes}
                                    </Text>
                                </View>
                            ) : null}
                        </TouchableOpacity>
                    </View>
                </View>

                {/* SUBFAIXA (#14532D): NOME • PROPRIEDADE + PÍLULA PRODUTOR */}
                <View
                    style={[
                        styles.subStrip,
                        {
                            backgroundColor: colors.subStripBg,
                            borderBottomColor: colors.subStripBorder,
                        },
                    ]}
                >
                    <TouchableOpacity
                        accessibilityRole="button"
                        onPress={() => navigation.navigate('Propriedades')}
                        style={[styles.farmTrigger, { minHeight: minTouchHeight }]}
                    >
                        <Text
                            style={[styles.subStripText, { color: colors.subStripText }]}
                            numberOfLines={1}
                        >
                            {producerName} • {farmName || 'Definir propriedade'}
                        </Text>
                    </TouchableOpacity>
                    <View style={[styles.rolePill, { backgroundColor: colors.roleBadgeBg }]}>
                        <Text style={[styles.rolePillText, { color: colors.roleBadgeText }]}>
                            {roleLabel}
                        </Text>
                    </View>
                </View>

                {/* 2. HERO VERDE-FLORESTA EM DEGRADÊ (#166534 -> #0D1B14) */}
                <LinearGradient
                    colors={colors.heroGradientDuo}
                    start={{ x: 0.1, y: 0 }}
                    end={{ x: 0.5, y: 1 }}
                    style={styles.heroSection}
                >
                    {/* CARD TRANSLÚCIDO DE CLIMA */}
                    <TouchableOpacity
                        testID="home-weather-bar"
                        accessibilityRole="button"
                        accessibilityLabel="Abrir inteligência climática"
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('Intelligence')}
                        style={[
                            styles.weatherBar,
                            {
                                backgroundColor: colors.weatherCardBg,
                                borderColor: colors.weatherCardBorder,
                                shadowColor: colors.loginBg,
                            },
                        ]}
                    >
                        <View style={styles.weatherLeft}>
                            <View
                                style={[
                                    styles.weatherIco,
                                    {
                                        backgroundColor: colors.weatherIcoBg,
                                        borderColor: colors.weatherIcoBorder,
                                    },
                                ]}
                            >
                                <Ionicons name="sunny-outline" size={26} color={colors.weatherSun} />
                            </View>
                            <View style={styles.weatherTextWrap}>
                                <Text
                                    style={[styles.weatherTemp, { color: colors.textOnPrimary }]}
                                    numberOfLines={1}
                                >
                                    {tempValue} • {weatherCondition}
                                </Text>
                                <Text
                                    style={[styles.weatherSub, { color: colors.weatherSub }]}
                                    numberOfLines={1}
                                >
                                    Chuva {rainChance} • Vento {windSpeed}
                                </Text>
                            </View>
                        </View>

                        <View
                            style={[
                                styles.alertPill,
                                {
                                    backgroundColor: colors.alertPillBg,
                                    borderColor: colors.alertPillBorder,
                                },
                            ]}
                        >
                            <Ionicons name="warning-outline" size={14} color={colors.weatherSun} />
                            <Text
                                style={[styles.alertPillText, { color: colors.alertPillText }]}
                                numberOfLines={1}
                            >
                                {primaryWeatherAlert}
                            </Text>
                        </View>
                    </TouchableOpacity>

                    {/* SEÇÃO MAIS ACESSADOS — GRADE 4x2 DE BOTÕES CIRCULARES 64x64 */}
                    <View>
                        <Text style={[styles.gridLabel, { color: colors.weatherSub }]}>
                            MAIS ACESSADOS
                        </Text>
                        <View style={styles.shortcutGrid}>
                            {mostAccessedShortcuts.map((item) => renderShortcutButton(item))}
                        </View>
                    </View>

                    {/* BOTÃO PÍLULA BRANCO VER TODOS OS SERVIÇOS */}
                    <View style={styles.allServicesWrap}>
                        <TouchableOpacity
                            testID="home-all-services-button"
                            accessibilityRole="button"
                            onPress={() => setServicesVisible(true)}
                            activeOpacity={0.85}
                            style={[
                                styles.allServicesBtn,
                                {
                                    backgroundColor: colors.card,
                                    shadowColor: colors.loginBg,
                                    minHeight: minTouchHeight,
                                },
                            ]}
                        >
                            <Ionicons name="chevron-down" size={16} color={colors.loginBg} />
                            <Text style={[styles.allServicesText, { color: colors.loginBg }]}>
                                Ver todos os serviços
                            </Text>
                        </TouchableOpacity>
                    </View>
                </LinearGradient>

                {/* 3. SHEET BRANCO RETRÁTIL (#F8FAFC) */}
                <View
                    style={[
                        styles.bodySheet,
                        {
                            backgroundColor: colors.bg,
                            shadowColor: colors.loginBg,
                        },
                    ]}
                >
                    <View style={[styles.dragHandle, { backgroundColor: colors.inputBorder }]} />

                    {/* BANNER OFFLINE AMIGÁVEL (FILA DE SYNC OCULTA PARA CLIENTE) */}
                    {!isOnline || (showSyncQueueToUser && pendingSyncCount > 0) ? (
                        <View
                            testID="home-offline-banner"
                            style={[
                                styles.offlineBanner,
                                {
                                    backgroundColor: colors.amberBg,
                                    borderColor: colors.warning,
                                },
                            ]}
                        >
                            <Ionicons
                                name={!isOnline ? 'cloud-offline-outline' : 'cloud-upload-outline'}
                                size={20}
                                color={colors.warningDeep}
                            />
                            <Text style={[styles.offlineText, { color: colors.warningDeep }]}>
                                {!isOnline
                                    ? `Modo Offline • ${pendingBannerText}`
                                    : pendingBannerText}
                            </Text>
                        </View>
                    ) : null}

                    {/* ATALHO FINANCEIRO PROTEGIDO POR PERMISSÃO */}
                    <PermissionGuard permission="financial">
                        <TouchableOpacity
                            testID="home-financial-shortcut"
                            accessibilityRole="button"
                            accessibilityLabel="Abrir painel financeiro"
                            activeOpacity={0.82}
                            onPress={() => navigation.navigate('FinanceiroDashboard')}
                            style={[
                                styles.financialBanner,
                                {
                                    backgroundColor: colors.card,
                                    borderColor: colors.border,
                                    minHeight: minTouchHeight,
                                },
                            ]}
                        >
                            <View style={styles.financialBannerLeft}>
                                <View style={[styles.leafIco, { backgroundColor: colors.trustBg }]}>
                                    <Ionicons name="wallet-outline" size={20} color={colors.primary} />
                                </View>
                                <View style={styles.financialTextWrap}>
                                    <Text style={[styles.financialTitle, { color: colors.textPrimary }]}>
                                        Financeiro da Propriedade
                                    </Text>
                                    <Text style={[styles.financialSub, { color: colors.textSecondary }]} numberOfLines={1}>
                                        Contas, vendas e fluxo de caixa
                                    </Text>
                                </View>
                            </View>
                            <Ionicons name="chevron-forward" size={18} color={colors.primary} />
                        </TouchableOpacity>
                    </PermissionGuard>

                    {/* CABEÇALHO RESUMO DO CAMPO + PÍLULA OCULTAR */}
                    <View style={styles.secHead}>
                        <Text style={[styles.secTitle, { color: colors.textPrimary }]}>
                            Resumo do campo
                        </Text>
                        <TouchableOpacity
                            testID="home-toggle-summary"
                            accessibilityRole="button"
                            onPress={() => setShowSummarySheet((prev) => !prev)}
                            style={[
                                styles.hideBtn,
                                { backgroundColor: colors.hideBtnBg, minHeight: minTouchHeight },
                            ]}
                        >
                            <Text style={[styles.hideBtnText, { color: colors.hideBtnText }]}>
                                {showSummarySheet ? 'Ocultar' : 'Exibir'}
                            </Text>
                            <Ionicons
                                name={showSummarySheet ? 'chevron-down' : 'chevron-up'}
                                size={14}
                                color={colors.hideBtnText}
                            />
                        </TouchableOpacity>
                    </View>

                    {showSummarySheet ? (
                        <>
                            {/* ESTADO 1: LOADING */}
                            {status === 'loading' ? (
                                <View testID="home-loading-state" style={styles.skeletonRow}>
                                    <View
                                        style={[
                                            styles.skeletonCard,
                                            { backgroundColor: colors.bgSec, borderColor: colors.border },
                                        ]}
                                    />
                                    <View
                                        style={[
                                            styles.skeletonCard,
                                            { backgroundColor: colors.bgSec, borderColor: colors.border },
                                        ]}
                                    />
                                </View>
                            ) : null}

                            {/* ESTADO 4: ERROR ACIONÁVEL */}
                            {status === 'error' ? (
                                <View
                                    testID="home-error-state"
                                    style={[
                                        styles.stateCard,
                                        {
                                            backgroundColor: colors.dangerBg,
                                            borderColor: colors.error,
                                            borderRadius: metrics?.cardRadius || 18,
                                        },
                                    ]}
                                >
                                    <Ionicons name="alert-circle-outline" size={28} color={colors.error} />
                                    <Text style={[styles.stateTitle, { color: colors.error }]}>
                                        Não foi possível carregar o resumo
                                    </Text>
                                    <Text style={[styles.stateDesc, { color: colors.textPrimary }]}>
                                        {errorMessage}
                                    </Text>
                                    <TouchableOpacity
                                        testID="home-retry-button"
                                        accessibilityRole="button"
                                        onPress={() => loadDashboardData()}
                                        style={[
                                            styles.stateBtn,
                                            {
                                                backgroundColor: colors.primary,
                                                minHeight: minTouchHeight,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.stateBtnText,
                                                { color: colors.textOnPrimary },
                                            ]}
                                        >
                                            Tentar novamente
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            {/* ESTADO 3: EMPTY */}
                            {status === 'empty' ? (
                                <View
                                    testID="home-empty-state"
                                    style={[
                                        styles.stateCard,
                                        {
                                            backgroundColor: colors.card,
                                            borderColor: colors.border,
                                            borderRadius: metrics?.cardRadius || 18,
                                        },
                                    ]}
                                >
                                    <Ionicons name="leaf-outline" size={30} color={colors.primary} />
                                    <Text style={[styles.stateTitle, { color: colors.textPrimary }]}>
                                        Sua propriedade está pronta para começar
                                    </Text>
                                    <Text style={[styles.stateDesc, { color: colors.textSecondary }]}>
                                        Cadastre seu primeiro cultivo de morango ou flores para acompanhar alertas de geada, sol muito quente, chuva forte, vento e os indicadores do campo aqui.
                                    </Text>
                                    <TouchableOpacity
                                        testID="home-empty-cta"
                                        accessibilityRole="button"
                                        onPress={() => navigation.navigate('Areas')}
                                        style={[
                                            styles.stateBtn,
                                            {
                                                backgroundColor: colors.primary,
                                                minHeight: minTouchHeight,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.stateBtnText,
                                                { color: colors.textOnPrimary },
                                            ]}
                                        >
                                            Cadastrar primeiro talhão
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            ) : null}

                            {/* ESTADO 2: SUCCESS — CARROSSEL HORIZONTAL TIPO FOLHA */}
                            {status === 'success' ? (
                                <View>
                                    <ScrollView
                                        horizontal
                                        showsHorizontalScrollIndicator={false}
                                        contentContainerStyle={styles.leafTrack}
                                        onScroll={handleCarouselScroll}
                                        scrollEventThrottle={32}
                                        decelerationRate="fast"
                                    >
                                        {summaryCards.map((card) => (
                                            <TouchableOpacity
                                                key={card.id}
                                                testID={`home-leaf-card-${card.id}`}
                                                activeOpacity={0.82}
                                                onPress={card.onPress}
                                                style={[
                                                    styles.leafCard,
                                                    {
                                                        backgroundColor: card.amber
                                                            ? colors.amberCardBg
                                                            : colors.card,
                                                        borderColor: card.amber
                                                            ? colors.amberCardBorder
                                                            : colors.border,
                                                        borderLeftColor: card.amber
                                                            ? colors.warning
                                                            : colors.primary,
                                                        shadowColor: colors.textPrimary,
                                                    },
                                                ]}
                                            >
                                                <View style={styles.leafTop}>
                                                    <View
                                                        style={[
                                                            styles.leafIco,
                                                            {
                                                                backgroundColor: card.amber
                                                                    ? colors.amberBg
                                                                    : colors.trustBg,
                                                            },
                                                        ]}
                                                    >
                                                        <Ionicons
                                                            name={card.icon}
                                                            size={20}
                                                            color={
                                                                card.amber
                                                                    ? colors.warning
                                                                    : colors.primary
                                                            }
                                                        />
                                                    </View>
                                                    <View
                                                        style={[
                                                            styles.leafTag,
                                                            {
                                                                backgroundColor: card.amber
                                                                    ? colors.amberBg
                                                                    : colors.leafTagBg,
                                                            },
                                                        ]}
                                                    >
                                                        <Text
                                                            style={[
                                                                styles.leafTagText,
                                                                {
                                                                    color: card.amber
                                                                        ? colors.warningDeep
                                                                        : colors.primary,
                                                                },
                                                            ]}
                                                        >
                                                            {card.tag}
                                                        </Text>
                                                    </View>
                                                </View>

                                                <View>
                                                    <Text
                                                        style={[
                                                            styles.leafTitle,
                                                            { color: colors.textPrimary },
                                                        ]}
                                                        numberOfLines={1}
                                                    >
                                                        {card.title}
                                                    </Text>
                                                    <Text
                                                        style={[
                                                            styles.leafSub,
                                                            { color: colors.textSecondary },
                                                        ]}
                                                        numberOfLines={2}
                                                    >
                                                        {card.subtitle}
                                                    </Text>
                                                </View>

                                                <View
                                                    style={[
                                                        styles.leafFoot,
                                                        {
                                                            borderTopColor: card.amber
                                                                ? colors.amberBg
                                                                : colors.bgSec,
                                                        },
                                                    ]}
                                                >
                                                    <Text
                                                        style={[
                                                            styles.leafFootText,
                                                            {
                                                                color: card.amber
                                                                    ? colors.warningDeep
                                                                    : colors.primary,
                                                            },
                                                        ]}
                                                    >
                                                        {card.footer}
                                                    </Text>
                                                    <Ionicons
                                                        name="chevron-forward"
                                                        size={14}
                                                        color={
                                                            card.amber
                                                                ? colors.warningDeep
                                                                : colors.primary
                                                        }
                                                    />
                                                </View>
                                            </TouchableOpacity>
                                        ))}
                                    </ScrollView>

                                    {/* PAGINAÇÃO COM DOTS + ARRASTE PARA O LADO */}
                                    <View style={styles.carouselFoot}>
                                        <View style={styles.dotsRow}>
                                            {summaryCards.map((card, idx) => {
                                                const isActiveDot = idx === activeCarouselIdx;
                                                return (
                                                    <View
                                                        key={card.id}
                                                        style={[
                                                            styles.dot,
                                                            isActiveDot ? styles.dotActive : null,
                                                            {
                                                                backgroundColor: isActiveDot
                                                                    ? colors.primary
                                                                    : colors.inputBorder,
                                                            },
                                                        ]}
                                                    />
                                                );
                                            })}
                                        </View>
                                        <View style={styles.swipeHintRow}>
                                            <Text
                                                style={[
                                                    styles.swipeHintText,
                                                    { color: colors.textMuted },
                                                ]}
                                            >
                                                Arraste para o lado ({summaryCards.length})
                                            </Text>
                                            <Ionicons
                                                name="chevron-forward"
                                                size={13}
                                                color={colors.textMuted}
                                            />
                                        </View>
                                    </View>
                                </View>
                            ) : null}
                        </>
                    ) : null}
                </View>
            </ScrollView>

            <BottomDock activeTab="inicio" onSelectTab={handleDockSelect} />

            <SidebarDrawer
                visible={drawerVisible}
                onClose={() => setDrawerVisible(false)}
                navigation={navigation}
            />

            <ServicesSheet
                visible={servicesVisible}
                onClose={() => setServicesVisible(false)}
                onSelectScreen={(screen) => navigation.navigate(screen)}
                onSelectDockTab={handleDockSelect}
            />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingBottom: 112,
    },
    topStrip: {
        paddingHorizontal: 18,
        paddingVertical: 11,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    profileTrigger: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 11,
    },
    avatarCircle: {
        width: 42,
        height: 42,
        borderRadius: 21,
        borderWidth: 2,
        alignItems: 'center',
        justifyContent: 'center',
        shadowOffset: { width: 0, height: 0 },
        shadowOpacity: 0.38,
        shadowRadius: 8,
        elevation: 4,
    },
    avatarText: {
        fontSize: 14.5,
        fontWeight: '800',
    },
    brandRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 7,
    },
    miniLogo: {
        width: 26,
        height: 26,
        borderRadius: 8,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    brandText: {
        fontSize: 18.5,
        fontWeight: '800',
        letterSpacing: 0.2,
    },
    topRightActions: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    syncPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 11,
        paddingVertical: 5,
        borderRadius: 999,
        borderWidth: 1,
    },
    syncDot: {
        width: 7,
        height: 7,
        borderRadius: 3.5,
    },
    syncPillText: {
        fontSize: 11.5,
        fontWeight: '700',
    },
    bellBtn: {
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    bellBadge: {
        position: 'absolute',
        top: 6,
        right: 6,
        minWidth: 17,
        height: 17,
        borderRadius: 8.5,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 3,
    },
    bellBadgeText: {
        fontSize: 10,
        fontWeight: '800',
    },
    subStrip: {
        paddingHorizontal: 18,
        paddingVertical: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 10,
        borderBottomWidth: 1,
    },
    farmTrigger: {
        flex: 1,
        justifyContent: 'center',
    },
    subStripText: {
        fontSize: 12.5,
        fontWeight: '600',
    },
    rolePill: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
    },
    rolePillText: {
        fontSize: 11,
        fontWeight: '700',
    },
    heroSection: {
        paddingHorizontal: 18,
        paddingTop: 18,
        paddingBottom: 40,
        gap: 22,
    },
    weatherBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderWidth: 1,
        borderRadius: 18,
        paddingVertical: 16,
        paddingHorizontal: 15,
        gap: 10,
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.16,
        shadowRadius: 12,
        elevation: 4,
    },
    weatherLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 13,
        flex: 1,
    },
    weatherIco: {
        width: 46,
        height: 46,
        borderRadius: 14,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    weatherTextWrap: {
        flex: 1,
    },
    weatherTemp: {
        fontSize: 18,
        fontWeight: '800',
        letterSpacing: -0.3,
    },
    weatherSub: {
        fontSize: 12,
        fontWeight: '500',
        marginTop: 3,
    },
    alertPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        borderWidth: 1,
        borderRadius: 12,
        paddingVertical: 7,
        paddingHorizontal: 10,
        maxWidth: 132,
    },
    alertPillText: {
        fontSize: 11,
        fontWeight: '800',
    },
    gridLabel: {
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.7,
        marginBottom: 13,
    },
    shortcutGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        rowGap: 18,
    },
    shortcutItem: {
        width: '24%',
        alignItems: 'center',
        gap: 7,
    },
    shortcutCircle: {
        width: 64,
        height: 64,
        borderRadius: 32,
        borderWidth: 1.5,
        alignItems: 'center',
        justifyContent: 'center',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.2,
        shadowRadius: 10,
        elevation: 4,
    },
    shortcutLabel: {
        fontSize: 12,
        fontWeight: '600',
        textAlign: 'center',
    },
    allServicesWrap: {
        alignItems: 'center',
    },
    allServicesBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 7,
        paddingVertical: 9,
        paddingHorizontal: 22,
        borderRadius: 999,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.24,
        shadowRadius: 10,
        elevation: 5,
    },
    allServicesText: {
        fontSize: 13,
        fontWeight: '800',
    },
    bodySheet: {
        flex: 1,
        borderTopLeftRadius: 26,
        borderTopRightRadius: 26,
        marginTop: -18,
        paddingTop: 11,
        paddingBottom: 20,
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.16,
        shadowRadius: 18,
        elevation: 8,
    },
    dragHandle: {
        width: 44,
        height: 4.5,
        borderRadius: 999,
        alignSelf: 'center',
        marginBottom: 12,
    },
    offlineBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginHorizontal: 18,
        marginBottom: 14,
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderRadius: 14,
        borderWidth: 1,
    },
    offlineText: {
        flex: 1,
        fontSize: 13.5,
        fontWeight: '700',
    },
    secHead: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        marginBottom: 13,
    },
    secTitle: {
        fontSize: 16,
        fontWeight: '800',
    },
    hideBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 999,
    },
    financialBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginHorizontal: 18,
        marginBottom: 14,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 16,
        borderWidth: 1,
    },
    financialBannerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        flex: 1,
    },
    financialTextWrap: {
        flex: 1,
    },
    financialTitle: {
        fontSize: 15,
        fontWeight: '800',
    },
    financialSub: {
        fontSize: 12.5,
        fontWeight: '500',
        marginTop: 2,
    },
    hideBtnText: {
        fontSize: 11.5,
        fontWeight: '700',
    },
    skeletonRow: {
        flexDirection: 'row',
        gap: 12,
        paddingHorizontal: 18,
    },
    skeletonCard: {
        flex: 1,
        height: 158,
        borderRadius: 18,
        borderWidth: 1,
    },
    stateCard: {
        marginHorizontal: 18,
        borderWidth: 1,
        padding: 20,
        alignItems: 'center',
        gap: 8,
    },
    stateTitle: {
        fontSize: 16,
        fontWeight: '800',
        textAlign: 'center',
    },
    stateDesc: {
        fontSize: 14,
        lineHeight: 20,
        textAlign: 'center',
    },
    stateBtn: {
        marginTop: 8,
        paddingHorizontal: 22,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stateBtnText: {
        fontSize: 15,
        fontWeight: '800',
    },
    leafTrack: {
        gap: CARD_GAP,
        paddingLeft: 18,
        paddingRight: 18,
        paddingTop: 2,
        paddingBottom: 6,
    },
    leafCard: {
        width: CARD_WIDTH,
        minHeight: 158,
        borderRadius: 18,
        borderWidth: 1,
        borderLeftWidth: 4,
        padding: 14,
        justifyContent: 'space-between',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 10,
        elevation: 2,
    },
    leafTop: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    leafIco: {
        width: 38,
        height: 38,
        borderRadius: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    leafTag: {
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
    },
    leafTagText: {
        fontSize: 10,
        fontWeight: '800',
    },
    leafTitle: {
        fontSize: 15,
        fontWeight: '800',
        lineHeight: 18,
    },
    leafSub: {
        fontSize: 12,
        fontWeight: '600',
        marginTop: 4,
        lineHeight: 15,
    },
    leafFoot: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingTop: 8,
        borderTopWidth: 1,
    },
    leafFootText: {
        fontSize: 11,
        fontWeight: '700',
    },
    carouselFoot: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 18,
        paddingTop: 10,
    },
    dotsRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    dot: {
        width: 6,
        height: 6,
        borderRadius: 3,
    },
    dotActive: {
        width: 20,
        borderRadius: 999,
    },
    swipeHintRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    swipeHintText: {
        fontSize: 11.5,
        fontWeight: '700',
    },
});
