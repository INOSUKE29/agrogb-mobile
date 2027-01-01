import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useFocusEffect } from '@react-navigation/native';
import {
    insertCompra,
    getComprasRecentes,
    updateCompra,
    deleteCompra,
    executeQuery,
    atualizarEstoque,
    inserirAlerta,
} from '../database/database';
import { SyncWorker } from '../sync';
import SmartEntitySelector from '../components/common/SmartEntitySelector';
import { ProductLibraryService, FornecedorLibraryService } from '../services/LibraryServices';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function ComprasScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [item, setItem] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [valor, setValor] = useState('');
    const [cultura, setCultura] = useState('');
    const [observacao, setObservacao] = useState('');
    const [detalhes, setDetalhes] = useState('');
    const [fornecedor, setFornecedor] = useState({ uuid: '', nome: '' });
    const [editingUuid, setEditingUuid] = useState(null);
    const [history, setHistory] = useState([]);
    const [hasPermission, setHasPermission] = useState(null);
    const [anexoUri, setAnexoUri] = useState(null);

    const loadHistory = useCallback(async () => {
        try {
            const data = await getComprasRecentes();
            setHistory(data || []);
        } catch (e) {
            console.error(e);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadHistory();
        }, [loadHistory])
    );

    useEffect(() => {
        (async () => {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            setHasPermission(status === 'granted');
        })();
    }, []);

    const anexarNota = async () => {
        try {
            const result = await ImagePicker.launchCameraAsync({
                mediaTypes: ImagePicker.MediaTypeOptions.Images,
                quality: 0.5,
                allowsEditing: true,
                aspect: [3, 4],
            });
            if (!result.canceled) setAnexoUri(result.assets[0].uri);
        } catch {
            Alert.alert('Erro', 'Não foi possível capturar a nota.');
        }
    };

    const resetForm = () => {
        setEditingUuid(null);
        setItem('');
        setQuantidade('');
        setValor('');
        setObservacao('');
        setDetalhes('');
        setCultura('');
        setAnexoUri(null);
        setFornecedor({ uuid: '', nome: '' });
    };

    const salvar = async () => {
        if (!item || !quantidade || !valor) {
            Alert.alert('Alerta', 'Preencha os campos obrigatórios (*)');
            return;
        }

        const dados = {
            uuid: editingUuid || uuidv4(),
            item: item.toUpperCase(),
            quantidade: parseFloat(quantidade) || 0,
            valor: parseFloat(valor) || 0,
            cultura: (cultura || 'GERAL').toUpperCase(),
            detalhes: detalhes.toUpperCase(),
            fornecedor_uuid: fornecedor.uuid,
            observacao: (fornecedor.nome ? `FORNECEDOR: ${fornecedor.nome} | ` : '') + observacao.toUpperCase(),
            data: new Date().toISOString().split('T')[0],
            anexo: anexoUri,
        };

        try {
            if (editingUuid) {
                await updateCompra(editingUuid, dados);
                Alert.alert('Sucesso', 'Registro atualizado.');
                setEditingUuid(null);
            } else {
                await insertCompra(dados);

                const finUuid = uuidv4();
                const nowIso = new Date().toISOString();
                await executeQuery(
                    'INSERT INTO financeiro_transacoes (uuid, tipo, descricao, valor, vencimento, entidade_nome, categoria, origem_uuid, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)',
                    [
                        finUuid,
                        'PAGAR',
                        `COMPRA: ${dados.item}`,
                        dados.valor,
                        dados.data,
                        (fornecedor.nome || 'DIVERSOS').toUpperCase(),
                        'COMPRAS',
                        dados.uuid,
                        nowIso,
                    ]
                );

                SyncWorker.enqueue('financeiro_transacoes', 'INSERT', finUuid, {
                    uuid: finUuid,
                    tipo: 'PAGAR',
                    descricao: `COMPRA: ${dados.item}`,
                    valor: dados.valor,
                    vencimento: dados.data,
                    entidade_nome: (fornecedor.nome || 'DIVERSOS').toUpperCase(),
                    categoria: 'COMPRAS',
                    origem_uuid: dados.uuid,
                    last_updated: nowIso,
                    is_deleted: 0,
                });

                await atualizarEstoque(dados.item, dados.quantidade, dados.data);

                const resCat = await executeQuery(
                    'SELECT id AS uuid FROM v2_produtos WHERE is_deleted = 0 AND UPPER(TRIM(nome)) = UPPER(TRIM(?))',
                    [dados.item]
                );
                if (resCat.rows.length === 0) {
                    await inserirAlerta(
                        'CADASTRO_FALTANTE',
                        `O insumo "${dados.item}" foi comprado, mas sua ficha técnica não existe no Cadastro. É necessário cadastrá-lo.`
                    );
                    Alert.alert(
                        'Compra Registrada',
                        `A entrada foi lançada no Estoque e no Contas a Pagar. O produto "${dados.item}" não foi encontrado no cadastro de insumos.`
                    );
                } else {
                    Alert.alert('Sucesso', 'Entrada registrada e gerada no Contas a Pagar.');
                }
            }
            resetForm();
            loadHistory();
        } catch (error) {
            console.error(error);
            Alert.alert('Erro', 'Falha ao salvar compra.');
        }
    };

    const handleEdit = (rec) => {
        setEditingUuid(rec.uuid);
        setItem(rec.item);
        setQuantidade(String(rec.quantidade || ''));
        setValor(String(rec.valor || ''));
        setCultura(rec.cultura || '');
        setObservacao(rec.observacao || '');
        setDetalhes(rec.detalhes || '');
        setAnexoUri(rec.anexo || null);
    };

    const handleDelete = (rec) => {
        Alert.alert('Excluir', 'Confirmar exclusão desta compra?', [
            { text: 'Não', style: 'cancel' },
            {
                text: 'Sim, Excluir',
                style: 'destructive',
                onPress: async () => {
                    await deleteCompra(rec.uuid);
                    loadHistory();
                },
            },
        ]);
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
            <BaseInternalScreen
                title={editingUuid ? 'Editar Compra' : 'Entrada de Insumos'}
                subtitle="Compras, estoque e contas a pagar"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
            >
                <AgroCard title="Registrar Compra" variant="accent" style={styles.formCard}>
                    <TouchableOpacity
                        style={[styles.cameraBtn, anexoUri && styles.cameraBtnAttached]}
                        onPress={() =>
                            hasPermission ? anexarNota() : Alert.alert('Permissão', 'Acesso à câmera necessário.')
                        }
                    >
                        <Ionicons
                            name={anexoUri ? 'checkmark-circle' : 'camera-outline'}
                            size={20}
                            color={anexoUri ? AGRO_COLORS.primary : AGRO_COLORS.textSecondary}
                        />
                        <Text style={[styles.cameraBtnText, anexoUri && styles.cameraBtnTextAttached]}>
                            {anexoUri ? 'Nota fiscal anexada' : 'Anexar foto da nota (opcional)'}
                        </Text>
                    </TouchableOpacity>

                    <SmartEntitySelector
                        label="PRODUTO / INSUMO *"
                        value={item}
                        onSelect={setItem}
                        service={ProductLibraryService}
                        placeholder="Pesquisar cadastro..."
                        icon="leaf-outline"
                        createRoute="ProdutoFormScreen"
                    />

                    <SmartEntitySelector
                        label="FORNECEDOR (DE QUEM?)"
                        value={fornecedor.nome ? fornecedor : null}
                        onSelect={(val) =>
                            setFornecedor(val ? { uuid: val.uuid, nome: val.nome } : { uuid: '', nome: '' })
                        }
                        service={FornecedorLibraryService}
                        title="SELECIONAR FORNECEDOR"
                        placeholder="Selecionar fornecedor..."
                        icon="business-outline"
                        createRoute="FornecedorFormScreen"
                    />

                    <View style={styles.row}>
                        <View style={styles.col}>
                            <AgroInput
                                label="Quantidade *"
                                value={quantidade}
                                onChangeText={setQuantidade}
                                keyboardType="decimal-pad"
                                placeholder="0"
                            />
                        </View>
                        <View style={styles.col}>
                            <AgroInput
                                label="Valor Total (R$) *"
                                value={valor}
                                onChangeText={setValor}
                                keyboardType="decimal-pad"
                                placeholder="0.00"
                            />
                        </View>
                    </View>

                    <AgroInput
                        label="Vincular à Cultura"
                        uppercase
                        value={cultura}
                        onChangeText={setCultura}
                        placeholder="Ex: MORANGO ou GERAL"
                    />
                    <AgroInput
                        label="Detalhes Técnicos / Bula"
                        uppercase
                        value={detalhes}
                        onChangeText={setDetalhes}
                        placeholder="Ex: NPK 04-14-08"
                    />
                    <AgroInput
                        label="Observações"
                        uppercase
                        value={observacao}
                        onChangeText={setObservacao}
                        multiline
                        placeholder="Opcional"
                    />

                    <View style={styles.row}>
                        <AgroButton
                            title={editingUuid ? 'Salvar Alterações' : 'Registrar Entrada'}
                            icon="checkmark-circle-outline"
                            onPress={salvar}
                            style={styles.mainBtn}
                        />
                        {editingUuid ? (
                            <AgroButton
                                title="Cancelar"
                                variant="secondary"
                                onPress={resetForm}
                                style={styles.cancelBtn}
                            />
                        ) : null}
                    </View>
                </AgroCard>

                <Text style={styles.histTitle}>ENTRADAS RECENTES</Text>
                {history.length === 0 ? (
                    <AgroStateView
                        state="empty"
                        title="Nenhuma compra registrada"
                        description="As entradas de insumos aparecerão aqui e atualizarão seu estoque automaticamente."
                    />
                ) : (
                    history.map((rec) => (
                        <TouchableOpacity key={rec.uuid} activeOpacity={0.85} onPress={() => handleEdit(rec)}>
                            <AgroCard style={styles.histCard}>
                                <View style={styles.histRow}>
                                    <View style={styles.flex}>
                                        <View style={styles.histTop}>
                                            <Text style={styles.hProd}>{rec.item}</Text>
                                            <Text style={styles.hDate}>
                                                {rec.data ? new Date(rec.data).toLocaleDateString('pt-BR').slice(0, 5) : ''}
                                            </Text>
                                        </View>
                                        <Text style={styles.hCultura}>{rec.cultura || 'GERAL'}</Text>
                                        <View style={styles.valBadge}>
                                            <Text style={styles.hVal}>
                                                {rec.quantidade} UN • R${' '}
                                                {Number(rec.valor || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                                            </Text>
                                        </View>
                                    </View>
                                    <TouchableOpacity onPress={() => handleDelete(rec)} style={styles.delBtn}>
                                        <Ionicons name="trash-outline" size={18} color={AGRO_COLORS.danger} />
                                    </TouchableOpacity>
                                </View>
                            </AgroCard>
                        </TouchableOpacity>
                    ))
                )}
            </BaseInternalScreen>
        </KeyboardAvoidingView>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    flex: { flex: 1 },
    formCard: { gap: 12 },
    cameraBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        minHeight: 48,
        borderRadius: AGRO_RADIUS.input,
        borderWidth: 1.5,
        borderStyle: 'dashed',
        borderColor: AGRO_COLORS.borderInput,
        backgroundColor: AGRO_COLORS.background,
    },
    cameraBtnAttached: {
        borderColor: AGRO_COLORS.primary,
        backgroundColor: AGRO_COLORS.primarySoftBg,
    },
    cameraBtnText: { fontSize: 13, fontWeight: '700', color: AGRO_COLORS.textSecondary },
    cameraBtnTextAttached: { color: AGRO_COLORS.primary },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    mainBtn: { flex: 2 },
    cancelBtn: { flex: 1 },
    histTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.7,
        marginTop: 6,
    },
    histCard: { padding: 14 },
    histRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    histTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    hProd: { fontSize: 14.5, fontWeight: '800', color: AGRO_COLORS.textPrimary, flex: 1 },
    hDate: { fontSize: 11.5, fontWeight: '700', color: AGRO_COLORS.textMuted },
    hCultura: { fontSize: 12, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    valBadge: {
        backgroundColor: AGRO_COLORS.primarySoftBg,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: AGRO_RADIUS.pill,
        marginTop: 6,
        alignSelf: 'flex-start',
    },
    hVal: { fontSize: 12, fontWeight: '800', color: AGRO_COLORS.primary },
    delBtn: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.dangerBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
