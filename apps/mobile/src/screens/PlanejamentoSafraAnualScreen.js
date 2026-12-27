import React, { useCallback, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getSupabase } from '../services/supabase';
import { showToast } from '../components/ui/Toast';

const STATUS_FLOW = ['PLANEJADO', 'EM_CURSO', 'FLORACAO', 'COLHEITA', 'CONCLUIDO'];

const STATUS_META = {
    PLANEJADO: { label: 'Planejado', bg: '#E2E8F0', fg: '#334155', darkBg: '#1E293B', darkFg: '#CBD5E1' },
    EM_CURSO: { label: 'Em curso', bg: '#DCFCE7', fg: '#166534', darkBg: '#0F2E1E', darkFg: '#4ADE80' },
    FLORACAO: { label: 'Floração', bg: '#E0F2FE', fg: '#075985', darkBg: '#132644', darkFg: '#7DD3FC' },
    COLHEITA: { label: 'Colheita', bg: '#FEF3C7', fg: '#92400E', darkBg: '#2E230F', darkFg: '#FBBF24' },
    CONCLUIDO: { label: 'Concluído', bg: '#D1FAE5', fg: '#065F46', darkBg: '#0A2E23', darkFg: '#34D399' },
};

function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function formatDateBR(raw) {
    if (!raw) return '-';
    const p = String(raw).split('T')[0].split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(raw);
}

function isMissingRelationError(err) {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist')
    );
}

export default function PlanejamentoSafraAnualScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');

    // Modal
    const [modalVisible, setModalVisible] = useState(false);
    const [safraLabel, setSafraLabel] = useState('2026/27');
    const [talhao, setTalhao] = useState('');
    const [cultura, setCultura] = useState('');
    const [cultivar, setCultivar] = useState('');
    const [areaHa, setAreaHa] = useState('');
    const [dataInicio, setDataInicio] = useState(getTodayISO());
    const [dataFim, setDataFim] = useState('');
    const [proximaRotacao, setProximaRotacao] = useState('');
    const [status, setStatus] = useState('PLANEJADO');
    const [obs, setObs] = useState('');
    const [saving, setSaving] = useState(false);

    const loadData = useCallback(async () => {
        try {
            const supabase = getSupabase();
            if (!supabase || !user?.id) {
                setOfflineNotice('Sem conexão com a nuvem ou sessão ativa.');
                setItems([]);
                return;
            }

            const { data, error } = await supabase
                .from('planejamento_safra')
                .select('*')
                .eq('is_deleted', 0)
                .order('data_inicio', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) {
                if (isMissingRelationError(error)) {
                    setOfflineNotice('Aguardando aplicação da migration 20261227000006_campo_contratos_suporte.sql no Supabase.');
                } else {
                    setOfflineNotice('Não foi possível sincronizar o plano de safra.');
                }
                setItems([]);
            } else {
                setOfflineNotice('');
                setItems(Array.isArray(data) ? data : []);
            }
        } catch {
            setOfflineNotice('Modo offline: sem acesso ao servidor.');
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

    const kpis = useMemo(() => {
        const totalHa = items.reduce((acc, i) => acc + Number(i.area_ha || 0), 0);
        const culturas = new Set(
            items.map((i) => String(i.cultura || '').trim().toUpperCase()).filter(Boolean)
        );
        return { totalHa, culturasCount: culturas.size };
    }, [items]);

    const openNewModal = () => {
        setSafraLabel('2026/27');
        setTalhao('');
        setCultura('');
        setCultivar('');
        setAreaHa('');
        setDataInicio(getTodayISO());
        setDataFim('');
        setProximaRotacao('');
        setStatus('PLANEJADO');
        setObs('');
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (!talhao.trim()) {
            Alert.alert('Atenção', 'Informe o talhão ou estufa.');
            return;
        }
        if (!cultura.trim()) {
            Alert.alert('Atenção', 'Informe a cultura.');
            return;
        }
        const haNum = Number(String(areaHa || '0').replace(',', '.'));
        if (!Number.isFinite(haNum) || haNum < 0) {
            Alert.alert('Atenção', 'Área (ha) inválida.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor.');
            return;
        }

        setSaving(true);
        try {
            const { error } = await supabase.from('planejamento_safra').insert({
                user_id: user.id,
                safra_label: safraLabel.trim() || '2026/27',
                talhao_nome: talhao.trim(),
                cultura: cultura.trim(),
                cultivar: cultivar.trim() || null,
                area_ha: haNum,
                data_inicio: /^\d{4}-\d{2}-\d{2}$/.test(dataInicio.trim()) ? dataInicio.trim() : null,
                data_fim_prevista: /^\d{4}-\d{2}-\d{2}$/.test(dataFim.trim()) ? dataFim.trim() : null,
                proxima_rotacao: proximaRotacao.trim() || null,
                status,
                observacao: obs.trim() || null,
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Falha ao salvar plano.');
                return;
            }
            setModalVisible(false);
            showToast('Talhão adicionado ao plano!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao salvar plano.');
        } finally {
            setSaving(false);
        }
    };

    const handleCycleStatus = async (item) => {
        const supabase = getSupabase();
        if (!supabase) return;
        const idx = STATUS_FLOW.indexOf(item.status);
        const nextStatus = STATUS_FLOW[(idx + 1) % STATUS_FLOW.length];

        const { error } = await supabase
            .from('planejamento_safra')
            .update({ status: nextStatus, last_updated: new Date().toISOString() })
            .eq('uuid', item.uuid);

        if (error) {
            Alert.alert('Erro', error.message || 'Falha ao atualizar status.');
            return;
        }
        showToast(`Status alterado para ${STATUS_META[nextStatus].label}!`, 'success');
        loadData();
    };

    const handleDelete = (item) => {
        Alert.alert('Remover Plano', `Remover "${item.talhao_nome} • ${item.cultura}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Remover',
                style: 'destructive',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('planejamento_safra')
                        .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                        .eq('uuid', item.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao remover.');
                        return;
                    }
                    showToast('Registro removido.', 'success');
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => {
        const meta = STATUS_META[item.status] || STATUS_META.PLANEJADO;
        const windowStr =
            item.data_inicio || item.data_fim_prevista
                ? `${formatDateBR(item.data_inicio)} → ${formatDateBR(item.data_fim_prevista)}`
                : `Safra ${item.safra_label || '2026/27'}`;

        return (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.dateText, { color: colors.primary }]}>{windowStr}</Text>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>
                            {item.talhao_nome} • {item.cultura}
                        </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: isDark ? meta.darkBg : meta.bg }]}>
                        <Text style={[styles.badgeText, { color: isDark ? meta.darkFg : meta.fg }]}>
                            {meta.label}
                        </Text>
                    </View>
                </View>

                <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                    {[
                        item.cultivar ? `Cultivar: ${item.cultivar}` : null,
                        Number(item.area_ha || 0) > 0
                            ? `${Number(item.area_ha).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} ha`
                            : null,
                        item.safra_label ? `Safra ${item.safra_label}` : null,
                    ]
                        .filter(Boolean)
                        .join('  •  ')}
                </Text>

                {item.proxima_rotacao ? (
                    <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                        Próxima rotação: <Text style={{ color: colors.text, fontWeight: '700' }}>{item.proxima_rotacao}</Text>
                    </Text>
                ) : null}

                {item.observacao ? (
                    <Text style={[styles.obsText, { color: colors.textSecondary }]}>{item.observacao}</Text>
                ) : null}

                <View style={styles.actionsRow}>
                    <TouchableOpacity
                        style={[styles.outlineBtn, { borderColor: colors.border, backgroundColor: colors.background }]}
                        onPress={() => handleCycleStatus(item)}
                    >
                        <Ionicons name="sync-outline" size={16} color={colors.primary} />
                        <Text style={[styles.outlineBtnText, { color: colors.text }]}>Avançar etapa</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.deleteBtn, { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' }]}
                        onPress={() => handleDelete(item)}
                        accessibilityLabel="Remover plano"
                    >
                        <Ionicons name="trash-outline" size={18} color={isDark ? '#FCA5A5' : '#DC2626'} />
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    const listHeader = (
        <View style={styles.headerContent}>
            {offlineNotice ? (
                <View
                    style={[
                        styles.noticeBanner,
                        {
                            backgroundColor: isDark ? '#2E230F' : '#FEF3C7',
                            borderColor: isDark ? '#78350F' : '#FCD34D',
                        },
                    ]}
                >
                    <Ionicons name="warning-outline" size={18} color={isDark ? '#FBBF24' : '#92400E'} />
                    <Text style={[styles.noticeText, { color: isDark ? '#FDE68A' : '#92400E' }]}>
                        {offlineNotice}
                    </Text>
                </View>
            ) : null}

            <View style={styles.kpiRow}>
                <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="map-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiVal, { color: colors.text }]}>
                        {kpis.totalHa.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ha
                    </Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Área Planejada</Text>
                </View>
                <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="leaf-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiVal, { color: colors.text }]}>{kpis.culturasCount}</Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Culturas Ativas</Text>
                </View>
            </View>
        </View>
    );

    return (
        <View style={[styles.root, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" />

            <LinearGradient
                colors={colors.heroGradient}
                style={[styles.hero, { paddingTop: Math.max(insets.top, 12) + 8 }]}
            >
                <View style={styles.heroRow}>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()} accessibilityLabel="Voltar">
                        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTitle}>Safra Anual</Text>
                        <Text style={styles.heroSubtitle}>Rotação de culturas e janelas de plantio</Text>
                    </View>
                    <TouchableOpacity style={styles.iconBtn} onPress={openNewModal} accessibilityLabel="Adicionar talhão">
                        <Ionicons name="add" size={24} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>
                <Svg width="100%" height={24} viewBox="0 0 1440 48" preserveAspectRatio="none" style={styles.wave}>
                    <Path d="M0,24 C360,52 1080,-4 1440,24 L1440,48 L0,48 Z" fill={colors.background} />
                </Svg>
            </LinearGradient>

            {loading ? (
                <View style={styles.center}>
                    <ActivityIndicator size="large" color={colors.primary} />
                </View>
            ) : (
                <FlatList
                    data={items}
                    keyExtractor={(item) => item.uuid}
                    renderItem={renderItem}
                    ListHeaderComponent={listHeader}
                    contentContainerStyle={[styles.listContent, { paddingBottom: Math.max(insets.bottom, 20) + 84 }]}
                    refreshControl={
                        <RefreshControl
                            refreshing={refreshing}
                            onRefresh={() => {
                                setRefreshing(true);
                                loadData();
                            }}
                            tintColor={colors.primary}
                        />
                    }
                    ListEmptyComponent={
                        <View style={[styles.emptyBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                            <Ionicons name="calendar-outline" size={34} color={colors.textSecondary} />
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>Nenhum talhão planejado</Text>
                            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                                Toque no botão + para planejar a rotação da safra.
                            </Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, bottom: Math.max(insets.bottom, 16) + 12 }]}
                onPress={openNewModal}
                accessibilityLabel="Adicionar talhão ao plano"
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Adicionar Talhão ao Plano</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Safra</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={safraLabel}
                                        onChangeText={setSafraLabel}
                                        placeholder="2026/27"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Área (ha)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={areaHa}
                                        onChangeText={setAreaHa}
                                        keyboardType="decimal-pad"
                                        placeholder="0,0"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Talhão / Estufa *</Text>
                            <TextInput
                                style={styles.input}
                                value={talhao}
                                onChangeText={setTalhao}
                                placeholder="Ex.: Estufa 01"
                                placeholderTextColor="#64748B"
                            />

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Cultura *</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={cultura}
                                        onChangeText={setCultura}
                                        placeholder="Ex.: Morango"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Cultivar</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={cultivar}
                                        onChangeText={setCultivar}
                                        placeholder="Ex.: San Andreas"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Início (AAAA-MM-DD)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={dataInicio}
                                        onChangeText={setDataInicio}
                                        placeholder="2026-10-12"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Previsão Fim</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={dataFim}
                                        onChangeText={setDataFim}
                                        placeholder="2027-03-15"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Próxima Rotação</Text>
                            <TextInput
                                style={styles.input}
                                value={proximaRotacao}
                                onChangeText={setProximaRotacao}
                                placeholder="Ex.: Pousio + Adubação Verde"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Status</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                {STATUS_FLOW.map((st) => (
                                    <TouchableOpacity
                                        key={st}
                                        style={[
                                            styles.chip,
                                            {
                                                borderColor: status === st ? colors.primary : colors.border,
                                                backgroundColor: status === st ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setStatus(st)}
                                    >
                                        <Text style={{ color: status === st ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {STATUS_META[st].label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                                value={obs}
                                onChangeText={setObs}
                                placeholder="Notas agronômicas..."
                                placeholderTextColor="#64748B"
                                multiline
                            />

                            <TouchableOpacity
                                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                                onPress={handleSave}
                                disabled={saving}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitBtnText}>Salvar no Plano</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    hero: { paddingHorizontal: 16, paddingBottom: 24, position: 'relative' },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBtn: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    heroSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
    wave: { position: 'absolute', bottom: -1, left: 0, right: 0 },
    center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
    listContent: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
    headerContent: { gap: 12, marginBottom: 4 },
    noticeBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
    noticeText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiCard: { flex: 1, borderRadius: 14, borderWidth: 1, paddingVertical: 14, paddingHorizontal: 10, alignItems: 'center', gap: 4 },
    kpiVal: { fontSize: 22, fontWeight: '800' },
    kpiLbl: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
    card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
    cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
    dateText: { fontSize: 12, fontWeight: '800' },
    cardTitle: { fontSize: 16, fontWeight: '800', marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    metaLine: { fontSize: 13, fontWeight: '600' },
    obsText: { fontSize: 13, fontStyle: 'italic' },
    actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    outlineBtn: { flex: 1, minHeight: 48, borderRadius: 12, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    outlineBtnText: { fontSize: 14, fontWeight: '800' },
    deleteBtn: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
    emptyBox: { borderRadius: 16, borderWidth: 1, padding: 28, alignItems: 'center', gap: 8, marginTop: 8 },
    emptyTitle: { fontSize: 16, fontWeight: '800' },
    emptySub: { fontSize: 13, textAlign: 'center' },
    fab: { position: 'absolute', right: 18, width: 58, height: 58, borderRadius: 29, alignItems: 'center', justifyContent: 'center', elevation: 5 },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
    modalSheet: { maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 24 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    modalTitle: { fontSize: 18, fontWeight: '800' },
    modalClose: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
    formBody: { gap: 10, paddingBottom: 16 },
    label: { fontSize: 13, fontWeight: '700', marginTop: 4 },
    input: {
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 16,
    },
    rowTwo: { flexDirection: 'row', gap: 10 },
    chipsScroll: { gap: 8 },
    chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    submitBtn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
