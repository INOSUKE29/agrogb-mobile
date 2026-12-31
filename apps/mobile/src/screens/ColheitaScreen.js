import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import {
    insertColheita,
    executeQuery,
    insertDescarte,
    getColheitasRecentes,
    deleteColheita,
} from '../database/database';
import SmartAutocomplete from '../components/common/SmartAutocomplete';
import { TalhaoLibraryService as AreaLibraryService, ProductLibraryService } from '../services/LibraryServices';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const TABS = [
    { id: 'COLHEITA', label: 'Colheita', icon: 'leaf-outline' },
    { id: 'CONGELAMENTO', label: 'Congelar', icon: 'snow-outline' },
    { id: 'DESCARTE', label: 'Descarte', icon: 'trash-outline' },
];

export default function ColheitaScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [activeTab, setActiveTab] = useState('COLHEITA');

    const [talhao, setTalhao] = useState('');
    const [produto, setProduto] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [observacao, setObservacao] = useState('');
    const [qtdCaixas, setQtdCaixas] = useState('');
    const [fatorAtual, setFatorAtual] = useState(1);

    const [congTalhao, setCongTalhao] = useState('');
    const [congProduto, setCongProduto] = useState('');
    const [congQtd, setCongQtd] = useState('');
    const [congObs, setCongObs] = useState('');

    const [descProduto, setDescProduto] = useState('');
    const [descQtd, setDescQtd] = useState('');
    const [descMotivo, setDescMotivo] = useState('');
    const [descObs, setDescObs] = useState('');

    const [harvestItems, setHarvestItems] = useState([]);
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(true);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const hist = await getColheitasRecentes();
            setHistory(hist || []);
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

    const handleCaixasChange = (txt) => {
        setQtdCaixas(txt);
        const boxes = parseFloat(txt) || 0;
        if (boxes > 0) {
            setQuantidade((boxes * fatorAtual).toFixed(2));
        } else {
            setQuantidade('');
        }
    };

    const addHarvestItem = () => {
        if (!produto || !quantidade || parseFloat(quantidade) <= 0) {
            Alert.alert('Atenção', 'Selecione o produto e informe uma quantidade válida.');
            return;
        }
        const newItem = {
            id: uuidv4(),
            produto: produto.toUpperCase(),
            quantidade: parseFloat(quantidade),
            qtdCaixas: parseFloat(qtdCaixas) || 0,
            fator: fatorAtual,
        };
        setHarvestItems([...harvestItems, newItem]);
        setProduto('');
        setQuantidade('');
        setQtdCaixas('');
        setFatorAtual(1);
    };

    const removeHarvestItem = (id) => setHarvestItems(harvestItems.filter((item) => item.id !== id));

    const editHarvestItem = (item) => {
        setProduto(item.produto);
        setQuantidade(item.quantidade.toString());
        setQtdCaixas(item.qtdCaixas > 0 ? item.qtdCaixas.toString() : '');
        setFatorAtual(item.fator);
        removeHarvestItem(item.id);
    };

    const updateStock = async (prod, qty, isAddition = true) => {
        try {
            const check = await executeQuery('SELECT * FROM estoque WHERE produto = ?', [prod]);
            if (check.rows.length > 0) {
                const current = check.rows.item(0).quantidade;
                const newQty = isAddition ? current + qty : Math.max(0, current - qty);
                await executeQuery('UPDATE estoque SET quantidade = ?, last_updated = ? WHERE produto = ?', [
                    newQty,
                    new Date().toISOString(),
                    prod,
                ]);
            } else if (isAddition) {
                await executeQuery('INSERT INTO estoque (produto, quantidade, last_updated) VALUES (?, ?, ?)', [
                    prod,
                    qty,
                    new Date().toISOString(),
                ]);
            }
        } catch (e) {
            console.error('Falha ao atualizar estoque:', e);
        }
    };

    const processSaveColheita = async (sendToStock) => {
        try {
            for (const item of harvestItems) {
                await insertColheita({
                    uuid: uuidv4(),
                    cultura: talhao.toUpperCase(),
                    produto: item.produto,
                    quantidade: item.quantidade,
                    congelado: 0,
                    observacao: observacao.toUpperCase(),
                    data: new Date().toISOString().split('T')[0],
                });
                if (sendToStock) await updateStock(item.produto, item.quantidade, true);
            }
            Alert.alert('Tudo Certo!', 'Colheita registrada com sucesso!');
            setHarvestItems([]);
            setObservacao('');
            setTalhao('');
            loadData();
        } catch {
            Alert.alert('Erro', 'Não conseguimos salvar a colheita.');
        }
    };

    const salvarColheita = () => {
        if (!talhao || harvestItems.length === 0) {
            Alert.alert('Atenção', 'Preencha o talhão e adicione pelo menos um item colhido.');
            return;
        }
        Alert.alert(
            'Enviar para Estoque',
            'Deseja enviar estes itens colhidos diretamente para o controle de estoque do AgroGB?',
            [
                { text: 'Apenas Registrar', onPress: () => processSaveColheita(false) },
                { text: 'Sim, Atualizar Estoque', onPress: () => processSaveColheita(true) },
            ]
        );
    };

    const processSaveCongelamento = async (deductFromFreshStock) => {
        try {
            const qty = parseFloat(congQtd);
            await insertColheita({
                uuid: uuidv4(),
                cultura: congTalhao.toUpperCase(),
                produto: congProduto.toUpperCase(),
                quantidade: 0,
                congelado: qty,
                observacao: `[CONGELAMENTO] ${congObs.toUpperCase()}`,
                data: new Date().toISOString().split('T')[0],
            });
            if (deductFromFreshStock) await updateStock(congProduto.toUpperCase(), qty, false);
            Alert.alert('Sucesso!', 'Congelamento registrado.');
            setCongTalhao('');
            setCongProduto('');
            setCongQtd('');
            setCongObs('');
            loadData();
        } catch {
            Alert.alert('Erro', 'Falha ao registrar congelamento.');
        }
    };

    const salvarCongelamento = () => {
        if (!congTalhao || !congProduto || !congQtd) {
            Alert.alert('Atenção', 'Preencha os campos obrigatórios.');
            return;
        }
        Alert.alert(
            'Confirmar Congelamento',
            'Deseja abater este valor do seu estoque de produtos frescos e registrar como congelado?',
            [
                { text: 'Registrar Apenas', onPress: () => processSaveCongelamento(false) },
                { text: 'Sim, Abater Estoque', onPress: () => processSaveCongelamento(true) },
            ]
        );
    };

    const processSaveDescarte = async (deductFromStock) => {
        try {
            const qty = parseFloat(descQtd);
            await insertDescarte({
                uuid: uuidv4(),
                produto: descProduto.toUpperCase(),
                quantidade_kg: qty,
                motivo: `${descMotivo.toUpperCase()} - ${descObs.toUpperCase()}`,
                data: new Date().toISOString().split('T')[0],
            });
            if (deductFromStock) await updateStock(descProduto.toUpperCase(), qty, false);
            Alert.alert('Descarte Salvo', 'Descarte salvo com sucesso.');
            setDescProduto('');
            setDescQtd('');
            setDescMotivo('');
            setDescObs('');
            loadData();
        } catch {
            Alert.alert('Erro', 'Falha ao registrar descarte.');
        }
    };

    const salvarDescarte = () => {
        if (!descProduto || !descQtd || !descMotivo) {
            Alert.alert('Atenção', 'Preencha os campos obrigatórios.');
            return;
        }
        Alert.alert(
            'Confirmar Descarte',
            'Deseja abater a quantidade descartada do seu estoque atual?',
            [
                { text: 'Registrar Apenas', onPress: () => processSaveDescarte(false) },
                { text: 'Sim, Abater Estoque', onPress: () => processSaveDescarte(true), style: 'destructive' },
            ]
        );
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir', 'Confirmar exclusão?', [
            { text: 'Não', style: 'cancel' },
            {
                text: 'Sim',
                style: 'destructive',
                onPress: async () => {
                    await deleteColheita(item.uuid);
                    loadData();
                },
            },
        ]);
    };

    return (
        <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
            <BaseInternalScreen
                title="Apontamentos de Colheita"
                subtitle="Colheita, congelamento e descarte"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                state={loading ? 'loading' : 'success'}
            >
                <TouchableOpacity
                    style={styles.shortcutBtn}
                    onPress={() => navigation.navigate('ChecklistPreColheita')}
                    accessibilityRole="button"
                >
                    <Ionicons name="clipboard-outline" size={18} color={AGRO_COLORS.primary} />
                    <Text style={styles.shortcutText}>Checklist Pré-Colheita</Text>
                    <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                </TouchableOpacity>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
                    {TABS.map((t) => {
                        const active = activeTab === t.id;
                        return (
                            <TouchableOpacity
                                key={t.id}
                                style={[styles.tabPill, active && styles.tabPillActive]}
                                onPress={() => setActiveTab(t.id)}
                            >
                                <Ionicons
                                    name={t.icon}
                                    size={16}
                                    color={active ? AGRO_COLORS.textOnDark : AGRO_COLORS.textSecondary}
                                />
                                <Text style={[styles.tabText, active && styles.tabTextActive]}>{t.label}</Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {activeTab === 'COLHEITA' ? (
                    <AgroCard title="Novo Apontamento de Colheita" variant="accent" style={styles.formCard}>
                        <SmartAutocomplete
                            label="Localização / Talhão *"
                            value={talhao}
                            onSelect={(item) => setTalhao(item ? item.nome : '')}
                            service={AreaLibraryService}
                            title="SELECIONAR TALHÃO"
                            placeholder="Buscar talhão..."
                            icon="map"
                            createRoute="Cadastro"
                            createParams={{ initialTipo: 'AREA' }}
                            entityLabel="Nova área"
                        />

                        <SmartAutocomplete
                            label="Variedade / Produto *"
                            value={produto}
                            onSelect={(item) => {
                                setProduto(item ? item.nome : '');
                                setFatorAtual(item?.fator_conversao || 1);
                                if (qtdCaixas) {
                                    setQuantidade((parseFloat(qtdCaixas) * (item?.fator_conversao || 1)).toFixed(2));
                                }
                            }}
                            service={ProductLibraryService}
                            title="SELECIONAR PRODUTO"
                            placeholder="Buscar produto..."
                            icon="leaf"
                            createRoute="Cadastro"
                            createParams={{ initialTipo: 'PRODUTO' }}
                            entityLabel="Novo produto"
                        />

                        <View style={styles.row}>
                            <View style={styles.col}>
                                <AgroInput
                                    label="Volumes (cx)"
                                    value={qtdCaixas}
                                    onChangeText={handleCaixasChange}
                                    placeholder="0"
                                    keyboardType="decimal-pad"
                                    helperText={`Fator: ${fatorAtual} kg`}
                                />
                            </View>
                            <View style={styles.col}>
                                <AgroInput
                                    label="Total (kg) *"
                                    value={quantidade}
                                    onChangeText={setQuantidade}
                                    placeholder="0.00"
                                    keyboardType="decimal-pad"
                                />
                            </View>
                        </View>

                        <AgroButton
                            title="Adicionar à Lista"
                            variant="ghost"
                            icon="add-circle-outline"
                            onPress={addHarvestItem}
                        />

                        {harvestItems.length > 0 ? (
                            <View style={styles.tempList}>
                                <Text style={styles.tempListTitle}>
                                    ITENS NA CARGA ({harvestItems.length})
                                </Text>
                                {harvestItems.map((item) => (
                                    <View key={item.id} style={styles.tempItemRow}>
                                        <View style={styles.flex}>
                                            <Text style={styles.tempItemName}>{item.produto}</Text>
                                            <Text style={styles.tempItemSub}>
                                                {item.quantidade} kg {item.qtdCaixas > 0 ? `(${item.qtdCaixas} cx)` : ''}
                                            </Text>
                                        </View>
                                        <View style={styles.tempActions}>
                                            <TouchableOpacity onPress={() => editHarvestItem(item)}>
                                                <Ionicons name="pencil" size={18} color={AGRO_COLORS.textSecondary} />
                                            </TouchableOpacity>
                                            <TouchableOpacity onPress={() => removeHarvestItem(item.id)}>
                                                <Ionicons name="trash-outline" size={18} color={AGRO_COLORS.danger} />
                                            </TouchableOpacity>
                                        </View>
                                    </View>
                                ))}
                            </View>
                        ) : null}

                        <AgroInput
                            label="Observações"
                            value={observacao}
                            onChangeText={(t) => setObservacao(t.toUpperCase())}
                            placeholder="Detalhes técnicos..."
                            icon="document-text-outline"
                        />

                        <AgroButton title="Salvar Apontamento" icon="checkmark-circle-outline" onPress={salvarColheita} />
                    </AgroCard>
                ) : null}

                {activeTab === 'CONGELAMENTO' ? (
                    <AgroCard title="Congelar Produtos Frescos" variant="accent" style={styles.formCard}>
                        <SmartAutocomplete
                            label="Localização / Talhão *"
                            value={congTalhao}
                            onSelect={(item) => setCongTalhao(item ? item.nome : '')}
                            service={AreaLibraryService}
                            title="SELECIONAR TALHÃO"
                            placeholder="Buscar talhão..."
                            icon="map"
                            createRoute="Cadastro"
                            createParams={{ initialTipo: 'AREA' }}
                            entityLabel="Nova área"
                        />
                        <SmartAutocomplete
                            label="Produto / Cultura *"
                            value={congProduto}
                            onSelect={(item) => setCongProduto(item ? item.nome : '')}
                            service={ProductLibraryService}
                            title="SELECIONAR PRODUTO"
                            placeholder="Buscar produto..."
                            icon="leaf"
                            createRoute="Cadastro"
                            createParams={{ initialTipo: 'PRODUTO' }}
                            entityLabel="Novo produto"
                        />
                        <AgroInput
                            label="Quantidade a Congelar (kg) *"
                            value={congQtd}
                            onChangeText={setCongQtd}
                            placeholder="0.00"
                            keyboardType="decimal-pad"
                        />
                        <AgroInput
                            label="Observações"
                            value={congObs}
                            onChangeText={(t) => setCongObs(t.toUpperCase())}
                            placeholder="Ex: Carga câmara fria 2"
                            icon="document-text-outline"
                        />
                        <AgroButton title="Registrar Congelamento" icon="snow-outline" onPress={salvarCongelamento} />
                    </AgroCard>
                ) : null}

                {activeTab === 'DESCARTE' ? (
                    <AgroCard title="Lançar Perda / Descarte" variant="danger" style={styles.formCard}>
                        <SmartAutocomplete
                            label="Produto / Cultura *"
                            value={descProduto}
                            onSelect={(item) => setDescProduto(item ? item.nome : '')}
                            service={ProductLibraryService}
                            title="SELECIONAR PRODUTO"
                            placeholder="Buscar produto..."
                            icon="leaf"
                            createRoute="Cadastro"
                            createParams={{ initialTipo: 'PRODUTO' }}
                            entityLabel="Novo produto"
                        />
                        <AgroInput
                            label="Quantidade Descartada (kg) *"
                            value={descQtd}
                            onChangeText={setDescQtd}
                            placeholder="0.00"
                            keyboardType="decimal-pad"
                        />
                        <AgroInput
                            label="Motivo do Descarte *"
                            value={descMotivo}
                            onChangeText={(t) => setDescMotivo(t.toUpperCase())}
                            placeholder="Ex: Fruto passado, pragas..."
                            icon="alert-circle-outline"
                        />
                        <AgroInput
                            label="Observações"
                            value={descObs}
                            onChangeText={(t) => setDescObs(t.toUpperCase())}
                            placeholder="Detalhes adicionais"
                            icon="document-text-outline"
                        />
                        <AgroButton title="Registrar Descarte" variant="danger" icon="trash-outline" onPress={salvarDescarte} />
                    </AgroCard>
                ) : null}

                <Text style={styles.historyTitle}>ÚLTIMOS APONTAMENTOS</Text>
                {history.length === 0 ? (
                    <AgroStateView
                        state="empty"
                        title="Sem apontamentos recentes"
                        description="Os registros de colheita e congelamento aparecerão aqui."
                    />
                ) : (
                    history.map((item) => (
                        <AgroCard key={item.uuid} style={styles.historyCard}>
                            <View style={styles.historyRow}>
                                <View style={styles.historyIcon}>
                                    <Ionicons name="leaf" size={20} color={AGRO_COLORS.primary} />
                                </View>
                                <View style={styles.flex}>
                                    <Text style={styles.hProd}>{item.produto}</Text>
                                    <Text style={styles.hSub}>
                                        {item.cultura} • {item.data ? new Date(item.data).toLocaleDateString('pt-BR') : ''}
                                    </Text>
                                    <Text style={styles.hVal}>
                                        {item.quantidade > 0 ? `${item.quantidade} kg colhido ` : ''}
                                        {item.congelado > 0 ? `${item.congelado} kg congelado` : ''}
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
    tabsRow: { gap: 8, paddingVertical: 2 },
    tabPill: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        paddingHorizontal: 16,
        paddingVertical: 10,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    tabPillActive: {
        backgroundColor: AGRO_COLORS.primary,
        borderColor: AGRO_COLORS.primary,
    },
    shortcutBtn: {
        minHeight: 48,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        marginBottom: 8,
    },
    shortcutText: { flex: 1, fontSize: 13.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    tabText: { fontSize: 13, fontWeight: '700', color: AGRO_COLORS.textSecondary },
    tabTextActive: { color: AGRO_COLORS.textOnDark },
    formCard: { gap: 12 },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    tempList: {
        backgroundColor: AGRO_COLORS.background,
        borderRadius: AGRO_RADIUS.input,
        padding: 12,
        gap: 8,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    tempListTitle: { fontSize: 11, fontWeight: '800', color: AGRO_COLORS.primary },
    tempItemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sm,
        padding: 10,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    tempItemName: { fontSize: 13.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    tempItemSub: { fontSize: 12, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    tempActions: { flexDirection: 'row', gap: 12 },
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
    hVal: { fontSize: 12.5, fontWeight: '800', color: AGRO_COLORS.primary, marginTop: 3 },
    deleteBtn: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.dangerBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
});
