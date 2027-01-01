import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { formatPlantCount } from '../../utils/plantCount';
import AgroStateOverlay from '../../components/common/AgroStateOverlay';

export default function TalhoesAgronomoScreen({ navigation, route }) {
    const { theme } = useTheme();
    const { user } = useAuth();
    const filterClientId = route?.params?.clientId || null;
    const activeColors = theme?.colors || {};
    const isDark = theme?.theme_mode === 'dark';

    const [loading, setLoading] = useState(true);
    const [talhoes, setTalhoes] = useState([]);
    const [hasLinkedClients, setHasLinkedClients] = useState(true);

    const getLinkedClientIds = useCallback(async (agronomistId) => {
        if (!agronomistId) return [];
        const ids = new Set();

        if (supabase) {
            try {
                const { data, error } = await supabase
                    .from('agronomist_client_links')
                    .select('client_id, status')
                    .eq('agronomist_id', agronomistId);
                if (!error && Array.isArray(data)) {
                    data.forEach((row) => {
                        if (String(row?.status || '').toUpperCase() === 'ACTIVE' && row?.client_id) {
                            ids.add(String(row.client_id));
                        }
                    });
                }
            } catch {
                // Usa fallback local abaixo
            }
        }

        if (ids.size === 0) {
            try {
                const localLinks = await executeQuery(
                    `SELECT client_id FROM agronomist_client_links WHERE agronomist_id = ? AND UPPER(COALESCE(status, '')) = 'ACTIVE'`,
                    [agronomistId]
                );
                for (let i = 0; i < (localLinks?.rows?.length || 0); i++) {
                    const cid = localLinks.rows.item(i)?.client_id;
                    if (cid) ids.add(String(cid));
                }
            } catch {
                // Sem vínculos locais
            }
        }

        if (filterClientId) {
            return ids.has(String(filterClientId)) ? [String(filterClientId)] : [];
        }
        return Array.from(ids);
    }, [filterClientId]);

    const loadLinkedTalhoes = useCallback(async () => {
        setLoading(true);
        try {
            const linkedIds = await getLinkedClientIds(user?.id);
            if (linkedIds.length === 0) {
                setHasLinkedClients(false);
                setTalhoes([]);
                return;
            }
            setHasLinkedClients(true);

            let rows = [];
            if (supabase) {
                try {
                    const { data: farmsData } = await supabase
                        .from('farms')
                        .select('id, nome, owner_id')
                        .in('owner_id', linkedIds);

                    const farmMap = new Map();
                    const farmIds = [];
                    (farmsData || []).forEach((fa) => {
                        if (fa?.id) {
                            farmMap.set(String(fa.id), fa.nome || 'Fazenda');
                            farmIds.push(fa.id);
                        }
                    });

                    if (farmIds.length > 0) {
                        const { data: fieldsData, error: fieldsErr } = await supabase
                            .from('fields')
                            .select('id, nome, area, plant_count, farm_id')
                            .in('farm_id', farmIds)
                            .order('nome', { ascending: true });

                        if (!fieldsErr && Array.isArray(fieldsData)) {
                            rows = fieldsData.map((f) => ({
                                field_uuid: String(f.id),
                                field_nome: f.nome || 'Talhão',
                                area: Number(f.area) || 0,
                                plant_count: Number(f.plant_count) || 0,
                                farm_nome: farmMap.get(String(f.farm_id)) || 'Fazenda Vinculada',
                            }));
                        }
                    }
                } catch {
                    rows = [];
                }
            }

            if (rows.length === 0) {
                const placeholders = linkedIds.map(() => '?').join(', ');
                try {
                    const query = `
                        SELECT
                            f.uuid as field_uuid,
                            f.nome as field_nome,
                            f.area,
                            f.plant_count,
                            fa.nome as farm_nome
                        FROM fields f
                        LEFT JOIN farms fa ON f.farm_uuid = fa.uuid
                        WHERE (f.is_deleted = 0 OR f.is_deleted IS NULL)
                          AND (fa.owner_id IN (${placeholders}) OR f.created_by IN (${placeholders}))
                        ORDER BY fa.nome ASC, f.nome ASC
                    `;
                    const res = await executeQuery(query, [...linkedIds, ...linkedIds]);
                    for (let i = 0; i < (res?.rows?.length || 0); i++) {
                        rows.push(res.rows.item(i));
                    }
                } catch {
                    rows = [];
                }
            }

            setTalhoes(rows);
        } catch (e) {
            console.error('Erro ao carregar talhões vinculados:', e);
            setTalhoes([]);
        } finally {
            setLoading(false);
        }
    }, [getLinkedClientIds, user?.id]);

    useEffect(() => {
        const unsubscribe = navigation.addListener('focus', () => {
            loadLinkedTalhoes();
        });
        loadLinkedTalhoes();
        return unsubscribe;
    }, [navigation, loadLinkedTalhoes]);

    const renderItem = ({ item }) => (
        <View style={[styles.card, { backgroundColor: isDark ? 'rgba(255,255,255,0.05)' : '#FFFFFF', borderColor: isDark ? 'rgba(255,255,255,0.1)' : '#E5E7EB' }]}>
            <View style={styles.cardHeader}>
                <View style={styles.iconContainer}>
                    <Ionicons name="map-outline" size={24} color="#10B981" />
                </View>
                <View style={{ flex: 1 }}>
                    <Text style={[styles.fieldTitle, { color: activeColors.text || '#1F2937' }]}>{item.field_nome}</Text>
                    <Text style={[styles.farmName, { color: activeColors.textSub || '#6B7280' }]}>
                        <Ionicons name="home-outline" size={12} /> {item.farm_nome || 'Fazenda Vinculada'}
                    </Text>
                </View>
                <TouchableOpacity
                    style={styles.actionBtn}
                    onPress={() => navigation.navigate('Diagnosticos', { fieldId: item.field_uuid, fieldName: item.field_nome })}
                >
                    <Ionicons name="medkit-outline" size={18} color="#10B981" />
                </TouchableOpacity>
            </View>

            <View style={styles.cardFooter}>
                <View style={styles.infoBadge}>
                    <Ionicons name="expand-outline" size={14} color={activeColors.textSub || '#6B7280'} />
                    <Text style={[styles.infoText, { color: activeColors.textSub || '#6B7280' }]}>
                        {item.area ? `${item.area} ha` : 'Área não informada'}
                    </Text>
                </View>
                <View style={styles.infoBadge}>
                    <Ionicons name="leaf-outline" size={14} color={activeColors.textSub || '#6B7280'} />
                    <Text style={[styles.infoText, { color: activeColors.textSub || '#6B7280' }]}>
                        {formatPlantCount(item.plant_count)}
                    </Text>
                </View>
            </View>
        </View>
    );

    return (
        <View style={[styles.container, { backgroundColor: activeColors.bg || '#F3F4F6' }]}>
            <LinearGradient colors={['#06111C', '#0A1522']} style={styles.header}>
                <View style={styles.headerTop}>
                    <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                        <Ionicons name="arrow-back" size={24} color="#FFF" />
                    </TouchableOpacity>
                    <Text style={styles.headerTitle}>Talhões</Text>
                </View>
            </LinearGradient>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color="#10B981" />
                </View>
            ) : (
                <FlatList
                    data={talhoes}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.field_uuid}
                    contentContainerStyle={talhoes.length === 0 ? { flex: 1 } : styles.list}
                    ListEmptyComponent={
                        <AgroStateOverlay
                            state="empty"
                            message={
                                hasLinkedClients
                                    ? 'Nenhum talhão cadastrado para os clientes vinculados.'
                                    : 'Nenhum cliente vinculado ainda. Vincule um produtor para ver os talhões.'
                            }
                            icon="map-outline"
                        />
                    }
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { paddingBottom: 20, paddingTop: 50, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
    headerTop: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 },
    backBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.1)', alignItems: 'center', justifyContent: 'center' },
    headerTitle: { color: '#FFF', fontSize: 18, fontWeight: '900', marginLeft: 15, letterSpacing: 0.5 },
    list: { padding: 15, paddingBottom: 100 },
    card: {
        borderRadius: 16,
        padding: 16,
        marginBottom: 15,
        borderWidth: 1,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.1,
        shadowRadius: 10,
        elevation: 4,
    },
    cardHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
    iconContainer: { width: 48, height: 48, borderRadius: 12, backgroundColor: 'rgba(16, 185, 129, 0.1)', alignItems: 'center', justifyContent: 'center', marginRight: 15 },
    fieldTitle: { fontSize: 18, fontWeight: 'bold', marginBottom: 4 },
    farmName: { fontSize: 13, fontWeight: '600' },
    actionBtn: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'rgba(16, 185, 129, 0.1)', alignItems: 'center', justifyContent: 'center' },
    cardFooter: { flexDirection: 'row', alignItems: 'center', borderTopWidth: 1, borderTopColor: 'rgba(156, 163, 175, 0.2)', paddingTop: 15, gap: 15 },
    infoBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(156, 163, 175, 0.1)', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 8 },
    infoText: { fontSize: 12, fontWeight: 'bold' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
