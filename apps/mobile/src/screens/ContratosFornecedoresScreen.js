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
import { formatUpperInput } from '../utils/formStandard';

const TIPOS = [
    { value: 'COMPRA_INSUMOS', label: 'Insumos' },
    { value: 'VENDA_SAFRA', label: 'Venda Safra' },
    { value: 'SERVICO', label: 'Serviço' },
];

const STATUS_FLOW = ['ATIVO', 'RENOVACAO', 'ENCERRADO'];

const STATUS_META = {
    ATIVO: { label: 'Ativo', bg: '#DCFCE7', fg: '#166534', darkBg: '#0F2E1E', darkFg: '#4ADE80' },
    RENOVACAO: { label: 'Renovação', bg: '#FEF3C7', fg: '#92400E', darkBg: '#2E230F', darkFg: '#FBBF24' },
    ENCERRADO: { label: 'Encerrado', bg: '#E2E8F0', fg: '#334155', darkBg: '#1E293B', darkFg: '#CBD5E1' },
};

function formatDateBR(raw) {
    if (!raw) return '-';
    const p = String(raw).split('T')[0].split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(raw);
}

function formatCurrency(val) {
    return Number(val || 0).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    });
}

function getTipoLabel(val) {
    return TIPOS.find((t) => t.value === val)?.label || val || 'Contrato';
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

export default function ContratosFornecedoresScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');

    // Modal
    const [modalVisible, setModalVisible] = useState(false);
    const [contraparte, setContraparte] = useState('');
    const [tipo, setTipo] = useState('COMPRA_INSUMOS');
    const [escopo, setEscopo] = useState('');
    const [volume, setVolume] = useState('');
    const [valorUnitario, setValorUnitario] = useState('');
    const [unidadePreco, setUnidadePreco] = useState('kg');
    const [prazoPagamento, setPrazoPagamento] = useState('');
    const [vigencia, setVigencia] = useState('');
    const [status, setStatus] = useState('ATIVO');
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
                .from('contratos_fornecedores')
                .select('*')
                .eq('is_deleted', 0)
                .order('data_vigencia', { ascending: true })
                .order('created_at', { ascending: false });

            if (error) {
                if (isMissingRelationError(error)) {
                    setOfflineNotice('Aguardando aplicação da migration 20261227000006_campo_contratos_suporte.sql no Supabase.');
                } else {
                    setOfflineNotice('Não foi possível sincronizar contratos agora.');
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
        const ativos = items.filter((i) => i.status === 'ATIVO').length;
        const renovacao = items.filter((i) => i.status === 'RENOVACAO').length;
        return { ativos, renovacao };
    }, [items]);

    const openNewModal = () => {
        setContraparte('');
        setTipo('COMPRA_INSUMOS');
        setEscopo('');
        setVolume('');
        setValorUnitario('');
        setUnidadePreco('kg');
        setPrazoPagamento('');
        setVigencia('');
        setStatus('ATIVO');
        setObs('');
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (!contraparte.trim()) {
            Alert.alert('Atenção', 'Informe o nome do fornecedor ou comprador.');
            return;
        }
        const valNum = Number(String(valorUnitario || '0').replace(',', '.'));
        if (!Number.isFinite(valNum) || valNum < 0) {
            Alert.alert('Atenção', 'Valor unitário inválido.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor.');
            return;
        }

        setSaving(true);
        try {
            const { error } = await supabase.from('contratos_fornecedores').insert({
                user_id: user.id,
                contraparte_nome: contraparte.trim(),
                tipo_contrato: tipo,
                produto_escopo: escopo.trim() || null,
                volume_acordado: volume.trim() || null,
                valor_unitario: valNum,
                unidade_preco: unidadePreco.trim() || 'kg',
                prazo_pagamento: prazoPagamento.trim() || null,
                data_vigencia: /^\d{4}-\d{2}-\d{2}$/.test(vigencia.trim()) ? vigencia.trim() : null,
                status,
                observacao: obs.trim() || null,
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Falha ao salvar contrato.');
                return;
            }
            setModalVisible(false);
            showToast('Contrato salvo!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao salvar contrato.');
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
            .from('contratos_fornecedores')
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
        Alert.alert('Remover Contrato', `Remover contrato com "${item.contraparte_nome}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Remover',
                style: 'destructive',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('contratos_fornecedores')
                        .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                        .eq('uuid', item.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao remover.');
                        return;
                    }
                    showToast('Contrato removido.', 'success');
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => {
        const meta = STATUS_META[item.status] || STATUS_META.ATIVO;
        return (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.typeText, { color: colors.primary }]}>
                            {getTipoLabel(item.tipo_contrato)}
                        </Text>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>
                            {item.contraparte_nome}
                        </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: isDark ? meta.darkBg : meta.bg }]}>
                        <Text style={[styles.badgeText, { color: isDark ? meta.darkFg : meta.fg }]}>
                            {meta.label}
                        </Text>
                    </View>
                </View>

                <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                    {item.data_vigencia ? `Vigência até ${formatDateBR(item.data_vigencia)}` : 'Sem vencimento definido'}
                </Text>

                <Text style={[styles.metaLine, { color: colors.text }]}>
                    {[
                        item.produto_escopo,
                        item.volume_acordado,
                        Number(item.valor_unitario || 0) > 0
                            ? `${formatCurrency(item.valor_unitario)}/${item.unidade_preco || 'un'}`
                            : null,
                        item.prazo_pagamento ? `Prazo ${item.prazo_pagamento}` : null,
                    ]
                        .filter(Boolean)
                        .join('  •  ') || 'Condições não informadas'}
                </Text>

                {item.observacao ? (
                    <Text style={[styles.obsText, { color: colors.textSecondary }]}>{item.observacao}</Text>
                ) : null}

                <View style={styles.actionsRow}>
                    <TouchableOpacity
                        style={[styles.outlineBtn, { borderColor: colors.border, backgroundColor: colors.background }]}
                        onPress={() => handleCycleStatus(item)}
                    >
                        <Ionicons name="sync-outline" size={16} color={colors.primary} />
                        <Text style={[styles.outlineBtnText, { color: colors.text }]}>Mudar status</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                        style={[styles.deleteBtn, { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' }]}
                        onPress={() => handleDelete(item)}
                        accessibilityLabel="Remover contrato"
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
                    <Ionicons name="document-text-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiVal, { color: colors.text }]}>{kpis.ativos}</Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Contratos Ativos</Text>
                </View>
                <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="time-outline" size={18} color="#D97706" />
                    <Text style={[styles.kpiVal, { color: kpis.renovacao > 0 ? '#D97706' : colors.text }]}>
                        {kpis.renovacao}
                    </Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Em Renovação</Text>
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
                        <Text style={styles.heroTitle}>Contratos</Text>
                        <Text style={styles.heroSubtitle}>Fornecedores e compradores</Text>
                    </View>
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
                            <Ionicons name="document-text-outline" size={34} color={colors.textSecondary} />
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>Nenhum contrato cadastrado</Text>
                            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                                Toque no botão + para registrar um contrato comercial.
                            </Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, bottom: Math.max(insets.bottom, 16) + 12 }]}
                onPress={openNewModal}
                accessibilityLabel="Novo contrato"
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Novo Contrato</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            <Text style={[styles.label, { color: colors.text }]}>Fornecedor / Comprador *</Text>
                            <TextInput
                                style={styles.input}
                                value={contraparte}
                                onChangeText={(t) => setContraparte(formatUpperInput(t))}
                                autoCapitalize="characters"
                                placeholder="Ex.: Empório Hortifrúti Premium"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Tipo de Contrato</Text>
                            <View style={styles.chipsRow}>
                                {TIPOS.map((t) => (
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
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Produto / Escopo</Text>
                            <TextInput
                                style={styles.input}
                                value={escopo}
                                onChangeText={(t) => setEscopo(formatUpperInput(t))}
                                autoCapitalize="characters"
                                placeholder="Ex.: Bioestimulantes ou Morango"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Volume Acordado</Text>
                            <TextInput
                                style={styles.input}
                                value={volume}
                                onChangeText={(t) => setVolume(formatUpperInput(t))}
                                autoCapitalize="characters"
                                placeholder="Ex.: 120 caixas/semana"
                                placeholderTextColor="#64748B"
                            />

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Valor Unitário (R$)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={valorUnitario}
                                        onChangeText={setValorUnitario}
                                        keyboardType="decimal-pad"
                                        placeholder="0,00"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Unidade</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={unidadePreco}
                                        onChangeText={(t) => setUnidadePreco(formatUpperInput(t))}
                                        autoCapitalize="characters"
                                        placeholder="kg / cx / sc"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Prazo Pagamento</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={prazoPagamento}
                                        onChangeText={(t) => setPrazoPagamento(formatUpperInput(t))}
                                        autoCapitalize="characters"
                                        placeholder="Ex.: 28 dias"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Vigência (AAAA-MM-DD)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={vigencia}
                                        onChangeText={setVigencia}
                                        placeholder="2027-06-30"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Status</Text>
                            <View style={styles.chipsRow}>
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
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                                value={obs}
                                onChangeText={(t) => setObs(formatUpperInput(t))}
                                autoCapitalize="characters"
                                placeholder="Cláusulas ou observações..."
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
                                    <Text style={styles.submitBtnText}>Salvar Contrato</Text>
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
    typeText: { fontSize: 12, fontWeight: '800' },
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
    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    submitBtn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
