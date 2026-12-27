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

const TRAP_TYPES = [
    { value: 'AMARELA', label: 'Amarela' },
    { value: 'AZUL', label: 'Azul' },
    { value: 'FEROMONIO', label: 'Feromônio' },
    { value: 'LUMINOSA', label: 'Luminosa' },
    { value: 'MANUAL', label: 'Manual' },
];

function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getNowHM() {
    const now = new Date();
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function formatDateBR(raw) {
    if (!raw) return '-';
    const p = String(raw).split('T')[0].split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(raw);
}

function getTrapLabel(val) {
    return TRAP_TYPES.find((t) => t.value === val)?.label || val || 'Armadilha';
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

export default function ControlePragasArmadilhasScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');

    // Modal Registrar Contagem
    const [modalVisible, setModalVisible] = useState(false);
    const [codigo, setCodigo] = useState('');
    const [tipo, setTipo] = useState('AMARELA');
    const [talhao, setTalhao] = useState('');
    const [pragaAlvo, setPragaAlvo] = useState('');
    const [contagem, setContagem] = useState('0');
    const [limiteAcao, setLimiteAcao] = useState('10');
    const [dataColeta, setDataColeta] = useState(getTodayISO());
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
                .from('pragas_armadilhas')
                .select('*')
                .eq('is_deleted', 0)
                .order('data_coleta', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) {
                if (isMissingRelationError(error)) {
                    setOfflineNotice('Aguardando aplicação da migration 20261227000006_campo_contratos_suporte.sql no Supabase.');
                } else {
                    setOfflineNotice('Não foi possível sincronizar armadilhas agora.');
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
        const acimaLimite = items.filter(
            (i) => Number(i.contagem || 0) >= Number(i.limite_acao || 1)
        ).length;
        return { total: items.length, acimaLimite };
    }, [items]);

    const openNewModal = () => {
        setCodigo(`A-${String(items.length + 1).padStart(2, '0')}`);
        setTipo('AMARELA');
        setTalhao('');
        setPragaAlvo('');
        setContagem('0');
        setLimiteAcao('10');
        setDataColeta(getTodayISO());
        setObs('');
        setModalVisible(true);
    };

    const handleSave = async () => {
        const cleanCode = codigo.trim().toUpperCase();
        const contNum = parseInt(String(contagem || '0'), 10);
        const limNum = parseInt(String(limiteAcao || '10'), 10);

        if (!cleanCode) {
            Alert.alert('Atenção', 'Informe o código da armadilha.');
            return;
        }
        if (!talhao.trim()) {
            Alert.alert('Atenção', 'Informe o talhão ou setor.');
            return;
        }
        if (!pragaAlvo.trim()) {
            Alert.alert('Atenção', 'Informe a praga alvo.');
            return;
        }
        if (!Number.isFinite(contNum) || contNum < 0) {
            Alert.alert('Atenção', 'Contagem inválida.');
            return;
        }
        if (!Number.isFinite(limNum) || limNum <= 0) {
            Alert.alert('Atenção', 'Limite de ação deve ser maior que zero.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor.');
            return;
        }

        setSaving(true);
        try {
            const { error } = await supabase.from('pragas_armadilhas').insert({
                user_id: user.id,
                codigo_armadilha: cleanCode,
                tipo_armadilha: tipo,
                talhao_nome: talhao.trim(),
                praga_alvo: pragaAlvo.trim(),
                contagem: contNum,
                limite_acao: limNum,
                data_coleta: /^\d{4}-\d{2}-\d{2}$/.test(dataColeta.trim()) ? dataColeta.trim() : getTodayISO(),
                hora_coleta: getNowHM(),
                observacao: obs.trim() || null,
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Falha ao salvar contagem.');
                return;
            }
            setModalVisible(false);
            showToast('Contagem registrada!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao salvar contagem.');
        } finally {
            setSaving(false);
        }
    };

    const handleIncrement = async (item) => {
        const supabase = getSupabase();
        if (!supabase) return;
        const nextCount = Number(item.contagem || 0) + 1;

        setItems((prev) =>
            prev.map((row) => (row.uuid === item.uuid ? { ...row, contagem: nextCount } : row))
        );

        const { error } = await supabase
            .from('pragas_armadilhas')
            .update({ contagem: nextCount, hora_coleta: getNowHM(), last_updated: new Date().toISOString() })
            .eq('uuid', item.uuid);

        if (error) {
            Alert.alert('Erro', error.message || 'Não foi possível incrementar.');
            loadData();
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Remover Armadilha', `Remover registro "${item.codigo_armadilha}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Remover',
                style: 'destructive',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('pragas_armadilhas')
                        .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                        .eq('uuid', item.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao remover.');
                        return;
                    }
                    showToast('Armadilha removida.', 'success');
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => {
        const count = Number(item.contagem || 0);
        const limit = Number(item.limite_acao || 10);
        const isAlert = count >= limit;
        const badgeBg = isAlert ? (isDark ? '#2E230F' : '#FEF3C7') : (isDark ? '#0F2E1E' : '#DCFCE7');
        const badgeFg = isAlert ? (isDark ? '#FBBF24' : '#92400E') : (isDark ? '#4ADE80' : '#166534');

        return (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.dateText, { color: colors.primary }]}>
                            {formatDateBR(item.data_coleta)}{item.hora_coleta ? ` • ${item.hora_coleta}` : ''}
                        </Text>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>
                            Armadilha {item.codigo_armadilha} ({getTrapLabel(item.tipo_armadilha)})
                        </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                        <Text style={[styles.badgeText, { color: badgeFg }]}>
                            {isAlert ? 'Alerta' : 'Normal'}
                        </Text>
                    </View>
                </View>

                <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                    {item.talhao_nome} • <Text style={{ color: colors.text, fontWeight: '800' }}>{count} / {limit}</Text> {item.praga_alvo}
                </Text>

                {item.observacao ? (
                    <Text style={[styles.obsText, { color: colors.textSecondary }]}>{item.observacao}</Text>
                ) : null}

                <View style={styles.actionsRow}>
                    <TouchableOpacity
                        style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                        onPress={() => handleIncrement(item)}
                    >
                        <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>Registrar +1 captura</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.deleteBtn, { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' }]}
                        onPress={() => handleDelete(item)}
                        accessibilityLabel="Remover armadilha"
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
                    <Ionicons name="bug-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiVal, { color: colors.text }]}>{kpis.total}</Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Armadilhas Ativas</Text>
                </View>
                <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="warning-outline" size={18} color="#D97706" />
                    <Text style={[styles.kpiVal, { color: kpis.acimaLimite > 0 ? '#D97706' : colors.text }]}>
                        {kpis.acimaLimite}
                    </Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Acima do Nível</Text>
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
                        <Text style={styles.heroTitle}>Pragas e Armadilhas</Text>
                        <Text style={styles.heroSubtitle}>Monitoramento integrado por armadilha</Text>
                    </View>
                    <TouchableOpacity style={styles.iconBtn} onPress={openNewModal} accessibilityLabel="Registrar contagem">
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
                            <Ionicons name="bug-outline" size={34} color={colors.textSecondary} />
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>Nenhuma armadilha cadastrada</Text>
                            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                                Toque no botão + para registrar uma contagem.
                            </Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, bottom: Math.max(insets.bottom, 16) + 12 }]}
                onPress={openNewModal}
                accessibilityLabel="Registrar contagem"
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Registrar Contagem</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Código *</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={codigo}
                                        onChangeText={setCodigo}
                                        placeholder="A-01"
                                        placeholderTextColor="#64748B"
                                        autoCapitalize="characters"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Data (AAAA-MM-DD)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={dataColeta}
                                        onChangeText={setDataColeta}
                                        placeholder="2026-12-27"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Tipo de Armadilha</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                {TRAP_TYPES.map((t) => (
                                    <TouchableOpacity
                                        key={t.value}
                                        style={[
                                            styles.chip,
                                            {
                                                borderColor: tipo === t.value ? colors.primary : colors.border,
                                                backgroundColor: tipo === t.value ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setTipo(t.value)}
                                    >
                                        <Text style={{ color: tipo === t.value ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {t.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <Text style={[styles.label, { color: colors.text }]}>Talhão / Setor *</Text>
                            <TextInput
                                style={styles.input}
                                value={talhao}
                                onChangeText={setTalhao}
                                placeholder="Ex.: Estufa 01"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Praga Alvo *</Text>
                            <TextInput
                                style={styles.input}
                                value={pragaAlvo}
                                onChangeText={setPragaAlvo}
                                placeholder="Ex.: Tripes, Mosca-branca, Traça"
                                placeholderTextColor="#64748B"
                            />

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Contagem</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={contagem}
                                        onChangeText={setContagem}
                                        keyboardType="number-pad"
                                        placeholder="0"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Limite de Ação</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={limiteAcao}
                                        onChangeText={setLimiteAcao}
                                        keyboardType="number-pad"
                                        placeholder="10"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                                value={obs}
                                onChangeText={setObs}
                                placeholder="Localização exata ou condição..."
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
                                    <Text style={styles.submitBtnText}>Salvar Contagem</Text>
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
    metaLine: { fontSize: 13.5, fontWeight: '600' },
    obsText: { fontSize: 13, fontStyle: 'italic' },
    actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    primaryBtn: { flex: 1, minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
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
