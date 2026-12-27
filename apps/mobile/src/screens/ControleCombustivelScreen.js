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
import { getMaquinas } from '../database/database';
import { showToast } from '../components/ui/Toast';

const COMBUSTIVEIS = [
    { value: 'DIESEL_S10', label: 'Diesel S10' },
    { value: 'DIESEL_S500', label: 'Diesel S500' },
    { value: 'GASOLINA', label: 'Gasolina' },
    { value: 'ETANOL', label: 'Etanol' },
    { value: 'ARLA_32', label: 'Arla 32' },
];

function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function getCurrentMonth() {
    return getTodayISO().slice(0, 7);
}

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

function getCombustivelLabel(value) {
    return COMBUSTIVEIS.find((c) => c.value === value)?.label || String(value || '-');
}

function isMigrationIssue(err) {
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

export default function ControleCombustivelScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [items, setItems] = useState([]);
    const [maquinas, setMaquinas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');

    // Modal Registrar Abastecimento
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedMaqUuid, setSelectedMaqUuid] = useState('');
    const [maquinaNome, setMaquinaNome] = useState('');
    const [dataAbast, setDataAbast] = useState(getTodayISO());
    const [tipoCombustivel, setTipoCombustivel] = useState('DIESEL_S10');
    const [litros, setLitros] = useState('');
    const [valorLitro, setValorLitro] = useState('');
    const [horimetro, setHorimetro] = useState('');
    const [operador, setOperador] = useState('');
    const [posto, setPosto] = useState('');
    const [obs, setObs] = useState('');
    const [saving, setSaving] = useState(false);

    const loadData = useCallback(async () => {
        try {
            try {
                const localMaq = await getMaquinas();
                setMaquinas(Array.isArray(localMaq) ? localMaq : []);
            } catch {
                setMaquinas([]);
            }

            const supabase = getSupabase();
            if (!supabase || !user?.id) {
                setOfflineNotice('Sem conexão com a nuvem ou sessão ativa.');
                setItems([]);
                return;
            }

            const { data, error } = await supabase
                .from('frota_abastecimentos')
                .select('*')
                .eq('is_deleted', 0)
                .order('data_abastecimento', { ascending: false })
                .order('created_at', { ascending: false });

            if (error) {
                if (isMigrationIssue(error)) {
                    setOfflineNotice('Aguardando aplicação da migration 20261227000005_frota_manutencao_combustivel.sql no Supabase.');
                } else {
                    setOfflineNotice('Não foi possível sincronizar abastecimentos agora.');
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
        const month = getCurrentMonth();
        const doMes = items.filter((i) => String(i.data_abastecimento || '').startsWith(month));
        const litrosMes = doMes.reduce((acc, i) => acc + Number(i.litros || 0), 0);
        const gastoMes = doMes.reduce((acc, i) => acc + Number(i.valor_total || 0), 0);
        const mediaLitro = litrosMes > 0 ? gastoMes / litrosMes : 0;
        return { litrosMes, gastoMes, mediaLitro };
    }, [items]);

    const autoTotal = useMemo(() => {
        const l = Number(String(litros || '0').replace(',', '.'));
        const vl = Number(String(valorLitro || '0').replace(',', '.'));
        if (!Number.isFinite(l) || !Number.isFinite(vl)) return 0;
        return Math.max(0, l * vl);
    }, [litros, valorLitro]);

    const openNewModal = () => {
        const first = maquinas[0];
        setSelectedMaqUuid(first?.uuid || '');
        setMaquinaNome(first?.nome || '');
        setDataAbast(getTodayISO());
        setTipoCombustivel('DIESEL_S10');
        setLitros('');
        setValorLitro('');
        setHorimetro(first?.horimetro_atual !== null && first?.horimetro_atual !== undefined ? String(first.horimetro_atual) : '');
        setOperador('');
        setPosto('');
        setObs('');
        setModalVisible(true);
    };

    const handleSelectMaquina = (m) => {
        setSelectedMaqUuid(m.uuid);
        setMaquinaNome(m.nome);
        if (m.horimetro_atual !== null && m.horimetro_atual !== undefined) {
            setHorimetro(String(m.horimetro_atual));
        }
    };

    const handleSave = async () => {
        const cleanNome = maquinaNome.trim().toUpperCase();
        const lNum = Number(String(litros || '0').replace(',', '.'));
        const vlNum = Number(String(valorLitro || '0').replace(',', '.'));
        const horNum = horimetro.trim() ? Number(horimetro.replace(',', '.')) : null;

        if (cleanNome.length < 2) {
            Alert.alert('Atenção', 'Selecione ou informe a máquina.');
            return;
        }
        if (!Number.isFinite(lNum) || lNum <= 0) {
            Alert.alert('Atenção', 'Informe uma quantidade de litros maior que zero.');
            return;
        }
        if (!Number.isFinite(vlNum) || vlNum < 0) {
            Alert.alert('Atenção', 'Valor por litro inválido.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor.');
            return;
        }

        const totalNum = Number((lNum * vlNum).toFixed(2));
        setSaving(true);
        try {
            const { error } = await supabase.from('frota_abastecimentos').insert({
                user_id: user.id,
                maquina_uuid: selectedMaqUuid || null,
                maquina_nome: cleanNome,
                data_abastecimento: dataAbast.trim() || getTodayISO(),
                tipo_combustivel: tipoCombustivel,
                litros: lNum,
                valor_litro: vlNum,
                valor_total: totalNum,
                horimetro_atual: Number.isFinite(horNum) ? horNum : null,
                operador_nome: operador.trim() ? operador.trim().toUpperCase() : null,
                posto_origem: posto.trim() ? posto.trim().toUpperCase() : null,
                observacao: obs.trim() || null,
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Falha ao salvar abastecimento.');
                return;
            }
            setModalVisible(false);
            showToast('Abastecimento registrado!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao salvar abastecimento.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = (item) => {
        Alert.alert(
            'Remover Abastecimento',
            `Remover abastecimento de ${item.maquina_nome} (${formatDateBR(item.data_abastecimento)})?`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Remover',
                    style: 'destructive',
                    onPress: async () => {
                        const supabase = getSupabase();
                        if (!supabase) return;
                        const { error } = await supabase
                            .from('frota_abastecimentos')
                            .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                            .eq('uuid', item.uuid);
                        if (error) {
                            Alert.alert('Erro', error.message || 'Falha ao remover.');
                            return;
                        }
                        showToast('Abastecimento removido.', 'success');
                        loadData();
                    },
                },
            ]
        );
    };

    const renderItem = ({ item }) => (
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardTopRow}>
                <View style={{ flex: 1 }}>
                    <Text style={[styles.cardTitle, { color: colors.text }]}>{item.maquina_nome}</Text>
                    <Text style={[styles.subText, { color: colors.textSecondary }]}>
                        {getCombustivelLabel(item.tipo_combustivel)} • {formatDateBR(item.data_abastecimento)}
                    </Text>
                </View>
                <TouchableOpacity
                    style={[styles.deleteBtn, { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' }]}
                    onPress={() => handleDelete(item)}
                    accessibilityLabel="Remover abastecimento"
                >
                    <Ionicons name="trash-outline" size={18} color={isDark ? '#FCA5A5' : '#DC2626'} />
                </TouchableOpacity>
            </View>

            <View style={styles.statsRow}>
                <View>
                    <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Litros</Text>
                    <Text style={[styles.statVal, { color: colors.text }]}>
                        {Number(item.litros || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 })} L
                    </Text>
                </View>
                <View>
                    <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Preço/L</Text>
                    <Text style={[styles.statVal, { color: colors.text }]}>
                        {formatCurrency(item.valor_litro)}
                    </Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                    <Text style={[styles.statLabel, { color: colors.textSecondary }]}>Total</Text>
                    <Text style={[styles.statVal, { color: colors.primary }]}>
                        {formatCurrency(item.valor_total)}
                    </Text>
                </View>
            </View>

            {(item.operador_nome || item.posto_origem || item.horimetro_atual) ? (
                <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                    {[
                        item.operador_nome ? `Op.: ${item.operador_nome}` : null,
                        item.posto_origem ? item.posto_origem : null,
                        item.horimetro_atual ? `${Number(item.horimetro_atual).toLocaleString('pt-BR')} h` : null,
                    ]
                        .filter(Boolean)
                        .join('  •  ')}
                </Text>
            ) : null}
        </View>
    );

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
                    <Ionicons name="speedometer-outline" size={18} color="#0284C7" />
                    <Text style={[styles.kpiVal, { color: colors.text }]}>
                        {kpis.litrosMes.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} L
                    </Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Litros no Mês</Text>
                </View>
                <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="water-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiVal, { color: colors.text, fontSize: 18 }]}>
                        {formatCurrency(kpis.gastoMes)}
                    </Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>
                        {kpis.mediaLitro > 0 ? `Média ${formatCurrency(kpis.mediaLitro)}/L` : 'Gasto no Mês'}
                    </Text>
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
                    <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()}>
                        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTitle}>Controle de Combustível</Text>
                        <Text style={styles.heroSubtitle}>Abastecimentos, litros e médias</Text>
                    </View>
                    <TouchableOpacity style={styles.iconBtn} onPress={openNewModal}>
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
                            <Ionicons name="water-outline" size={34} color={colors.textSecondary} />
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>
                                Nenhum abastecimento registrado
                            </Text>
                            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                                Toque no botão + para lançar um abastecimento.
                            </Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, bottom: Math.max(insets.bottom, 16) + 12 }]}
                onPress={openNewModal}
                accessibilityLabel="Registrar Abastecimento"
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Registrar Abastecimento</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            {maquinas.length > 0 ? (
                                <>
                                    <Text style={[styles.label, { color: colors.text }]}>Selecionar Máquina</Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                        {maquinas.map((m) => (
                                            <TouchableOpacity
                                                key={m.uuid}
                                                style={[
                                                    styles.chip,
                                                    {
                                                        borderColor: selectedMaqUuid === m.uuid ? colors.primary : colors.border,
                                                        backgroundColor: selectedMaqUuid === m.uuid ? colors.primary : colors.background,
                                                    },
                                                ]}
                                                onPress={() => handleSelectMaquina(m)}
                                            >
                                                <Text style={{ color: selectedMaqUuid === m.uuid ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                                    {m.nome}
                                                </Text>
                                            </TouchableOpacity>
                                        ))}
                                    </ScrollView>
                                </>
                            ) : null}

                            <Text style={[styles.label, { color: colors.text }]}>Nome da Máquina *</Text>
                            <TextInput
                                style={styles.input}
                                value={maquinaNome}
                                onChangeText={setMaquinaNome}
                                placeholder="Ex.: TRATOR JOHN DEERE"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Combustível</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                {COMBUSTIVEIS.map((c) => (
                                    <TouchableOpacity
                                        key={c.value}
                                        style={[
                                            styles.chip,
                                            {
                                                borderColor: tipoCombustivel === c.value ? colors.primary : colors.border,
                                                backgroundColor: tipoCombustivel === c.value ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setTipoCombustivel(c.value)}
                                    >
                                        <Text style={{ color: tipoCombustivel === c.value ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {c.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Litros *</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={litros}
                                        onChangeText={setLitros}
                                        keyboardType="decimal-pad"
                                        placeholder="0,0"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Valor/Litro (R$)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={valorLitro}
                                        onChangeText={setValorLitro}
                                        keyboardType="decimal-pad"
                                        placeholder="0,00"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <View style={[styles.totalBox, { backgroundColor: isDark ? '#0B1F15' : '#F0FDF4', borderColor: isDark ? '#1E5631' : '#BBF7D0' }]}>
                                <Text style={[styles.totalLabel, { color: isDark ? '#86EFAC' : '#166534' }]}>Total Calculado</Text>
                                <Text style={[styles.totalVal, { color: isDark ? '#4ADE80' : '#166534' }]}>{formatCurrency(autoTotal)}</Text>
                            </View>

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Data (AAAA-MM-DD)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={dataAbast}
                                        onChangeText={setDataAbast}
                                        placeholder="2026-12-27"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Horímetro / KM</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={horimetro}
                                        onChangeText={setHorimetro}
                                        keyboardType="decimal-pad"
                                        placeholder="0"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Operador</Text>
                            <TextInput
                                style={styles.input}
                                value={operador}
                                onChangeText={setOperador}
                                placeholder="Ex.: JOÃO SILVA"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Posto / Tanque</Text>
                            <TextInput
                                style={styles.input}
                                value={posto}
                                onChangeText={setPosto}
                                placeholder="Ex.: TANQUE INTERNO"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                                value={obs}
                                onChangeText={setObs}
                                placeholder="Notas adicionais..."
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
                                    <Text style={styles.submitBtnText}>Salvar Abastecimento</Text>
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
    card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 10 },
    cardTopRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
    cardTitle: { fontSize: 16, fontWeight: '800' },
    subText: { fontSize: 13, fontWeight: '600', marginTop: 2 },
    statsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    statLabel: { fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
    statVal: { fontSize: 15, fontWeight: '800', marginTop: 2 },
    metaText: { fontSize: 13 },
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
    totalBox: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 12, borderRadius: 12, borderWidth: 1 },
    totalLabel: { fontSize: 13, fontWeight: '700' },
    totalVal: { fontSize: 18, fontWeight: '800' },
    submitBtn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
