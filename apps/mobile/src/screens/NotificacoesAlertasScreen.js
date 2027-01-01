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
    Modal,
    TextInput,
    ScrollView,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getSupabase } from '../services/supabase';
import { executeQuery, getAlertasAtivos, resolverAlerta } from '../database/database';
import { NotificationService, formatReadReceipt } from '../services/notificationService';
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
    const [sentItems, setSentItems] = useState([]);
    const [localAlerts, setLocalAlerts] = useState([]);
    const [isOffline, setIsOffline] = useState(false);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [markingAll, setMarkingAll] = useState(false);

    // Modal de envio rápido de recado (Agrônomo / Admin)
    const [composeVisible, setComposeVisible] = useState(false);
    const [linkedClients, setLinkedClients] = useState([]);
    const [selectedClientId, setSelectedClientId] = useState(null);
    const [composeTitle, setComposeTitle] = useState('');
    const [composeMessage, setComposeMessage] = useState('');
    const [sendingMsg, setSendingMsg] = useState(false);

    const roleUpper = String(user?.role || '').toUpperCase();
    const canSendMessages = roleUpper === 'AGRONOMO' || roleUpper === 'ADMIN';
    const roleLabel =
        roleUpper === 'AGRONOMO'
            ? 'Agrônomo'
            : roleUpper === 'ADMIN'
                ? 'Admin'
                : 'Produtor';

    const availableFilters = useMemo(
        () =>
            canSendMessages || sentItems.length > 0
                ? [...FILTERS, { id: 'sent', label: 'Enviados' }]
                : FILTERS,
        [canSendMessages, sentItems.length]
    );

    const loadLinkedClients = useCallback(async () => {
        if (!canSendMessages || !user?.id) return;
        const list = [];
        try {
            const supabase = getSupabase();
            if (supabase) {
                const { data: links } = await supabase
                    .from('agronomist_client_links')
                    .select('client_id, status')
                    .eq('agronomist_id', user.id);
                const ids = (links || [])
                    .filter((r) => String(r?.status || '').toUpperCase() === 'ACTIVE' && r?.client_id)
                    .map((r) => r.client_id);
                if (ids.length > 0) {
                    const { data: profs } = await supabase
                        .from('profiles')
                        .select('id, nome_completo, full_name, propriedade_nome')
                        .in('id', ids);
                    (profs || []).forEach((p) => {
                        list.push({
                            id: p.id,
                            name: p.nome_completo || p.full_name || 'Produtor',
                            farm: p.propriedade_nome || '',
                        });
                    });
                }
            }
        } catch {
            // Fallback local abaixo
        }
        if (list.length === 0) {
            try {
                const res = await executeQuery(
                    'SELECT client_id, name, farm FROM agronomist_clients_cache WHERE agronomist_id = ? ORDER BY name ASC',
                    [user.id]
                );
                for (let i = 0; i < (res?.rows?.length || 0); i++) {
                    const row = res.rows.item(i);
                    list.push({ id: row.client_id, name: row.name || 'Produtor', farm: row.farm || '' });
                }
            } catch {
                // Sem cache local
            }
        }
        setLinkedClients(list);
        if (list.length > 0 && !selectedClientId) {
            setSelectedClientId(list[0].id);
        }
    }, [canSendMessages, user?.id, selectedClientId]);

    const loadData = useCallback(async () => {
        try {
            // 1. Alertas locais (SQLite offline-first)
            try {
                const local = await getAlertasAtivos();
                setLocalAlerts(Array.isArray(local) ? local : []);
            } catch {
                setLocalAlerts([]);
            }

            // 2. Cache offline de v2_notifications recebidas
            let cachedCloud = [];
            if (user?.id) {
                try {
                    const resLocal = await executeQuery(
                        `SELECT * FROM v2_notifications
                         WHERE user_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
                         ORDER BY created_at DESC LIMIT 60`,
                        [user.id],
                        { skipAudit: true }
                    );
                    for (let i = 0; i < (resLocal?.rows?.length || 0); i++) {
                        cachedCloud.push(resLocal.rows.item(i));
                    }
                } catch {
                    cachedCloud = [];
                }
            }

            // 3. Notificações da nuvem (Supabase) + cache no SQLite
            const supabase = getSupabase();
            if (!supabase || !user?.id) {
                setIsOffline(true);
                setCloudItems(cachedCloud);
            } else {
                const { data, error } = await supabase
                    .from('v2_notifications')
                    .select('id, user_id, sender_id, title, message, type, category, reference_id, is_read, read_at, link, created_at')
                    .eq('user_id', user.id)
                    .order('created_at', { ascending: false })
                    .limit(60);

                if (error) {
                    setIsOffline(true);
                    setCloudItems(cachedCloud);
                } else {
                    setIsOffline(false);
                    const rows = Array.isArray(data) ? data : [];
                    setCloudItems(rows);
                    for (const remote of rows) {
                        if (!remote?.id) continue;
                        try {
                            await executeQuery(
                                `INSERT OR REPLACE INTO v2_notifications (
                                    id, uuid, user_id, sender_id, title, message, type, category,
                                    reference_id, is_read, read_at, link, created_at, last_updated, sync_status, is_deleted
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
                                [
                                    remote.id,
                                    remote.id,
                                    remote.user_id,
                                    remote.sender_id || null,
                                    remote.title || 'Notificação',
                                    remote.message || '',
                                    remote.type || 'info',
                                    remote.category || 'SYSTEM',
                                    remote.reference_id || null,
                                    remote.is_read ? 1 : 0,
                                    remote.read_at || null,
                                    remote.link || null,
                                    remote.created_at || null,
                                    remote.read_at || remote.created_at || new Date().toISOString(),
                                ],
                                { skipAudit: true }
                            );
                        } catch {
                            // Cache opcional
                        }
                    }
                }
            }

            // 4. Notificações enviadas com recibo de leitura (modelo KrishiVoice)
            if (user?.id) {
                const sent = await NotificationService.getSentNotificationsWithReceipts(user.id);
                setSentItems(Array.isArray(sent) ? sent : []);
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
            loadLinkedClients();
        }, [loadData, loadLinkedClients])
    );

    // Realtime opcional quando online (recebidas + recibos de leitura dos enviados)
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
                (payload) => {
                    if (payload?.eventType === 'INSERT' && payload?.new?.title) {
                        NotificationService.presentLocalNotification(
                            payload.new.title,
                            payload.new.message || '',
                            { screen: payload.new.link || 'NotificacoesAlertas' }
                        );
                    }
                    loadData();
                }
            )
            .on(
                'postgres_changes',
                {
                    event: 'UPDATE',
                    schema: 'public',
                    table: 'v2_notifications',
                    filter: `sender_id=eq.${user.id}`,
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
        () => cloudItems.filter((n) => !n.is_read || Number(n.is_read) === 0).length,
        [cloudItems]
    );
    const totalUnread = unreadCloudCount + localAlerts.length;

    const handleMarkAllRead = async () => {
        if (!user?.id || unreadCloudCount === 0) return;
        setMarkingAll(true);
        try {
            const res = await NotificationService.markAllNotificationsAsRead(user.id);
            setCloudItems((prev) =>
                prev.map((n) => ({ ...n, is_read: true, read_at: res?.read_at || new Date().toISOString() }))
            );
            showToast('Notificações marcadas como lidas.');
        } catch {
            showToast('Não foi possível atualizar agora.');
        } finally {
            setMarkingAll(false);
        }
    };

    const handlePressCloudItem = async (item) => {
        const isAlreadyRead = Boolean(item.is_read) && Number(item.is_read) !== 0;
        if (!isAlreadyRead) {
            const nowIso = new Date().toISOString();
            setCloudItems((prev) =>
                prev.map((n) => (n.id === item.id ? { ...n, is_read: true, read_at: nowIso } : n))
            );
            await NotificationService.markNotificationAsRead(item.id);
        }
        if (item.link && typeof navigation?.navigate === 'function') {
            try {
                navigation.navigate(item.link);
            } catch {
                // Rota opcional
            }
        }
    };

    const handleSendQuickMessage = async () => {
        if (!selectedClientId) {
            showToast('Selecione um produtor vinculado.');
            return;
        }
        if (!composeMessage.trim()) {
            showToast('Escreva uma mensagem antes de enviar.');
            return;
        }
        setSendingMsg(true);
        try {
            const res = await NotificationService.createAndSendNotification({
                recipientId: selectedClientId,
                senderId: user?.id || null,
                title: composeTitle.trim() || 'Recado do Agrônomo',
                message: composeMessage.trim(),
                type: 'info',
                category: 'MESSAGE',
                link: 'NotificacoesAlertas',
            });
            if (res?.success) {
                showToast(res.syncedOnline ? 'Recado enviado ao produtor!' : 'Recado salvo offline e será enviado ao conectar.');
                setComposeTitle('');
                setComposeMessage('');
                setComposeVisible(false);
                setFilter('sent');
                loadData();
            } else {
                showToast(res?.error || 'Não foi possível enviar o recado.');
            }
        } finally {
            setSendingMsg(false);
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
        if (filter === 'sent') {
            return sentItems.map((n) => ({
                key: `sent-${n.id}`,
                source: 'sent',
                id: n.id,
                title: n.title || 'Recado enviado',
                message: n.message || '',
                type: n.type || 'info',
                isRead: Boolean(n.is_read) && Number(n.is_read) !== 0,
                readAt: n.read_at || null,
                dateRaw: n.created_at,
                raw: n,
            }));
        }

        const cloudMapped = cloudItems.map((n) => ({
            key: `cloud-${n.id}`,
            source: 'cloud',
            id: n.id,
            title: n.title || 'Notificação',
            message: n.message || '',
            type: n.type || 'info',
            isRead: Boolean(n.is_read) && Number(n.is_read) !== 0,
            readAt: n.read_at || null,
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
    }, [cloudItems, sentItems, localAlerts, filter]);

    const renderItem = ({ item }) => {
        const meta = getTypeStyle(item.type, isDark);
        const receipt = item.source === 'sent' ? formatReadReceipt({ is_read: item.isRead, read_at: item.readAt }) : null;
        return (
            <TouchableOpacity
                activeOpacity={item.source === 'sent' ? 1 : 0.85}
                onPress={() => {
                    if (item.source === 'sent') return;
                    if (item.source === 'local') handleResolveLocalAlert(item.raw);
                    else handlePressCloudItem(item.raw);
                }}
                style={[
                    styles.card,
                    {
                        backgroundColor: colors.surface,
                        borderColor: item.source === 'sent'
                            ? receipt?.read ? (isDark ? '#1E5631' : '#86EFAC') : (isDark ? '#78350F' : '#FCD34D')
                            : !item.isRead ? meta.border : colors.outline,
                        opacity: item.source === 'cloud' && item.isRead ? 0.72 : 1,
                    },
                ]}
            >
                <View style={[styles.iconBox, { backgroundColor: meta.bg }]}>
                    <Ionicons
                        name={item.source === 'sent' ? (receipt?.read ? 'checkmark-done-outline' : 'paper-plane-outline') : meta.icon}
                        size={22}
                        color={meta.fg}
                    />
                </View>

                <View style={styles.flex}>
                    <View style={styles.cardHeader}>
                        <Text
                            style={[styles.cardTitle, { color: colors.onSurface }]}
                            numberOfLines={2}
                        >
                            {item.title}
                        </Text>
                        {item.source !== 'sent' && !item.isRead && (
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
                        {item.source === 'sent' && receipt ? (
                            <View
                                style={[
                                    styles.receiptPill,
                                    {
                                        backgroundColor: receipt.read
                                            ? (isDark ? '#0F2E1E' : '#DCFCE7')
                                            : (isDark ? '#2E230F' : '#FEF3C7'),
                                    },
                                ]}
                            >
                                <Ionicons
                                    name={receipt.read ? 'checkmark-done-outline' : 'time-outline'}
                                    size={13}
                                    color={receipt.read ? (isDark ? '#4ADE80' : '#166534') : (isDark ? '#FBBF24' : '#92400E')}
                                />
                                <Text
                                    style={[
                                        styles.receiptText,
                                        {
                                            color: receipt.read
                                                ? (isDark ? '#4ADE80' : '#166534')
                                                : (isDark ? '#FBBF24' : '#92400E'),
                                        },
                                    ]}
                                >
                                    {receipt.label}
                                </Text>
                            </View>
                        ) : (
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
                        )}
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
                        {filter === 'sent'
                            ? `${sentItems.length} ${sentItems.length === 1 ? 'recado enviado' : 'recados enviados'}`
                            : `${totalUnread} ${totalUnread === 1 ? 'alerta não lido' : 'alertas não lidos'}`}
                    </Text>
                    <View style={styles.summaryActions}>
                        {canSendMessages ? (
                            <TouchableOpacity
                                onPress={() => setComposeVisible(true)}
                                style={[styles.composeBtn, { backgroundColor: colors.primary }]}
                            >
                                <Ionicons name="add" size={16} color={colors.onPrimary} />
                                <Text style={[styles.composeBtnText, { color: colors.onPrimary }]}>
                                    Novo Recado
                                </Text>
                            </TouchableOpacity>
                        ) : null}
                        {filter !== 'sent' && unreadCloudCount > 0 ? (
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
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    {availableFilters.map((f) => {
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
                </ScrollView>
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

            {/* MODAL NOVO RECADO AO PRODUTOR (AGRÔNOMO / ADMIN) */}
            <Modal
                visible={composeVisible}
                transparent
                animationType="slide"
                onRequestClose={() => setComposeVisible(false)}
            >
                <View style={styles.modalBackdrop}>
                    <View
                        style={[
                            styles.modalSheet,
                            { backgroundColor: colors.surface, borderColor: colors.outline },
                        ]}
                    >
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.onSurface }]}>
                                Novo Recado ao Produtor
                            </Text>
                            <TouchableOpacity onPress={() => setComposeVisible(false)}>
                                <Ionicons name="close" size={24} color={colors.onSurfaceVariant} />
                            </TouchableOpacity>
                        </View>

                        <Text style={[styles.modalLabel, { color: colors.onSurfaceVariant }]}>
                            Produtor vinculado
                        </Text>
                        {linkedClients.length === 0 ? (
                            <Text style={[styles.modalHint, { color: colors.onSurfaceVariant }]}>
                                Nenhum cliente vinculado ativo encontrado.
                            </Text>
                        ) : (
                            <ScrollView
                                horizontal
                                showsHorizontalScrollIndicator={false}
                                contentContainerStyle={styles.clientChipRow}
                            >
                                {linkedClients.map((cli) => {
                                    const active = selectedClientId === cli.id;
                                    return (
                                        <TouchableOpacity
                                            key={cli.id}
                                            onPress={() => setSelectedClientId(cli.id)}
                                            style={[
                                                styles.filterChip,
                                                {
                                                    backgroundColor: active ? colors.primary : colors.background,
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
                                                {cli.name}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </ScrollView>
                        )}

                        <Text style={[styles.modalLabel, { color: colors.onSurfaceVariant }]}>
                            Título (opcional)
                        </Text>
                        <TextInput
                            value={composeTitle}
                            onChangeText={setComposeTitle}
                            placeholder="Ex: Atenção à umidade do solo"
                            placeholderTextColor={colors.onSurfaceVariant}
                            style={[
                                styles.modalInput,
                                {
                                    backgroundColor: colors.background,
                                    borderColor: colors.outline,
                                    color: colors.onSurface,
                                },
                            ]}
                        />

                        <Text style={[styles.modalLabel, { color: colors.onSurfaceVariant }]}>
                            Mensagem *
                        </Text>
                        <TextInput
                            value={composeMessage}
                            onChangeText={setComposeMessage}
                            placeholder="Escreva a orientação ou aviso para o produtor..."
                            placeholderTextColor={colors.onSurfaceVariant}
                            multiline
                            numberOfLines={4}
                            textAlignVertical="top"
                            style={[
                                styles.modalTextArea,
                                {
                                    backgroundColor: colors.background,
                                    borderColor: colors.outline,
                                    color: colors.onSurface,
                                },
                            ]}
                        />

                        <TouchableOpacity
                            onPress={handleSendQuickMessage}
                            disabled={sendingMsg || linkedClients.length === 0}
                            style={[
                                styles.sendBtn,
                                {
                                    backgroundColor: colors.primary,
                                    opacity: sendingMsg || linkedClients.length === 0 ? 0.6 : 1,
                                },
                            ]}
                        >
                            <Ionicons name="paper-plane-outline" size={18} color={colors.onPrimary} />
                            <Text style={[styles.sendBtnText, { color: colors.onPrimary }]}>
                                {sendingMsg ? 'Enviando...' : 'Enviar Recado'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>
            </Modal>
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
        gap: 8,
    },
    summaryActions: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    summaryText: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.4 },
    composeBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 7,
        borderRadius: 999,
    },
    composeBtnText: { fontSize: 12, fontWeight: '800' },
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
    receiptPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
        borderRadius: 999,
    },
    receiptText: { fontSize: 11, fontWeight: '800' },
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
    modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.55)', justifyContent: 'flex-end' },
    modalSheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, borderTopWidth: 1, padding: 20, gap: 10 },
    modalHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 },
    modalTitle: { fontSize: 18, fontWeight: '800' },
    modalLabel: { fontSize: 12, fontWeight: '800', textTransform: 'uppercase', marginTop: 4 },
    modalHint: { fontSize: 13, fontStyle: 'italic' },
    clientChipRow: { flexDirection: 'row', gap: 8, paddingVertical: 4 },
    modalInput: { borderWidth: 1, borderRadius: 12, paddingHorizontal: 12, height: 44, fontSize: 14 },
    modalTextArea: { borderWidth: 1, borderRadius: 12, padding: 12, minHeight: 100, fontSize: 14 },
    sendBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        borderRadius: 14,
        paddingVertical: 14,
        marginTop: 8,
    },
    sendBtnText: { fontSize: 15, fontWeight: '800' },
});
