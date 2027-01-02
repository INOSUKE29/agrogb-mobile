import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../../context/AuthContext';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { formatPlantCount } from '../../utils/plantCount';
import {
    BaseInternalScreen,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

export default function TalhoesAgronomoScreen({ navigation, route }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { user } = useAuth();
    const filterClientId = route?.params?.clientId || null;

    const [loading, setLoading] = useState(true);
    const [talhoes, setTalhoes] = useState([]);
    const [hasLinkedClients, setHasLinkedClients] = useState(true);

    const getLinkedClientIds = useCallback(
        async (agronomistId) => {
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
        },
        [filterClientId]
    );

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

    const totalHa = useMemo(
        () => talhoes.reduce((sum, t) => sum + (Number(t?.area) || 0), 0),
        [talhoes]
    );

    const renderItem = ({ item }) => (
        <TouchableOpacity
            style={styles.card}
            activeOpacity={0.8}
            onPress={() =>
                navigation.navigate('Diagnosticos', {
                    fieldId: item.field_uuid,
                    fieldName: item.field_nome,
                })
            }
        >
            <View style={styles.cardTop}>
                <View style={styles.cardTitleWrap}>
                    <Text style={styles.fieldTitle}>{item.field_nome}</Text>
                    <Text style={styles.farmName}>
                        {item.farm_nome || 'Fazenda Vinculada'} • {item.area ? `${Number(item.area).toLocaleString('pt-BR')} ha` : 'Área não informada'}
                    </Text>
                </View>
                <View style={styles.areaBadge}>
                    <Text style={styles.areaBadgeText}>Assistido</Text>
                </View>
            </View>

            <View style={styles.cardFooter}>
                <View style={styles.infoRow}>
                    <Ionicons name="leaf-outline" size={14} color={AGRO_COLORS.primary} />
                    <Text style={styles.infoText}>{formatPlantCount(item.plant_count)}</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
            </View>
        </TouchableOpacity>
    );

    return (
        <BaseInternalScreen
            title="Talhões"
            subtitle={`${totalHa.toFixed(1)} ha • ${talhoes.length} talhões assistidos`}
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable={false}
            state={loading ? 'loading' : 'success'}
        >
            <Text style={styles.sectionTitle}>Talhões</Text>

            <FlatList
                data={talhoes}
                renderItem={renderItem}
                keyExtractor={(item) => item.field_uuid}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title="Nenhum talhão encontrado"
                        description={
                            hasLinkedClients
                                ? 'Nenhum talhão cadastrado para os clientes vinculados.'
                                : 'Nenhum cliente vinculado ainda. Vincule um produtor para ver os talhões.'
                        }
                    />
                }
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        sectionTitle: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            textTransform: 'uppercase',
            letterSpacing: 0.8,
        },
        list: {
            paddingBottom: 32,
            gap: 12,
        },
        card: {
            backgroundColor: colors.surface,
            borderRadius: AGRO_RADIUS.card,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 16,
            gap: 12,
        },
        cardTop: {
            flexDirection: 'row',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 10,
        },
        cardTitleWrap: { flex: 1, gap: 3 },
        fieldTitle: {
            fontSize: 16,
            fontWeight: '800',
            color: colors.textPrimary,
        },
        farmName: {
            fontSize: 13,
            fontWeight: '600',
            color: colors.textSecondary,
        },
        areaBadge: {
            backgroundColor: colors.primarySoftBg,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: AGRO_RADIUS.pill,
        },
        areaBadgeText: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.primary,
        },
        cardFooter: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingTop: 10,
        },
        infoRow: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
        },
        infoText: {
            fontSize: 12,
            fontWeight: '700',
            color: colors.textSecondary,
        },
    });
