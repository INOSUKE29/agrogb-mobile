import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    TextInput,
    Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { useAuth } from '../../context/AuthContext';
import {
    BaseInternalScreen,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

export default function AgronomistClientsScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { user } = useAuth();

    const [searchQuery, setSearchQuery] = useState('');
    const [activeTab, setActiveTab] = useState('ativos');
    const [clients, setClients] = useState([]);
    const [pending, setPending] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadFromLocalCache = useCallback(async (agronomistUid) => {
        try {
            const res = await executeQuery(
                'SELECT * FROM agronomist_clients_cache WHERE agronomist_id = ? ORDER BY name ASC',
                [agronomistUid || '']
            );
            const activeList = [];
            const pendingList = [];
            for (let i = 0; i < (res?.rows?.length || 0); i++) {
                const row = res.rows.item(i);
                const mapped = {
                    id: row.client_id,
                    link_id: row.link_id,
                    name:
                        row.link_type === 'SELF'
                            ? `${row.name || 'Minha Fazenda'} (Própria Fazenda)`
                            : row.name || 'Produtor',
                    phone: row.phone || '',
                    farm: row.farm_name || 'Nenhuma fazenda cadastrada',
                    hectares: Number(row.hectares) || 0,
                    status: row.status || 'ACTIVE',
                    link_type: row.link_type || 'CLIENT',
                    date: row.last_updated ? new Date(row.last_updated).toLocaleDateString('pt-BR') : '',
                };
                if (mapped.status === 'ACTIVE') activeList.push(mapped);
                else if (mapped.status === 'PENDING') pendingList.push(mapped);
            }
            setClients(activeList);
            setPending(pendingList);
        } catch (cacheErr) {
            console.log('[AgronomistClients] Cache offline indisponível:', cacheErr?.message);
        }
    }, []);

    const loadData = useCallback(async () => {
        let uid = user?.id || null;
        try {
            setLoading(true);
            const { data: sessionData } = await supabase.auth.getSession();
            uid = sessionData?.session?.user?.id || uid;
            if (!uid) {
                await loadFromLocalCache(null);
                return;
            }

            const { data: links, error } = await supabase
                .from('agronomist_client_links')
                .select(`
                    id,
                    status,
                    link_type,
                    created_at,
                    client_id,
                    profiles!agronomist_client_links_client_id_fkey(full_name, phone)
                `)
                .eq('agronomist_id', uid);

            if (error) throw error;

            if (links) {
                const activeList = [];
                const pendingList = [];
                const nowIso = new Date().toISOString();

                for (const link of links) {
                    const baseName = link.profiles?.full_name || 'Produtor Sem Nome';
                    const isSelf = link.link_type === 'SELF' || link.client_id === uid;
                    const clientData = {
                        id: link.client_id,
                        link_id: link.id,
                        name: isSelf ? `${baseName} (Própria Fazenda)` : baseName,
                        phone: link.profiles?.phone || '',
                        date: new Date(link.created_at).toLocaleDateString('pt-BR'),
                        status: link.status,
                        link_type: isSelf ? 'SELF' : 'CLIENT',
                        farm: 'Nenhuma fazenda cadastrada',
                        hectares: 0,
                    };

                    if (link.status === 'ACTIVE') {
                        const { data: farms } = await supabase
                            .from('farms')
                            .select('id, name, fields(area, is_deleted)')
                            .eq('owner_id', link.client_id);

                        const activeFarms = Array.isArray(farms) ? farms : [];
                        clientData.farm =
                            activeFarms.length > 0
                                ? activeFarms[0].name || 'Nenhuma fazenda cadastrada'
                                : 'Nenhuma fazenda cadastrada';

                        const totalHectares = activeFarms.reduce((farmSum, farm) => {
                            const farmFields = Array.isArray(farm.fields) ? farm.fields : [];
                            const fieldsSum = farmFields.reduce((fieldSum, field) => {
                                if (field?.is_deleted === 1) return fieldSum;
                                const areaValue = Number(field?.area);
                                return fieldSum + (Number.isFinite(areaValue) && areaValue > 0 ? areaValue : 0);
                            }, 0);
                            return farmSum + fieldsSum;
                        }, 0);

                        clientData.hectares = totalHectares;
                        activeList.push(clientData);
                    } else if (link.status === 'PENDING') {
                        pendingList.push(clientData);
                    }

                    try {
                        await executeQuery(
                            `INSERT OR REPLACE INTO agronomist_clients_cache
                             (client_id, link_id, agronomist_id, name, phone, farm_name, hectares, status, link_type, last_updated)
                             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                            [
                                clientData.id,
                                clientData.link_id,
                                uid,
                                baseName,
                                clientData.phone,
                                clientData.farm,
                                clientData.hectares,
                                clientData.status,
                                clientData.link_type,
                                nowIso,
                            ],
                            { skipAudit: true }
                        );
                    } catch {
                        // Cache local best-effort
                    }
                }

                setClients(activeList);
                setPending(pendingList);
            }
        } catch (error) {
            console.log('[AgronomistClients] Modo offline ativado (usando cache local):', error.message);
            await loadFromLocalCache(uid);
        } finally {
            setLoading(false);
        }
    }, [user?.id, loadFromLocalCache]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const handleAction = async (linkId, action) => {
        if (action === 'accept') {
            Alert.alert(
                'Ativação pelo produtor',
                'O vínculo fica ativo automaticamente quando o produtor aceita seu código de convite no aplicativo.'
            );
            return;
        }
        try {
            setLoading(true);
            const { error } = await supabase
                .from('agronomist_client_links')
                .update({ status: 'REVOKED', approved_at: new Date().toISOString() })
                .eq('id', linkId)
                .eq('agronomist_id', user?.id || '');

            if (error) throw error;

            Alert.alert('Sucesso', 'Solicitação recusada.');
            loadData();
        } catch {
            Alert.alert('Erro', 'Falha ao atualizar o vínculo.');
        } finally {
            setLoading(false);
        }
    };

    const getInitials = (name) => {
        const clean = String(name || 'PR').trim();
        const names = clean.split(/\s+/);
        if (names.length >= 2) return (names[0][0] + names[names.length - 1][0]).toUpperCase();
        return clean.substring(0, 2).toUpperCase();
    };

    const filteredClients = clients.filter(
        (c) =>
            (c.name && c.name.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (c.farm && c.farm.toLowerCase().includes(searchQuery.toLowerCase()))
    );

    const renderClient = ({ item }) => (
        <TouchableOpacity
            style={styles.card}
            activeOpacity={0.78}
            onPress={() => navigation.navigate('AgronomistClientProfile', { client: item })}
        >
            <View style={styles.cardHeader}>
                <View style={styles.avatarCircle}>
                    <Text style={styles.initialsText}>{getInitials(item.farm || item.name)}</Text>
                </View>
                <View style={styles.cardInfo}>
                    <View style={styles.cardTitleRow}>
                        <Text style={styles.farmName} numberOfLines={1}>
                            {item.farm || 'Propriedade Rural'}
                        </Text>
                        <View style={styles.activeBadge}>
                            <Text style={styles.activeBadgeText}>Ativo</Text>
                        </View>
                    </View>
                    <Text style={styles.clientName} numberOfLines={1}>
                        {item.name}
                    </Text>
                    <Text style={styles.farmDetails}>
                        {Number(item.hectares || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha
                        {item.date ? ` • Desde ${item.date}` : ''}
                    </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
            </View>
        </TouchableOpacity>
    );

    const renderPending = ({ item }) => (
        <View style={[styles.card, styles.cardPending]}>
            <View style={styles.cardHeader}>
                <View style={[styles.avatarCircle, styles.avatarPending]}>
                    <Ionicons name="time-outline" size={20} color={AGRO_COLORS.amberDark || AGRO_COLORS.warning} />
                </View>
                <View style={styles.cardInfo}>
                    <View style={styles.cardTitleRow}>
                        <Text style={styles.farmName} numberOfLines={1}>
                            {item.name}
                        </Text>
                        <View style={styles.pendingBadge}>
                            <Text style={styles.pendingBadgeText}>Pendente</Text>
                        </View>
                    </View>
                    <Text style={styles.clientName}>Solicitou vínculo técnico</Text>
                    <Text style={styles.farmDetails}>{item.date}</Text>
                </View>
            </View>
            <View style={styles.pendingActions}>
                <TouchableOpacity
                    style={styles.acceptBtn}
                    onPress={() => handleAction(item.link_id, 'accept')}
                >
                    <Text style={styles.acceptBtnText}>Aceitar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.rejectBtn}
                    onPress={() => handleAction(item.link_id, 'reject')}
                >
                    <Text style={styles.rejectBtnText}>Recusar</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    const listData = activeTab === 'ativos' ? filteredClients : pending;

    return (
        <BaseInternalScreen
            title="Meus Clientes"
            subtitle="Produtores e propriedades vinculadas"
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable={false}
            state={loading ? 'loading' : 'success'}
            rightSlot={
                <TouchableOpacity
                    onPress={loadData}
                    style={styles.refreshBtn}
                    accessibilityLabel="Atualizar clientes"
                >
                    <Ionicons name="refresh" size={18} color="#FFFFFF" />
                </TouchableOpacity>
            }
        >
            {/* BUSCA ALTO CONTRASTE */}
            <View style={styles.searchBox}>
                <Ionicons name="search-outline" size={18} color={AGRO_COLORS.inputPlaceholder} />
                <TextInput
                    style={styles.searchInput}
                    placeholder="Buscar produtor ou fazenda..."
                    placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                    value={searchQuery}
                    onChangeText={setSearchQuery}
                />
                {searchQuery.length > 0 ? (
                    <TouchableOpacity onPress={() => setSearchQuery('')}>
                        <Ionicons name="close-circle" size={18} color={AGRO_COLORS.inputPlaceholder} />
                    </TouchableOpacity>
                ) : null}
            </View>

            {/* ABAS EM PÍLULA */}
            <View style={styles.tabs}>
                <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'ativos' && styles.tabPillActive]}
                    onPress={() => setActiveTab('ativos')}
                >
                    <Text style={[styles.tabText, activeTab === 'ativos' && styles.tabTextActive]}>
                        Ativos ({clients.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'pendentes' && styles.tabPillActive]}
                    onPress={() => setActiveTab('pendentes')}
                >
                    <Text style={[styles.tabText, activeTab === 'pendentes' && styles.tabTextActive]}>
                        Pendentes ({pending.length})
                    </Text>
                </TouchableOpacity>
            </View>

            <FlatList
                data={listData}
                keyExtractor={(item) => String(item.link_id || item.id)}
                initialNumToRender={8}
                maxToRenderPerBatch={10}
                windowSize={5}
                renderItem={activeTab === 'ativos' ? renderClient : renderPending}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title={
                            activeTab === 'ativos'
                                ? 'Nenhum cliente encontrado'
                                : 'Nenhuma solicitação pendente'
                        }
                        description={
                            activeTab === 'ativos'
                                ? 'Compartilhe seu código de convite com um produtor para começar o acompanhamento.'
                                : 'Novas solicitações de vínculo aparecerão aqui.'
                        }
                    />
                }
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        refreshBtn: {
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        searchBox: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.inputBg || '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.borderInput || colors.border,
            borderRadius: AGRO_RADIUS.input,
            paddingHorizontal: 14,
            minHeight: 48,
            gap: 10,
        },
        searchInput: {
            flex: 1,
            fontSize: 15,
            color: colors.inputText || '#0F172A',
        },
        tabs: {
            flexDirection: 'row',
            gap: 10,
        },
        tabPill: {
            flex: 1,
            minHeight: 42,
            borderRadius: AGRO_RADIUS.pill,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
            paddingHorizontal: 12,
        },
        tabPillActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        tabText: {
            fontSize: 13,
            fontWeight: '700',
            color: colors.textSecondary,
        },
        tabTextActive: {
            color: colors.textOnPrimary || '#FFFFFF',
            fontWeight: '800',
        },
        listContent: {
            paddingBottom: 32,
            gap: 12,
        },
        card: {
            backgroundColor: colors.surface,
            borderRadius: AGRO_RADIUS.card,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 15,
        },
        cardPending: {
            borderColor: colors.amberBorder || colors.border,
            borderLeftWidth: 4,
            borderLeftColor: colors.amber || colors.warning,
        },
        cardHeader: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
        },
        avatarCircle: {
            width: 46,
            height: 46,
            borderRadius: 23,
            backgroundColor: colors.primarySoftBg,
            borderWidth: 1,
            borderColor: colors.primarySoftBorder,
            alignItems: 'center',
            justifyContent: 'center',
        },
        avatarPending: {
            backgroundColor: colors.amberSoft || 'rgba(217,119,6,0.14)',
            borderColor: colors.amberBorder || 'rgba(217,119,6,0.3)',
        },
        initialsText: {
            color: colors.primary,
            fontSize: 15,
            fontWeight: '900',
        },
        cardInfo: { flex: 1, gap: 2 },
        cardTitleRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
        },
        farmName: {
            flex: 1,
            fontSize: 15,
            fontWeight: '800',
            color: colors.textPrimary,
        },
        activeBadge: {
            backgroundColor: colors.primarySoftBg,
            paddingHorizontal: 9,
            paddingVertical: 3,
            borderRadius: AGRO_RADIUS.pill,
        },
        activeBadgeText: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.primary,
        },
        pendingBadge: {
            backgroundColor: colors.amberSoft || 'rgba(217,119,6,0.14)',
            paddingHorizontal: 9,
            paddingVertical: 3,
            borderRadius: AGRO_RADIUS.pill,
        },
        pendingBadgeText: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.amberDark || colors.warning,
        },
        clientName: {
            fontSize: 13,
            color: colors.textSecondary,
            fontWeight: '600',
        },
        farmDetails: {
            fontSize: 12,
            color: colors.textMuted,
            fontWeight: '500',
        },
        pendingActions: {
            flexDirection: 'row',
            gap: 10,
            marginTop: 14,
            paddingTop: 12,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        acceptBtn: {
            flex: 1,
            minHeight: 42,
            borderRadius: 12,
            backgroundColor: colors.primarySoftBg,
            borderWidth: 1,
            borderColor: colors.primarySoftBorder,
            alignItems: 'center',
            justifyContent: 'center',
        },
        acceptBtnText: {
            fontSize: 13,
            fontWeight: '800',
            color: colors.primary,
        },
        rejectBtn: {
            flex: 1,
            minHeight: 42,
            borderRadius: 12,
            backgroundColor: colors.dangerBg,
            borderWidth: 1,
            borderColor: colors.dangerBorder,
            alignItems: 'center',
            justifyContent: 'center',
        },
        rejectBtnText: {
            fontSize: 13,
            fontWeight: '800',
            color: colors.danger,
        },
    });
