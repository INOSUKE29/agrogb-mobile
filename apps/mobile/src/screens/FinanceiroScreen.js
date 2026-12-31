import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, Alert, ScrollView } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { Ionicons } from '@expo/vector-icons';
import {
    getFinanceiroTransacoes,
    insertFinanceiroTransacao,
    updateFinanceiroTransacaoStatus,
    deleteFinanceiroTransacao,
    getFinanceiroDashboardStats,
} from '../database/database';
import AgroOptionsModal from '../components/common/AgroOptionsModal';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

const FILTROS = ['TODAS', 'A PAGAR', 'A RECEBER', 'PAGAS'];

const formatCurrency = (val) =>
    Number(val || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

const getDynamicStatus = (item, AGRO_COLORS) => {
    if (item.status === 'PAGO') return { label: 'PAGO', color: AGRO_COLORS.info, icon: 'checkmark-circle', variant: 'default' };
    if (item.status === 'CANCELADO') return { label: 'CANCELADO', color: AGRO_COLORS.textMuted, icon: 'close-circle', variant: 'default' };

    const today = new Date().toISOString().split('T')[0];
    if (item.vencimento < today) {
        return { label: 'ATRASADO', color: AGRO_COLORS.danger, icon: 'alert-circle', variant: 'danger' };
    }
    if (item.vencimento === today) {
        return { label: 'VENCE HOJE', color: AGRO_COLORS.amberDark, icon: 'warning', variant: 'amber' };
    }
    if (item.tipo === 'PAGAR') return { label: 'A PAGAR', color: AGRO_COLORS.danger, icon: 'time', variant: 'danger' };
    if (item.tipo === 'RECEBER') return { label: 'A RECEBER', color: AGRO_COLORS.primary, icon: 'time', variant: 'accent' };
    return { label: 'PENDENTE', color: AGRO_COLORS.textMuted, icon: 'help', variant: 'default' };
};

export default function FinanceiroScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [transacoes, setTransacoes] = useState([]);
    const [stats, setStats] = useState({ saldoReal: 0, aPagar: 0, aReceber: 0 });
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState('TODAS');
    const [modalVisible, setModalVisible] = useState(false);
    const [selectedItemActions, setSelectedItemActions] = useState(null);

    const [tipo, setTipo] = useState('PAGAR');
    const [descricao, setDescricao] = useState('');
    const [valor, setValor] = useState('');
    const [vencimento, setVencimento] = useState('');
    const [entidadeNome, setEntidadeNome] = useState('');
    const [categoria, setCategoria] = useState('');

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [dataTransacoes, dataStats] = await Promise.all([
                getFinanceiroTransacoes(),
                getFinanceiroDashboardStats(),
            ]);
            setTransacoes(dataTransacoes || []);
            setStats(dataStats || { saldoReal: 0, aPagar: 0, aReceber: 0 });
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const resetForm = () => {
        setTipo('PAGAR');
        setDescricao('');
        setValor('');
        setVencimento(new Date().toISOString().split('T')[0]);
        setEntidadeNome('');
        setCategoria('');
    };

    const handleSaveTransacao = async () => {
        if (!descricao.trim() || !valor.trim() || !vencimento.trim()) {
            return Alert.alert('Atenção', 'Descrição, Valor e Vencimento são obrigatórios.');
        }
        try {
            await insertFinanceiroTransacao({
                uuid: uuidv4(),
                tipo,
                descricao: descricao.toUpperCase(),
                valor: parseFloat(valor.replace(',', '.')) || 0,
                vencimento,
                entidade_nome: entidadeNome.toUpperCase(),
                categoria: categoria.toUpperCase(),
                status: 'PENDENTE',
            });
            Alert.alert('Sucesso', 'Transação registrada com sucesso!');
            setModalVisible(false);
            loadData();
        } catch {
            Alert.alert('Erro', 'Não foi possível salvar a transação.');
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir Transação', `Deseja remover "${item.descricao}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Sim, Excluir',
                style: 'destructive',
                onPress: async () => {
                    await deleteFinanceiroTransacao(item.uuid);
                    setSelectedItemActions(null);
                    loadData();
                },
            },
        ]);
    };

    const handlePagarConta = async (uuid) => {
        const today = new Date().toISOString().split('T')[0];
        try {
            await updateFinanceiroTransacaoStatus(uuid, 'PAGO', today);
            loadData();
        } catch {
            Alert.alert('Erro', 'Não foi possível atualizar a transação.');
        }
    };

    const filteredTransacoes = transacoes.filter((t) => {
        if (filterStatus === 'TODAS') return true;
        if (filterStatus === 'PAGAS') return t.status === 'PAGO';
        if (filterStatus === 'A PAGAR') return t.tipo === 'PAGAR' && t.status !== 'PAGO';
        if (filterStatus === 'A RECEBER') return t.tipo === 'RECEBER' && t.status !== 'PAGO';
        return true;
    });

    const listHeader = (
        <View style={styles.topSection}>
            <AgroCard variant={stats.saldoReal >= 0 ? 'accent' : 'danger'} style={styles.saldoCard}>
                <Text style={styles.saldoLabel}>SALDO EM CAIXA</Text>
                <Text
                    style={[
                        styles.saldoValue,
                        { color: stats.saldoReal >= 0 ? AGRO_COLORS.primary : AGRO_COLORS.danger },
                    ]}
                >
                    {formatCurrency(stats.saldoReal)}
                </Text>
            </AgroCard>

            <View style={styles.kpiRow}>
                <AgroCard variant="danger" style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>A PAGAR</Text>
                    <Text style={[styles.kpiValue, { color: AGRO_COLORS.danger }]}>
                        {formatCurrency(stats.aPagar)}
                    </Text>
                </AgroCard>
                <AgroCard variant="accent" style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>A RECEBER</Text>
                    <Text style={[styles.kpiValue, { color: AGRO_COLORS.primary }]}>
                        {formatCurrency(stats.aReceber)}
                    </Text>
                </AgroCard>
            </View>

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersRow}>
                {FILTROS.map((f) => {
                    const active = filterStatus === f;
                    return (
                        <TouchableOpacity
                            key={f}
                            style={[styles.pill, active && styles.pillActive]}
                            onPress={() => setFilterStatus(f)}
                        >
                            <Text style={[styles.pillText, active && styles.pillTextActive]}>{f}</Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>
        </View>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Financeiro"
                subtitle="Caixa, contas a pagar e receber"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={filteredTransacoes}
                    keyExtractor={(item) => item.uuid}
                    ListHeaderComponent={listHeader}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => {
                        const dyn = getDynamicStatus(item, AGRO_COLORS);
                        const isReceber = item.tipo === 'RECEBER';
                        return (
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onLongPress={() => setSelectedItemActions(item)}
                            >
                                <AgroCard variant={dyn.variant} style={styles.itemCard}>
                                    <View style={styles.cardHeader}>
                                        <View style={styles.titleRow}>
                                            <View
                                                style={[
                                                    styles.iconBox,
                                                    { backgroundColor: isReceber ? AGRO_COLORS.primarySoftBg : AGRO_COLORS.dangerBg },
                                                ]}
                                            >
                                                <Ionicons
                                                    name={isReceber ? 'arrow-down' : 'arrow-up'}
                                                    size={16}
                                                    color={isReceber ? AGRO_COLORS.primary : AGRO_COLORS.danger}
                                                />
                                            </View>
                                            <Text style={styles.cardTitle} numberOfLines={1}>
                                                {item.descricao}
                                            </Text>
                                        </View>
                                        <View style={[styles.statusTag, { backgroundColor: `${dyn.color}18`, borderColor: dyn.color }]}>
                                            <Text style={[styles.statusText, { color: dyn.color }]}>{dyn.label}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.cardBody}>
                                        <View style={styles.flex}>
                                            <Text style={styles.infoLabel}>
                                                {item.talhao_nome ? 'CUSTEIO / TALHÃO' : isReceber ? 'CLIENTE' : 'FORNECEDOR'}
                                            </Text>
                                            <Text style={styles.infoValue} numberOfLines={1}>
                                                {item.talhao_nome || item.entidade_nome || '--'}
                                            </Text>
                                        </View>
                                        <View style={styles.alignEnd}>
                                            <Text style={styles.infoLabel}>VALOR</Text>
                                            <Text
                                                style={[
                                                    styles.infoValueLg,
                                                    { color: isReceber ? AGRO_COLORS.primary : AGRO_COLORS.textPrimary },
                                                ]}
                                            >
                                                {formatCurrency(item.valor)}
                                            </Text>
                                        </View>
                                    </View>

                                    <View style={styles.cardFooter}>
                                        <Ionicons name="calendar-outline" size={14} color={AGRO_COLORS.textMuted} />
                                        <Text style={styles.footerText}>Venc.: {item.vencimento}</Text>
                                        <View style={styles.flex} />
                                        {item.status !== 'PAGO' ? (
                                            <TouchableOpacity
                                                style={styles.payBtn}
                                                onPress={() => handlePagarConta(item.uuid)}
                                            >
                                                <Ionicons name="checkmark-done" size={14} color="#FFF" />
                                                <Text style={styles.payBtnTxt}>
                                                    {item.tipo === 'PAGAR' ? 'PAGAR' : 'RECEBER'}
                                                </Text>
                                            </TouchableOpacity>
                                        ) : null}
                                    </View>
                                </AgroCard>
                            </TouchableOpacity>
                        );
                    }}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhuma transação encontrada"
                            description="Registre lançamentos financeiros ou vendas/compras para controlar seu fluxo de caixa."
                            actionLabel="Nova transação"
                            onAction={() => {
                                resetForm();
                                setModalVisible(true);
                            }}
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Nova transação"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => {
                    resetForm();
                    setModalVisible(true);
                }}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={modalVisible} transparent animationType="slide">
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>Nova Transação</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
                            <View style={styles.typeRow}>
                                <TouchableOpacity
                                    style={[styles.typeBtn, tipo === 'PAGAR' && styles.typeBtnPagar]}
                                    onPress={() => setTipo('PAGAR')}
                                >
                                    <Text style={[styles.typeTxt, tipo === 'PAGAR' && styles.pillTextActive]}>
                                        A PAGAR
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.typeBtn, tipo === 'RECEBER' && styles.typeBtnReceber]}
                                    onPress={() => setTipo('RECEBER')}
                                >
                                    <Text style={[styles.typeTxt, tipo === 'RECEBER' && styles.pillTextActive]}>
                                        A RECEBER
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <AgroInput
                                label="Descrição *"
                                value={descricao}
                                onChangeText={setDescricao}
                                placeholder="Ex: Energia elétrica, Adubo..."
                            />
                            <View style={styles.typeRow}>
                                <View style={styles.flex}>
                                    <AgroInput
                                        label="Valor (R$) *"
                                        value={valor}
                                        onChangeText={setValor}
                                        keyboardType="decimal-pad"
                                        placeholder="0.00"
                                    />
                                </View>
                                <View style={styles.flex}>
                                    <AgroInput
                                        label="Vencimento *"
                                        value={vencimento}
                                        onChangeText={setVencimento}
                                        placeholder="AAAA-MM-DD"
                                    />
                                </View>
                            </View>
                            <AgroInput
                                label={tipo === 'RECEBER' ? 'Cliente' : 'Fornecedor'}
                                value={entidadeNome}
                                onChangeText={setEntidadeNome}
                                placeholder="Opcional"
                            />
                            <AgroInput
                                label="Categoria"
                                value={categoria}
                                onChangeText={setCategoria}
                                placeholder="Ex: INSUMOS, ENERGIA"
                            />
                            <AgroButton
                                title="Salvar Transação"
                                variant={tipo === 'PAGAR' ? 'danger' : 'primary'}
                                onPress={handleSaveTransacao}
                            />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.descricao || ''}
                subtitle={formatCurrency(selectedItemActions?.valor)}
                onDelete={() => handleDelete(selectedItemActions)}
                deleteLabel="Excluir Transação"
            />
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    flex: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    topSection: { gap: 12, marginBottom: 4 },
    saldoCard: { alignItems: 'center', paddingVertical: 14 },
    saldoLabel: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.textMuted },
    saldoValue: { fontSize: 26, fontWeight: '800', marginTop: 4 },
    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiCard: { flex: 1, alignItems: 'center', paddingVertical: 12 },
    kpiLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted },
    kpiValue: { fontSize: 15, fontWeight: '800', marginTop: 4 },
    filtersRow: { gap: 8 },
    pill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    pillActive: { backgroundColor: AGRO_COLORS.primary, borderColor: AGRO_COLORS.primary },
    pillText: { color: AGRO_COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
    pillTextActive: { color: AGRO_COLORS.textOnDark },
    itemCard: { gap: 10 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    titleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 },
    iconBox: { width: 32, height: 32, borderRadius: AGRO_RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
    cardTitle: { fontSize: 14.5, fontWeight: '800', color: AGRO_COLORS.textPrimary, flex: 1 },
    statusTag: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: AGRO_RADIUS.pill, borderWidth: 1 },
    statusText: { fontSize: 10, fontWeight: '800' },
    cardBody: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: AGRO_COLORS.background,
        borderRadius: AGRO_RADIUS.sm,
        padding: 10,
    },
    alignEnd: { alignItems: 'flex-end' },
    infoLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted },
    infoValue: { fontSize: 13, fontWeight: '700', color: AGRO_COLORS.textPrimary, marginTop: 2 },
    infoValueLg: { fontSize: 15.5, fontWeight: '800', marginTop: 2 },
    cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    footerText: { fontSize: 12, color: AGRO_COLORS.textSecondary },
    payBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        backgroundColor: AGRO_COLORS.primary,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: AGRO_RADIUS.pill,
    },
    payBtnTxt: { color: '#FFF', fontSize: 11, fontWeight: '800' },
    fab: {
        position: 'absolute',
        bottom: 26,
        right: 22,
        width: 60,
        height: 60,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
    modalContent: {
        backgroundColor: AGRO_COLORS.surface,
        borderTopLeftRadius: AGRO_RADIUS.sheet,
        borderTopRightRadius: AGRO_RADIUS.sheet,
        padding: 22,
        maxHeight: '85%',
    },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalBody: { gap: 14, paddingBottom: 16 },
    typeRow: { flexDirection: 'row', gap: 10 },
    typeBtn: {
        flex: 1,
        minHeight: 46,
        borderRadius: AGRO_RADIUS.input,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: AGRO_COLORS.surfaceMuted,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    typeBtnPagar: { backgroundColor: AGRO_COLORS.danger, borderColor: AGRO_COLORS.danger },
    typeBtnReceber: { backgroundColor: AGRO_COLORS.primary, borderColor: AGRO_COLORS.primary },
    typeTxt: { fontSize: 12.5, fontWeight: '800', color: AGRO_COLORS.textSecondary },
});
