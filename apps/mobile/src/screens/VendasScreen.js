import React, { useState, useCallback, useEffect, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
    insertVenda,
    getVendasRecentes,
    deleteVenda,
    updateVenda,
    executeQuery,
    deduzirEncomendasDaVenda,
    inserirAlerta,
} from '../database/database';
import { SyncWorker } from '../sync';
import SmartAutocomplete from '../components/common/SmartAutocomplete';
import { ClientLibraryService, ProductLibraryService } from '../services/LibraryServices';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function VendasScreen({ navigation, route = {} }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [cliente, setCliente] = useState('');
    const [produto, setProduto] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [valor, setValor] = useState('');
    const [observacao, setObservacao] = useState('');
    const [editingUuid, setEditingUuid] = useState(null);
    const [linkedOrderId, setLinkedOrderId] = useState(null);

    const [history, setHistory] = useState([]);
    const [summary, setSummary] = useState({ total: 0, count: 0 });
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const params = route?.params;
        if (!params?.autoFill) return;
        if (params.cliente) setCliente(String(params.cliente).toUpperCase());
        if (params.produto) setProduto(String(params.produto).toUpperCase());
        if (params.quantidade) setQuantidade(String(params.quantidade));
        setLinkedOrderId(params.order_id || null);
    }, [route?.params?.autoFill, route?.params?.order_id, route?.params?.cliente, route?.params?.produto, route?.params?.quantidade]);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const data = await getVendasRecentes();
            setHistory(data || []);

            const today = new Date().toISOString().split('T')[0];
            const todaySales = (data || []).filter((v) => v.data === today);
            const total = todaySales.reduce((acc, curr) => acc + curr.valor * curr.quantidade, 0);
            setSummary({ total, count: todaySales.length });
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

    const salvar = async () => {
        const qtdNum = parseFloat(String(quantidade).replace(',', '.'));
        const valNum = parseFloat(String(valor).replace(',', '.'));
        if (!produto || !Number.isFinite(qtdNum) || qtdNum <= 0 || !Number.isFinite(valNum) || valNum <= 0) {
            Alert.alert('Atenção', 'Produto, Qtd e Valor válidos são obrigatórios.');
            return;
        }

        const dados = {
            uuid: editingUuid || uuidv4(),
            cliente: (cliente || 'BALCÃO').toUpperCase(),
            produto: produto.toUpperCase(),
            quantidade: qtdNum,
            valor: valNum,
            observacao: observacao.toUpperCase(),
            data: new Date().toISOString().split('T')[0],
        };

        try {
            if (editingUuid) {
                await updateVenda(editingUuid, dados);
                Alert.alert('Sucesso', 'Venda atualizada!');
                setEditingUuid(null);
            } else {
                // Baixa única no estoque (via insertVenda — evita baixa duplicada)
                const resEstoque = await insertVenda(dados);
                const nowIso = new Date().toISOString();

                // Enfileira venda no outbox de sincronização
                SyncWorker.enqueue('vendas', 'INSERT', dados.uuid, {
                    uuid: dados.uuid,
                    cliente: dados.cliente,
                    produto: dados.produto,
                    quantidade: dados.quantidade,
                    valor: dados.valor,
                    data: dados.data,
                    observacao: dados.observacao,
                    last_updated: nowIso,
                    is_deleted: 0,
                });

                // Baixa automática nas encomendas em aberto (por order_id ou Cliente + Produto)
                let resEncomenda = { totalDescontado: 0, encomendasAtualizadas: 0 };
                try {
                    resEncomenda = await deduzirEncomendasDaVenda({
                        orderId: linkedOrderId,
                        cliente: dados.cliente,
                        produto: dados.produto,
                        quantidade: dados.quantidade,
                        nowIso,
                    });
                } catch (encErr) {
                    console.log('Aviso ao descontar encomenda:', encErr?.message);
                }

                const finUuid = uuidv4();
                await executeQuery(
                    'INSERT INTO financeiro_transacoes (uuid, tipo, descricao, valor, vencimento, entidade_nome, categoria, origem_uuid, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)',
                    [
                        finUuid,
                        'RECEBER',
                        `VENDA: ${dados.produto}`,
                        dados.valor * dados.quantidade,
                        dados.data,
                        dados.cliente,
                        'VENDAS',
                        dados.uuid,
                        nowIso,
                    ]
                );

                SyncWorker.enqueue('financeiro_transacoes', 'INSERT', finUuid, {
                    uuid: finUuid,
                    tipo: 'RECEBER',
                    descricao: `VENDA: ${dados.produto}`,
                    valor: dados.valor * dados.quantidade,
                    vencimento: dados.data,
                    entidade_nome: dados.cliente,
                    categoria: 'VENDAS',
                    origem_uuid: dados.uuid,
                    last_updated: nowIso,
                    is_deleted: 0,
                });

                const encMsg =
                    resEncomenda.encomendasAtualizadas > 0
                        ? ` Encomenda descontada automaticamente (${resEncomenda.totalDescontado} un. em ${resEncomenda.encomendasAtualizadas} pedido(s)).`
                        : '';

                if (resEstoque?.ficouNegativo) {
                    await inserirAlerta(
                        'ESTOQUE_NEGATIVO',
                        `O saldo de "${dados.produto}" ficou negativo após a venda de ${dados.quantidade} unidades para ${dados.cliente}. Lembre-se de registrar a colheita.`
                    );
                    Alert.alert(
                        'Estoque Insuficiente',
                        `Venda registrada e Contas a Receber gerado!${encMsg} No entanto, o saldo do produto "${dados.produto}" ficou negativo.`
                    );
                } else {
                    Alert.alert('Sucesso', `Venda registrada, estoque atualizado e gerado no Contas a Receber!${encMsg}`);
                }
            }

            setProduto('');
            setQuantidade('');
            setValor('');
            setObservacao('');
            setCliente('');
            setLinkedOrderId(null);
            loadData();
        } catch (error) {
            console.error(error);
            Alert.alert('Erro', 'Falha ao processar venda.');
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir', 'Deseja excluir esta venda?', [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Excluir',
                style: 'destructive',
                onPress: async () => {
                    await deleteVenda(item.uuid);
                    loadData();
                },
            },
        ]);
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
            <BaseInternalScreen
                title="Fluxo de Vendas"
                subtitle="Comercialização e contas a receber"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                state={loading ? 'loading' : 'success'}
            >
                <View style={styles.summaryRow}>
                    <AgroCard style={styles.summaryCard}>
                        <Text style={styles.summaryLabel}>VENDAS HOJE</Text>
                        <Text style={styles.summaryVal}>{summary.count}</Text>
                    </AgroCard>
                    <AgroCard variant="accent" style={styles.summaryCard}>
                        <Text style={styles.summaryLabel}>TOTAL HOJE</Text>
                        <Text style={[styles.summaryVal, { color: AGRO_COLORS.primary }]}>
                            R$ {summary.total.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                        </Text>
                    </AgroCard>
                </View>

                <AgroCard title={editingUuid ? 'Editar Venda' : 'Nova Venda'} variant="accent" style={styles.formCard}>
                    <SmartAutocomplete
                        label="Cliente / Parceiro"
                        value={cliente}
                        onSelect={(item) => setCliente(item ? item.nome : 'BALCÃO')}
                        service={ClientLibraryService}
                        title="SELECIONAR CLIENTE"
                        placeholder="Selecionar ou balcão..."
                        icon="people-outline"
                        quickAddFields={[
                            { key: 'nome', label: 'NOME DO CLIENTE', placeholder: 'Ex: Bruno Santos' },
                            { key: 'telefone', label: 'TELEFONE', placeholder: 'Ex: (11) 99999-9999' },
                        ]}
                    />

                    <SmartAutocomplete
                        label="Produto *"
                        value={produto}
                        onSelect={(item) => {
                            setProduto(item ? item.nome : '');
                            if (item?.preco_venda) setValor(String(item.preco_venda));
                        }}
                        service={ProductLibraryService}
                        title="SELECIONAR PRODUTO"
                        placeholder="Selecionar produto..."
                        icon="cube-outline"
                        createRoute="Cadastro"
                        createParams={{ initialTipo: 'PRODUTO' }}
                        entityLabel="Novo produto"
                    />

                    <View style={styles.row}>
                        <View style={styles.col}>
                            <AgroInput
                                label="Qtd *"
                                value={quantidade}
                                onChangeText={setQuantidade}
                                placeholder="0.00"
                                keyboardType="decimal-pad"
                            />
                        </View>
                        <View style={styles.col}>
                            <AgroInput
                                label="Valor Unit. (R$) *"
                                value={valor}
                                onChangeText={setValor}
                                placeholder="0.00"
                                keyboardType="decimal-pad"
                            />
                        </View>
                    </View>

                    <AgroInput
                        label="Observação"
                        value={observacao}
                        onChangeText={(t) => setObservacao(t.toUpperCase())}
                        placeholder="Detalhes adicionais..."
                        icon="document-text-outline"
                    />

                    <AgroButton
                        title={editingUuid ? 'Salvar Alterações' : 'Registrar Venda'}
                        icon="checkmark-circle-outline"
                        onPress={salvar}
                        variant={editingUuid ? 'secondary' : 'primary'}
                    />
                </AgroCard>

                <Text style={styles.historyTitle}>HISTÓRICO RECENTE</Text>
                {history.length === 0 ? (
                    <AgroStateView
                        state="empty"
                        title="Nenhuma venda registrada"
                        description="Suas vendas lançadas aparecerão aqui e no Contas a Receber."
                    />
                ) : (
                    history.map((item) => (
                        <AgroCard key={item.uuid} style={styles.historyCard}>
                            <View style={styles.historyRow}>
                                <View style={styles.historyIcon}>
                                    <Ionicons name="receipt-outline" size={20} color={AGRO_COLORS.primary} />
                                </View>
                                <View style={styles.flex}>
                                    <Text style={styles.hProd}>{item.produto}</Text>
                                    <Text style={styles.hSub}>
                                        {item.cliente} • {item.data ? new Date(item.data).toLocaleDateString('pt-BR') : ''}
                                    </Text>
                                    <Text style={styles.hVal}>
                                        {item.quantidade} x R$ {Number(item.valor || 0).toFixed(2)}
                                    </Text>
                                </View>
                                <TouchableOpacity onPress={() => handleDelete(item)} style={styles.deleteBtn}>
                                    <Ionicons name="trash-outline" size={18} color={AGRO_COLORS.danger} />
                                </TouchableOpacity>
                            </View>
                        </AgroCard>
                    ))
                )}
            </BaseInternalScreen>
        </KeyboardAvoidingView>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    flex: { flex: 1 },
    summaryRow: { flexDirection: 'row', gap: 10 },
    summaryCard: { flex: 1, alignItems: 'center', paddingVertical: 14 },
    summaryLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted },
    summaryVal: { fontSize: 19, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 4 },
    formCard: { gap: 12 },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    historyTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.7,
        marginTop: 6,
    },
    historyCard: { padding: 14 },
    historyRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    historyIcon: {
        width: 42,
        height: 42,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    hProd: { fontSize: 14.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    hSub: { fontSize: 12, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    hVal: { fontSize: 13, fontWeight: '800', color: AGRO_COLORS.primary, marginTop: 3 },
    deleteBtn: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.dangerBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
