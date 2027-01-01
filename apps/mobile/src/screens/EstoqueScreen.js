import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, Alert, ScrollView } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { getEstoque, atualizarEstoque, insertFinanceiroTransacao } from '../database/database';
import AgroOptionsModal from '../components/common/AgroOptionsModal';
import QRScannerModal from '../components/QRScannerModal';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroAddButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const FILTROS = ['TODOS', 'BAIXO', 'ACABOU'];

const getDynamicStatus = (qtd, AGRO_COLORS) => {
    if (qtd <= 0) return { label: 'ESGOTADO', color: AGRO_COLORS.danger, icon: 'close-circle', variant: 'danger' };
    if (qtd <= 10) return { label: 'BAIXO', color: AGRO_COLORS.amberDark, icon: 'warning', variant: 'amber' };
    return { label: 'NORMAL', color: AGRO_COLORS.primary, icon: 'checkmark-circle', variant: 'accent' };
};

export default function EstoqueScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [originalItems, setOriginalItems] = useState([]);
    const [filteredItems, setFilteredItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState('TODOS');
    const [searchText, setSearchText] = useState('');

    const [modalVisible, setModalVisible] = useState(false);
    const [selectedItem, setSelectedItem] = useState(null);
    const [actionType, setActionType] = useState('ENTRADA');
    const [qty, setQty] = useState('');
    const [valorTotal, setValorTotal] = useState('');
    const [selectedItemActions, setSelectedItemActions] = useState(null);
    const [qrVisible, setQrVisible] = useState(false);

    const applyFilter = useCallback((data, mode, text) => {
        let res = data;
        if (mode === 'BAIXO') res = res.filter((i) => i.quantidade > 0 && i.quantidade <= 10);
        if (mode === 'ACABOU') res = res.filter((i) => i.quantidade <= 0);
        if (text) res = res.filter((i) => i.produto.toUpperCase().includes(text.toUpperCase()));
        setFilteredItems(res);
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const data = await getEstoque();
            const sorted = (data || []).sort((a, b) => a.produto.localeCompare(b.produto));
            setOriginalItems(sorted);
            applyFilter(sorted, filterStatus, searchText);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, [applyFilter, filterStatus, searchText]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    useEffect(() => {
        applyFilter(originalItems, filterStatus, searchText);
    }, [filterStatus, searchText, originalItems, applyFilter]);

    const openModal = (item, type) => {
        setSelectedItem(item);
        setActionType(type);
        setQty('');
        setValorTotal('');
        setModalVisible(true);
    };

    const confirmAction = async () => {
        if (!qty || isNaN(qty) || parseFloat(qty) <= 0) {
            Alert.alert('Erro', 'Digite um valor válido maior que zero.');
            return;
        }
        const delta = actionType === 'ENTRADA' ? parseFloat(qty) : -parseFloat(qty);
        try {
            await atualizarEstoque(selectedItem.produto, delta);

            if (actionType === 'ENTRADA' && valorTotal && parseFloat(valorTotal.replace(',', '.')) > 0) {
                try {
                    await insertFinanceiroTransacao({
                        uuid: uuidv4(),
                        tipo: 'PAGAR',
                        descricao: `COMPRA DE ESTOQUE: ${selectedItem.produto.toUpperCase()}`,
                        valor: parseFloat(valorTotal.replace(',', '.')),
                        vencimento: new Date().toISOString().split('T')[0],
                        entidade_nome: 'FORNECEDOR',
                        categoria: 'INSUMOS',
                        status: 'PENDENTE',
                    });
                } catch (finError) {
                    console.log('Falha silenciosa ao integrar com financeiro:', finError);
                }
            }

            setModalVisible(false);
            Alert.alert('Sucesso', `Lançamento de ${actionType.toLowerCase()} realizado!`);
            loadData();
        } catch {
            Alert.alert('Erro', 'Não foi possível atualizar o estoque agora.');
        }
    };

    const lowStockCount = originalItems.filter((i) => i.quantidade <= 10 && i.quantidade > 0).length;
    const zeroStockCount = originalItems.filter((i) => i.quantidade <= 0).length;
    const totalStockValue = originalItems.reduce(
        (acc, item) => acc + (item.quantidade || 0) * (item.preco_venda || 0),
        0
    );
    const formattedStockValue = Number(totalStockValue).toLocaleString('pt-BR', {
        style: 'currency',
        currency: 'BRL',
    });

    const listHeader = (
        <View style={styles.topSection}>
            <AgroCard variant="accent" style={styles.totalCard}>
                <Text style={styles.totalLabel}>VALOR ESTIMADO EM ESTOQUE</Text>
                <Text style={styles.totalValue}>{formattedStockValue}</Text>
            </AgroCard>

            <View style={styles.kpiRow}>
                <AgroCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>{originalItems.length}</Text>
                    <Text style={styles.kpiLabel}>ITENS</Text>
                </AgroCard>
                <AgroCard variant={lowStockCount > 0 ? 'amber' : 'default'} style={styles.kpiCard}>
                    <Text style={[styles.kpiValue, lowStockCount > 0 && { color: AGRO_COLORS.amberDark }]}>
                        {lowStockCount}
                    </Text>
                    <Text style={styles.kpiLabel}>BAIXO</Text>
                </AgroCard>
                <AgroCard variant={zeroStockCount > 0 ? 'danger' : 'default'} style={styles.kpiCard}>
                    <Text style={[styles.kpiValue, zeroStockCount > 0 && { color: AGRO_COLORS.danger }]}>
                        {zeroStockCount}
                    </Text>
                    <Text style={styles.kpiLabel}>ESGOTADOS</Text>
                </AgroCard>
            </View>

            <TouchableOpacity
                style={styles.silosShortcutBtn}
                onPress={() => navigation.navigate('SilosRastreabilidade')}
                accessibilityRole="button"
            >
                <Ionicons name="qr-code-outline" size={18} color={AGRO_COLORS.primary} />
                <Text style={styles.silosShortcutText}>Silos e Rastreabilidade (Selo SHA-256)</Text>
                <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
            </TouchableOpacity>

            <View style={styles.searchRow}>
                <View style={styles.searchInputWrap}>
                    <AgroInput
                        placeholder="Buscar produto..."
                        uppercase
                        value={searchText}
                        onChangeText={setSearchText}
                        icon="search-outline"
                    />
                </View>
                <TouchableOpacity
                    testID="estoque-qr-button"
                    accessibilityRole="button"
                    accessibilityLabel="Ler QR Code ou código de barras do produto"
                    onPress={() => setQrVisible(true)}
                    style={styles.qrSearchBtn}
                >
                    <Ionicons name="qr-code-outline" size={24} color={AGRO_COLORS.primary} />
                </TouchableOpacity>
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

            {filteredItems.length > 0 ? (
                <AgroAddButton
                    title="Cadastrar produto"
                    onPress={() => navigation.navigate('Cadastro')}
                />
            ) : null}
        </View>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Meu Estoque"
                subtitle="Saldos, alertas e movimentações"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={filteredItems}
                    keyExtractor={(item) => item.produto}
                    ListHeaderComponent={listHeader}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => {
                        const dyn = getDynamicStatus(item.quantidade, AGRO_COLORS);
                        return (
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onLongPress={() => setSelectedItemActions(item)}
                            >
                                <AgroCard variant={dyn.variant} style={styles.itemCard}>
                                    <View style={styles.cardHeaderRow}>
                                        <Text style={styles.cardTitle} numberOfLines={1}>
                                            {item.produto}
                                        </Text>
                                        <View style={[styles.statusTag, { backgroundColor: `${dyn.color}18`, borderColor: dyn.color }]}>
                                            <Ionicons name={dyn.icon} size={12} color={dyn.color} />
                                            <Text style={[styles.statusText, { color: dyn.color }]}>{dyn.label}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.cardBody}>
                                        <View>
                                            <Text style={styles.infoLabel}>QUANTIDADE</Text>
                                            <View style={styles.qtyRow}>
                                                <Text style={[styles.infoValueLg, { color: dyn.color }]}>
                                                    {item.quantidade}
                                                </Text>
                                                <Text style={styles.infoUnit}>{item.unidade || 'un'}</Text>
                                            </View>
                                        </View>

                                        <View style={styles.actionsRow}>
                                            <TouchableOpacity
                                                style={styles.minusBtn}
                                                onPress={() => openModal(item, 'SAIDA')}
                                            >
                                                <Ionicons name="remove" size={20} color={AGRO_COLORS.danger} />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.plusBtn}
                                                onPress={() => openModal(item, 'ENTRADA')}
                                            >
                                                <Ionicons name="add" size={20} color={AGRO_COLORS.primary} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                </AgroCard>
                            </TouchableOpacity>
                        );
                    }}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Estoque vazio"
                            description="Cadastre produtos ou registre uma entrada de compra para acompanhar o saldo."
                            actionLabel="Cadastrar produto"
                            onAction={() => navigation.navigate('Cadastro')}
                        />
                    }
                />
            </BaseInternalScreen>

            <Modal visible={modalVisible} transparent animationType="slide">
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeaderRow}>
                            <Text style={styles.modalTitle}>
                                {actionType === 'ENTRADA' ? 'Entrada de Estoque' : 'Baixa de Estoque'}
                            </Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <AgroCard style={styles.selectedBox}>
                            <Text style={styles.selectedName}>{selectedItem?.produto}</Text>
                            <Text style={styles.selectedSub}>
                                Saldo atual: {selectedItem?.quantidade} {selectedItem?.unidade || 'un'}
                            </Text>
                        </AgroCard>

                        <AgroInput
                            label={actionType === 'ENTRADA' ? 'Quantidade Recebida *' : 'Quantidade Retirada *'}
                            value={qty}
                            onChangeText={setQty}
                            keyboardType="numeric"
                            placeholder="Ex: 10"
                            icon="cube-outline"
                        />

                        {actionType === 'ENTRADA' ? (
                            <AgroInput
                                label="Valor da Compra (R$) — Opcional"
                                value={valorTotal}
                                onChangeText={setValorTotal}
                                keyboardType="numeric"
                                placeholder="Ex: 250.00"
                                icon="cash-outline"
                                helperText="Se preenchido, gera automaticamente uma conta a pagar no Financeiro."
                            />
                        ) : null}

                        <AgroButton
                            title={actionType === 'ENTRADA' ? 'Confirmar Entrada' : 'Confirmar Baixa'}
                            variant={actionType === 'ENTRADA' ? 'primary' : 'danger'}
                            onPress={confirmAction}
                        />
                    </View>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.produto || ''}
                subtitle={`${selectedItemActions?.quantidade || 0} ${selectedItemActions?.unidade || 'un'} em estoque`}
                onEdit={() => {
                    setSelectedItemActions(null);
                    openModal(selectedItemActions, 'ENTRADA');
                }}
                onDelete={() => {
                    setSelectedItemActions(null);
                    openModal(selectedItemActions, 'SAIDA');
                }}
                editLabel="Lançar Entrada"
                deleteLabel="Lançar Saída"
            />

            <QRScannerModal
                visible={qrVisible}
                title="Ler Código do Estoque"
                hint="Aponte para o QR Code ou código de barras do insumo"
                onScan={({ parsed, raw }) => {
                    const term = parsed?.produto || parsed?.code || raw || '';
                    if (term) setSearchText(term);
                }}
                onClose={() => setQrVisible(false)}
            />
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    topSection: { gap: 12, marginBottom: 4 },
    totalCard: { alignItems: 'center', paddingVertical: 14 },
    totalLabel: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.textMuted },
    totalValue: { fontSize: 24, fontWeight: '800', color: AGRO_COLORS.primary, marginTop: 4 },
    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiCard: { flex: 1, alignItems: 'center', paddingVertical: 10 },
    kpiValue: { fontSize: 19, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    kpiLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted, marginTop: 2 },
    filtersRow: { gap: 8 },
    silosShortcutBtn: {
        minHeight: 48,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    silosShortcutText: { flex: 1, fontSize: 13.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    searchRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    searchInputWrap: { flex: 1 },
    qrSearchBtn: {
        minWidth: 48,
        minHeight: 48,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    pill: {
        paddingHorizontal: 15,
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
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 15.5, fontWeight: '800', color: AGRO_COLORS.textPrimary, flex: 1 },
    statusTag: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: AGRO_RADIUS.pill,
        borderWidth: 1,
    },
    statusText: { fontSize: 10, fontWeight: '800' },
    cardBody: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    infoLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted },
    qtyRow: { flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: 2 },
    infoValueLg: { fontSize: 22, fontWeight: '800' },
    infoUnit: { fontSize: 12.5, color: AGRO_COLORS.textSecondary, fontWeight: '700' },
    actionsRow: { flexDirection: 'row', gap: 10 },
    minusBtn: {
        width: 44,
        height: 44,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.dangerBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    plusBtn: {
        width: 44,
        height: 44,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    overlay: { flex: 1, backgroundColor: AGRO_COLORS.modalOverlay, justifyContent: 'flex-end' },
    modalContent: {
        backgroundColor: AGRO_COLORS.surface,
        borderTopLeftRadius: AGRO_RADIUS.sheet,
        borderTopRightRadius: AGRO_RADIUS.sheet,
        padding: 22,
        paddingBottom: 32,
        gap: 14,
    },
    modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    selectedBox: { alignItems: 'center', backgroundColor: AGRO_COLORS.background },
    selectedName: { fontSize: 15.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    selectedSub: { fontSize: 12.5, color: AGRO_COLORS.textSecondary, marginTop: 3 },
});
