import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, Platform, ActivityIndicator } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { useAgroColors } from '../../design-system';

export default function AgronomistEstoqueScreen({ route, navigation }) {
    const { clientId, clientName } = route?.params || {};
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [loading, setLoading] = useState(true);
    const [estoque, setEstoque] = useState([]);

    const fetchStock = useCallback(async () => {
        setLoading(true);
        try {
            if (!clientId) {
                setEstoque([]);
                return;
            }

            let items = [];
            if (supabase) {
                try {
                    const { data: stockData, error: stockErr } = await supabase
                        .from('v2_estoque_atual')
                        .select('uuid, id, produto_uuid, produto_id, produto, quantidade, unidade, categoria, is_deleted')
                        .eq('usuario_id', clientId);

                    if (!stockErr && Array.isArray(stockData)) {
                        const { data: prodData } = await supabase
                            .from('v2_produtos')
                            .select('uuid, id, nome, categoria, unidade_medida, unidade')
                            .or(`user_id.eq.${clientId},is_global.eq.true`);

                        const prodMap = new Map();
                        (prodData || []).forEach((p) => {
                            if (p?.uuid) prodMap.set(String(p.uuid), p);
                            if (p?.id) prodMap.set(String(p.id), p);
                        });

                        items = stockData
                            .filter((row) => !row.is_deleted)
                            .map((row) => {
                                const prodKey = String(row.produto_uuid || row.produto_id || '');
                                const prod = prodMap.get(prodKey) || {};
                                return {
                                    id: String(row.uuid || row.id || prodKey),
                                    nome: prod.nome || row.produto || 'Produto sem nome',
                                    quantidade: Number(row.quantidade) || 0,
                                    unidade: prod.unidade_medida || prod.unidade || row.unidade || 'UN',
                                    tipo: prod.categoria || row.categoria || 'Insumo',
                                };
                            });
                    }
                } catch {
                    items = [];
                }
            }

            if (items.length === 0) {
                try {
                    const res = await executeQuery(
                        `SELECT e.uuid, e.produto_uuid, e.quantidade, p.nome, p.categoria, p.unidade
                         FROM v2_estoque_atual e
                         LEFT JOIN v2_produtos p ON e.produto_uuid = p.uuid
                         WHERE (e.is_deleted = 0 OR e.is_deleted IS NULL)
                           AND e.usuario_id = ?
                         ORDER BY p.nome ASC`,
                        [clientId]
                    );
                    for (let i = 0; i < (res?.rows?.length || 0); i++) {
                        const row = res.rows.item(i);
                        items.push({
                            id: String(row.uuid || row.produto_uuid || i),
                            nome: row.nome || 'Produto sem nome',
                            quantidade: Number(row.quantidade) || 0,
                            unidade: row.unidade || 'UN',
                            tipo: row.categoria || 'Insumo',
                        });
                    }
                } catch {
                    items = [];
                }
            }

            setEstoque(items);
        } catch (e) {
            console.error('Erro ao carregar estoque do produtor:', e);
            setEstoque([]);
        } finally {
            setLoading(false);
        }
    }, [clientId]);

    useEffect(() => {
        fetchStock();
    }, [fetchStock]);

    const getIconByTipo = (tipo) => {
        const lower = String(tipo || '').toLowerCase();
        if (lower.includes('fert') || lower.includes('adub')) {
            return <MaterialCommunityIcons name="flask" size={24} color="#8B5CF6" />;
        }
        if (lower.includes('defen') || lower.includes('praga') || lower.includes('fung')) {
            return <MaterialCommunityIcons name="shield-bug" size={24} color="#EF4444" />;
        }
        if (lower.includes('sem') || lower.includes('mud')) {
            return <Ionicons name="leaf" size={24} color="#10B981" />;
        }
        return <Ionicons name="cube" size={24} color={AGRO_COLORS.textMuted} />;
    };

    return (
        <SafeAreaView style={styles.container}>
            {/* CABEÇALHO */}
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={AGRO_COLORS.textPrimary} />
                </TouchableOpacity>
                <View style={{ flex: 1, marginLeft: 15 }}>
                    <Text style={styles.headerTitle}>Estoque Disponível</Text>
                    <Text style={styles.headerSub}>{clientName || 'Produtor vinculado'}</Text>
                </View>
                <View style={styles.readOnlyBadge}>
                    <Ionicons name="eye" size={14} color={AGRO_COLORS.primary} />
                    <Text style={styles.readOnlyText}>LEITURA</Text>
                </View>
            </View>

            {/* LISTA */}
            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={AGRO_COLORS.primary} />
                    <Text style={styles.loadingText}>Consultando estoque real do produtor...</Text>
                </View>
            ) : (
                <ScrollView contentContainerStyle={styles.content}>
                    <View style={styles.infoBox}>
                        <Ionicons name="information-circle" size={20} color={AGRO_COLORS.primary} />
                        <Text style={styles.infoText}>
                            Você visualiza apenas as quantidades em estoque do produtor para orientar suas recomendações. Apenas o produtor altera o estoque.
                        </Text>
                    </View>

                    {estoque.length === 0 ? (
                        <View style={styles.emptyBox}>
                            <Ionicons name="cube-outline" size={40} color={AGRO_COLORS.textMuted} />
                            <Text style={styles.emptyTitle}>Sem produtos</Text>
                            <Text style={styles.emptyText}>
                                Sem produtos em estoque para este produtor.
                            </Text>
                        </View>
                    ) : (
                        estoque.map((item) => (
                            <View key={item.id} style={styles.card}>
                                <View style={styles.cardIconBox}>
                                    {getIconByTipo(item.tipo)}
                                </View>
                                <View style={styles.cardBody}>
                                    <Text style={styles.itemName}>{item.nome}</Text>
                                    <Text style={styles.itemTipo}>{item.tipo}</Text>
                                </View>
                                <View style={styles.cardAction}>
                                    <Text style={styles.itemQtd}>{item.quantidade}</Text>
                                    <Text style={styles.itemUnd}>{item.unidade}</Text>
                                </View>
                            </View>
                        ))
                    )}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    container: { flex: 1, backgroundColor: AGRO_COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 20,
        paddingTop: Platform.OS === 'android' ? 40 : 20,
        backgroundColor: AGRO_COLORS.surface,
        borderBottomWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    headerSub: { fontSize: 13, color: AGRO_COLORS.textSecondary, fontWeight: '600' },
    readOnlyBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: AGRO_COLORS.primarySoftBg,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: AGRO_COLORS.primarySoftBorder,
    },
    readOnlyText: { color: AGRO_COLORS.primary, fontSize: 10, fontWeight: '900', marginLeft: 4, letterSpacing: 0.5 },
    content: { padding: 20, paddingBottom: 50 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    loadingText: { color: AGRO_COLORS.textSecondary, marginTop: 10, fontSize: 14 },
    infoBox: {
        flexDirection: 'row',
        backgroundColor: AGRO_COLORS.primarySoftBg,
        padding: 15,
        borderRadius: 16,
        marginBottom: 20,
        borderWidth: 1,
        borderColor: AGRO_COLORS.primarySoftBorder,
    },
    infoText: { color: AGRO_COLORS.textPrimary, fontSize: 13, lineHeight: 18, marginLeft: 10, flex: 1 },
    emptyBox: {
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 48,
        paddingHorizontal: 24,
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 12 },
    emptyText: { fontSize: 13, color: AGRO_COLORS.textSecondary, textAlign: 'center', marginTop: 6 },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: AGRO_COLORS.surface,
        padding: 16,
        borderRadius: 20,
        marginBottom: 12,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    cardIconBox: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 15,
    },
    cardBody: { flex: 1 },
    itemName: { fontSize: 15, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginBottom: 4 },
    itemTipo: { fontSize: 12, color: AGRO_COLORS.textSecondary, fontWeight: '600' },
    cardAction: { alignItems: 'flex-end', justifyContent: 'center' },
    itemQtd: { fontSize: 20, fontWeight: '900', color: AGRO_COLORS.primary },
    itemUnd: { fontSize: 12, color: AGRO_COLORS.textSecondary, fontWeight: '700' },
});
