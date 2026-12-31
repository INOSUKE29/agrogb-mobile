import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../database/database';
import { generatePDFAgro } from '../services/ReportService';
import { ExportService } from '../services/ExportService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function RelatoriosScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [loading, setLoading] = useState(true);
    const [data, setData] = useState({ prod: 0, vendas: 0, custos: 0, perdas: 0 });
    const [startDate, setStartDate] = useState(new Date().toISOString().split('T')[0]);
    const [endDate, setEndDate] = useState(new Date().toISOString().split('T')[0]);

    const loadData = useCallback(async () => {
        setLoading(true);
        const safeTotal = async (sql) => {
            try {
                const res = await executeQuery(sql);
                return res?.rows?.length > 0 ? Number(res.rows.item(0)?.total || 0) : 0;
            } catch (_) {
                return 0;
            }
        };
        try {
            const [prod, vendas, custos, perdas] = await Promise.all([
                safeTotal('SELECT SUM(quantidade) as total FROM colheitas WHERE is_deleted = 0 OR is_deleted IS NULL'),
                safeTotal('SELECT SUM(valor * quantidade) as total FROM vendas WHERE is_deleted = 0 OR is_deleted IS NULL'),
                safeTotal('SELECT SUM(valor_total) as total FROM custos WHERE is_deleted = 0 OR is_deleted IS NULL'),
                safeTotal('SELECT SUM(quantidade_kg) as total FROM descarte WHERE is_deleted = 0 OR is_deleted IS NULL'),
            ]);

            setData({ prod, vendas, custos, perdas });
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

    const handlePreset = (days) => {
        const end = new Date();
        const start = new Date();
        start.setDate(end.getDate() - days);
        setEndDate(end.toISOString().split('T')[0]);
        setStartDate(start.toISOString().split('T')[0]);
    };

    const handleExportExcel = async () => {
        try {
            const res = await executeQuery(
                'SELECT cultura, produto, quantidade, data, observacao FROM colheitas WHERE is_deleted = 0 ORDER BY data DESC'
            );
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
            await ExportService.exportToExcel(rows, 'Relatorio_Colheitas_AgroGB');
        } catch {
            Alert.alert('Erro', 'Falha ao exportar dados.');
        }
    };

    const profit = data.vendas - data.custos;

    return (
        <BaseInternalScreen
            title="BI e Relatórios"
            subtitle="Performance, lucratividade e exportações"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            state={loading ? 'loading' : 'success'}
            rightSlot={
                <TouchableOpacity onPress={loadData} style={styles.refreshBtn}>
                    <Ionicons name="refresh" size={20} color="#FFF" />
                </TouchableOpacity>
            }
        >
            <AgroCard
                title="Gráficos & BI Avançado"
                subtitle="Comparativo visual de produtividade por safra e demonstrativo de resultados (DRE)."
                variant="accent"
                style={styles.cardGap}
            >
                <AgroButton
                    title="Abrir Gráficos & BI"
                    icon="bar-chart-outline"
                    onPress={() => navigation.navigate('BIRelatoriosAvancados')}
                />
            </AgroCard>

            <View style={styles.kpiRow}>
                <AgroCard variant="accent" style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>PRODUÇÃO</Text>
                    <Text style={[styles.kpiVal, { color: AGRO_COLORS.primary }]}>
                        {Number(data.prod).toLocaleString('pt-BR')} kg
                    </Text>
                </AgroCard>
                <AgroCard style={styles.kpiCard}>
                    <Text style={styles.kpiLabel}>VENDAS</Text>
                    <Text style={[styles.kpiVal, { color: AGRO_COLORS.info }]}>
                        R$ {Number(data.vendas).toLocaleString('pt-BR')}
                    </Text>
                </AgroCard>
            </View>

            <AgroCard
                variant={profit >= 0 ? 'accent' : 'danger'}
                title={profit >= 0 ? 'Resultado Líquido Positivo' : 'Resultado Líquido Negativo'}
                subtitle={
                    profit >= 0
                        ? 'Sua operação está gerando lucro líquido no período.'
                        : 'Atenção: os custos operacionais excederam o faturamento.'
                }
                style={styles.insightCard}
            >
                <Text
                    style={[
                        styles.profitValue,
                        { color: profit >= 0 ? AGRO_COLORS.primary : AGRO_COLORS.danger },
                    ]}
                >
                    R$ {Math.abs(profit).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </Text>
            </AgroCard>

            <AgroCard title="Gerar Relatórios Oficiais" subtitle="PDF e planilhas Excel por período" style={styles.cardGap}>
                <View style={styles.presetRow}>
                    {[
                        { label: 'Hoje', d: 0 },
                        { label: '7 Dias', d: 7 },
                        { label: '30 Dias', d: 30 },
                    ].map((p) => (
                        <TouchableOpacity key={p.label} style={styles.presetBtn} onPress={() => handlePreset(p.d)}>
                            <Text style={styles.presetText}>{p.label}</Text>
                        </TouchableOpacity>
                    ))}
                </View>

                <View style={styles.kpiRow}>
                    <View style={styles.flex}>
                        <AgroInput
                            label="Início"
                            value={startDate}
                            onChangeText={setStartDate}
                            placeholder="AAAA-MM-DD"
                        />
                    </View>
                    <View style={styles.flex}>
                        <AgroInput
                            label="Fim"
                            value={endDate}
                            onChangeText={setEndDate}
                            placeholder="AAAA-MM-DD"
                        />
                    </View>
                </View>

                <AgroButton
                    title="Relatório de Vendas (PDF)"
                    icon="document-text-outline"
                    onPress={() => generatePDFAgro('VENDAS', startDate, endDate)}
                />
                <AgroButton
                    title="Posição de Estoque (PDF)"
                    variant="secondary"
                    icon="cube-outline"
                    onPress={() => generatePDFAgro('ESTOQUE', startDate, endDate)}
                />
                <AgroButton
                    title="Relatório DRE (PDF)"
                    variant="ghost"
                    icon="bar-chart-outline"
                    onPress={async () => {
                        const exportData = [
                            { Indicador: 'Receitas Brutas', Valor: `R$ ${data.vendas.toLocaleString('pt-BR')}` },
                            { Indicador: 'Custos Totais', Valor: `R$ ${data.custos.toLocaleString('pt-BR')}` },
                            { Indicador: 'Resultado Líquido', Valor: `R$ ${profit.toLocaleString('pt-BR')}` },
                            { Indicador: 'Produção Total', Valor: `${data.prod.toLocaleString('pt-BR')} KG` },
                            { Indicador: 'Perdas Registradas', Valor: `${data.perdas.toLocaleString('pt-BR')} KG` },
                        ];
                        await ExportService.exportToPDF('DEMONSTRATIVO DE RESULTADOS (RESUMO)', exportData, 'DRE_RESUMO_AGROGB');
                    }}
                />
                <AgroButton
                    title="Exportar Excel (Colheitas)"
                    variant="secondary"
                    icon="grid-outline"
                    onPress={handleExportExcel}
                />
            </AgroCard>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    flex: { flex: 1 },
    refreshBtn: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardGap: { gap: 12 },
    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiCard: { flex: 1, alignItems: 'center', paddingVertical: 14 },
    kpiLabel: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.textMuted },
    kpiVal: { fontSize: 17, fontWeight: '800', marginTop: 4 },
    insightCard: { gap: 8 },
    profitValue: { fontSize: 26, fontWeight: '800', marginTop: 4 },
    presetRow: { flexDirection: 'row', gap: 8 },
    presetBtn: {
        flex: 1,
        minHeight: 42,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
    },
    presetText: { fontSize: 12, fontWeight: '800', color: AGRO_COLORS.textSecondary },
});
