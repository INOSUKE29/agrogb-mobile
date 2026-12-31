import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, Alert } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { executeQuery } from '../database/database';
import { v4 as uuidv4 } from 'uuid';
import SmartAutocomplete from '../components/common/SmartAutocomplete';
import { ClientLibraryService, ProductLibraryService } from '../services/LibraryServices';
import {
    BaseInternalScreen,
    AgroCard,
    AgroInput,
    AgroButton,
    useAgroColors,
} from '../design-system';

const UNIDADES_DATA = [
    { uuid: 'CAIXA', nome: 'CAIXA (CX)' },
    { uuid: 'KG', nome: 'QUILO (KG)' },
    { uuid: 'LITRO', nome: 'LITRO (LT)' },
    { uuid: 'METRO', nome: 'METROS (M)' },
    { uuid: 'UNIDADE', nome: 'UNIDADE (UN)' },
    { uuid: 'SACO', nome: 'SACO (SC)' },
    { uuid: 'GRAMAS', nome: 'GRAMAS (G)' },
    { uuid: 'TONELADA', nome: 'TONELADA (TON)' },
];

const unidadeService = {
    search: async (text) => {
        const t = text ? text.toUpperCase() : '';
        return UNIDADES_DATA.filter((u) => u.nome.includes(t) || u.uuid.includes(t));
    },
    getRecents: async () => [],
    getFavorites: async () => [],
    addRecent: async () => {},
    toggleFavorite: async () => [],
};

export default function NovaEncomendaScreen({ route }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const navigation = useNavigation();

    const [clienteVal, setClienteVal] = useState(null);
    const [produtoVal, setProdutoVal] = useState(null);

    const clienteId = clienteVal?.uuid || '';
    const produtoId = produtoVal?.uuid || '';

    const [unidade, setUnidade] = useState('CAIXA');
    const [quantidade, setQuantidade] = useState('');
    const [valorUnitario, setValorUnitario] = useState('');
    const [dataPrevista, setDataPrevista] = useState('');
    const [observacao, setObservacao] = useState('');
    const [saving, setSaving] = useState(false);

    // Edição
    const [editingId, setEditingId] = useState(null);
    const [oldQuantidadeTotal, setOldQuantidadeTotal] = useState(0);
    const [oldQuantidadeRestante, setOldQuantidadeRestante] = useState(0);

    useEffect(() => {
        loadData().then(({ clientes: listCli, produtos: listProd }) => {
            if (route.params?.encomenda) {
                const enc = route.params.encomenda;
                setEditingId(enc.id);

                const matchedCli = listCli.find((c) => c.uuid === enc.cliente_id);
                const matchedProd = listProd.find((p) => p.uuid === enc.produto_id);

                setClienteVal(matchedCli || (enc.cliente_id ? { uuid: enc.cliente_id, nome: 'CLIENTE SELECIONADO' } : null));
                setProdutoVal(matchedProd || (enc.produto_id ? { uuid: enc.produto_id, nome: 'PRODUTO SELECIONADO' } : null));
                setUnidade(enc.unidade);
                setQuantidade(enc.quantidade_total.toString());
                setValorUnitario(enc.valor_unitario ? enc.valor_unitario.toString() : '');
                setDataPrevista(enc.data_prevista || '');
                setObservacao(enc.observacao || '');
                setOldQuantidadeTotal(enc.quantidade_total);
                setOldQuantidadeRestante(enc.quantidade_restante);
            }
        });
    }, [route.params]);

    useEffect(() => {
        if (produtoVal && !editingId) {
            setUnidade(produtoVal.unidade || 'CAIXA');
            setValorUnitario(produtoVal.preco_venda ? produtoVal.preco_venda.toString() : '');
        }
    }, [produtoVal, editingId]);

    const loadData = async () => {
        try {
            const resCli = await executeQuery('SELECT * FROM v2_clientes WHERE is_deleted = 0 ORDER BY nome');
            const dataCli = [];
            for (let i = 0; i < resCli.rows.length; i++) {
                const row = resCli.rows.item(i);
                dataCli.push({ ...row, uuid: row.uuid || row.id });
            }

            const resProd = await executeQuery('SELECT id AS uuid, id, nome, categoria AS tipo, unidade_medida AS unidade FROM v2_produtos WHERE is_deleted = 0 ORDER BY nome');
            const dataProd = [];
            for (let i = 0; i < resProd.rows.length; i++) dataProd.push(resProd.rows.item(i));

            return { clientes: dataCli, produtos: dataProd };
        } catch {
            Alert.alert('Erro', 'Não foi possível carregar as listas.');
            return { clientes: [], produtos: [] };
        }
    };

    const handleSalvar = async () => {
        if (!clienteId || !produtoId || !quantidade) {
            Alert.alert('Atenção', 'Preencha Cliente, Produto e Quantidade.');
            return;
        }

        const qtdTotal = parseFloat(quantidade.replace(',', '.'));
        if (isNaN(qtdTotal) || qtdTotal <= 0) {
            Alert.alert('Atenção', 'Quantidade inválida.');
            return;
        }

        const valUnit = valorUnitario ? parseFloat(valorUnitario.replace(',', '.')) : 0;

        setSaving(true);
        try {
            const now = new Date().toISOString();
            if (editingId) {
                const diff = qtdTotal - oldQuantidadeTotal;
                let novaRestante = oldQuantidadeRestante + diff;
                if (novaRestante < 0) novaRestante = 0;
                const novoStatus = novaRestante <= 0 ? 'CONCLUIDA' : (novaRestante < qtdTotal ? 'PARCIAL' : 'PENDENTE');

                await executeQuery(
                    `UPDATE v2_encomendas SET 
                        cliente_id = ?, cliente_nome = ?, produto_id = ?, produto_nome = ?, unidade = ?, 
                        quantidade_total = ?, quantidade_restante = ?, 
                        valor_unitario = ?, data_prevista = ?, status = ?, 
                        observacao = ?, last_updated = ?, sync_status = 0
                    WHERE id = ?`,
                    [clienteId, clienteVal?.nome || 'Cliente', produtoId, produtoVal?.nome || 'Produto', unidade, qtdTotal, novaRestante, valUnit, dataPrevista, novoStatus, observacao, now, editingId]
                );

                const payload = JSON.stringify({
                    id: editingId,
                    quantidade_total: qtdTotal,
                    quantidade_restante: novaRestante,
                    valor_unitario: valUnit,
                    status: novoStatus,
                    data_prevista: dataPrevista,
                    observacao,
                });
                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, 'v2_encomendas', ?, 'UPDATE', ?, 'PENDENTE', ?)`,
                    [uuidv4(), editingId, payload, now]
                );
            } else {
                const novoId = uuidv4();
                await executeQuery(
                    `INSERT INTO v2_encomendas (id, cliente_id, cliente_nome, produto_id, produto_nome, unidade, quantidade_total, quantidade_restante, valor_unitario, data_prevista, status, observacao, created_at, is_deleted, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDENTE', ?, ?, 0, 0)`,
                    [novoId, clienteId, clienteVal?.nome || 'Cliente', produtoId, produtoVal?.nome || 'Produto', unidade, qtdTotal, qtdTotal, valUnit, dataPrevista, observacao, now]
                );

                const payload = JSON.stringify({
                    id: novoId,
                    cliente_id: clienteId,
                    produto_id: produtoId,
                    quantidade_total: qtdTotal,
                    valor_unitario: valUnit,
                    data_prevista: dataPrevista,
                });
                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, 'v2_encomendas', ?, 'INSERT', ?, 'PENDENTE', ?)`,
                    [uuidv4(), novoId, payload, now]
                );
            }
            navigation.goBack();
        } catch {
            Alert.alert('Erro', 'Não foi possível salvar a encomenda.');
        } finally {
            setSaving(false);
        }
    };

    const handleExcluir = () => {
        Alert.alert('Excluir', 'Deseja realmente apagar esta encomenda?', [
            { text: 'Não', style: 'cancel' },
            {
                text: 'Sim',
                style: 'destructive',
                onPress: async () => {
                    const now = new Date().toISOString();
                    await executeQuery(`UPDATE v2_encomendas SET is_deleted = 1, sync_status = 0, last_updated = ? WHERE id = ?`, [now, editingId]);

                    const payload = JSON.stringify({ id: editingId, is_deleted: 1 });
                    await executeQuery(
                        `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, 'v2_encomendas', ?, 'UPDATE', ?, 'PENDENTE', ?)`,
                        [uuidv4(), editingId, payload, now]
                    );

                    navigation.goBack();
                },
            },
        ]);
    };

    return (
        <BaseInternalScreen
            title={editingId ? 'Editar Encomenda' : 'Nova Encomenda'}
            subtitle="Setup de Operação Logística"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard style={styles.formCard}>
                <SmartAutocomplete
                    label="Cliente Destino *"
                    value={clienteVal}
                    onSelect={setClienteVal}
                    service={ClientLibraryService}
                    title="SELECIONAR CLIENTE"
                    placeholder="Selecione o cliente da rota..."
                    icon="person-circle-outline"
                    quickAddFields={[
                        { key: 'nome', label: 'Nome Completo', placeholder: 'Ex: Bruno Santos' },
                        { key: 'telefone', label: 'Telefone', placeholder: 'Ex: (11) 99999-9999', keyboardType: 'phone-pad' },
                    ]}
                />

                <SmartAutocomplete
                    label="Produto / Carga *"
                    value={produtoVal}
                    onSelect={setProdutoVal}
                    service={ProductLibraryService}
                    title="SELECIONAR PRODUTO"
                    placeholder="O que vamos entregar?..."
                    icon="cube-outline"
                    createRoute="Cadastro"
                    createParams={{ initialTipo: 'PRODUTO' }}
                    entityLabel="Novo produto"
                />

                <View style={styles.row}>
                    <View style={styles.col}>
                        <SmartAutocomplete
                            label="Unidade *"
                            value={UNIDADES_DATA.find((u) => u.uuid === unidade)}
                            onSelect={(val) => {
                                if (val) setUnidade(val.uuid);
                            }}
                            service={unidadeService}
                            title="SELECIONAR UNIDADE"
                            placeholder="Selecione..."
                            icon="scale-outline"
                        />
                    </View>
                    <View style={styles.col}>
                        <AgroInput
                            label="Quantidade *"
                            icon="bar-chart-outline"
                            placeholder="0"
                            keyboardType="numeric"
                            value={quantidade}
                            onChangeText={setQuantidade}
                            rightSlot={
                                <Text style={styles.unitSuffix}>{unidade === 'CAIXA' ? 'CX' : unidade}</Text>
                            }
                        />
                    </View>
                </View>

                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput
                            label="Valor Unit. (R$)"
                            icon="cash-outline"
                            placeholder="0,00"
                            keyboardType="numeric"
                            value={valorUnitario}
                            onChangeText={setValorUnitario}
                        />
                    </View>
                    <View style={styles.col}>
                        <AgroInput
                            label="Previsto para"
                            icon="calendar-outline"
                            placeholder="DD/MM/AAAA"
                            value={dataPrevista}
                            onChangeText={setDataPrevista}
                        />
                    </View>
                </View>

                <AgroInput
                    label="Instruções Relevantes"
                    icon="document-text-outline"
                    placeholder="Informações para a transportadora ou motorista..."
                    multiline
                    numberOfLines={4}
                    value={observacao}
                    onChangeText={setObservacao}
                    inputStyle={styles.textArea}
                />

                <AgroButton
                    title={editingId ? 'Atualizar Encomenda' : 'Lançar Encomenda'}
                    icon="rocket-outline"
                    onPress={handleSalvar}
                    loading={saving}
                    style={styles.submitBtn}
                />

                {editingId && (
                    <AgroButton
                        title="Cancelar e Apagar Registro"
                        variant="danger"
                        icon="trash-outline"
                        onPress={handleExcluir}
                    />
                )}
            </AgroCard>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    formCard: {
        gap: 16,
    },
    row: {
        flexDirection: 'row',
        gap: 12,
        alignItems: 'flex-start',
    },
    col: {
        flex: 1,
    },
    unitSuffix: {
        color: AGRO_COLORS.textMuted,
        fontWeight: '800',
        fontSize: 12,
    },
    textArea: {
        minHeight: 90,
        textAlignVertical: 'top',
    },
    submitBtn: {
        marginTop: 6,
    },
});
