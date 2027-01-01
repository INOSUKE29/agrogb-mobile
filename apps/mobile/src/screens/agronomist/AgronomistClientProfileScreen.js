import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { formatPlantCount } from '../../utils/plantCount';
import { useAgroColors } from '../../design-system';

export default function AgronomistClientProfileScreen({ route, navigation }) {
    const { client } = route?.params || {};
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const clientId = client?.id || null;

    const [summary, setSummary] = useState({
        estoqueItens: 0,
        producaoKg: 0,
        areaHa: 0,
        plantasTotal: 0,
    });

    // Ferramentas REAIS da visita — zero "em construção", zero dados financeiros (R$)
    const TOOLS = [
        { id: 'Caderno', label: 'Caderno c/ Foto', icon: 'book-outline', route: 'AgronomistCaderno' },
        { id: 'Visitas', label: 'Visitas', icon: 'calendar-outline', route: 'Visitas' },
        { id: 'Talhoes', label: 'Talhões', icon: 'grid-outline', route: 'TalhoesAgronomo' },
        { id: 'Culturas', label: 'Culturas', icon: 'leaf-outline', route: 'Culturas' },
        { id: 'Aplicacoes', label: 'Aplicações', icon: 'water-outline', route: 'HistoricoAplicacoes' },
        { id: 'Estoque', label: 'Estoque', icon: 'cube-outline', route: 'AgronomistEstoque' },
        { id: 'Recomendacoes', label: 'Recomendações', icon: 'flask-outline', route: 'AgronomistRecommendations' },
        { id: 'NovaReceita', label: 'Nova Receita', icon: 'add-circle-outline', route: 'CreateRecommendation' },
    ];

    useEffect(() => {
        if (!clientId) return;
        const loadLimitedSummary = async () => {
            let estoqueItens = 0;
            let producaoKg = 0;
            let areaHa = 0;
            let plantasTotal = 0;

            try {
                if (supabase) {
                    const { count: stockCount } = await supabase
                        .from('v2_estoque_atual')
                        .select('uuid', { count: 'exact', head: true })
                        .eq('usuario_id', clientId);
                    estoqueItens = Number(stockCount || 0);

                    const { data: farms } = await supabase
                        .from('farms')
                        .select('id')
                        .eq('owner_id', clientId);
                    const farmIds = (farms || []).map((f) => f.id).filter(Boolean);
                    if (farmIds.length > 0) {
                        const { data: fields } = await supabase
                            .from('fields')
                            .select('area, plant_count')
                            .in('farm_id', farmIds);
                        (fields || []).forEach((fi) => {
                            areaHa += Number(fi?.area || 0);
                            plantasTotal += Number(fi?.plant_count || 0);
                        });
                    }
                }
            } catch {
                // Usa fallback local abaixo
            }

            try {
                const resCol = await executeQuery(
                    `SELECT COALESCE(SUM(quantidade), 0) as total FROM colheitas WHERE (usuario_id = ? OR usuario_id IS NULL) AND (is_deleted = 0 OR is_deleted IS NULL)`,
                    [clientId]
                );
                producaoKg = Number(resCol?.rows?.item?.(0)?.total || 0);
            } catch {
                producaoKg = 0;
            }

            setSummary({ estoqueItens, producaoKg, areaHa, plantasTotal });
        };
        loadLimitedSummary();
    }, [clientId]);

    const getInitials = (name) => {
        if (!name) return '??';
        const names = String(name).trim().split(' ');
        if (names.length >= 2) return (names[0][0] + names[names.length - 1][0]).toUpperCase();
        return String(name).substring(0, 2).toUpperCase();
    };

    const handlePress = (tool) => {
        navigation.navigate(tool.route, {
            clientId: client?.id,
            clientName: client?.name,
            farmName: client?.farm,
        });
    };

    const sinceLabel = client?.date ? `Cliente desde ${client.date}` : 'Vínculo ativo';

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={AGRO_COLORS.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Perfil do Cliente</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                {/* CARD DE PERFIL */}
                <View style={styles.profileCard}>
                    <View style={styles.avatarBox}>
                        <Text style={styles.avatarText}>{getInitials(client?.farm || client?.name)}</Text>
                    </View>
                    <View style={styles.profileInfo}>
                        <Text style={styles.farmName}>{client?.farm || 'Propriedade Rural'}</Text>
                        <Text style={styles.clientName}>{client?.name || 'Produtor vinculado'}</Text>
                        <Text style={styles.clientSince}>{sinceLabel}</Text>
                    </View>
                </View>

                {/* RESUMO LIMITADO (ZERO FINANCEIRO) */}
                <Text style={styles.sectionTitle}>RESUMO TÉCNICO</Text>
                <View style={styles.summaryGrid}>
                    <View style={styles.summaryCard}>
                        <Text style={styles.summaryVal}>{summary.estoqueItens}</Text>
                        <Text style={styles.summaryLabel}>Itens em Estoque</Text>
                    </View>
                    <View style={styles.summaryCard}>
                        <Text style={styles.summaryVal}>{summary.producaoKg.toLocaleString('pt-BR')} kg</Text>
                        <Text style={styles.summaryLabel}>Produção Colhida</Text>
                    </View>
                    <View style={styles.summaryCard}>
                        <Text style={styles.summaryVal}>{summary.areaHa.toFixed(1)} ha</Text>
                        <Text style={styles.summaryLabel}>Área Plantada</Text>
                    </View>
                    <View style={styles.summaryCard}>
                        <Text style={styles.summaryVal}>{formatPlantCount(summary.plantasTotal)}</Text>
                        <Text style={styles.summaryLabel}>Plantas</Text>
                    </View>
                </View>

                {/* GRID DE FERRAMENTAS REAIS */}
                <Text style={styles.sectionTitle}>FERRAMENTAS DA VISITA</Text>
                <View style={styles.grid}>
                    {TOOLS.map((tool) => (
                        <TouchableOpacity
                            key={tool.id}
                            style={styles.gridItem}
                            activeOpacity={0.75}
                            onPress={() => handlePress(tool)}
                        >
                            <View style={styles.iconWrapper}>
                                <Ionicons name={tool.icon} size={26} color={AGRO_COLORS.primary} />
                            </View>
                            <Text style={styles.itemLabel}>{tool.label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    container: { flex: 1, backgroundColor: AGRO_COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 20,
        paddingTop: Platform.OS === 'android' ? 40 : 20,
        backgroundColor: AGRO_COLORS.surface,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.border,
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
    content: { padding: 20, paddingBottom: 50 },
    profileCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: AGRO_COLORS.surface,
        padding: 18,
        borderRadius: 20,
        marginBottom: 22,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    avatarBox: {
        width: 58,
        height: 58,
        borderRadius: 29,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 15,
        borderWidth: 2,
        borderColor: AGRO_COLORS.primary,
    },
    avatarText: { color: AGRO_COLORS.primary, fontSize: 20, fontWeight: '900' },
    profileInfo: { flex: 1 },
    farmName: { color: AGRO_COLORS.textPrimary, fontSize: 18, fontWeight: '800', marginBottom: 4 },
    clientName: { color: AGRO_COLORS.textSecondary, fontSize: 14, fontWeight: '600', marginBottom: 2 },
    clientSince: { color: AGRO_COLORS.textMuted, fontSize: 12, fontWeight: '500' },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.textMuted,
        letterSpacing: 0.8,
        marginBottom: 12,
    },
    summaryGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        marginBottom: 20,
    },
    summaryCard: {
        width: '48.5%',
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: 14,
        padding: 14,
        marginBottom: 10,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    summaryVal: { fontSize: 16, fontWeight: '900', color: AGRO_COLORS.textPrimary },
    summaryLabel: { fontSize: 11, fontWeight: '700', color: AGRO_COLORS.textSecondary, marginTop: 4 },
    grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
    gridItem: {
        width: '48.5%',
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: 16,
        paddingVertical: 18,
        paddingHorizontal: 10,
        alignItems: 'center',
        marginBottom: 12,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    iconWrapper: { marginBottom: 8 },
    itemLabel: { color: AGRO_COLORS.textPrimary, fontSize: 13, fontWeight: '700', textAlign: 'center' },
});
