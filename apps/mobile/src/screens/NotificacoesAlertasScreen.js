import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    RefreshControl,
    Alert,
    StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getSupabase } from '../services/supabase';
import { getAlertasAtivos, resolverAlerta } from '../database/database';
import { showToast } from '../components/ui/Toast';

const FILTERS = [
    { id: 'all', label: 'Todas' },
    { id: 'unread', label: 'Não lidas' },
    { id: 'local', label: 'Alertas locais' },
];

function formatDateTimeBR(raw) {
    if (!raw) return '';
    try {
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) {
            const part = String(raw).split('T')[0];
            const p = part.split('-');
            return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(raw);
        }
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const hour = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        return `${day}/${month} • ${hour}:${min}`;
    } catch {
        return '';
    }
}

function getTypeStyle(type, isDark) {
    const t = String(type || 'info').toLowerCase();
    if (t === 'warning' || t === 'alerta') {
        return {
            icon: 'warning-outline',
            bg: isDark ? '#2E230F' : '#FEF3C7',
            fg: isDark ? '#FBBF24' : '#92400E',
            border: isDark ? '#78350F' : '#FCD34D',
        };
    }
    if (t === 'error' || t === 'critico') {
        return {
            icon: 'alert-circle-outline',
            bg: isDark ? '#3B1518' : '#FEE2E2',
            fg: isDark ? '#FCA5A5' : '#991B1B',
            border: isDark ? '#7F1D1D' : '#FCA5A5',
        };
    }
    if (t === 'success' || t === 'ok') {
        return {
            icon: 'checkmark-circle-outline',
            bg: isDark ? '#0F2E1E' : '#DCFCE7',
            fg: isDark ? '#4ADE80' : '#166534',
            border: isDark ? '#1E5631' : '#86EFAC',
        };
    }
    return {
        icon: 'document-text-outline',
        bg: isDark ? '#132644' : '#E0F2FE',
        fg: isDark ? '#93C5FD' : '#075985',
        border: isDark ? '#1E3A8A' : '#7DD3FC',
    };
}

export default function NotificacoesAlertasScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [filter, setFilter] = useState('all');
    const [cloudItems, setCloudItems] = useState([]);
    const [localAlerts, setLocalAlerts] = useState([]);
    const [isOffline, setIsOffline] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);

    const roleUpper = String(user?.role || '').toUpperCase();
    const roleLabel =
        roleUpper === 'AGRONOMO'
            ? 'Agrônomo'
            : roleUpper === 'ADMIN'
                ? 'Admin'
                : 'Produtor';

    const loadData = useCallback(async () => {
        try {
            // 1. Alertas locais (SQLite offline-first)
            try {
                const local = await getAlertasAtivos();
                setLocalAlerts(Array.isArray(local) ? local : []);
            } catch {
                setLocalAlerts([]);
            }

            // 2. Notificações da nuvem (Supabase)
            const supabase = getSupabase();
            if (!supabase || !user?.id) {
                setIsOffline(true);
                setCloudItems([]);
                return;
            }

            const { data, error } = await supabase
                .from('v2_notifications')
                .select('id, title, message, type, is_read, link, created_at')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .limit(60);

            if (error) {
                setIsOffline(true);
                setCloudItems([]);
            } else {
                setIsOffline(false);
                setCloudItems(Array.isArray(data) ? data : []);
            }
        } catch {
            setIsOffline(true);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user?.id]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    // Realtime opcional quando online
    useEffect(() => {
        const supabase = getSupabase();
        if (!supabase || !user?.id || typeof supabase.channel !== 'function') return;

        const channel = supabase
            .channel(`mobile-notifications-${user.id}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'v2_notifications',
                    filter: `user_id=eq.${user.id}`,
                },
                () => {
                    loadData();
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel?.(channel);
        };
    }, [user?.id, loadData]);

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const unreadCloudCount = useMemo(
        () => cloudItems.filter((n) => !n.is_read).length,
        [cloudItems]
    );
    const totalUnread = unreadCloudCount + localAlerts.length;

    const handleMarkAllRead = async () => {
        const supabase = getSupabase();
        if (!supabase || !user?.id || unreadCloudCount === 0) return;
        setMarkingAll(true);
        try {
            const { error } = await supabase
                .from('v2_notifications')
                .update({ is_read: true })
                .eq('user_id', user.id)
                .eq('is_read', false);
            if (error) throw error;
            setCloudItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
            showToast('Notificações marcadas como lidas.');
        } catch {
            showToast('Não foi possível atualizar agora.');
        } finally {
            setMarkingAll(false);
        }
    };

    const handlePressCloudItem = async (item) => {
        if (item.is_read) return;
        const supabase = getSupabase();
        if (!supabase) return;
        setCloudItems((prev) =>
            prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );
        try {
            await supabase
                .from('v2_notifications')
                .update({ is_read: true })
                .eq('id', item.id);
        } catch {
            // Mantém UX fluida; próximo refresh reconcilia
        }
    };

    const handleResolveLocalAlert = (item) => {
        Alert.alert(
            'Resolver alerta local',
            `Deseja marcar "${item.titulo || item.title || 'Alerta'}" como resolvido?`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Resolver',
                    onPress: async () => {
                        try {
                            await resolverAlerta(item.uuid);
                            setLocalAlerts((prev) => prev.filter((a) => a.uuid !== item.uuid));
                            showToast('Alerta local resolvido.');
                        } catch {
                            showToast('Erro ao resolver alerta.');
                        }
                    },
                },
            ]
        );
    };

    const unifiedList = useMemo(() => {
        const cloudMapped = cloudItems.map((n) => ({
            key: `cloud-${n.id}`,
            source: 'cloud',
            id: n.id,
            title: n.title || 'Notificação',
            message: n.message || '',
            type: n.type || 'info',
            isRead: Boolean(n.is_read),
            dateRaw: n.created_at,
            raw: n,
        }));

        const localMapped = localAlerts.map((a) => ({
            key: `local-${a.uuid}`,
            source: 'local',
            id: a.uuid,
            title: a.titulo || a.tipo || 'Alerta de campo',
            message: a.mensagem || a.descricao || '',
            type: 'warning',
            isRead: false,
            dateRaw: a.data_vencimento || a.created_at || a.last_updated,
            raw: a,
        }));

        if (filter === 'local') return localMapped;
        if (filter === 'unread') {
            return [...localMapped, ...cloudMapped.filter((n) => !n.isRead)];
        }
        return [...localMapped, ...cloudMapped];
    }, [cloudItems, localAlerts, filter]);

    const renderItem = ({ item }) => {
        const meta = getTypeStyle(item.type, isDark);
        return (
            <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                    item.source === 'local'
                        ? handleResolveLocalAlert(item.raw)
                        : handlePressCloudItem(item.raw)
                }
                style={[
                    styles.card,
                    {
                        backgroundColor: colors.surface,
                        borderColor: !item.isRead ? meta.border : colors.outline,
                        opacity: item.isRead ? 0.72 : 1,
                    },
                ]}
            >
                <View style={[styles.iconBox, { backgroundColor: meta.bg }]}>
                    <Ionicons name={meta.icon} size={22} color={meta.fg} />
                </View>

                <View style={styles.flex}>
                    <View style={styles.cardHeader}>
                        <Text
                            style={[styles.cardTitle, { color: colors.onSurface }]}
                            numberOfLines={2}
                        >
                            {item.title}
                        </Text>
                        {!item.isRead && (
                            <View style={[styles.unreadDot, { backgroundColor: colors.primary }]} />
                        )}
                    </View>

                    {item.message ? (
                        <Text style={[styles.cardMsg, { color: colors.onSurfaceVariant }]}>
                            {item.message}
                        </Text>
                    ) : null}

                    <View style={styles.cardFooter}>
                        <Text style={[styles.cardDate, { color: colors.onSurfaceVariant }]}>
                            {formatDateTimeBR(item.dateRaw) || 'Agora'}
                        </Text>
                        <Text
                            style={[
                                styles.sourceTag,
                                {
                                    color:
                                        item.source === 'local' ? meta.fg : colors.primary,
                                },
                            ]}
                        >
                            {item.source === 'local'
                                ? 'Alerta local • Toque para resolver'
                                : item.isRead
                                    ? 'Lida'
                                    : 'Toque para marcar lida'}
                        </Text>
                    </View>
                </View>
            </TouchableOpacity>
        );
    };

    return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" backgroundColor={colors.heroStart} />

            {/* Hero Header */}
            <LinearGradient
                colors={colors.heroGradient}
                style={[styles.hero, { paddingTop: Math.max(insets.top, 16) + 8 }]}
            >
                <View style={styles.heroRow}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Voltar"
                        style={styles.backBtn}
                    >
                        <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={styles.flex}>
                        <Text style={styles.heroTitle}>Notificações</Text>
                        <Text style={styles.heroSubtitle}>Alertas de campo e avisos</Text>
                    </View>
                    <View style={styles.rolePill}>
                        <Text style={styles.rolePillText}>{roleLabel}</Text>
                    </View>
                </View>

                <View style={styles.waveWrap} pointerEvents="none">
                    <Svg viewBox="0 0 412 24" style={styles.waveSvg} preserveAspectRatio="none">
                        <Path
                            d="M0,12 C110,26 290,0 412,14 L412,24 L0,24 Z"
                            fill={colors.background}
                            fillOpacity={0.45}
                        />
                        <Path
                            d="M0,16 C130,28 280,4 412,18 L412,24 L0,24 Z"
                            fill={colors.background}
                        />
                    </Svg>
                </View>
            </LinearGradient>

            <View style={styles.topControls}>
                {isOffline ? (
                    <View
                        style={[
                            styles.offlineBanner,
                            {
                                backgroundColor: isDark ? '#2E230F' : '#FEF3C7',
                                borderColor: isDark ? '#78350F' : '#FCD34D',
                            },
                        ]}
                    >
                        <Ionicons
                            name="cloud-offline-outline"
                            size={16}
                            color={isDark ? '#FBBF24' : '#92400E'}
                        />
                        <Text
                            style={[
                                styles.offlineText,
                                { color: isDark ? '#FBBF24' : '#92400E' },
                            ]}
                        >
                            Modo offline — exibindo alertas locais
                        </Text>
                    </View>
                ) : null}

                <View style={styles.summaryRow}>
                    <Text style={[styles.summaryText, { color: colors.onSurfaceVariant }]}>
                        {totalUnread} {totalUnread === 1 ? 'alerta não lido' : 'alertas não lidos'}
                    </Text>
                    {unreadCloudCount > 0 ? (
                        <TouchableOpacity
                            onPress={handleMarkAllRead}
                            disabled={markingAll}
                            style={styles.markAllBtn}
                        >
                            <Text style={[styles.markAllText, { color: colors.primary }]}>
                                {markingAll ? 'Atualizando...' : 'Marcar como lidas'}
                            </Text>
                        </TouchableOpacity>
                    ) : null}
                </View>

                <View style={styles.filterRow}>
                    {FILTERS.map((f) => {
                        const active = filter === f.id;
                        return (
                            <TouchableOpacity
                                key={f.id}
                                onPress={() => setFilter(f.id)}
                                style={[
                                    styles.filterChip,
                                    {
                                        backgroundColor: active ? colors.primary : colors.surface,
                                        borderColor: active ? colors.primary : colors.outline,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.filterText,
                                        { color: active ? colors.onPrimary : colors.onSurface },
                                    ]}
                                >
                                    {f.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            </View>

            <FlatList
                data={unifiedList}
                keyExtractor={(item) => item.key}
                renderItem={renderItem}
                contentContainerStyle={[
                    styles.listContent,
                    { paddingBottom: Math.max(insets.bottom, 24) + 24 },
                ]}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.primary}
                    />
                }
                ListEmptyComponent={
                    !loading ? (
                        <View
                            style={[
                                styles.emptyBox,
                                { backgroundColor: colors.surface, borderColor: colors.outline },
                            ]}
                        >
                            <Ionicons
                                name="notifications-off-outline"
                                size={36}
                                color={colors.onSurfaceVariant}
                            />
                            <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
                                Nenhuma notificação por aqui
                            </Text>
                            <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant }]}>
                                Quando houver alertas de campo, receituários ou avisos do sistema, eles aparecerão aqui.
                            </Text>
                        </View>
                    ) : null
                }
            />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    flex: { flex: 1 },
    hero: { paddingHorizontal: 16, paddingBottom: 28, position: 'relative' },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    backBtn: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    heroSubtitle: { fontSize: 13, color: '#D1FAE5', marginTop: 1 },
    rolePill: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
    },
    rolePillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
    waveWrap: { position: 'absolute', bottom: 0, left: 0, right: 0 },
    waveSvg: { width: '100%', height: 22 },
    topControls: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
    offlineBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    offlineText: { fontSize: 12.5, fontWeight: '700' },
    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    summaryText: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
    markAllBtn: { minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 },
    markAllText: { fontSize: 13, fontWeight: '700' },
    filterRow: { flexDirection: 'row', gap: 8, paddingBottom: 4 },
    filterChip: {
        minHeight: 40,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    filterText: { fontSize: 12.5, fontWeight: '700' },
    listContent: { paddingHorizontal: 16, paddingTop: 10, gap: 12 },
    card: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 12,
        borderRadius: 16,
        borderWidth: 1,
        padding: 14,
    },
    iconBox: {
        width: 42,
        height: 42,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardTitle: { flex: 1, fontSize: 15, fontWeight: '700' },
    unreadDot: { width: 9, height: 9, borderRadius: 5 },
    cardMsg: { fontSize: 13.5, lineHeight: 19, marginTop: 4 },
    cardFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginTop: 8,
        gap: 8,
    },
    cardDate: { fontSize: 11.5, fontWeight: '600' },
    sourceTag: { fontSize: 11.5, fontWeight: '700' },
    emptyBox: {
        borderRadius: 18,
        borderWidth: 1,
        padding: 28,
        alignItems: 'center',
        gap: 8,
        marginTop: 24,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800' },
    emptyDesc: { fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
});
