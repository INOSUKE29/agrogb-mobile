import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, Platform, ActivityIndicator, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../../database/database';
import { getSupabase } from '../../services/supabase';
import { useTheme } from '../../theme/ThemeContext';

const FILTERS = ['TODOS', 'APLICAÇÃO', 'COLHEITA', 'PLANTIO', 'ANOTAÇÃO'];

export default function AgronomistCadernoScreen({ route, navigation }) {
    const { clientId, clientName } = route.params || {};
    const { colors, isDark } = useTheme();
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [timeline, setTimeline] = useState([]);
    const [filter, setFilter] = useState('TODOS');

    const THEME = useMemo(() => ({
        bg: colors?.background ?? colors?.bg ?? (isDark ? '#0B1220' : '#F8FAFC'),
        surface: colors?.surface ?? colors?.card ?? (isDark ? '#1E293B' : '#FFFFFF'),
        text: colors?.textPrimary ?? (isDark ? '#F8FAFC' : '#0F172A'),
        textSub: colors?.textSecondary ?? (isDark ? '#CBD5E1' : '#475569'),
        border: colors?.border ?? (isDark ? '#334155' : '#E2E8F0'),
        primary: colors?.primary ?? (isDark ? '#4ADE80' : '#15803D'),
        onPrimary: colors?.onPrimary ?? (isDark ? '#052E16' : '#FFFFFF'),
        amber: isDark ? '#FBBF24' : '#B45309',
        amberBg: isDark ? '#451A03' : '#FEF3C7',
        greenBg: isDark ? '#14532D' : '#DCFCE7',
    }), [colors, isDark]);

    const loadTimeline = useCallback(async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoading(true);

            const entries = [];
            const seenKeys = new Set();

            // 1. Aplicações locais (inclui flag fora-do-plano e talhão unificado fields/talhoes)
            try {
                const resApp = await executeQuery(
                    `SELECT a.uuid, a.produto_nome, a.dose_ha, a.data, a.praga_alvo,
                            a.fora_do_plano, a.recommendation_uuid, a.cultura,
                            COALESCE(f.nome, t.nome, a.talhao_nome, 'Talhão') AS talhao_nome
                     FROM aplicacoes a
                     LEFT JOIN fields f ON a.talhao_uuid = f.uuid
                     LEFT JOIN talhoes t ON a.talhao_uuid = t.uuid
                     WHERE a.is_deleted = 0
                     ORDER BY a.data DESC LIMIT 40`
                );
                for (let i = 0; i < resApp.rows.length; i++) {
                    const row = resApp.rows.item(i);
                    const key = `app-${row.uuid}`;
                    if (seenKeys.has(key)) continue;
                    seenKeys.add(key);
                    const foraDoPlano = Number(row.fora_do_plano) === 1 || String(row.praga_alvo || '').includes('FORA DO PLANO');
                    entries.push({
                        uuid: key,
                        tipo: 'APLICAÇÃO',
                        data: row.data || new Date().toISOString(),
                        descricao: `${row.produto_nome || 'Produto'} • Dose: ${row.dose_ha ?? 0}/ha`,
                        observacao: `Talhão: ${row.talhao_nome}${row.cultura ? ` • Cultura: ${row.cultura}` : ''}${row.praga_alvo ? ` • Alvo: ${row.praga_alvo}` : ''}`,
                        foraDoPlano,
                        conformePlano: !foraDoPlano && Boolean(row.recommendation_uuid),
                    });
                }
            } catch {
                // Ignora se tabela local ainda não existir
            }

            // 2. Aplicações remotas no Supabase (quando vinculado e online)
            try {
                const supabase = getSupabase();
                if (supabase && clientId) {
                    const { data: remoteApps } = await supabase
                        .from('aplicacoes')
                        .select('uuid, produto_nome, dose_ha, data, praga_alvo')
                        .eq('user_id', clientId)
                        .eq('is_deleted', 0)
                        .order('data', { ascending: false })
                        .limit(40);
                    if (Array.isArray(remoteApps)) {
                        for (const row of remoteApps) {
                            const key = `app-${row.uuid}`;
                            if (seenKeys.has(key)) continue;
                            seenKeys.add(key);
                            const foraDoPlano = String(row.praga_alvo || '').toUpperCase().includes('FORA DO PLANO');
                            entries.push({
                                uuid: key,
                                tipo: 'APLICAÇÃO',
                                data: row.data || new Date().toISOString(),
                                descricao: `${row.produto_nome || 'Produto'} • Dose: ${row.dose_ha ?? 0}/ha`,
                                observacao: row.praga_alvo ? `Alvo: ${row.praga_alvo}` : 'Aplicação registrada pelo produtor.',
                                foraDoPlano,
                                conformePlano: !foraDoPlano,
                            });
                        }
                    }
                }
            } catch {
                // Offline ou RLS — mantém registros locais
            }

            // 3. Colheitas, plantios e notas locais
            try {
                const resCol = await executeQuery(
                    `SELECT uuid, cultura, produto, quantidade, data, observacao FROM colheitas WHERE is_deleted = 0 ORDER BY data DESC LIMIT 20`
                );
                for (let i = 0; i < resCol.rows.length; i++) {
                    const row = resCol.rows.item(i);
                    entries.push({
                        uuid: `col-${row.uuid}`,
                        tipo: 'COLHEITA',
                        data: row.data || new Date().toISOString(),
                        descricao: `${row.produto || row.cultura || 'Colheita'} (${row.quantidade || 0} kg)`,
                        observacao: row.observacao || '',
                    });
                }
            } catch {
                // Ignora
            }

            try {
                const resPl = await executeQuery(
                    `SELECT uuid, cultura, area, data, observacao FROM plantio WHERE is_deleted = 0 ORDER BY data DESC LIMIT 20`
                );
                for (let i = 0; i < resPl.rows.length; i++) {
                    const row = resPl.rows.item(i);
                    entries.push({
                        uuid: `pl-${row.uuid}`,
                        tipo: 'PLANTIO',
                        data: row.data || new Date().toISOString(),
                        descricao: `${row.cultura || 'Plantio'}${row.area ? ` (${row.area})` : ''}`,
                        observacao: row.observacao || '',
                    });
                }
            } catch {
                // Ignora
            }

            try {
                const resNota = await executeQuery(
                    `SELECT uuid, texto, data, tag FROM caderno_notas WHERE is_deleted = 0 ORDER BY data DESC LIMIT 20`
                );
                for (let i = 0; i < resNota.rows.length; i++) {
                    const row = resNota.rows.item(i);
                    entries.push({
                        uuid: `nota-${row.uuid}`,
                        tipo: 'ANOTAÇÃO',
                        data: row.data || new Date().toISOString(),
                        descricao: row.tag ? `Nota • ${row.tag}` : 'Nota do Produtor',
                        observacao: row.texto || '',
                    });
                }
            } catch {
                // Ignora
            }

            entries.sort((a, b) => String(b.data || '').localeCompare(String(a.data || '')));
            setTimeline(entries);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [clientId]);

    useEffect(() => {
        loadTimeline(false);
    }, [loadTimeline]);

    const getIconConfig = (tipo, foraDoPlano) => {
        switch (tipo) {
            case 'APLICAÇÃO':
                return foraDoPlano
                    ? { name: 'alert-circle', color: THEME.amber, bg: THEME.amberBg }
                    : { name: 'shield-checkmark', color: THEME.primary, bg: THEME.greenBg };
            case 'COLHEITA':
                return { name: 'leaf', color: '#10B981', bg: 'rgba(16, 185, 129, 0.14)' };
            case 'PLANTIO':
                return { name: 'analytics', color: '#8B5CF6', bg: 'rgba(139, 92, 246, 0.14)' };
            case 'ANOTAÇÃO':
                return { name: 'document-text', color: THEME.amber, bg: THEME.amberBg };
            default:
                return { name: 'ellipse', color: THEME.textSub, bg: 'rgba(148, 163, 184, 0.14)' };
        }
    };

    const filteredTimeline = filter === 'TODOS' ? timeline : timeline.filter((t) => t.tipo === filter);

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: THEME.bg }]}>
            <View style={[styles.header, { backgroundColor: THEME.surface, borderBottomColor: THEME.border }]}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={THEME.text} />
                </TouchableOpacity>
                <View style={{ flex: 1, marginLeft: 12 }}>
                    <Text style={[styles.headerTitle, { color: THEME.text }]}>Caderno Técnico</Text>
                    <Text style={[styles.headerSub, { color: THEME.textSub }]}>{clientName || 'Cliente Selecionado'}</Text>
                </View>
                <View style={[styles.readOnlyBadge, { backgroundColor: THEME.greenBg }]}>
                    <Ionicons name="eye" size={14} color={THEME.primary} />
                    <Text style={[styles.readOnlyText, { color: THEME.primary }]}>LEITURA</Text>
                </View>
            </View>

            <View style={styles.filterWrapper}>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10 }}>
                    {FILTERS.map((f) => {
                        const isActive = filter === f;
                        return (
                            <TouchableOpacity
                                key={f}
                                style={[
                                    styles.filterPill,
                                    {
                                        backgroundColor: isActive ? THEME.primary : THEME.surface,
                                        borderColor: isActive ? THEME.primary : THEME.border,
                                    },
                                ]}
                                onPress={() => setFilter(f)}
                            >
                                <Text style={[styles.filterText, { color: isActive ? THEME.onPrimary : THEME.textSub }]}>
                                    {f}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={THEME.primary} />
                    <Text style={[styles.loadingText, { color: THEME.textSub }]}>Carregando registros do produtor...</Text>
                </View>
            ) : (
                <ScrollView
                    contentContainerStyle={styles.content}
                    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadTimeline(true)} tintColor={THEME.primary} />}
                >
                    <View style={[styles.infoBox, { backgroundColor: THEME.surface, borderColor: THEME.border }]}>
                        <Ionicons name="information-circle" size={20} color={THEME.primary} />
                        <Text style={[styles.infoText, { color: THEME.textSub }]}>
                            Diário técnico do produtor (inclui aplicações dentro e fora do plano). Valores financeiros ficam ocultos.
                        </Text>
                    </View>

                    {filteredTimeline.length === 0 ? (
                        <View style={styles.center}>
                            <Ionicons name="documents-outline" size={40} color={THEME.textSub} />
                            <Text style={[styles.loadingText, { color: THEME.textSub }]}>
                                Nenhum registro encontrado para este filtro.
                            </Text>
                        </View>
                    ) : (
                        filteredTimeline.map((item, index) => {
                            const iconCfg = getIconConfig(item.tipo, item.foraDoPlano);
                            const d = new Date(item.data);
                            const dateLabel = isNaN(d.getTime())
                                ? String(item.data || '')
                                : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;

                            return (
                                <View key={item.uuid} style={styles.timelineRow}>
                                    <View style={styles.timelineLeft}>
                                        <View style={[styles.dotBox, { backgroundColor: iconCfg.bg, borderColor: iconCfg.color }]}>
                                            <Ionicons name={iconCfg.name} size={15} color={iconCfg.color} />
                                        </View>
                                        {index < filteredTimeline.length - 1 ? (
                                            <View style={[styles.lineTrail, { backgroundColor: THEME.border }]} />
                                        ) : null}
                                    </View>

                                    <View style={styles.timelineContent}>
                                        <Text style={[styles.dateLabel, { color: THEME.textSub }]}>{dateLabel}</Text>
                                        <View style={[styles.glassCard, { backgroundColor: THEME.surface, borderColor: THEME.border }]}>
                                            <View style={styles.cardTopRow}>
                                                <Text style={[styles.cardType, { color: iconCfg.color }]}>{item.tipo}</Text>
                                                {item.foraDoPlano ? (
                                                    <View style={[styles.planBadge, { backgroundColor: THEME.amberBg }]}>
                                                        <Text style={[styles.planBadgeText, { color: THEME.amber }]}>FORA DO PLANO</Text>
                                                    </View>
                                                ) : item.conformePlano ? (
                                                    <View style={[styles.planBadge, { backgroundColor: THEME.greenBg }]}>
                                                        <Text style={[styles.planBadgeText, { color: THEME.primary }]}>CONFORME PLANO</Text>
                                                    </View>
                                                ) : null}
                                            </View>
                                            <Text style={[styles.cardDesc, { color: THEME.text }]}>{item.descricao}</Text>
                                            {item.observacao ? (
                                                <View style={styles.obsBox}>
                                                    <Text style={[styles.obsText, { color: THEME.textSub }]}>{item.observacao}</Text>
                                                </View>
                                            ) : null}
                                        </View>
                                    </View>
                                </View>
                            );
                        })
                    )}
                </ScrollView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: Platform.OS === 'android' ? 40 : 16, paddingBottom: 14, borderBottomWidth: 1 },
    backBtn: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: '800' },
    headerSub: { fontSize: 12, marginTop: 2 },
    readOnlyBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999 },
    readOnlyText: { fontSize: 11, fontWeight: '800' },
    filterWrapper: { paddingHorizontal: 16, paddingVertical: 12 },
    filterPill: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
    filterText: { fontSize: 12, fontWeight: '800' },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30, gap: 10 },
    loadingText: { fontSize: 14, textAlign: 'center' },
    content: { paddingHorizontal: 16, paddingBottom: 40 },
    infoBox: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 16 },
    infoText: { flex: 1, fontSize: 12.5, lineHeight: 18 },
    timelineRow: { flexDirection: 'row', marginBottom: 14 },
    timelineLeft: { width: 36, alignItems: 'center' },
    dotBox: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
    lineTrail: { width: 2, flex: 1, marginTop: 4 },
    timelineContent: { flex: 1, marginLeft: 10 },
    dateLabel: { fontSize: 11, fontWeight: '700', marginBottom: 4 },
    glassCard: { borderRadius: 14, borderWidth: 1, padding: 14 },
    cardTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, gap: 8 },
    cardType: { fontSize: 11, fontWeight: '900', letterSpacing: 0.4 },
    planBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
    planBadgeText: { fontSize: 10, fontWeight: '800' },
    cardDesc: { fontSize: 14.5, fontWeight: '800' },
    obsBox: { marginTop: 6 },
    obsText: { fontSize: 12.5, lineHeight: 18 },
});
