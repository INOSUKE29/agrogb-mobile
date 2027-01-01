import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Dimensions } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import Svg, { G, Circle } from 'react-native-svg';
import { executeQuery } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroStateView,
    useAgroColors,
} from '../design-system';

const { width } = Dimensions.get('window');
const CHART_COLORS = ['#DC2626', '#D97706', '#0284C7', '#15803D', '#7C3AED', '#64748B'];

export default function CentroCustosScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [data, setData] = useState([]);
    const [total, setTotal] = useState(0);
    const [loading, setLoading] = useState(true);

    const loadData = useCallback(async () => {
        try {
            const res = await executeQuery(
                'SELECT categoria, SUM(valor) as total FROM financeiro_transacoes WHERE tipo = "PAGAR" AND is_deleted = 0 GROUP BY categoria'
            );
            const rows = [];
            let sum = 0;
            for (let i = 0; i < res.rows.length; i++) {
                const item = res.rows.item(i);
                rows.push({ x: item.categoria || 'OUTROS', y: item.total || 0 });
                sum += item.total || 0;
            }
            setData(rows);
            setTotal(sum);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const chartSize = Math.min(width * 0.72, 240);
    const strokeWidth = 28;
    const radius = (chartSize - strokeWidth) / 2;
    const circumference = 2 * Math.PI * radius;
    const center = chartSize / 2;

    const slices = useMemo(() => {
        if (!total || total <= 0) return [];
        let offsetAcc = 0;
        return data.map((item, index) => {
            const fraction = Math.max(0, Number(item.y || 0)) / total;
            const length = fraction * circumference;
            const slice = {
                key: `${item.x}-${index}`,
                color: CHART_COLORS[index % CHART_COLORS.length],
                length,
                offset: offsetAcc,
            };
            offsetAcc += length;
            return slice;
        });
    }, [data, total, circumference]);

    return (
        <BaseInternalScreen
            title="Centro de Custos"
            subtitle="Distribuição percentual de despesas"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            state={loading ? 'loading' : 'success'}
        >
            <AgroCard title="Análise por Categoria" variant="accent" style={styles.chartCard}>
                {data.length > 0 && total > 0 ? (
                    <View style={styles.chartWrap}>
                        <Svg width={chartSize} height={chartSize}>
                            <G rotation="-90" origin={`${center}, ${center}`}>
                                <Circle
                                    cx={center}
                                    cy={center}
                                    r={radius}
                                    stroke={AGRO_COLORS.surfaceMuted}
                                    strokeWidth={strokeWidth}
                                    fill="transparent"
                                />
                                {slices.map((slice) => (
                                    <Circle
                                        key={slice.key}
                                        cx={center}
                                        cy={center}
                                        r={radius}
                                        stroke={slice.color}
                                        strokeWidth={strokeWidth}
                                        fill="transparent"
                                        strokeDasharray={`${slice.length} ${circumference}`}
                                        strokeDashoffset={-slice.offset}
                                    />
                                ))}
                            </G>
                        </Svg>
                        <View style={styles.totalContainer}>
                            <Text style={styles.totalLabel}>TOTAL GERAL</Text>
                            <Text style={styles.totalValue}>R$ {total.toLocaleString('pt-BR')}</Text>
                        </View>
                    </View>
                ) : (
                    <AgroStateView
                        state="empty"
                        title="Sem despesas lançadas"
                        description="Os gráficos de distribuição aparecem automaticamente conforme você registra compras e custos."
                    />
                )}
            </AgroCard>

            {data.length > 0 ? <Text style={styles.sectionTitle}>DETALHAMENTO</Text> : null}
            {data.map((item, index) => {
                const color = CHART_COLORS[index % CHART_COLORS.length];
                const pct = total > 0 ? (item.y / total) * 100 : 0;
                return (
                    <AgroCard key={`${item.x}-${index}`} style={styles.catCard}>
                        <View style={styles.catRow}>
                            <View style={[styles.dot, { backgroundColor: color }]} />
                            <Text style={styles.catName}>{item.x} ({pct.toFixed(0)}%)</Text>
                            <Text style={styles.catValue}>
                                R$ {Number(item.y || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                            </Text>
                        </View>
                        <View style={styles.progressBar}>
                            <View style={[styles.progressInner, { width: `${pct}%`, backgroundColor: color }]} />
                        </View>
                    </AgroCard>
                );
            })}
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    chartCard: { alignItems: 'center' },
    chartWrap: { alignItems: 'center', justifyContent: 'center', position: 'relative' },
    totalContainer: { position: 'absolute', alignItems: 'center' },
    totalLabel: { fontSize: 10, color: AGRO_COLORS.textMuted, fontWeight: '800' },
    totalValue: { fontSize: 16, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 2 },
    sectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.7,
        marginTop: 6,
    },
    catCard: { gap: 10, padding: 14 },
    catRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    dot: { width: 10, height: 10, borderRadius: 5 },
    catName: { flex: 1, fontSize: 13.5, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    catValue: { fontSize: 14, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    progressBar: { height: 7, backgroundColor: AGRO_COLORS.surfaceMuted, borderRadius: 4, overflow: 'hidden' },
    progressInner: { height: '100%', borderRadius: 4 },
});
