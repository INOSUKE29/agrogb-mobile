import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, FlatList, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { FinanceService } from '../modules/finance/services/FinanceService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function FinancialAccountsScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [loading, setLoading] = useState(false);
    const [accounts, setAccounts] = useState([]);
    const [filter, setFilter] = useState('ALL');

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const data = await FinanceService.getAccounts(filter === 'ALL' ? null : filter);
            setAccounts(data || []);
        } catch (error) {
            console.error(error);
            Alert.alert('Erro', 'Falha ao carregar dados financeiros.');
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const stats = useMemo(() => {
        const toPay = accounts
            .filter((a) => a.type === 'PAGAR' && a.status !== 'pago')
            .reduce((sum, a) => sum + (a.total_amount || 0), 0);
        const toReceive = accounts
            .filter((a) => a.type === 'RECEBER' && a.status !== 'pago')
            .reduce((sum, a) => sum + (a.total_amount || 0), 0);
        return { toPay, toReceive };
    }, [accounts]);

    const renderItem = ({ item }) => {
        const isPay = item.type === 'PAGAR';
        const isPaid = item.status === 'pago';
        const isOverdue = item.status === 'vencido';
        const statusColor = isPaid ? AGRO_COLORS.primary : isOverdue ? AGRO_COLORS.danger : AGRO_COLORS.amberDark;
        const cardVariant = isPaid ? 'accent' : isOverdue ? 'danger' : 'amber';

        return (
            <AgroCard variant={cardVariant} style={styles.card}>
                <View style={styles.cardHeader}>
                    <View
                        style={[
                            styles.iconBox,
                            { backgroundColor: isPay ? AGRO_COLORS.dangerBg : AGRO_COLORS.primarySoftBg },
                        ]}
                    >
                        <Ionicons
                            name={isPay ? 'arrow-down-circle' : 'arrow-up-circle'}
                            size={24}
                            color={isPay ? AGRO_COLORS.danger : AGRO_COLORS.primary}
                        />
                    </View>
                    <View style={styles.flex}>
                        <Text style={styles.accountTitle}>{item.description}</Text>
                        <Text style={styles.accountSub}>
                            {item.due_date ? new Date(item.due_date).toLocaleDateString('pt-BR') : '--'} •{' '}
                            {item.payment_method || 'A Definir'}
                        </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: `${statusColor}18` }]}>
                        <Text style={[styles.statusText, { color: statusColor }]}>
                            {item.status?.toUpperCase() || 'PENDENTE'}
                        </Text>
                    </View>
                </View>

                <View style={styles.cardFooter}>
                    <View>
                        <Text style={styles.valLabel}>VALOR TOTAL</Text>
                        <Text style={styles.valueText}>
                            R$ {(item.total_amount || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </Text>
                    </View>
                    {!isPaid ? (
                        <AgroButton
                            title="Baixar"
                            variant={isPay ? 'danger' : 'primary'}
                            style={styles.payBtn}
                            onPress={() =>
                                Alert.alert('Dar Baixa', 'Deseja marcar esta conta como PAGA?', [
                                    { text: 'Cancelar', style: 'cancel' },
                                    {
                                        text: 'Sim, Confirmar',
                                        onPress: async () => {
                                            if (typeof FinanceService.markAsPaid === 'function') {
                                                await FinanceService.markAsPaid(item.id);
                                                loadData();
                                            }
                                        },
                                    },
                                ])
                            }
                        />
                    ) : null}
                </View>
            </AgroCard>
        );
    };

    const listHeader = (
        <View style={styles.topSection}>
            <View style={styles.summaryRow}>
                <AgroCard variant="accent" style={styles.summaryBox}>
                    <Text style={styles.summaryLabel}>RECEBER</Text>
                    <Text style={[styles.summaryValue, { color: AGRO_COLORS.primary }]}>
                        R$ {stats.toReceive.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </Text>
                </AgroCard>
                <AgroCard variant="danger" style={styles.summaryBox}>
                    <Text style={styles.summaryLabel}>PAGAR</Text>
                    <Text style={[styles.summaryValue, { color: AGRO_COLORS.danger }]}>
                        R$ {stats.toPay.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                    </Text>
                </AgroCard>
            </View>

            <View style={styles.filterRow}>
                {[
                    { id: 'ALL', label: 'Tudo' },
                    { id: 'PAGAR', label: 'A Pagar' },
                    { id: 'RECEBER', label: 'A Receber' },
                ].map((f) => {
                    const active = filter === f.id;
                    return (
                        <TouchableOpacity
                            key={f.id}
                            onPress={() => setFilter(f.id)}
                            style={[styles.filterBtn, active && styles.filterBtnActive]}
                        >
                            <Text style={[styles.filterText, active && styles.filterTextActive]}>{f.label}</Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );

    return (
        <BaseInternalScreen
            title="Contas Financeiras"
            subtitle="Parcelas, vencimentos e baixas"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            scrollable={false}
            state={loading ? 'loading' : 'success'}
            contentContainerStyle={styles.listWrap}
        >
            <FlatList
                data={accounts}
                keyExtractor={(item) => String(item.id || item.uuid)}
                ListHeaderComponent={listHeader}
                initialNumToRender={8}
                maxToRenderPerBatch={10}
                windowSize={5}
                removeClippedSubviews
                renderItem={renderItem}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title="Nenhuma conta encontrada"
                        description="Os lançamentos e parcelas aparecerão aqui."
                    />
                }
            />
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    flex: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 40, gap: 12 },
    topSection: { gap: 12, marginBottom: 4 },
    summaryRow: { flexDirection: 'row', gap: 10 },
    summaryBox: { flex: 1, alignItems: 'center', paddingVertical: 14 },
    summaryLabel: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.textMuted },
    summaryValue: { fontSize: 17, fontWeight: '800', marginTop: 4 },
    filterRow: { flexDirection: 'row', gap: 8 },
    filterBtn: {
        flex: 1,
        minHeight: 44,
        borderRadius: AGRO_RADIUS.input,
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    filterBtnActive: { backgroundColor: AGRO_COLORS.primary, borderColor: AGRO_COLORS.primary },
    filterText: { fontSize: 12.5, fontWeight: '700', color: AGRO_COLORS.textSecondary },
    filterTextActive: { color: AGRO_COLORS.textOnDark },
    card: { gap: 12 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: { width: 44, height: 44, borderRadius: AGRO_RADIUS.sm, alignItems: 'center', justifyContent: 'center' },
    accountTitle: { fontSize: 15, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    accountSub: { fontSize: 12, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    statusBadge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: AGRO_RADIUS.pill },
    statusText: { fontSize: 10, fontWeight: '800' },
    cardFooter: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: AGRO_COLORS.divider,
        paddingTop: 12,
    },
    valLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted },
    valueText: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 2 },
    payBtn: { minHeight: 42, paddingVertical: 8, paddingHorizontal: 18 },
});
