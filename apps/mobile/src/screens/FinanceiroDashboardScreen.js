import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, TouchableOpacity, Dimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LineChart } from 'react-native-chart-kit';
import { useTheme } from '../theme/ThemeContext';
import { FinanceService } from '../services/FinanceService';
import { ExportService } from '../services/ExportService';
import {
    BaseInternalScreen,
    AgroCard,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const { width } = Dimensions.get('window');

export default function FinanceiroDashboardScreen({ navigation }) {
    const { theme, isDark } = useTheme();
    const AGRO_COLORS = useAgroColors();
    const effectiveDark = Boolean(isDark || theme?.theme_mode === 'dark');
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const [loading, setLoading] = useState(true);
    const [dre, setDre] = useState(null);
    const [cashFlow, setCashFlow] = useState(null);
    const [usdRate, setUsdRate] = useState(5.2);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            setLoading(true);
            const dreData = await FinanceService.getDRE(new Date().getMonth() + 1, new Date().getFullYear());
            const flowData = await FinanceService.getCashFlow();
            const rate = await FinanceService.getUSDRate();
            setDre(dreData);
            setCashFlow(flowData);
            setUsdRate(rate || 5.2);
        } catch (error) {
            console.error(error);
        } finally {
            setLoading(false);
        }
    };

    const handleExport = async () => {
        if (!dre) return;
        const exportData = [
            { Categoria: 'Receita Bruta', Valor: dre.receitas },
            { Categoria: 'Custos Variáveis', Valor: dre.custosVariaveis },
            { Categoria: 'Margem Bruta', Valor: dre.margemBruta },
            { Categoria: 'Despesas Fixas', Valor: dre.despesasOp },
            { Categoria: 'Lucro Líquido', Valor: dre.lucroLiquido },
            { Categoria: 'Margem (%)', Valor: `${dre.percentualMargem.toFixed(2)}%` },
        ];
        await ExportService.exportToExcel(exportData, 'DRE_AgroGB');
    };

    const formatCurrency = (val) =>
        new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0);

    const formatUSD = (val) => {
        const usdVal = (val || 0) / usdRate;
        return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(usdVal);
    };

    const isProfit = (dre?.lucroLiquido || 0) >= 0;
    const profitColor = isProfit ? AGRO_COLORS.primary : AGRO_COLORS.danger;
    const profitBg = isProfit ? AGRO_COLORS.primarySoftBg : AGRO_COLORS.dangerBg;
    const profitBorder = isProfit ? AGRO_COLORS.primarySoftBorder : AGRO_COLORS.dangerBorder;

    const chartBg = AGRO_COLORS.surface;
    const labelColor = effectiveDark
        ? (opacity = 1) => `rgba(248, 250, 252, ${opacity * 0.65})`
        : (opacity = 1) => `rgba(15, 23, 42, ${opacity * 0.65})`;
    const gridLinesColor = effectiveDark
        ? (opacity = 1) => `rgba(51, 65, 85, ${opacity * 0.7})`
        : (opacity = 1) => `rgba(226, 232, 240, ${opacity * 0.8})`;

    return (
        <BaseInternalScreen
            title="Financeiro"
            subtitle="Visão estratégica e rentabilidade"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            state={loading ? 'loading' : 'success'}
            scrollable
            rightSlot={
                <View style={styles.headerActions}>
                    <TouchableOpacity onPress={loadData} style={styles.iconBtn} accessibilityLabel="Atualizar DRE">
                        <Ionicons name="refresh" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={handleExport} style={styles.iconBtn} accessibilityLabel="Exportar DRE">
                        <Ionicons name="download-outline" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                    <TouchableOpacity
                        onPress={() => navigation.navigate('CentroCustos')}
                        style={styles.iconBtn}
                        accessibilityLabel="Centro de custos"
                    >
                        <Ionicons name="pie-chart-outline" size={18} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>
            }
        >
            {/* RESUMO DE LUCRO LÍQUIDO (HERO STITCH) */}
            <AgroCard style={[styles.profitHero, { backgroundColor: profitBg, borderColor: profitBorder }]}>
                <Text style={styles.profitLabel}>LUCRO LÍQUIDO (MÊS)</Text>
                <Text style={[styles.profitValue, { color: profitColor }]}>
                    {formatCurrency(dre?.lucroLiquido)}
                </Text>
                <Text style={styles.usdSub}>Conversão: {formatUSD(dre?.lucroLiquido)}</Text>
                <View style={styles.marginBadge}>
                    <Text style={[styles.marginText, { color: profitColor }]}>
                        MARGEM: {dre?.percentualMargem?.toFixed(1)}%
                    </Text>
                </View>
            </AgroCard>

            {/* RESUMO MENSAL (DRE) */}
            <Text style={styles.sectionTitle}>RESUMO MENSAL (DRE)</Text>
            <AgroCard style={styles.dreCard}>
                <View style={styles.dreRow}>
                    <View>
                        <Text style={styles.dreLabel}>Receita Bruta</Text>
                        <Text style={styles.usdSub}>{formatUSD(dre?.receitas)}</Text>
                    </View>
                    <Text style={[styles.dreValue, { color: AGRO_COLORS.primary }]}>
                        {formatCurrency(dre?.receitas)}
                    </Text>
                </View>

                <View style={styles.dreRow}>
                    <View>
                        <Text style={styles.dreLabel}>(-) Custos Variáveis</Text>
                        <Text style={styles.usdSub}>{formatUSD(dre?.custosVariaveis)}</Text>
                    </View>
                    <Text style={[styles.dreValue, { color: AGRO_COLORS.danger }]}>
                        {formatCurrency(dre?.custosVariaveis)}
                    </Text>
                </View>

                <View style={styles.divider} />

                <View style={styles.dreRow}>
                    <View>
                        <Text style={styles.dreLabelStrong}>Margem Bruta</Text>
                        <Text style={styles.usdSub}>{formatUSD(dre?.margemBruta)}</Text>
                    </View>
                    <Text style={styles.dreValueStrong}>{formatCurrency(dre?.margemBruta)}</Text>
                </View>

                <View style={styles.dreRow}>
                    <Text style={styles.dreLabel}>(-) Despesas Fixas</Text>
                    <Text style={[styles.dreValue, { color: AGRO_COLORS.danger }]}>
                        {formatCurrency(dre?.despesasOp)}
                    </Text>
                </View>
            </AgroCard>

            {/* FLUXO DE CAIXA */}
            <Text style={styles.sectionTitle}>FLUXO DE CAIXA</Text>
            {cashFlow && cashFlow.labels && cashFlow.labels.length > 0 ? (
                <AgroCard style={styles.chartCard}>
                    <LineChart
                        data={cashFlow}
                        width={width - 64}
                        height={200}
                        chartConfig={{
                            backgroundColor: chartBg,
                            backgroundGradientFrom: chartBg,
                            backgroundGradientTo: chartBg,
                            decimalPlaces: 0,
                            color: (opacity = 1) => `rgba(21, 128, 61, ${opacity})`,
                            labelColor,
                            propsForBackgroundLines: {
                                stroke: gridLinesColor(0.5),
                                strokeDasharray: '',
                            },
                            style: { borderRadius: 16 },
                            propsForDots: {
                                r: '4',
                                strokeWidth: '2',
                                stroke: AGRO_COLORS.primary,
                            },
                        }}
                        bezier
                        style={styles.chartStyle}
                    />
                </AgroCard>
            ) : (
                <AgroCard style={styles.emptyChart}>
                    <Ionicons name="stats-chart-outline" size={32} color={AGRO_COLORS.textMuted} />
                    <Text style={styles.emptyChartText}>Fluxo de Caixa Indisponível</Text>
                </AgroCard>
            )}

            {/* ATALHOS RÁPIDOS */}
            <View style={styles.actionGrid}>
                <TouchableOpacity
                    style={styles.actionItem}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('Compras')}
                >
                    <View style={[styles.actionIcon, { backgroundColor: AGRO_COLORS.infoBg }]}>
                        <Ionicons name="receipt-outline" size={22} color={AGRO_COLORS.info} />
                    </View>
                    <Text style={styles.actionText}>Contas a Pagar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.actionItem}
                    activeOpacity={0.8}
                    onPress={() => navigation.navigate('Vendas')}
                >
                    <View style={[styles.actionIcon, { backgroundColor: AGRO_COLORS.primarySoftBg }]}>
                        <Ionicons name="cash-outline" size={22} color={AGRO_COLORS.primary} />
                    </View>
                    <Text style={styles.actionText}>Contas a Receber</Text>
                </TouchableOpacity>
            </View>
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        headerActions: { flexDirection: 'row', gap: 6 },
        iconBtn: {
            width: 34,
            height: 34,
            borderRadius: 17,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        profitHero: {
            alignItems: 'center',
            paddingVertical: 20,
            gap: 6,
        },
        profitLabel: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textSecondary,
            letterSpacing: 0.8,
        },
        profitValue: {
            fontSize: 30,
            fontWeight: '900',
        },
        usdSub: {
            fontSize: 11,
            fontWeight: '600',
            color: colors.textMuted,
        },
        marginBadge: {
            backgroundColor: colors.surface,
            paddingHorizontal: 12,
            paddingVertical: 5,
            borderRadius: AGRO_RADIUS.pill,
            marginTop: 4,
            borderWidth: 1,
            borderColor: colors.border,
        },
        marginText: {
            fontSize: 11,
            fontWeight: '800',
        },
        sectionTitle: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            letterSpacing: 0.8,
            marginTop: 4,
        },
        dreCard: { gap: 12 },
        dreRow: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
        },
        dreLabel: { fontSize: 14, fontWeight: '600', color: colors.textSecondary },
        dreLabelStrong: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
        dreValue: { fontSize: 15, fontWeight: '700' },
        dreValueStrong: { fontSize: 16, fontWeight: '900', color: colors.textPrimary },
        divider: { height: 1, backgroundColor: colors.border },
        chartCard: { padding: 10, alignItems: 'center' },
        chartStyle: { marginVertical: 6, borderRadius: 16 },
        emptyChart: { alignItems: 'center', paddingVertical: 32, gap: 8 },
        emptyChartText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
        actionGrid: { flexDirection: 'row', gap: 12 },
        actionItem: {
            flex: 1,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: AGRO_RADIUS.card,
            padding: 18,
            alignItems: 'center',
            gap: 10,
        },
        actionIcon: {
            width: 46,
            height: 46,
            borderRadius: 14,
            alignItems: 'center',
            justifyContent: 'center',
        },
        actionText: { fontSize: 13, fontWeight: '800', color: colors.textPrimary },
    });
