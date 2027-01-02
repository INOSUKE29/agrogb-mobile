import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, Alert, RefreshControl, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../database/database';
import { performSync } from '../services/SyncService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroAddButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function PlanoAdubacaoScreen({ navigation, isTabbed }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const [etapas, setEtapas] = useState([]);
    const [refreshing, setRefreshing] = useState(false);
    const [resumo, setResumo] = useState({
        n: 0,
        p: 0,
        k: 0,
        custo: 0,
        custoHa: 0,
    });

    const loadData = useCallback(async () => {
        try {
            const res = await executeQuery(`
                SELECT e.*, p.nome_plano, p.area_local as area
                FROM etapas_adubacao e
                JOIN planos_adubacao p ON e.plano_uuid = p.uuid
                WHERE e.status != 'EXCLUIDO'
                ORDER BY e.ordem ASC
            `);

            const etapasData = [];
            for (let i = 0; i < res.rows.length; i++) etapasData.push(res.rows.item(i));

            const etapasProcessadas = await Promise.all(
                etapasData.map(async (etapa) => {
                    const resItens = await executeQuery(
                        `SELECT r.*, c.nome, c.principio_ativo
                         FROM receitas r
                         JOIN cadastro c ON r.item_filho_uuid = c.uuid
                         WHERE r.produto_pai_uuid = ?`,
                        [etapa.receita_uuid || '']
                    );

                    let custoTotal = 0;
                    let alertaEstoque = false;
                    let n = 0;
                    let p = 0;
                    let k = 0;

                    for (let i = 0; i < resItens.rows.length; i++) {
                        const item = resItens.rows.item(i);
                        const areaHa = parseFloat(etapa.area) || 1;
                        const qtdTotal = item.quantidade * areaHa;

                        const resEstoque = await executeQuery(
                            `SELECT e.quantidade, c.preco_venda
                             FROM estoque e
                             JOIN cadastro c ON UPPER(e.produto) = UPPER(c.nome)
                             WHERE c.uuid = ?`,
                            [item.item_filho_uuid]
                        );

                        const est =
                            resEstoque.rows.length > 0
                                ? resEstoque.rows.item(0)
                                : { quantidade: 0, preco_venda: 0 };

                        custoTotal += qtdTotal * (est.preco_venda || 0);
                        n += qtdTotal * 0.1;
                        p += qtdTotal * 0.1;
                        k += qtdTotal * 0.1;

                        if (est.quantidade < qtdTotal) alertaEstoque = true;
                    }

                    return { ...etapa, custoTotal, n, p, k, alertaEstoque };
                })
            );

            setEtapas(etapasProcessadas);

            const totalN = etapasProcessadas.reduce((acc, e) => acc + e.n, 0);
            const totalP = etapasProcessadas.reduce((acc, e) => acc + e.p, 0);
            const totalK = etapasProcessadas.reduce((acc, e) => acc + e.k, 0);
            const custo = etapasProcessadas.reduce((acc, e) => acc + e.custoTotal, 0);
            const totalArea = etapasProcessadas[0]?.area || 1;

            setResumo({
                n: totalN,
                p: totalP,
                k: totalK,
                custo,
                custoHa: custo / totalArea,
            });
        } catch (error) {
            console.error('Erro Plano Adubação:', error);
        }
    }, []);

    useEffect(() => {
        loadData();
    }, [loadData]);

    const onRefresh = async () => {
        setRefreshing(true);
        await performSync();
        await loadData();
        setRefreshing(false);
    };

    const handleNewStage = () => {
        Alert.alert('Novo Plano', 'Funcionalidade de criação em desenvolvimento.');
    };

    const aplicarEtapa = async (etapa) => {
        if (etapa.alertaEstoque) {
            return Alert.alert(
                'Estoque Insuficiente',
                'Você não possui insumos suficientes em estoque para realizar esta aplicação agora.'
            );
        }

        Alert.alert(
            'Confirmar Aplicação',
            `Deseja registrar a aplicação da etapa "${etapa.descricao}" agora? O estoque será baixado automaticamente.`,
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'CONFIRMAR',
                    onPress: async () => {
                        try {
                            await executeQuery(
                                `UPDATE etapas_adubacao SET status = 'CONCLUIDO', data_realizada = ?, sync_status = 0 WHERE uuid = ?`,
                                [new Date().toISOString(), etapa.uuid]
                            );

                            const { insertCadernoNota } = require('../database/database');
                            await insertCadernoNota({
                                observacao: `APLICAÇÃO DE ADUBAÇÃO: ${etapa.descricao} (PLANO: ${etapa.nome_plano})`,
                                data: new Date().toISOString().split('T')[0],
                            });

                            Alert.alert('Sucesso', 'Etapa aplicada e registrada no Caderno de Campo.');
                            loadData();
                        } catch {
                            Alert.alert('Erro', 'Falha ao aplicar etapa.');
                        }
                    },
                },
            ]
        );
    };

    const renderItem = ({ item }) => {
        const isDone = item.status === 'CONCLUIDO';
        return (
            <AgroCard variant={isDone ? 'accent' : 'default'} style={styles.card}>
                <View style={styles.cardHeader}>
                    <View style={styles.titleBlock}>
                        <Text style={styles.etapaLabel}>ETAPA {item.ordem}</Text>
                        <Text style={styles.etapaTitle}>{item.descricao || 'Sem descrição'}</Text>
                    </View>
                    <View style={[styles.statusBadge, isDone ? styles.badgeDone : styles.badgePending]}>
                        <Text style={[styles.statusText, isDone ? styles.textDone : styles.textPending]}>
                            {isDone ? 'Concluído' : 'Pendente'}
                        </Text>
                    </View>
                </View>

                <View style={styles.statsGrid}>
                    <View style={styles.statItem}>
                        <Text style={styles.statLabel}>INVESTIMENTO</Text>
                        <Text style={styles.statValue}>
                            R$ {item.custoTotal?.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </Text>
                    </View>
                    <View style={styles.statItem}>
                        <Text style={styles.statLabel}>NPK ACUMULADO</Text>
                        <Text style={styles.statValue}>
                            {item.n?.toFixed(1)} / {item.p?.toFixed(1)} / {item.k?.toFixed(1)}
                        </Text>
                    </View>
                </View>

                {item.alertaEstoque ? (
                    <View style={styles.alertaEstoque}>
                        <Ionicons name="warning-outline" size={16} color={AGRO_COLORS.danger} />
                        <Text style={styles.alertaText}>Estoque crítico para esta receita</Text>
                    </View>
                ) : null}

                {!isDone ? (
                    <AgroButton
                        title="Registrar Aplicação"
                        icon="checkmark-circle-outline"
                        onPress={() => aplicarEtapa(item)}
                    />
                ) : null}
            </AgroCard>
        );
    };

    return (
        <BaseInternalScreen
            title="Plano de Adubação"
            subtitle="Recomendação NPK e nutrição por estágio"
            roleLabel="Produtor"
            onBack={isTabbed ? undefined : () => navigation.goBack()}
            scrollable={false}
            rightSlot={
                <TouchableOpacity onPress={onRefresh} style={styles.refreshBtn} accessibilityLabel="Atualizar plano">
                    <Ionicons name="refresh" size={18} color="#FFFFFF" />
                </TouchableOpacity>
            }
        >
            {/* RESUMO NPK (STITCH) */}
            <AgroCard style={styles.resumoCard}>
                <View style={styles.resumoHeader}>
                    <Text style={styles.resumoHeading}>Resumo Nutricional</Text>
                    <Text style={styles.resumoCost}>
                        R$ {resumo.custo.toLocaleString('pt-BR', { maximumFractionDigits: 0 })} total
                    </Text>
                </View>
                <View style={styles.npkRow}>
                    <View style={styles.npkBox}>
                        <Text style={styles.npkLabel}>N (kg)</Text>
                        <Text style={styles.npkValue}>{resumo.n.toFixed(0)}</Text>
                    </View>
                    <View style={styles.npkBox}>
                        <Text style={styles.npkLabel}>P (kg)</Text>
                        <Text style={styles.npkValue}>{resumo.p.toFixed(0)}</Text>
                    </View>
                    <View style={styles.npkBox}>
                        <Text style={styles.npkLabel}>K (kg)</Text>
                        <Text style={styles.npkValue}>{resumo.k.toFixed(0)}</Text>
                    </View>
                </View>
            </AgroCard>

            <AgroAddButton title="Adicionar Etapa Nutricional" onPress={handleNewStage} />

            <FlatList
                data={etapas}
                renderItem={renderItem}
                keyExtractor={(item) => item.uuid}
                initialNumToRender={8}
                maxToRenderPerBatch={10}
                windowSize={5}
                removeClippedSubviews
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                refreshControl={
                    <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={AGRO_COLORS.primary} />
                }
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title="Nenhum plano de adubação"
                        description="Adicione etapas nutricionais para acompanhar NPK e aplicações por estágio."
                        actionLabel="Criar primeiro plano"
                        onAction={handleNewStage}
                    />
                }
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        refreshBtn: {
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        resumoCard: { gap: 12 },
        resumoHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
        },
        resumoHeading: { fontSize: 15, fontWeight: '800', color: colors.textPrimary },
        resumoCost: { fontSize: 12, fontWeight: '800', color: colors.primary },
        npkRow: { flexDirection: 'row', gap: 10 },
        npkBox: {
            flex: 1,
            backgroundColor: colors.background,
            borderWidth: 1,
            borderColor: colors.border,
            borderRadius: 12,
            paddingVertical: 10,
            alignItems: 'center',
        },
        npkLabel: { fontSize: 11, fontWeight: '700', color: colors.textMuted },
        npkValue: { fontSize: 18, fontWeight: '900', color: colors.textPrimary, marginTop: 2 },
        list: { paddingBottom: 32, gap: 12 },
        card: { gap: 12 },
        cardHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            gap: 10,
        },
        titleBlock: { flex: 1 },
        etapaLabel: { fontSize: 11, fontWeight: '800', color: colors.primary, letterSpacing: 0.6 },
        etapaTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginTop: 2 },
        statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: AGRO_RADIUS.pill },
        badgeDone: { backgroundColor: colors.primarySoftBg },
        badgePending: { backgroundColor: colors.amberSoft },
        statusText: { fontSize: 11, fontWeight: '800' },
        textDone: { color: colors.primary },
        textPending: { color: colors.amberDark },
        statsGrid: {
            flexDirection: 'row',
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingTop: 12,
        },
        statItem: { flex: 1 },
        statLabel: { fontSize: 10, fontWeight: '800', color: colors.textMuted, marginBottom: 3 },
        statValue: { fontSize: 14, fontWeight: '800', color: colors.textPrimary },
        alertaEstoque: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            padding: 10,
            borderRadius: 10,
            backgroundColor: colors.dangerBg,
            borderWidth: 1,
            borderColor: colors.dangerBorder,
        },
        alertaText: { fontSize: 12, fontWeight: '700', color: colors.danger },
    });
