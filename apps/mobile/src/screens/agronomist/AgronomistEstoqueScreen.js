import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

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
            return <MaterialCommunityIcons name="flask" size={22} color={AGRO_COLORS.info || '#2563EB'} />;
        }
        if (lower.includes('defen') || lower.includes('praga') || lower.includes('fung')) {
            return <MaterialCommunityIcons name="shield-bug" size={22} color={AGRO_COLORS.danger} />;
        }
        if (lower.includes('sem') || lower.includes('mud')) {
            return <Ionicons name="leaf" size={22} color={AGRO_COLORS.primary} />;
        }
        return <Ionicons name="cube-outline" size={22} color={AGRO_COLORS.textSecondary} />;
    };

    return (
        <BaseInternalScreen
            title="Estoque Disponível"
            subtitle={`${clientName || 'Produtor vinculado'} • Somente leitura`}
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            state={loading ? 'loading' : 'success'}
            scrollable
        >
            <AgroCard variant="accent" style={styles.infoBox}>
                <View style={styles.infoRow}>
                    <Ionicons name="eye-outline" size={18} color={AGRO_COLORS.primary} />
                    <Text style={styles.infoText}>
                        Você visualiza apenas as quantidades em estoque do produtor para orientar suas recomendações. Apenas o produtor altera o estoque.
                    </Text>
                </View>
            </AgroCard>

            {estoque.length === 0 ? (
                <AgroStateView
                    state="empty"
                    title="Sem produtos"
                    description="Sem produtos em estoque para este produtor."
                />
            ) : (
                <View style={styles.list}>
                    {estoque.map((item) => (
                        <View key={item.id} style={styles.card}>
                            <View style={styles.cardIconBox}>{getIconByTipo(item.tipo)}</View>
                            <View style={styles.cardBody}>
                                <Text style={styles.itemName}>{item.nome}</Text>
                                <Text style={styles.itemTipo}>{item.tipo}</Text>
                            </View>
                            <View style={styles.cardAction}>
                                <Text style={styles.itemQtd}>{item.quantidade}</Text>
                                <Text style={styles.itemUnd}>{item.unidade}</Text>
                            </View>
                        </View>
                    ))}
                </View>
            )}
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        infoBox: { padding: 14 },
        infoRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
        infoText: { flex: 1, color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
        list: { gap: 12 },
        card: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.surface,
            padding: 15,
            borderRadius: AGRO_RADIUS.card,
            borderWidth: 1,
            borderColor: colors.border,
            gap: 12,
        },
        cardIconBox: {
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: colors.surfaceMuted || colors.primarySoftBg,
            justifyContent: 'center',
            alignItems: 'center',
        },
        cardBody: { flex: 1 },
        itemName: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginBottom: 2 },
        itemTipo: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
        cardAction: { alignItems: 'flex-end', justifyContent: 'center' },
        itemQtd: { fontSize: 20, fontWeight: '900', color: colors.primary },
        itemUnd: { fontSize: 11, color: colors.textMuted, fontWeight: '700' },
    });
