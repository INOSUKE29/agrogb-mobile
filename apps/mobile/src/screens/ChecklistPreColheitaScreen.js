import React, { useCallback, useState } from 'react';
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

const CRITERIA = [
    { key: 'carencia_ok', label: 'Carência de insumos cumprida' },
    { key: 'brix_ok', label: 'Grau Brix / maturação confirmada' },
    { key: 'higiene_ok', label: 'Caixas e balança higienizadas' },
    { key: 'etiquetas_ok', label: 'Etiquetas QR de lote impressas' },
];

const STATUS_META = {
    EM_INSPECAO: { label: 'Em inspeção', bg: '#FEF3C7', fg: '#92400E', darkBg: '#2E230F', darkFg: '#FBBF24' },
    LIBERADO: { label: 'Liberado', bg: '#DCFCE7', fg: '#166534', darkBg: '#0F2E1E', darkFg: '#4ADE80' },
    BLOQUEADO: { label: 'Bloqueado', bg: '#FEE2E2', fg: '#991B1B', darkBg: '#3B1518', darkFg: '#FCA5A5' },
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

function countOk(item) {
    return CRITERIA.reduce((acc, c) => acc + (item[c.key] ? 1 : 0), 0);
}

export default function ChecklistPreColheitaScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');

    // Modal Nova Vistoria
    const [modalVisible, setModalVisible] = useState(false);
    const [talhao, setTalhao] = useState('');
    const [cultura, setCultura] = useState('');
    const [dataVistoria, setDataVistoria] = useState(getTodayISO());
    const [brixMedido, setBrixMedido] = useState('');
    const [loteRef, setLoteRef] = useState('');
    const [obs, setObs] = useState('');
    const [carenciaOk, setCarenciaOk] = useState(false);
    const [brixOk, setBrixOk] = useState(false);
    const [higieneOk, setHigieneOk] = useState(false);
    const [etiquetasOk, setEtiquetasOk] = useState(false);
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
                .from('checklists_pre_colheita')
                .select('*')
                .eq('is_deleted', 0)
                .order('data_vistoria', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) {
                if (isMissingRelationError(error)) {
                    setOfflineNotice('Aguardando aplicação da migration 20261227000006_campo_contratos_suporte.sql no Supabase.');
                } else {
                    setOfflineNotice('Não foi possível atualizar as vistorias agora.');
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

    const openNewModal = () => {
        setTalhao('');
        setCultura('');
        setDataVistoria(getTodayISO());
        setBrixMedido('');
        setLoteRef('');
        setObs('');
        setCarenciaOk(false);
        setBrixOk(false);
        setHigieneOk(false);
        setEtiquetasOk(false);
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
        const brixNum = brixMedido.trim() ? Number(brixMedido.replace(',', '.')) : null;
        if (brixNum !== null && !Number.isFinite(brixNum)) {
            Alert.alert('Atenção', 'Valor de Brix inválido.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor.');
            return;
        }

        const allOk = carenciaOk && brixOk && higieneOk && etiquetasOk;
        setSaving(true);
        try {
            const { error } = await supabase.from('checklists_pre_colheita').insert({
                user_id: user.id,
                talhao_nome: talhao.trim(),
                cultura: cultura.trim(),
                data_vistoria: /^\d{4}-\d{2}-\d{2}$/.test(dataVistoria.trim()) ? dataVistoria.trim() : getTodayISO(),
                carencia_ok: carenciaOk,
                brix_ok: brixOk,
                brix_medido: brixNum,
                higiene_ok: higieneOk,
                etiquetas_ok: etiquetasOk,
                lote_referencia: loteRef.trim() || null,
                status: allOk ? 'LIBERADO' : 'EM_INSPECAO',
                observacao: obs.trim() || null,
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Falha ao salvar vistoria.');
                return;
            }
            setModalVisible(false);
            showToast('Vistoria registrada!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao salvar vistoria.');
        } finally {
            setSaving(false);
        }
    };

    const handleToggleCriterion = async (item, key) => {
        const supabase = getSupabase();
        if (!supabase) return;
        const nextVal = !item[key];
        const nextItem = { ...item, [key]: nextVal };
        const nextOkCount = countOk(nextItem);
        const nextStatus =
            item.status === 'LIBERADO' && nextOkCount < 4
                ? 'EM_INSPECAO'
                : item.status;

        setItems((prev) =>
            prev.map((row) => (row.uuid === item.uuid ? { ...row, [key]: nextVal, status: nextStatus } : row))
        );

        const { error } = await supabase
            .from('checklists_pre_colheita')
            .update({ [key]: nextVal, status: nextStatus, last_updated: new Date().toISOString() })
            .eq('uuid', item.uuid);

        if (error) {
            Alert.alert('Erro', error.message || 'Não foi possível atualizar o critério.');
            loadData();
        }
    };

    const handleRelease = (item) => {
        const okCount = countOk(item);
        const msg =
            okCount < 4
                ? `Apenas ${okCount}/4 critérios estão marcados. Deseja liberar mesmo assim?`
                : `Confirmar liberação de "${item.talhao_nome} — ${item.cultura}" para colheita?`;

        Alert.alert('Liberar Talhão', msg, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Liberar',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('checklists_pre_colheita')
                        .update({ status: 'LIBERADO', last_updated: new Date().toISOString() })
                        .eq('uuid', item.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao liberar talhão.');
                        return;
                    }
                    showToast('Talhão liberado para colheita!', 'success');
                    loadData();
                },
            },
        ]);
    };

    const handleDelete = (item) => {
        Alert.alert('Remover Vistoria', `Remover checklist de "${item.talhao_nome}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Remover',
                style: 'destructive',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('checklists_pre_colheita')
                        .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                        .eq('uuid', item.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao remover.');
                        return;
                    }
                    showToast('Vistoria removida.', 'success');
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => {
        const ok = countOk(item);
        const meta = STATUS_META[item.status] || STATUS_META.EM_INSPECAO;
        const isReleased = item.status === 'LIBERADO';

        return (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.dateText, { color: colors.primary }]}>
                            Vistoria • {formatDateBR(item.data_vistoria)}
                        </Text>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>
                            {item.talhao_nome} — {item.cultura}
                        </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: isDark ? meta.darkBg : meta.bg }]}>
                        <Text style={[styles.badgeText, { color: isDark ? meta.darkFg : meta.fg }]}>
                            {isReleased ? meta.label : `${ok} / 4 ok`}
                        </Text>
                    </View>
                </View>

                {(item.brix_medido !== null && item.brix_medido !== undefined) || item.lote_referencia ? (
                    <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                        {[
                            item.brix_medido !== null && item.brix_medido !== undefined
                                ? `Amostra: ${Number(item.brix_medido).toLocaleString('pt-BR')}° Brix`
                                : null,
                            item.lote_referencia ? `Lote: ${item.lote_referencia}` : null,
                        ]
                            .filter(Boolean)
                            .join('  •  ')}
                    </Text>
                ) : null}

                <View style={styles.criteriaList}>
                    {CRITERIA.map((c) => {
                        const checked = Boolean(item[c.key]);
                        return (
                            <TouchableOpacity
                                key={c.key}
                                style={[
                                    styles.checkRow,
                                    {
                                        backgroundColor: colors.background,
                                        borderColor: checked ? colors.primary : colors.border,
                                    },
                                ]}
                                onPress={() => handleToggleCriterion(item, c.key)}
                                accessibilityRole="checkbox"
                                accessibilityState={{ checked }}
                            >
                                <Ionicons
                                    name={checked ? 'checkbox' : 'square-outline'}
                                    size={22}
                                    color={checked ? colors.primary : colors.textSecondary}
                                />
                                <Text style={[styles.checkLabel, { color: colors.text }]}>{c.label}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {item.observacao ? (
                    <Text style={[styles.obsText, { color: colors.textSecondary }]}>{item.observacao}</Text>
                ) : null}

                <View style={styles.actionsRow}>
                    {!isReleased ? (
                        <TouchableOpacity
                            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                            onPress={() => handleRelease(item)}
                        >
                            <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                            <Text style={styles.primaryBtnText}>Liberar Talhão para Colheita</Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.doneTag}>
                            <Ionicons name="shield-checkmark" size={18} color={colors.primary} />
                            <Text style={[styles.doneTagText, { color: colors.primary }]}>
                                Liberado para colheita
                            </Text>
                        </View>
                    )}

                    <TouchableOpacity
                        style={[styles.deleteBtn, { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' }]}
                        onPress={() => handleDelete(item)}
                        accessibilityLabel="Remover vistoria"
                    >
                        <Ionicons name="trash-outline" size={18} color={isDark ? '#FCA5A5' : '#DC2626'} />
                    </TouchableOpacity>
                </View>
            </View>
        );
    };

    const listHeader = offlineNotice ? (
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
    ) : null;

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
                        <Text style={styles.heroTitle}>Pré-Colheita</Text>
                        <Text style={styles.heroSubtitle}>Inspeção de carência e qualidade</Text>
                    </View>
                    <TouchableOpacity style={styles.iconBtn} onPress={openNewModal} accessibilityLabel="Nova vistoria">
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
                            <Ionicons name="clipboard-outline" size={34} color={colors.textSecondary} />
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>Nenhuma vistoria registrada</Text>
                            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                                Toque no botão + para iniciar um checklist de pré-colheita.
                            </Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, bottom: Math.max(insets.bottom, 16) + 12 }]}
                onPress={openNewModal}
                accessibilityLabel="Nova vistoria pré-colheita"
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Nova Vistoria</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            <Text style={[styles.label, { color: colors.text }]}>Talhão / Estufa *</Text>
                            <TextInput
                                style={styles.input}
                                value={talhao}
                                onChangeText={setTalhao}
                                placeholder="Ex.: Estufa 01"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Cultura *</Text>
                            <TextInput
                                style={styles.input}
                                value={cultura}
                                onChangeText={setCultura}
                                placeholder="Ex.: Morango"
                                placeholderTextColor="#64748B"
                            />

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Data (AAAA-MM-DD)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={dataVistoria}
                                        onChangeText={setDataVistoria}
                                        placeholder="2026-12-27"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Brix Medido (°)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={brixMedido}
                                        onChangeText={setBrixMedido}
                                        keyboardType="decimal-pad"
                                        placeholder="Ex.: 8,2"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Lote de Referência</Text>
                            <TextInput
                                style={styles.input}
                                value={loteRef}
                                onChangeText={setLoteRef}
                                placeholder="Ex.: AGB-2026-001"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Critérios Verificados</Text>
                            {[
                                { label: 'Carência de insumos cumprida', value: carenciaOk, set: setCarenciaOk },
                                { label: 'Grau Brix / maturação confirmada', value: brixOk, set: setBrixOk },
                                { label: 'Caixas e balança higienizadas', value: higieneOk, set: setHigieneOk },
                                { label: 'Etiquetas QR de lote impressas', value: etiquetasOk, set: setEtiquetasOk },
                            ].map((c) => (
                                <TouchableOpacity
                                    key={c.label}
                                    style={[
                                        styles.checkRow,
                                        {
                                            backgroundColor: colors.background,
                                            borderColor: c.value ? colors.primary : colors.border,
                                        },
                                    ]}
                                    onPress={() => c.set(!c.value)}
                                >
                                    <Ionicons
                                        name={c.value ? 'checkbox' : 'square-outline'}
                                        size={22}
                                        color={c.value ? colors.primary : colors.textSecondary}
                                    />
                                    <Text style={[styles.checkLabel, { color: colors.text }]}>{c.label}</Text>
                                </TouchableOpacity>
                            ))}

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                                value={obs}
                                onChangeText={setObs}
                                placeholder="Anotações da inspeção..."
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
                                    <Text style={styles.submitBtnText}>Salvar Vistoria</Text>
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
    noticeBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1, marginBottom: 4 },
    noticeText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
    card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
    cardTopRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 },
    dateText: { fontSize: 12, fontWeight: '800' },
    cardTitle: { fontSize: 16, fontWeight: '800', marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    metaLine: { fontSize: 13, fontWeight: '600' },
    criteriaList: { gap: 8 },
    checkRow: {
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    checkLabel: { flex: 1, fontSize: 14, fontWeight: '600' },
    obsText: { fontSize: 13, fontStyle: 'italic' },
    actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 2 },
    primaryBtn: { flex: 1, minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 12 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
    doneTag: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
    doneTagText: { fontSize: 14, fontWeight: '800' },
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
    submitBtn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
