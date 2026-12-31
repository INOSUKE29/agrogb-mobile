import React, { useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, ScrollView } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

const statusConfig = (status, AGRO_COLORS) => {
    switch (status) {
        case 'PENDENTE':
            return { color: AGRO_COLORS.amberDark, bg: AGRO_COLORS.amberSoft, icon: 'time', label: 'PENDENTE', variant: 'amber' };
        case 'PARCIAL':
            return { color: AGRO_COLORS.info, bg: AGRO_COLORS.infoBg, icon: 'sync-circle', label: 'PARCIAL', variant: 'default' };
        case 'CONCLUIDA':
            return { color: AGRO_COLORS.primary, bg: AGRO_COLORS.primarySoftBadge, icon: 'checkmark-circle', label: 'ENTREGUE', variant: 'accent' };
        case 'CANCELADA':
            return { color: AGRO_COLORS.danger, bg: AGRO_COLORS.dangerBg, icon: 'close-circle', label: 'CANCELADA', variant: 'danger' };
        default:
            return { color: AGRO_COLORS.textMuted, bg: AGRO_COLORS.surfaceMuted, icon: 'help-circle', label: 'N/A', variant: 'default' };
    }
};

export default function EncomendasScreen() {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const navigation = useNavigation();
    const [filter, setFilter] = useState('TODOS');
    const [encomendas, setEncomendas] = useState([]);
    const [loading, setLoading] = useState(false);
    const [dashboardData, setDashboardData] = useState({ totalValor: 0, totalAtivas: 0 });

    const loadEncomendas = useCallback(async () => {
        setLoading(true);
        try {
            const result = await executeQuery(
                `SELECT o.* FROM v2_encomendas o WHERE o.is_deleted = 0 ORDER BY o.data_prevista ASC`
            );
            const data = [];
            let totalValue = 0;
            let activeCount = 0;

            for (let i = 0; i < result.rows.length; i++) {
                const item = result.rows.item(i);
                data.push(item);
                if (item.status === 'PENDENTE' || item.status === 'PARCIAL') {
                    activeCount++;
                    totalValue += item.quantidade_total * (item.valor_unitario || 0);
                }
            }
            setEncomendas(data);
            setDashboardData({ totalValor: totalValue, totalAtivas: activeCount });
        } catch {
            setEncomendas([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadEncomendas();
        }, [loadEncomendas])
    );

    const filteredData = useMemo(() => {
        let list = encomendas;
        if (filter === 'PENDENTE') list = encomendas.filter((e) => e.status === 'PENDENTE' || e.status === 'PARCIAL');
        else if (filter === 'ENTREGUE') list = encomendas.filter((e) => e.status === 'CONCLUIDA');
        else if (filter === 'CANCELADA') list = encomendas.filter((e) => e.status === 'CANCELADA');

        return [...list].sort((a, b) => {
            if (a.status === 'PENDENTE' && b.status !== 'PENDENTE') return -1;
            if (a.status !== 'PENDENTE' && b.status === 'PENDENTE') return 1;
            return 0;
        });
    }, [encomendas, filter]);

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Encomendas"
                subtitle="Logística e entregas programadas"
                roleLabel="Produtor"
                onBack={() => navigation?.goBack?.()}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.body}
            >
                <AgroCard variant="accent" style={styles.dashCard}>
                    <View style={styles.dashRow}>
                        <View>
                            <Text style={styles.dashLabel}>EM ABERTO</Text>
                            <Text style={styles.dashValue}>
                                R$ {dashboardData.totalValor.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </Text>
                        </View>
                        <View style={styles.dashBadge}>
                            <Text style={styles.dashBadgeNum}>{dashboardData.totalAtivas}</Text>
                            <Text style={styles.dashBadgeLbl}>ATIVAS</Text>
                        </View>
                    </View>
                </AgroCard>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    {['TODOS', 'PENDENTE', 'ENTREGUE', 'CANCELADA'].map((chip) => {
                        const active = filter === chip;
                        return (
                            <TouchableOpacity
                                key={chip}
                                style={[styles.filterChip, active && styles.filterChipActive]}
                                onPress={() => setFilter(chip)}
                            >
                                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                                    {chip === 'ENTREGUE' ? 'ENTREGUES' : chip === 'CANCELADA' ? 'CANCELADAS' : chip}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {filteredData.length === 0 ? (
                    <AgroStateView
                        state="empty"
                        title="Sem encomendas neste filtro"
                        description="Cadastre pedidos de entrega para acompanhar datas previstas e dar baixa na venda."
                        actionLabel="Nova encomenda"
                        onAction={() => navigation.navigate('NovaEncomenda')}
                    />
                ) : (
                    filteredData.map((item) => {
                        const cfg = statusConfig(item.status, AGRO_COLORS);
                        const total = item.quantidade_total * (item.valor_unitario || 0);
                        return (
                            <AgroCard key={String(item.id || item.uuid)} variant={cfg.variant} style={styles.orderCard}>
                                <View style={styles.cardHeaderRow}>
                                    <View style={styles.flex}>
                                        <Text style={styles.clientName}>
                                            {item.cliente_nome || 'CLIENTE NÃO INFORMADO'}
                                        </Text>
                                        <Text style={styles.dateText}>
                                            {item.data_prevista
                                                ? new Date(item.data_prevista).toLocaleDateString('pt-BR')
                                                : 'Sem data definida'}
                                        </Text>
                                    </View>
                                    <View style={[styles.statusPill, { backgroundColor: cfg.bg }]}>
                                        <Ionicons name={cfg.icon} size={13} color={cfg.color} />
                                        <Text style={[styles.statusText, { color: cfg.color }]}>{cfg.label}</Text>
                                    </View>
                                </View>

                                <View style={styles.divider} />

                                <View style={styles.detailsRow}>
                                    <View style={styles.prodLeft}>
                                        <View style={styles.prodIconBox}>
                                            <Ionicons name="cube-outline" size={18} color={AGRO_COLORS.primary} />
                                        </View>
                                        <View>
                                            <Text style={styles.productName}>{item.produto_nome || 'Produto'}</Text>
                                            <Text style={styles.productQtd}>
                                                {item.quantidade_total} {item.unidade || 'UN'}
                                            </Text>
                                        </View>
                                    </View>
                                    <View style={styles.alignEnd}>
                                        <Text style={styles.valueLabel}>VALOR TOTAL</Text>
                                        <Text style={styles.valueAmount}>
                                            R$ {total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.actionRow}>
                                    <AgroButton
                                        title="Editar"
                                        variant="secondary"
                                        onPress={() => navigation.navigate('NovaEncomenda', { encomenda: item })}
                                        style={styles.smallBtn}
                                    />
                                    {item.status === 'PENDENTE' || item.status === 'PARCIAL' ? (
                                        <AgroButton
                                            title="Dar Baixa"
                                            icon="arrow-forward-outline"
                                            onPress={() =>
                                                navigation.navigate('Vendas', {
                                                    autoFill: true,
                                                    cliente: item.cliente_nome,
                                                    produto: item.produto_nome,
                                                    quantidade: item.quantidade_restante?.toString(),
                                                    order_id: item.id,
                                                })
                                            }
                                            style={styles.smallBtn}
                                        />
                                    ) : null}
                                </View>
                            </AgroCard>
                        );
                    })
                )}
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Nova encomenda"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => navigation.navigate('NovaEncomenda')}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    flex: { flex: 1 },
    body: { paddingBottom: 100 },
    dashCard: { padding: 16 },
    dashRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    dashLabel: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.textMuted },
    dashValue: { fontSize: 22, fontWeight: '800', color: AGRO_COLORS.primary, marginTop: 3 },
    dashBadge: {
        alignItems: 'center',
        backgroundColor: AGRO_COLORS.primarySoftBg,
        paddingVertical: 8,
        paddingHorizontal: 16,
        borderRadius: AGRO_RADIUS.md,
        borderWidth: 1,
        borderColor: AGRO_COLORS.primarySoftBorder,
    },
    dashBadgeNum: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.primary },
    dashBadgeLbl: { fontSize: 9.5, fontWeight: '800', color: AGRO_COLORS.primaryDarkText },
    filterRow: { gap: 8 },
    filterChip: {
        paddingVertical: 8,
        paddingHorizontal: 14,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    filterChipActive: { backgroundColor: AGRO_COLORS.primary, borderColor: AGRO_COLORS.primary },
    filterText: { fontSize: 11.5, fontWeight: '700', color: AGRO_COLORS.textSecondary },
    filterTextActive: { color: AGRO_COLORS.textOnDark },
    orderCard: { gap: 12 },
    cardHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 },
    clientName: { fontSize: 15.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    dateText: { fontSize: 12, color: AGRO_COLORS.textMuted, marginTop: 2 },
    statusPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: AGRO_RADIUS.pill,
    },
    statusText: { fontSize: 10.5, fontWeight: '800' },
    divider: { height: 1, backgroundColor: AGRO_COLORS.divider },
    detailsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    prodLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
    prodIconBox: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    productName: { fontSize: 14, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    productQtd: { fontSize: 12, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    alignEnd: { alignItems: 'flex-end' },
    valueLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted },
    valueAmount: { fontSize: 16, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 2 },
    actionRow: { flexDirection: 'row', gap: 10, marginTop: 4 },
    smallBtn: { flex: 1, minHeight: 44, paddingVertical: 10 },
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
});
