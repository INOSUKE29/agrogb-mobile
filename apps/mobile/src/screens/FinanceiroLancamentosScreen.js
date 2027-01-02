import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, Modal, Alert, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import { executeQuery } from '../database/database';
import AgroInput from '../components/common/AgroInput';
import FriendlyModal from '../components/common/FriendlyModal';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroAddButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function FinanceiroLancamentosScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [tab, setTab] = useState('PAGAR');
    const [transacoes, setTransacoes] = useState([]);
    const [totals, setTotals] = useState({ pagar: 0, receber: 0 });

    const [friendlyModal, setFriendlyModal] = useState({
        visible: false,
        title: '',
        message: '',
        emoji: '🧐',
        buttonText: 'Entendido 👍',
    });

    const showFriendlyAlert = (title, message, emoji = '🧐', buttonText = 'Entendido 👍') => {
        setFriendlyModal({ visible: true, title, message, emoji, buttonText });
    };

    const [modalVisible, setModalVisible] = useState(false);
    const [form, setForm] = useState({
        descricao: '',
        valor: '',
        vencimento: new Date().toISOString().split('T')[0],
        entidade_nome: '',
        categoria: 'GERAL',
    });

    const loadData = useCallback(async () => {
        try {
            const res = await executeQuery(
                'SELECT * FROM financeiro_transacoes WHERE tipo = ? AND is_deleted = 0 ORDER BY vencimento ASC',
                [tab]
            );
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
            setTransacoes(rows);

            const resSum = await executeQuery(
                `SELECT tipo, COALESCE(SUM(valor), 0) AS total
                 FROM financeiro_transacoes
                 WHERE is_deleted = 0 AND status != 'PAGO'
                 GROUP BY tipo`
            );
            let pagar = 0;
            let receber = 0;
            for (let i = 0; i < resSum.rows.length; i++) {
                const r = resSum.rows.item(i);
                if (r.tipo === 'PAGAR') pagar = Number(r.total) || 0;
                if (r.tipo === 'RECEBER') receber = Number(r.total) || 0;
            }
            setTotals({ pagar, receber });
        } catch (e) {
            console.error(e);
        }
    }, [tab]);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const formatBRL = (val) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(val) || 0);

    const handleSave = async () => {
        if (!form.descricao || !form.valor) {
            showFriendlyAlert('Aviso', 'A descrição e o valor são obrigatórios! Preencha para podermos salvar. 💰', '🧐');
            return;
        }
        try {
            const now = new Date().toISOString();
            await executeQuery(
                'INSERT INTO financeiro_transacoes (uuid, tipo, descricao, valor, vencimento, entidade_nome, categoria, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    uuidv4(),
                    tab,
                    form.descricao.toUpperCase(),
                    parseFloat(String(form.valor).replace(',', '.')),
                    form.vencimento,
                    form.entidade_nome.toUpperCase(),
                    form.categoria.toUpperCase(),
                    now,
                ]
            );
            setModalVisible(false);
            setForm({
                descricao: '',
                valor: '',
                vencimento: new Date().toISOString().split('T')[0],
                entidade_nome: '',
                categoria: 'GERAL',
            });
            loadData();
            showFriendlyAlert('Sucesso!', 'Lançamento financeiro registrado com sucesso! 💰', '🎉', 'Perfeito! 👍');
        } catch {
            showFriendlyAlert('Erro', 'Não conseguimos salvar este lançamento agora. Tente de novo! 🧐', '❌');
        }
    };

    const handleDarBaixa = (item) => {
        Alert.alert('Liquidar Título', `Confirmar o pagamento/recebimento de ${formatBRL(item.valor)}?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'CONFIRMAR',
                onPress: async () => {
                    const now = new Date().toISOString();
                    await executeQuery(
                        'UPDATE financeiro_transacoes SET status = ?, data_pagamento = ?, last_updated = ? WHERE uuid = ?',
                        ['PAGO', now.split('T')[0], now, item.uuid]
                    );
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => {
        const isPaid = item.status === 'PAGO';
        const isPayable = tab === 'PAGAR';
        const amountColor = isPaid
            ? AGRO_COLORS.textMuted
            : isPayable
                ? AGRO_COLORS.danger
                : AGRO_COLORS.primary;

        return (
            <AgroCard style={[styles.itemCard, !isPaid && isPayable && styles.itemCardPending]}>
                <View style={styles.itemTop}>
                    <Text style={styles.itemName} numberOfLines={1}>
                        {item.descricao}
                    </Text>
                    <View style={[styles.statusPill, isPaid ? styles.pillPaid : styles.pillPending]}>
                        <Text style={[styles.statusPillText, isPaid ? styles.textPaid : styles.textPending]}>
                            {isPaid ? 'Pago' : 'Pendente'}
                        </Text>
                    </View>
                </View>

                <View style={styles.itemBottom}>
                    <View style={styles.itemMeta}>
                        <Text style={styles.itemSub} numberOfLines={1}>
                            {item.entidade_nome || 'Sem identificação'}
                        </Text>
                        <Text style={styles.itemSub}>
                            Venc.: {(item.vencimento || '').split('-').reverse().join('/')}
                        </Text>
                    </View>
                    <Text style={[styles.itemValue, { color: amountColor }]}>
                        {formatBRL(item.valor)}
                    </Text>
                </View>

                {!isPaid ? (
                    <View style={styles.itemFooter}>
                        <TouchableOpacity onPress={() => handleDarBaixa(item)} style={styles.baixaBtn}>
                            <Ionicons
                                name="checkmark-done-outline"
                                size={16}
                                color={AGRO_COLORS.textOnPrimary || '#FFFFFF'}
                            />
                            <Text style={styles.baixaText}>
                                {isPayable ? 'Pagar' : 'Receber'}
                            </Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </AgroCard>
        );
    };

    return (
        <BaseInternalScreen
            title="Financeiro"
            subtitle="Caixa, contas a pagar e receber"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            scrollable={false}
        >
            {/* RESUMO A PAGAR / A RECEBER (STITCH) */}
            <View style={styles.summaryRow}>
                <AgroCard style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>A PAGAR</Text>
                    <Text style={[styles.summaryValue, { color: AGRO_COLORS.danger }]}>
                        {formatBRL(totals.pagar)}
                    </Text>
                </AgroCard>
                <AgroCard style={styles.summaryCard}>
                    <Text style={styles.summaryLabel}>A RECEBER</Text>
                    <Text style={[styles.summaryValue, { color: AGRO_COLORS.primary }]}>
                        {formatBRL(totals.receber)}
                    </Text>
                </AgroCard>
            </View>

            <AgroAddButton title="Novo lançamento" onPress={() => setModalVisible(true)} />

            <View style={styles.tabs}>
                <TouchableOpacity
                    style={[styles.tabPill, tab === 'PAGAR' && styles.tabPillActive]}
                    onPress={() => setTab('PAGAR')}
                >
                    <Text style={[styles.tabText, tab === 'PAGAR' && styles.tabTextActive]}>A pagar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabPill, tab === 'RECEBER' && styles.tabPillActive]}
                    onPress={() => setTab('RECEBER')}
                >
                    <Text style={[styles.tabText, tab === 'RECEBER' && styles.tabTextActive]}>A receber</Text>
                </TouchableOpacity>
            </View>

            <FlatList
                data={transacoes}
                renderItem={renderItem}
                keyExtractor={(item) => item.uuid}
                initialNumToRender={8}
                maxToRenderPerBatch={10}
                windowSize={5}
                removeClippedSubviews
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title="Nenhum lançamento encontrado"
                        description="Toque em novo lançamento para registrar suas contas a pagar ou receber."
                        actionLabel="Novo lançamento"
                        onAction={() => setModalVisible(true)}
                    />
                }
            />

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>Novo Lançamento ({tab === 'PAGAR' ? 'A Pagar' : 'A Receber'})</Text>
                        <ScrollView showsVerticalScrollIndicator={false}>
                            <AgroInput
                                label="Descrição / Título"
                                value={form.descricao}
                                onChangeText={(t) => setForm({ ...form, descricao: t })}
                            />
                            <AgroInput
                                label={tab === 'PAGAR' ? 'Fornecedor' : 'Cliente'}
                                value={form.entidade_nome}
                                onChangeText={(t) => setForm({ ...form, entidade_nome: t })}
                            />

                            <View style={styles.row}>
                                <View style={styles.colLeft}>
                                    <AgroInput
                                        label="Valor R$"
                                        value={form.valor}
                                        keyboardType="numeric"
                                        onChangeText={(t) => setForm({ ...form, valor: t })}
                                    />
                                </View>
                                <View style={styles.col}>
                                    <AgroInput
                                        label="Vencimento"
                                        value={form.vencimento}
                                        placeholder="AAAA-MM-DD"
                                        onChangeText={(t) => setForm({ ...form, vencimento: t })}
                                    />
                                </View>
                            </View>

                            <AgroInput
                                label="Centro de Custo / Categoria"
                                value={form.categoria}
                                onChangeText={(t) => setForm({ ...form, categoria: t })}
                            />

                            <View style={styles.modalButtons}>
                                <AgroButton
                                    title="Cancelar"
                                    variant="secondary"
                                    onPress={() => setModalVisible(false)}
                                    style={styles.col}
                                />
                                <AgroButton title="Confirmar" onPress={handleSave} style={styles.col} />
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <FriendlyModal
                visible={friendlyModal.visible}
                title={friendlyModal.title}
                message={friendlyModal.message}
                emoji={friendlyModal.emoji}
                buttonText={friendlyModal.buttonText}
                onClose={() => setFriendlyModal({ ...friendlyModal, visible: false })}
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        summaryRow: { flexDirection: 'row', gap: 10 },
        summaryCard: { flex: 1, alignItems: 'center', paddingVertical: 14, gap: 4 },
        summaryLabel: { fontSize: 10, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.7 },
        summaryValue: { fontSize: 18, fontWeight: '900' },
        tabs: { flexDirection: 'row', gap: 10 },
        tabPill: {
            flex: 1,
            minHeight: 42,
            borderRadius: AGRO_RADIUS.pill,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
        },
        tabPillActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        tabText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
        tabTextActive: { color: colors.textOnPrimary || '#FFFFFF', fontWeight: '800' },
        list: { paddingBottom: 32, gap: 12 },
        itemCard: { gap: 10 },
        itemCardPending: {
            borderLeftWidth: 4,
            borderLeftColor: colors.amber || colors.warning,
        },
        itemTop: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
        },
        itemName: { flex: 1, fontSize: 15, fontWeight: '800', color: colors.textPrimary },
        statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: AGRO_RADIUS.pill },
        pillPaid: { backgroundColor: colors.infoBg },
        pillPending: { backgroundColor: colors.amberSoft },
        statusPillText: { fontSize: 11, fontWeight: '800' },
        textPaid: { color: colors.info },
        textPending: { color: colors.amberDark },
        itemBottom: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
        itemMeta: { flex: 1, gap: 2 },
        itemSub: { fontSize: 12, color: colors.textSecondary, fontWeight: '600' },
        itemValue: { fontSize: 17, fontWeight: '900' },
        itemFooter: {
            flexDirection: 'row',
            justifyContent: 'flex-end',
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingTop: 10,
        },
        baixaBtn: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: colors.primary,
            paddingHorizontal: 16,
            paddingVertical: 9,
            borderRadius: 10,
        },
        baixaText: { fontSize: 13, color: colors.textOnPrimary || '#FFFFFF', fontWeight: '800' },
        overlay: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.58)', justifyContent: 'center', padding: 20 },
        modal: { backgroundColor: colors.surface, borderRadius: 24, padding: 22, maxHeight: '85%' },
        modalTitle: { fontSize: 17, fontWeight: '800', color: colors.textPrimary, marginBottom: 14, textAlign: 'center' },
        modalButtons: { flexDirection: 'row', gap: 10, marginTop: 18, marginBottom: 6 },
        row: { flexDirection: 'row' },
        colLeft: { flex: 1, marginRight: 10 },
        col: { flex: 1 },
    });
