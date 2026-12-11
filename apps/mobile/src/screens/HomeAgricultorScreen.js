import React, { useState } from 'react';
import {
    RefreshControl,
    ScrollView,
    StatusBar,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';

import { SyncWorker } from '../services/SyncWorker';
import PermissionGuard from '../components/common/PermissionGuard';
import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { useWeather } from '../context/WeatherContext';
import { MODULE_ICONS } from '../constants/iconMap';
import SidebarDrawer from '../components/SidebarDrawer';
import BottomDock from '../components/BottomDock';
import ServicesSheet from '../components/ui/ServicesSheet';
import OfflineBanner from '../components/OfflineBanner';
import HomeSummaryCarousel from '../components/home/HomeSummaryCarousel';
import QuickColheitaModal from '../components/QuickColheitaModal';
import {
    getInitials,
    resolveGeneralWeatherAlert,
    useHomeAgricultor,
} from '../hooks/useHomeAgricultor';
import {
    CARD_GAP,
    CARD_WIDTH,
    homeAgricultorStyles as styles,
} from './styles/homeAgricultorStyles';

export { resolveGeneralWeatherAlert };

export default function HomeAgricultorScreen({ navigation }) {
    const { colors, metrics, touchTarget } = useTheme();
    const { user, role } = useAuth();
    const { weather } = useWeather() || {};

    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;

    const {
        canViewFinancial,
        showSyncQueueToUser,
        status,
        errorMessage,
        refreshing,
        isOnline,
        pendingSyncCount,
        farmName,
        stats,
        producerName,
        roleLabel,
        tempValue,
        weatherCondition,
        rainChance,
        windSpeed,
        primaryWeatherAlert,
        pendingBannerText,
        loadDashboardData,
    } = useHomeAgricultor({ user, role, weather });

    const [showSummarySheet, setShowSummarySheet] = useState(true);
    const [activeCarouselIdx, setActiveCarouselIdx] = useState(0);
    const [drawerVisible, setDrawerVisible] = useState(false);
    const [servicesVisible, setServicesVisible] = useState(false);
    const [quickColheitaVisible, setQuickColheitaVisible] = useState(false);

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

                {isOnline ? <OfflineBanner isOnline={isOnline} /> : null}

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
                        accessibilityLabel="Abrir previsão do clima"
                        activeOpacity={0.85}
                        onPress={() => navigation.navigate('Clima')}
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

                    {/* ATALHO ADITIVO: QUICK FORM DE COLHEITA EM 1 PASSO */}
                    <TouchableOpacity
                        testID="home-quick-colheita-button"
                        accessibilityRole="button"
                        accessibilityLabel="Registrar colheita rápida em campo"
                        activeOpacity={0.82}
                        onPress={() => setQuickColheitaVisible(true)}
                        style={[
                            styles.financialBanner,
                            {
                                backgroundColor: colors.card,
                                borderColor: colors.trustBorder,
                                minHeight: minTouchHeight,
                            },
                        ]}
                    >
                        <View style={styles.financialBannerLeft}>
                            <View style={[styles.leafIco, { backgroundColor: colors.trustBg }]}>
                                <Ionicons name="flash-outline" size={20} color={colors.primary} />
                            </View>
                            <View style={styles.financialTextWrap}>
                                <Text style={[styles.financialTitle, { color: colors.textPrimary }]}>
                                    Colheita Rápida em Campo
                                </Text>
                                <Text style={[styles.financialSub, { color: colors.textSecondary }]} numberOfLines={1}>
                                    Registrar em 1 passo, mesmo sem internet
                                </Text>
                            </View>
                        </View>
                        <Ionicons name="add-circle-outline" size={22} color={colors.primary} />
                    </TouchableOpacity>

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
                                <HomeSummaryCarousel
                                    summaryCards={summaryCards}
                                    activeCarouselIdx={activeCarouselIdx}
                                    onCarouselScroll={handleCarouselScroll}
                                    colors={colors}
                                />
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

            <QuickColheitaModal
                visible={quickColheitaVisible}
                onClose={() => setQuickColheitaVisible(false)}
                onSaved={() => loadDashboardData()}
            />
        </SafeAreaView>
    );
}
