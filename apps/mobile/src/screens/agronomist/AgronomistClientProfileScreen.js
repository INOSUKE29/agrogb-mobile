import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { executeQuery } from '../../database/database';
import { formatPlantCount } from '../../utils/plantCount';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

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

    // Acessos reais da visita (somente dados técnicos, zero financeiro)
    const TOOLS = [
        { id: 'Talhoes', label: 'Talhões', icon: 'map-outline', route: 'TalhoesAgronomo' },
        { id: 'Culturas', label: 'Culturas', icon: 'leaf-outline', route: 'Culturas' },
        { id: 'Aplicacoes', label: 'Aplicações', icon: 'flask-outline', route: 'HistoricoAplicacoes' },
        { id: 'Estoque', label: 'Estoque', icon: 'cube-outline', route: 'AgronomistEstoque' },
        { id: 'Recomendacoes', label: 'Receitas', icon: 'clipboard-outline', route: 'AgronomistRecommendations' },
        { id: 'Visitas', label: 'Visitas', icon: 'calendar-outline', route: 'Visitas' },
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
        if (!name) return 'PR';
        const names = String(name).trim().split(/\s+/);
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

    const sinceLabel = client?.date ? `Desde ${client.date}` : 'Vínculo ativo';

    return (
        <BaseInternalScreen
            title="Perfil do Cliente"
            subtitle={`${client?.farm || 'Propriedade'} • ${client?.name || 'Produtor'}`}
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable
        >
            {/* CARD DE PERFIL */}
            <AgroCard style={styles.profileCard}>
                <View style={styles.avatarBox}>
                    <Text style={styles.avatarText}>{getInitials(client?.farm || client?.name)}</Text>
                </View>
                <View style={styles.profileInfo}>
                    <Text style={styles.farmName} numberOfLines={1}>
                        {client?.farm || 'Propriedade Rural'}
                    </Text>
                    <Text style={styles.clientName} numberOfLines={1}>
                        {client?.name || 'Produtor vinculado'} • {sinceLabel}
                    </Text>
                </View>
                <View style={styles.activeBadge}>
                    <Text style={styles.activeBadgeText}>Ativo</Text>
                </View>
            </AgroCard>

            {/* RESUMO TÉCNICO (SOMENTE QUANTIDADES — ZERO FINANCEIRO) */}
            <Text style={styles.sectionTitle}>RESUMO TÉCNICO</Text>
            <View style={styles.summaryGrid}>
                <AgroCard style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Área plantada</Text>
                    <Text style={styles.summaryVal}>{summary.areaHa.toFixed(1)} ha</Text>
                </AgroCard>
                <AgroCard style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Nº de plantas</Text>
                    <Text style={styles.summaryVal}>{formatPlantCount(summary.plantasTotal)}</Text>
                </AgroCard>
                <AgroCard style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Produção colhida</Text>
                    <Text style={[styles.summaryVal, styles.summaryValPrimary]}>
                        {summary.producaoKg.toLocaleString('pt-BR')} kg
                    </Text>
                </AgroCard>
                <AgroCard style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>Itens em estoque</Text>
                    <Text style={styles.summaryVal}>{summary.estoqueItens}</Text>
                </AgroCard>
            </View>

            {/* ACESSOS DO CLIENTE (GRID 3 COLUNAS STITCH) */}
            <Text style={styles.sectionTitle}>ACESSOS DO CLIENTE</Text>
            <View style={styles.toolsGrid}>
                {TOOLS.map((tool) => (
                    <TouchableOpacity
                        key={tool.id}
                        style={styles.toolTile}
                        activeOpacity={0.78}
                        onPress={() => handlePress(tool)}
                    >
                        <View style={styles.toolIconBox}>
                            <Ionicons name={tool.icon} size={22} color={AGRO_COLORS.primary} />
                        </View>
                        <Text style={styles.toolLabel} numberOfLines={1}>
                            {tool.label}
                        </Text>
                    </TouchableOpacity>
                ))}
            </View>

            {/* CTAs PRINCIPAIS (STITCH) */}
            <View style={styles.actionsBlock}>
                <AgroButton
                    title="Nova receita"
                    icon="add-circle-outline"
                    onPress={() =>
                        navigation.navigate('CreateRecommendation', {
                            clientId: client?.id,
                            clientName: client?.name,
                            farmName: client?.farm,
                        })
                    }
                />
                <AgroButton
                    title="Registrar no caderno"
                    variant="ghost"
                    icon="create-outline"
                    onPress={() =>
                        navigation.navigate('AgronomistCaderno', {
                            clientId: client?.id,
                            clientName: client?.name,
                            farmName: client?.farm,
                        })
                    }
                />
            </View>
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        profileCard: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
        },
        avatarBox: {
            width: 50,
            height: 50,
            borderRadius: 25,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
        },
        avatarText: {
            color: colors.textOnPrimary || '#FFFFFF',
            fontSize: 17,
            fontWeight: '900',
        },
        profileInfo: { flex: 1 },
        farmName: {
            color: colors.textPrimary,
            fontSize: 16,
            fontWeight: '800',
        },
        clientName: {
            color: colors.textSecondary,
            fontSize: 12,
            fontWeight: '600',
            marginTop: 2,
        },
        activeBadge: {
            backgroundColor: colors.primarySoftBg,
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: AGRO_RADIUS.pill,
        },
        activeBadgeText: {
            color: colors.primary,
            fontSize: 11,
            fontWeight: '800',
        },
        sectionTitle: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            letterSpacing: 0.8,
            marginTop: 4,
        },
        summaryGrid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            rowGap: 10,
        },
        summaryCard: {
            width: '48.5%',
            padding: 14,
            gap: 4,
        },
        summaryLabel: {
            fontSize: 12,
            fontWeight: '600',
            color: colors.textSecondary,
        },
        summaryVal: {
            fontSize: 19,
            fontWeight: '900',
            color: colors.textPrimary,
        },
        summaryValPrimary: {
            color: colors.primary,
        },
        toolsGrid: {
            flexDirection: 'row',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            rowGap: 10,
        },
        toolTile: {
            width: '31.5%',
            backgroundColor: colors.surface,
            borderRadius: 16,
            borderWidth: 1,
            borderColor: colors.border,
            paddingVertical: 14,
            paddingHorizontal: 8,
            alignItems: 'center',
            gap: 8,
        },
        toolIconBox: {
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: colors.primarySoftBg,
            alignItems: 'center',
            justifyContent: 'center',
        },
        toolLabel: {
            color: colors.textPrimary,
            fontSize: 12,
            fontWeight: '700',
            textAlign: 'center',
        },
        actionsBlock: {
            gap: 10,
            marginTop: 6,
        },
    });
