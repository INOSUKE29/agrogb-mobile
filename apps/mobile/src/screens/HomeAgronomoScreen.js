import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    ScrollView,
    Dimensions,
    StatusBar as RNStatusBar,
    InteractionManager,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import WeatherWidget from '../components/WeatherWidget';
import { getDashboardAgronomoStats } from '../database/database';
import SidebarAgronomo from '../components/SidebarAgronomo';
import { useTheme } from '../theme/ThemeContext';
import { useAgroColors, AGRO_GRADIENTS, AGRO_RADIUS, AgroCard } from '../design-system';
import { useAuth } from '../context/AuthContext';
import { SyncWorker } from '../services/SyncWorker';

const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;

const AGRONOMO_ATALHOS = [
    { id: 'clientes', label: 'Clientes', icon: 'people-outline', screen: 'AgronomistClients', colorKey: 'info' },
    { id: 'visitas', label: 'Visitas', icon: 'calendar-outline', screen: 'Visitas', colorKey: 'warning' },
    { id: 'caderno', label: 'Caderno', icon: 'book-outline', screen: 'AgronomistCaderno', colorKey: 'primary' },
    { id: 'talhoes', label: 'Talhões', icon: 'map-outline', screen: 'TalhoesAgronomo', colorKey: 'primary' },
    { id: 'monitoramento', label: 'Monitoramento', icon: 'camera-outline', screen: 'Monitoramento', colorKey: 'info' },
    { id: 'diagnostico', label: 'Diagnóstico', icon: 'medkit-outline', screen: 'Diagnosticos', colorKey: 'warning' },
    { id: 'prescricoes', label: 'Prescrições', icon: 'receipt-outline', screen: 'AgronomistRecommendations', colorKey: 'primary' },
    { id: 'biblioteca', label: 'Biblioteca', icon: 'library-outline', screen: 'BibliotecaGlobal', colorKey: 'info' },
    { id: 'indicadores', label: 'Indicadores', icon: 'stats-chart-outline', screen: 'ConsultorDashboard', colorKey: 'primary' },
];

export default function HomeAgronomoScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { isDark } = useTheme();
    const AGRO_COLORS = useAgroColors();
    const { user } = useAuth();
    const styles = useMemo(() => createStyles(AGRO_COLORS, isDark), [AGRO_COLORS, isDark]);

    const [stats, setStats] = useState({
        clientesCount: 0,
        recomendacoesPendentes: 0,
        atendimentosHoje: 0,
        pendentes: 0,
        alertasPendentes: 0,
    });
    const [drawerVisible, setDrawerVisible] = useState(false);
    const [isReady, setIsReady] = useState(false);

    const loadStats = useCallback(async () => {
        const data = await getDashboardAgronomoStats(user?.id || null);
        if (data) setStats(data);
    }, [user?.id]);

    useFocusEffect(
        useCallback(() => {
            const task = InteractionManager.runAfterInteractions(() => {
                setIsReady(true);
                setTimeout(() => {
                    loadStats();
                    SyncWorker?.run?.().catch((err) => {
                        console.warn('[HomeAgronomoScreen] Falha ao acionar SyncWorker:', err?.message || err);
                    });
                }, 50);
            });
            return () => task.cancel();
        }, [loadStats])
    );

    const screenWidth = Dimensions.get('window').width;
    const numColumns = 3;
    const cardWidth = Math.floor((screenWidth - 32 - (numColumns - 1) * 10) / numColumns);

    const resolveTileTone = (colorKey) => {
        if (colorKey === 'info') {
            return { color: AGRO_COLORS.info || '#0284C7', bg: AGRO_COLORS.infoBg || 'rgba(2,132,199,0.12)' };
        }
        if (colorKey === 'warning') {
            return { color: AGRO_COLORS.amberDark || '#D97706', bg: AGRO_COLORS.amberSoft || 'rgba(217,119,6,0.12)' };
        }
        return { color: AGRO_COLORS.primary, bg: AGRO_COLORS.primarySoftBg || 'rgba(21,128,61,0.12)' };
    };

    return (
        <View style={styles.container}>
            <RNStatusBar barStyle="light-content" backgroundColor={AGRO_COLORS.forestDark} />

            {/* HERO HEADER VERDE-FLORESTA COM ONDA SVG DUPLA (PADRÃO STITCH) */}
            <LinearGradient
                colors={AGRO_GRADIENTS.hero}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.85, y: 1 }}
                style={[styles.header, { paddingTop: Math.max(insets.top, 14) + 10 }]}
            >
                <View style={styles.headerRow}>
                    <TouchableOpacity
                        onPress={() => setDrawerVisible(true)}
                        style={styles.iconBtn}
                        accessibilityRole="button"
                        accessibilityLabel="Abrir menu lateral do agrônomo"
                    >
                        <Ionicons name="menu" size={24} color="#FFFFFF" />
                    </TouchableOpacity>

                    <View style={styles.titleBlock}>
                        <Text style={styles.salutation} numberOfLines={1}>
                            Olá, {user?.name || 'Consultor'}
                        </Text>
                        <Text style={styles.subSalutation} numberOfLines={1}>
                            Painel do Consultor
                        </Text>
                    </View>

                    <View style={styles.headerRight}>
                        <View style={styles.roleBadge}>
                            <Text style={styles.roleBadgeText}>Agrônomo</Text>
                        </View>
                        <TouchableOpacity
                            onPress={() => navigation.navigate('NotificacoesAlertas')}
                            style={styles.bellBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Ver alertas e notificações"
                        >
                            <Ionicons
                                name={stats.alertasPendentes > 0 ? 'notifications' : 'notifications-outline'}
                                size={22}
                                color="#FFFFFF"
                            />
                            {stats.alertasPendentes > 0 ? (
                                <View style={styles.bellBadge}>
                                    <Text style={styles.bellBadgeText}>{stats.alertasPendentes}</Text>
                                </View>
                            ) : null}
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.weatherWrap}>
                    <WeatherWidget compact={true} />
                </View>

                <View pointerEvents="none" style={styles.waveWrap}>
                    <Svg width="100%" height={26} viewBox="0 0 412 26" preserveAspectRatio="none">
                        <Path
                            d="M0,12 C120,28 280,-4 412,14 L412,26 L0,26 Z"
                            fill="rgba(255,255,255,0.14)"
                        />
                        <Path
                            d="M0,17 C140,2 300,28 412,12 L412,26 L0,26 Z"
                            fill={AGRO_COLORS.background}
                        />
                    </Svg>
                </View>
            </LinearGradient>

            <View style={styles.content}>
                {isReady ? (
                    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                        {/* RESUMO RÁPIDO 2x2 (STITCH PAINEL DO AGRÔNOMO — SIGILO FINANCEIRO) */}
                        <View style={styles.kpiGrid}>
                            <TouchableOpacity
                                style={styles.kpiCard}
                                activeOpacity={0.82}
                                onPress={() => navigation.navigate('AgronomistClients')}
                            >
                                <View style={[styles.kpiIconBox, { backgroundColor: AGRO_COLORS.infoBg || 'rgba(2,132,199,0.12)' }]}>
                                    <Ionicons name="people-outline" size={20} color={AGRO_COLORS.info || '#0284C7'} />
                                </View>
                                <Text style={styles.kpiValue}>{stats.clientesCount}</Text>
                                <Text style={styles.kpiLabel}>Clientes ativos</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.kpiCard}
                                activeOpacity={0.82}
                                onPress={() => navigation.navigate('Visitas')}
                            >
                                <View style={[styles.kpiIconBox, { backgroundColor: AGRO_COLORS.amberSoft || 'rgba(217,119,6,0.12)' }]}>
                                    <Ionicons name="calendar-outline" size={20} color={AGRO_COLORS.amberDark || '#D97706'} />
                                </View>
                                <Text style={styles.kpiValue}>{stats.atendimentosHoje}</Text>
                                <Text style={styles.kpiLabel}>Visitas hoje</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.kpiCard}
                                activeOpacity={0.82}
                                onPress={() => navigation.navigate('AgronomistRecommendations')}
                            >
                                <View style={[styles.kpiIconBox, { backgroundColor: AGRO_COLORS.primarySoftBg }]}>
                                    <Ionicons name="document-text-outline" size={20} color={AGRO_COLORS.primary} />
                                </View>
                                <Text style={styles.kpiValue}>{stats.recomendacoesPendentes}</Text>
                                <Text style={styles.kpiLabel}>Receitas pendentes</Text>
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.kpiCard}
                                activeOpacity={0.82}
                                onPress={() => navigation.navigate('NotificacoesAlertas')}
                            >
                                <View style={[styles.kpiIconBox, { backgroundColor: AGRO_COLORS.dangerBg || 'rgba(220,38,38,0.12)' }]}>
                                    <Ionicons name="alert-circle-outline" size={20} color={AGRO_COLORS.danger || '#DC2626'} />
                                </View>
                                <Text style={styles.kpiValue}>{stats.alertasPendentes}</Text>
                                <Text style={styles.kpiLabel}>Alertas abertos</Text>
                            </TouchableOpacity>
                        </View>

                        {/* ACOMPANHAMENTO TÉCNICO */}
                        <AgroCard variant="accent" style={styles.dashPanel}>
                            <Text style={styles.panelTitle}>ACOMPANHAMENTO TÉCNICO</Text>

                            <TouchableOpacity
                                style={styles.listItem}
                                activeOpacity={0.75}
                                onPress={() => navigation.navigate('AgronomistClients')}
                            >
                                <View style={[styles.listIcon, { backgroundColor: AGRO_COLORS.infoBg || 'rgba(2,132,199,0.12)' }]}>
                                    <Ionicons name="people" size={18} color={AGRO_COLORS.info || '#0284C7'} />
                                </View>
                                <View style={styles.listTextWrap}>
                                    <Text style={styles.listTitle}>Clientes para acompanhar</Text>
                                    <Text style={styles.listSub}>
                                        {stats.clientesCount > 0
                                            ? `${stats.clientesCount} ${stats.clientesCount === 1 ? 'cliente ativo' : 'clientes ativos'}`
                                            : 'Nenhum cliente vinculado'}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={styles.listItem}
                                activeOpacity={0.75}
                                onPress={() => navigation.navigate('NotificacoesAlertas')}
                            >
                                <View style={[styles.listIcon, { backgroundColor: AGRO_COLORS.amberSoft || 'rgba(217,119,6,0.12)' }]}>
                                    <Ionicons name="warning" size={18} color={AGRO_COLORS.amberDark || '#D97706'} />
                                </View>
                                <View style={styles.listTextWrap}>
                                    <Text style={styles.listTitle}>Alertas de Lavoura</Text>
                                    <Text style={styles.listSub}>
                                        {stats.alertasPendentes > 0
                                            ? `${stats.alertasPendentes} ${stats.alertasPendentes === 1 ? 'ocorrência' : 'ocorrências'}`
                                            : 'Tudo em dia'}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.listItem, styles.listItemLast]}
                                activeOpacity={0.75}
                                onPress={() => navigation.navigate('AgronomistRecommendations')}
                            >
                                <View style={[styles.listIcon, { backgroundColor: AGRO_COLORS.primarySoftBg }]}>
                                    <Ionicons name="receipt" size={18} color={AGRO_COLORS.primary} />
                                </View>
                                <View style={styles.listTextWrap}>
                                    <Text style={styles.listTitle}>Recomendações Pendentes</Text>
                                    <Text style={styles.listSub}>
                                        {stats.recomendacoesPendentes > 0
                                            ? `${stats.recomendacoesPendentes} aguardando envio`
                                            : 'Tudo em dia'}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                            </TouchableOpacity>
                        </AgroCard>

                        {/* FERRAMENTAS TÉCNICAS (GRID 3×3) */}
                        <Text style={styles.sectionTitle}>FERRAMENTAS TÉCNICAS</Text>
                        <View style={styles.grid}>
                            {AGRONOMO_ATALHOS.map((item) => {
                                const tone = resolveTileTone(item.colorKey);
                                return (
                                    <TouchableOpacity
                                        key={item.id}
                                        style={[styles.tileCard, { width: cardWidth }]}
                                        onPress={() => navigation.navigate(item.screen)}
                                        activeOpacity={0.75}
                                    >
                                        <View style={[styles.tileIconBox, { backgroundColor: tone.bg }]}>
                                            <Ionicons name={item.icon} size={24} color={tone.color} />
                                        </View>
                                        <Text style={styles.tileTitle} numberOfLines={1}>
                                            {item.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </View>

                        <View style={styles.footer}>
                            <Text style={styles.version}>AgroGB Mobile {APP_VERSION} • Agrônomo</Text>
                        </View>
                    </ScrollView>
                ) : (
                    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                        <View style={styles.skeletonRow}>
                            <View style={[styles.skeletonBlock, styles.skeletonHalf]} />
                            <View style={[styles.skeletonBlock, styles.skeletonHalf]} />
                        </View>
                        <View style={[styles.skeletonBlock, styles.skeletonPanel]} />
                    </ScrollView>
                )}
            </View>

            <SidebarAgronomo visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
        </View>
    );
}

const createStyles = (colors, isDark) =>
    StyleSheet.create({
        container: { flex: 1, backgroundColor: colors.background },
        header: {
            paddingHorizontal: 16,
            paddingBottom: 38,
            position: 'relative',
            overflow: 'hidden',
        },
        headerRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 10,
        },
        iconBtn: {
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: 'rgba(255,255,255,0.14)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        titleBlock: { flex: 1 },
        salutation: { fontSize: 19, color: '#FFFFFF', fontWeight: '800' },
        subSalutation: { fontSize: 12, color: '#DCFCE7', fontWeight: '600', marginTop: 1 },
        headerRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
        roleBadge: {
            backgroundColor: 'rgba(255,255,255,0.16)',
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: AGRO_RADIUS.pill,
        },
        roleBadgeText: { fontSize: 11, fontWeight: '700', color: '#DCFCE7' },
        bellBtn: {
            width: 40,
            height: 40,
            borderRadius: 12,
            backgroundColor: 'rgba(255,255,255,0.14)',
            alignItems: 'center',
            justifyContent: 'center',
            position: 'relative',
        },
        bellBadge: {
            position: 'absolute',
            top: 4,
            right: 4,
            backgroundColor: '#EF4444',
            minWidth: 16,
            height: 16,
            borderRadius: 8,
            justifyContent: 'center',
            alignItems: 'center',
            paddingHorizontal: 3,
        },
        bellBadgeText: { color: '#FFFFFF', fontSize: 9, fontWeight: '800' },
        weatherWrap: { marginTop: 12, width: '100%' },
        waveWrap: { position: 'absolute', bottom: -1, left: 0, right: 0, height: 26 },
        content: { flex: 1 },
        scroll: { padding: 16, paddingBottom: 36, gap: 14 },
        kpiGrid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            rowGap: 10,
        },
        kpiCard: {
            width: '48.5%',
            backgroundColor: colors.surface,
            borderRadius: 18,
            padding: 14,
            borderWidth: 1,
            borderColor: colors.border,
            gap: 6,
        },
        kpiIconBox: {
            width: 38,
            height: 38,
            borderRadius: 11,
            alignItems: 'center',
            justifyContent: 'center',
        },
        kpiValue: {
            fontSize: 26,
            fontWeight: '900',
            color: colors.textPrimary,
            marginTop: 2,
        },
        kpiLabel: {
            fontSize: 12,
            fontWeight: '700',
            color: colors.textSecondary,
        },
        dashPanel: { gap: 4 },
        panelTitle: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            letterSpacing: 0.7,
            marginBottom: 8,
        },
        listItem: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 11,
            borderBottomWidth: 1,
            borderBottomColor: colors.border,
            gap: 12,
        },
        listItemLast: { borderBottomWidth: 0, paddingBottom: 2 },
        listIcon: {
            width: 36,
            height: 36,
            borderRadius: 10,
            alignItems: 'center',
            justifyContent: 'center',
        },
        listTextWrap: { flex: 1 },
        listTitle: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
        listSub: { fontSize: 12, fontWeight: '500', color: colors.textSecondary, marginTop: 1 },
        sectionTitle: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            letterSpacing: 0.8,
            marginTop: 4,
        },
        grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
        tileCard: {
            height: 104,
            backgroundColor: colors.surface,
            borderRadius: 18,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 10,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
        },
        tileIconBox: {
            width: 44,
            height: 44,
            borderRadius: 13,
            alignItems: 'center',
            justifyContent: 'center',
        },
        tileTitle: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, textAlign: 'center' },
        skeletonRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 10 },
        skeletonBlock: {
            backgroundColor: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(15,23,42,0.06)',
            borderRadius: 16,
        },
        skeletonHalf: { flex: 1, height: 100 },
        skeletonPanel: { width: '100%', height: 180 },
        footer: { marginTop: 14, alignItems: 'center' },
        version: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
    });
