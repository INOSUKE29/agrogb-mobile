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

const TIPOS = [
    { value: 'PREVENTIVA', label: 'Preventiva' },
    { value: 'CORRETIVA', label: 'Corretiva' },
    { value: 'REVISAO', label: 'Revisão' },
];

const STATUS_OPTIONS = [
    { value: 'AGENDADA', label: 'Agendada' },
    { value: 'EM_ANDAMENTO', label: 'Em andamento' },
    { value: 'CONCLUIDA', label: 'Concluída' },
];

const STATUS_BADGE = {
    AGENDADA: { label: 'Agendada', bg: '#FEF3C7', fg: '#92400E', darkBg: '#2E230F', darkFg: '#FBBF24' },
    EM_ANDAMENTO: { label: 'Em andamento', bg: '#E0F2FE', fg: '#075985', darkBg: '#132644', darkFg: '#7DD3FC' },
    CONCLUIDA: { label: 'Concluída', bg: '#DCFCE7', fg: '#166534', darkBg: '#0F2E1E', darkFg: '#4ADE80' },
};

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

function toIsoDate(raw) {
    if (!raw) return '';
    const trimmed = String(raw).trim().split('T')[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    const br = trimmed.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    if (br) return `${br[3]}-${br[2]}-${br[1]}`;
    return '';
}

function formatDateBR(raw) {
    const iso = toIsoDate(raw);
    if (!iso) return raw ? String(raw) : '-';
    const p = iso.split('-');
    return `${p[2]}/${p[1]}/${p[0]}`;
}

function formatCurrency(val) {
    return Number(val || 0).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    });
}

function isMigrationIssue(err) {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        code === '42703' ||
        code === 'PGRST204' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist') ||
        msg.includes('column')
    );
}

export default function ManutencaoMaquinasScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [items, setItems] = useState([]);
    const [maquinas, setMaquinas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');

    // Modal Abrir OS
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedMaqUuid, setSelectedMaqUuid] = useState('');
    const [maquinaNome, setMaquinaNome] = useState('');
    const [tipoManutencao, setTipoManutencao] = useState('PREVENTIVA');
    const [descricao, setDescricao] = useState('');
    const [dataOs, setDataOs] = useState(getTodayISO());
    const [horimetro, setHorimetro] = useState('');
    const [proximaRev, setProximaRev] = useState('');
    const [oficina, setOficina] = useState('');
    const [valor, setValor] = useState('');
    const [statusOs, setStatusOs] = useState('AGENDADA');
    const [obs, setObs] = useState('');
    const [saving, setSaving] = useState(false);

    const loadData = useCallback(async () => {
        try {
            // Máquinas locais (SQLite offline-first)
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
                .from('manutencao_frota')
                .select('*')
                .eq('is_deleted', 0)
                .order('created_at', { ascending: false });

            if (error) {
                if (isMigrationIssue(error)) {
                    setOfflineNotice('Aguardando aplicação da migration 20261227000005_frota_manutencao_combustivel.sql no Supabase.');
                } else {
                    setOfflineNotice('Não foi possível sincronizar manutenções agora.');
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
        const currentMonth = getCurrentMonth();
        const pendentes = items.filter(
            (i) => i.status === 'AGENDADA' || i.status === 'EM_ANDAMENTO'
        ).length;
        const custoMes = items
            .filter((i) => (toIsoDate(i.data) || toIsoDate(i.created_at)).startsWith(currentMonth))
            .reduce((acc, i) => acc + Number(i.valor || 0), 0);
        return { pendentes, custoMes };
    }, [items]);

    const openNewModal = () => {
        const first = maquinas[0];
        setSelectedMaqUuid(first?.uuid || '');
        setMaquinaNome(first?.nome || '');
        setTipoManutencao('PREVENTIVA');
        setDescricao('');
        setDataOs(getTodayISO());
        setHorimetro(first?.horimetro_atual !== null && first?.horimetro_atual !== undefined ? String(first.horimetro_atual) : '');
        setProximaRev('');
        setOficina('');
        setValor('');
        setStatusOs('AGENDADA');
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
        const cleanDesc = descricao.trim().toUpperCase();
        const valorNum = Number(String(valor || '0').replace(',', '.'));
        const horNum = horimetro.trim() ? Number(horimetro.replace(',', '.')) : null;
        const proxNum = proximaRev.trim() ? Number(proximaRev.replace(',', '.')) : null;

        if (cleanNome.length < 2) {
            Alert.alert('Atenção', 'Selecione ou informe a máquina.');
            return;
        }
        if (cleanDesc.length < 3) {
            Alert.alert('Atenção', 'Informe a descrição do serviço.');
            return;
        }
        if (!Number.isFinite(valorNum) || valorNum < 0) {
            Alert.alert('Atenção', 'Valor inválido.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor.');
            return;
        }

        setSaving(true);
        try {
            const { error } = await supabase.from('manutencao_frota').insert({
                user_id: user.id,
                maquina_uuid: selectedMaqUuid || null,
                maquina_nome: cleanNome,
                tipo_manutencao: tipoManutencao,
                data: dataOs.trim() || getTodayISO(),
                descricao: cleanDesc,
                horimetro_registro: Number.isFinite(horNum) ? horNum : null,
                proxima_revisao_h: Number.isFinite(proxNum) ? proxNum : null,
                fornecedor_oficina: oficina.trim() ? oficina.trim().toUpperCase() : null,
                valor: valorNum,
                status: statusOs,
                observacao: obs.trim() || null,
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Não foi possível salvar a OS.');
                return;
            }
            setModalVisible(false);
            showToast('OS de manutenção registrada!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao salvar OS.');
        } finally {
            setSaving(false);
        }
    };

    const handleMarkDone = (item) => {
        Alert.alert('Concluir OS', `Marcar "${item.descricao}" como concluída?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Concluir',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('manutencao_frota')
                        .update({ status: 'CONCLUIDA', last_updated: new Date().toISOString() })
                        .eq('uuid', item.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao atualizar OS.');
                        return;
                    }
                    showToast('OS marcada como concluída!', 'success');
                    loadData();
                },
            },
        ]);
    };

    const handleDelete = (item) => {
        Alert.alert('Remover OS', `Remover "${item.descricao || 'Manutenção'}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Remover',
                style: 'destructive',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('manutencao_frota')
                        .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                        .eq('uuid', item.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao remover OS.');
                        return;
                    }
                    showToast('Registro removido.', 'success');
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => {
        const badge = STATUS_BADGE[item.status] || STATUS_BADGE.CONCLUIDA;
        const maqLabel = item.maquina_nome || maquinas.find((m) => m.uuid === item.maquina_uuid)?.nome || 'Máquina';
        const isDone = item.status === 'CONCLUIDA';

        return (
            <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <View style={styles.cardTopRow}>
                    <View style={{ flex: 1 }}>
                        <Text style={[styles.cardTitle, { color: colors.text }]}>{maqLabel}</Text>
                        <Text style={[styles.subText, { color: colors.textSecondary }]}>
                            {item.descricao || 'Serviço'}
                        </Text>
                    </View>
                    <View style={[styles.badge, { backgroundColor: isDark ? badge.darkBg : badge.bg }]}>
                        <Text style={[styles.badgeText, { color: isDark ? badge.darkFg : badge.fg }]}>
                            {badge.label}
                        </Text>
                    </View>
                </View>

                <View style={styles.metaRowWrap}>
                    <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                        Data: <Text style={{ color: colors.text, fontWeight: '700' }}>{formatDateBR(item.data || item.created_at)}</Text>
                    </Text>
                    <Text style={[styles.priceText, { color: colors.primary }]}>
                        {formatCurrency(item.valor)}
                    </Text>
                </View>

                {(item.fornecedor_oficina || item.horimetro_registro) ? (
                    <Text style={[styles.metaText, { color: colors.textSecondary }]}>
                        {item.fornecedor_oficina ? `Oficina: ${item.fornecedor_oficina}` : ''}
                        {item.fornecedor_oficina && item.horimetro_registro ? '  •  ' : ''}
                        {item.horimetro_registro ? `${Number(item.horimetro_registro).toLocaleString('pt-BR')} h` : ''}
                    </Text>
                ) : null}

                <View style={styles.actionsRow}>
                    {!isDone ? (
                        <TouchableOpacity
                            style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                            onPress={() => handleMarkDone(item)}
                        >
                            <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
                            <Text style={styles.primaryBtnText}>Marcar Concluída</Text>
                        </TouchableOpacity>
                    ) : (
                        <View style={styles.doneTag}>
                            <Ionicons name="checkmark-done-outline" size={16} color={colors.primary} />
                            <Text style={[styles.doneTagText, { color: colors.primary }]}>
                                {item.financeiro_lancado ? 'Lançada no Financeiro' : 'Concluída'}
                            </Text>
                        </View>
                    )}

                    <TouchableOpacity
                        style={[styles.deleteBtn, { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' }]}
                        onPress={() => handleDelete(item)}
                        accessibilityLabel="Remover OS"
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
                    <Ionicons name="build-outline" size={18} color="#D97706" />
                    <Text style={[styles.kpiVal, { color: colors.text }]}>{kpis.pendentes}</Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Revisões Pendentes</Text>
                </View>
                <View style={[styles.kpiCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <Ionicons name="cash-outline" size={18} color={colors.primary} />
                    <Text style={[styles.kpiVal, { color: colors.text, fontSize: 18 }]}>
                        {formatCurrency(kpis.custoMes)}
                    </Text>
                    <Text style={[styles.kpiLbl, { color: colors.textSecondary }]}>Custo do Mês</Text>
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
                        <Text style={styles.heroTitle}>Manutenção de Máquinas</Text>
                        <Text style={styles.heroSubtitle}>Ordens de serviço e revisões</Text>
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
                            <Ionicons name="construct-outline" size={34} color={colors.textSecondary} />
                            <Text style={[styles.emptyTitle, { color: colors.text }]}>Nenhuma OS registrada</Text>
                            <Text style={[styles.emptySub, { color: colors.textSecondary }]}>
                                Toque no botão + para abrir uma ordem de serviço.
                            </Text>
                        </View>
                    }
                />
            )}

            <TouchableOpacity
                style={[styles.fab, { backgroundColor: colors.primary, bottom: Math.max(insets.bottom, 16) + 12 }]}
                onPress={openNewModal}
                accessibilityLabel="Abrir OS"
            >
                <Ionicons name="add" size={28} color="#FFFFFF" />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Abrir Ordem de Serviço</Text>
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
                                placeholder="Ex.: TRATOR MF 4275"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Tipo</Text>
                            <View style={styles.chipsRow}>
                                {TIPOS.map((t) => (
                                    <TouchableOpacity
                                        key={t.value}
                                        style={[
                                            styles.chip,
                                            {
                                                borderColor: tipoManutencao === t.value ? colors.primary : colors.border,
                                                backgroundColor: tipoManutencao === t.value ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setTipoManutencao(t.value)}
                                    >
                                        <Text style={{ color: tipoManutencao === t.value ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {t.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Descrição do Serviço *</Text>
                            <TextInput
                                style={styles.input}
                                value={descricao}
                                onChangeText={setDescricao}
                                placeholder="Ex.: TROCA DE ÓLEO E FILTROS"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Data (AAAA-MM-DD)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={dataOs}
                                        onChangeText={setDataOs}
                                        placeholder="2026-12-27"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Valor (R$)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={valor}
                                        onChangeText={setValor}
                                        keyboardType="decimal-pad"
                                        placeholder="0,00"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <View style={styles.rowTwo}>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Horímetro (h)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={horimetro}
                                        onChangeText={setHorimetro}
                                        keyboardType="decimal-pad"
                                        placeholder="0"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                                <View style={{ flex: 1 }}>
                                    <Text style={[styles.label, { color: colors.text }]}>Próx. Revisão (h)</Text>
                                    <TextInput
                                        style={styles.input}
                                        value={proximaRev}
                                        onChangeText={setProximaRev}
                                        keyboardType="decimal-pad"
                                        placeholder="0"
                                        placeholderTextColor="#64748B"
                                    />
                                </View>
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Status</Text>
                            <View style={styles.chipsRow}>
                                {STATUS_OPTIONS.map((s) => (
                                    <TouchableOpacity
                                        key={s.value}
                                        style={[
                                            styles.chip,
                                            {
                                                borderColor: statusOs === s.value ? colors.primary : colors.border,
                                                backgroundColor: statusOs === s.value ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setStatusOs(s.value)}
                                    >
                                        <Text style={{ color: statusOs === s.value ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {s.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>

                            <Text style={[styles.label, { color: colors.text }]}>Oficina / Fornecedor</Text>
                            <TextInput
                                style={styles.input}
                                value={oficina}
                                onChangeText={setOficina}
                                placeholder="Ex.: OFICINA CENTRAL"
                                placeholderTextColor="#64748B"
                                autoCapitalize="characters"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Observação</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 68, textAlignVertical: 'top' }]}
                                value={obs}
                                onChangeText={setObs}
                                placeholder="Peças ou anotações..."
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
                                    <Text style={styles.submitBtnText}>Salvar OS</Text>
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
    cardTitle: { fontSize: 16, fontWeight: '800' },
    subText: { fontSize: 13, fontWeight: '600', marginTop: 2 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    metaRowWrap: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    metaText: { fontSize: 13 },
    priceText: { fontSize: 16, fontWeight: '800' },
    actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 },
    primaryBtn: { flex: 1, minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
    doneTag: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 48 },
    doneTagText: { fontSize: 13, fontWeight: '700' },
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
    chipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    submitBtn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
