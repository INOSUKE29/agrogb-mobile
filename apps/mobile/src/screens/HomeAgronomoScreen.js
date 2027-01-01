import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Dimensions, StatusBar as RNStatusBar, InteractionManager } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import WeatherWidget from '../components/WeatherWidget';
import { getDashboardAgronomoStats } from '../database/database';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import SidebarAgronomo from '../components/SidebarAgronomo';
import { useTheme } from '../theme/ThemeContext';
import { useAgroColors } from '../design-system';
import { useDashboardData } from '../hooks/useDashboardData';
import { useAuth } from '../context/AuthContext';
import { SyncWorker } from '../services/SyncWorker';

const { width } = Dimensions.get('window');

const AGRONOMO_ATALHOS = [
    { id: "clientes", label: "Clientes", icon: "people-outline", screen: "AgronomistClients", color: "#3B82F6" },
    { id: "visitas", label: "Visitas", icon: "calendar-outline", screen: "Visitas", color: "#F59E0B" },
    { id: "caderno", label: "Caderno", icon: "book-outline", screen: "AgronomistCaderno", color: "#10B981" },
    { id: "talhoes", label: "Talhões", icon: "map-outline", screen: "TalhoesAgronomo", color: "#0D9488" },
    { id: "monitoramento", label: "Monitoramento", icon: "camera-outline", screen: "Monitoramento", color: "#EC4899" },
    { id: "diagnostico", label: "Diagnóstico", icon: "medkit-outline", screen: "Diagnosticos", color: "#D97706" },
    { id: "prescricoes", label: "Prescrições", icon: "receipt-outline", screen: "AgronomistRecommendations", color: "#059669" },
    { id: "biblioteca", label: "Biblioteca", icon: "library-outline", screen: "BibliotecaGlobal", color: "#6366F1" },
    { id: "indicadores", label: "Indicadores", icon: "stats-chart-outline", screen: "ConsultorDashboard", color: "#0284C7" }
];

export default function HomeAgronomoScreen({ navigation }) {
    const { theme } = useTheme();
    const AGRO_COLORS = useAgroColors();
    const { user, role } = useAuth();
    const { data: dashboardData } = useDashboardData();
    const THEME = {
        bg: AGRO_COLORS.bg,
        headerBg: theme?.colors?.headerBg ?? ['#15803D', '#166534'],
        cardBg: AGRO_COLORS.surface,
        textMain: AGRO_COLORS.textPrimary,
        textSub: AGRO_COLORS.textSecondary,
        border: AGRO_COLORS.border,
        surfaceMuted: AGRO_COLORS.surfaceMuted,
        primary: AGRO_COLORS.primary,
    };

    const [stats, setStats] = useState({
        clientesCount: 0,
        recomendacoesPendentes: 0,
        atendimentosHoje: 0,
        pendentes: 0,
        alertasPendentes: 0
    });
    const [drawerVisible, setDrawerVisible] = useState(false);
    const [isReady, setIsReady] = useState(false); 

    const loadStats = async () => {
        const data = await getDashboardAgronomoStats(user?.id || null);
        setStats(data);
    };

    useFocusEffect(useCallback(() => {
        const task = InteractionManager.runAfterInteractions(() => {
            setIsReady(true);
            setTimeout(() => {
                loadStats();
                // Motor offline-first respeitando sigilo financeiro (sem acesso direto ao Supabase)
                SyncWorker?.run?.().catch((err) => {
                    console.warn('[HomeAgronomoScreen] Falha ao acionar SyncWorker:', err?.message || err);
                });
            }, 50);
        });
        return () => task.cancel();
    }, []));

    const screenWidth = Dimensions.get('window').width;
    const numColumns = 3;
    const cardWidth = (screenWidth - 40 - ((numColumns - 1) * 12)) / numColumns;

    return (
        <View style={[styles.container, { backgroundColor: THEME.bg }]}>
            <RNStatusBar barStyle="light-content" backgroundColor={THEME.headerBg[0]} />

            <LinearGradient colors={THEME.headerBg} style={styles.header}>
                <View style={[styles.headerTop, { alignItems: 'flex-start', flexDirection: 'column', width: '100%' }]}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', width: '100%' }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 15 }}>
                            <TouchableOpacity onPress={() => setDrawerVisible(true)} style={styles.profileBtn}>
                                <Ionicons name="menu" size={30} color="#FFF" />
                            </TouchableOpacity>
                            <View>
                                <Text style={styles.salutation}>Olá, {user?.name || 'Consultor'} 👋</Text>
                                <Text style={styles.subSalutation}>Painel do Consultor</Text>
                            </View>
                        </View>
                        <TouchableOpacity 
                            onPress={() => navigation.navigate('Pendencias')} 
                            style={styles.bellBtn}
                        >
                            <Ionicons name={stats.alertasPendentes > 0 ? "notifications" : "notifications-outline"} size={26} color="#FFF" />
                            {stats.alertasPendentes > 0 && (
                                <View style={styles.bellBadge}>
                                    <Text style={styles.bellBadgeText}>{stats.alertasPendentes}</Text>
                                </View>
                            )}
                        </TouchableOpacity>
                    </View>
                    <View style={{ marginTop: 10, width: '100%', flexDirection: 'row', alignItems: 'center' }}>
                        <WeatherWidget compact={true} />
                    </View>
                </View>

            </LinearGradient>

            <View style={styles.content}>
                {isReady ? (
                    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>

                        <View style={[styles.dashPanel, { backgroundColor: THEME.cardBg, borderColor: THEME.border }]}>
                            <Text style={[styles.panelTitle, { color: THEME.textSub }]}>ACOMPANHAMENTO TÉCNICO</Text>
                            
                            <TouchableOpacity
                                style={[styles.listItem, { backgroundColor: THEME.surfaceMuted }]}
                                activeOpacity={0.75}
                                onPress={() => navigation.navigate('AgronomistClients')}
                            >
                                <View style={[styles.listIcon, { backgroundColor: 'rgba(59,130,246,0.14)' }]}><Ionicons name="people" size={20} color="#3B82F6" /></View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.listTitle, { color: THEME.textMain }]}>Clientes para acompanhar</Text>
                                    <Text style={[styles.listSub, { color: THEME.textSub }]}>
                                        {stats.clientesCount > 0
                                            ? `${stats.clientesCount} ${stats.clientesCount === 1 ? 'cliente ativo' : 'clientes ativos'}`
                                            : 'Nenhum cliente vinculado'}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={16} color={THEME.textSub} />
                            </TouchableOpacity>
                            
                            <TouchableOpacity
                                style={[styles.listItem, { backgroundColor: THEME.surfaceMuted }]}
                                activeOpacity={0.75}
                                onPress={() => navigation.navigate('NotificacoesAlertas')}
                            >
                                <View style={[styles.listIcon, { backgroundColor: 'rgba(245,158,11,0.14)' }]}><Ionicons name="warning" size={20} color="#F59E0B" /></View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.listTitle, { color: THEME.textMain }]}>Alertas de Lavoura</Text>
                                    <Text style={[styles.listSub, { color: THEME.textSub }]}>
                                        {stats.alertasPendentes > 0
                                            ? `${stats.alertasPendentes} ${stats.alertasPendentes === 1 ? 'ocorrência' : 'ocorrências'}`
                                            : 'Tudo em dia'}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={16} color={THEME.textSub} />
                            </TouchableOpacity>

                            <TouchableOpacity
                                style={[styles.listItem, { backgroundColor: THEME.surfaceMuted }]}
                                activeOpacity={0.75}
                                onPress={() => navigation.navigate('AgronomistRecommendations')}
                            >
                                <View style={[styles.listIcon, { backgroundColor: 'rgba(16,185,129,0.14)' }]}><Ionicons name="receipt" size={20} color="#10B981" /></View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.listTitle, { color: THEME.textMain }]}>Recomendações Pendentes</Text>
                                    <Text style={[styles.listSub, { color: THEME.textSub }]}>
                                        {stats.recomendacoesPendentes > 0
                                            ? `${stats.recomendacoesPendentes} aguardando envio`
                                            : 'Tudo em dia'}
                                    </Text>
                                </View>
                                <Ionicons name="chevron-forward" size={16} color={THEME.textSub} />
                            </TouchableOpacity>
                        </View>

                        <Text style={[styles.sectionTitle, { color: THEME.textSub, marginTop: 20 }]}>FERRAMENTAS TÉCNICAS</Text>
                        <View style={styles.grid}>
                            {AGRONOMO_ATALHOS.map((item) => (
                                <TouchableOpacity
                                    key={item.id}
                                    style={[styles.card, { width: cardWidth, height: 110, backgroundColor: THEME.cardBg, borderColor: THEME.border }]}
                                    onPress={() => navigation.navigate(item.screen)}
                                    activeOpacity={0.7}
                                >
                                    <View style={[styles.iconCirclePremium, { backgroundColor: THEME.surfaceMuted }]}>
                                        <Ionicons name={item.icon} size={28} color={item.color || THEME.primary} />
                                    </View>
                                    <Text style={[styles.cardTitle, { color: THEME.textMain }]} numberOfLines={1}>{item.label}</Text>
                                </TouchableOpacity>
                            ))}
                        </View>

                        <View style={styles.footer}>
                            <Text style={styles.version}>AgroGB Mobile v8.0 • Premium (Agrônomo)</Text>
                        </View>
                    </ScrollView>
                ) : (
                    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
                        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 20 }}>
                            <View style={[styles.skeletonBlock, { width: '30%', height: 60 }]} />
                            <View style={[styles.skeletonBlock, { width: '30%', height: 60 }]} />
                            <View style={[styles.skeletonBlock, { width: '30%', height: 60 }]} />
                        </View>
                        <View style={[styles.skeletonBlock, { width: '100%', height: 180, marginBottom: 20 }]} />
                        <View style={[styles.skeletonBlock, { width: '45%', height: 110, marginBottom: 10 }]} />
                    </ScrollView>
                )}
            </View>

            <SidebarAgronomo visible={drawerVisible} onClose={() => setDrawerVisible(false)} />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, backgroundColor: '#F3F4F6' },
    header: { paddingHorizontal: 20, paddingTop: 50, paddingBottom: 30, borderBottomLeftRadius: 24, borderBottomRightRadius: 24 },
    headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 25 },
    brand: { fontSize: 22, fontWeight: '900', color: '#FFF', letterSpacing: 0.5 },
    brandPro: { fontSize: 10, backgroundColor: 'rgba(255,255,255,0.2)', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden', color: '#A7F3D0' },
    salutation: { fontSize: 18, color: '#FFFFFF', fontWeight: 'bold' },
    subSalutation: { fontSize: 12, color: '#D1FAE5' },
    profileBtn: { padding: 8, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 12 },
    bellBtn: { padding: 6, position: 'relative' },
    bellBadge: { position: 'absolute', top: 2, right: 4, backgroundColor: '#EF4444', minWidth: 16, height: 16, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
    bellBadgeText: { color: '#FFF', fontSize: 9, fontWeight: 'bold' },

    kpiRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#142233', padding: 15, borderRadius: 16, shadowColor: '#10B981', shadowOpacity: 0.1, shadowRadius: 10, elevation: 5, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
    kpiItem: { flex: 1, alignItems: 'center' },
    kpiLabel: { fontSize: 9, color: '#9CA3AF', fontWeight: '900', marginBottom: 4, letterSpacing: 0.5 },
    kpiValue: { fontSize: 14, color: '#FFF', fontWeight: 'bold' },
    kpiEmoji: { fontSize: 14 },
    unit: { fontSize: 10, color: '#6B7280' },
    vr: { width: 1, height: 25, backgroundColor: 'rgba(255,255,255,0.1)' },

    content: { flex: 1, marginTop: -10 },
    scroll: { padding: 20 },

    alertBar: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#FEF3C7', padding: 12, borderRadius: 12, marginBottom: 20, gap: 10, borderLeftWidth: 4, borderLeftColor: '#F59E0B' },
    alertText: { flex: 1, fontSize: 11, fontWeight: 'bold', color: '#92400E' },

    sectionTitle: { fontSize: 12, fontWeight: '900', color: '#9CA3AF', marginBottom: 15, letterSpacing: 1 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
    card: { borderRadius: 18, padding: 10, alignItems: 'center', justifyContent: 'center', elevation: 2, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
    iconCirclePremium: { width: 50, height: 50, borderRadius: 25, backgroundColor: 'rgba(255,255,255,0.95)', shadowColor: 'rgba(255,255,255,0.20)', shadowOffset: {width: 0, height: 2}, shadowOpacity: 1, shadowRadius: 5, justifyContent: 'center', alignItems: 'center', marginBottom: 8 },
    cardTitle: { fontSize: 11, fontWeight: 'bold', textAlign: 'center' },
    
    dashPanel: { backgroundColor: '#142233', borderRadius: 16, padding: 15, marginBottom: 10, borderWidth: 1, borderColor: 'rgba(255,255,255,0.05)' },
    panelTitle: { fontSize: 11, fontWeight: 'bold', color: '#9CA3AF', marginBottom: 15, letterSpacing: 0.5 },
    listItem: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(255,255,255,0.03)', padding: 12, borderRadius: 12, marginBottom: 8 },
    listIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.05)', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
    listTitle: { color: '#FFF', fontSize: 13, fontWeight: 'bold' },
    listSub: { color: '#9CA3AF', fontSize: 11 },

    badge: { position: 'absolute', top: 5, right: 5, backgroundColor: '#EF4444', minWidth: 18, height: 18, borderRadius: 9, justifyContent: 'center', alignItems: 'center' },
    badgeText: { color: '#FFF', fontSize: 9, fontWeight: 'bold' },

    skeletonBlock: { backgroundColor: 'rgba(150,150,150,0.15)', borderRadius: 12 },

    footer: { marginTop: 40, alignItems: 'center' },
    version: { color: '#D1D5DB', fontSize: 10, fontWeight: 'bold' }
});
