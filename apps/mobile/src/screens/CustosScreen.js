import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { insertCost, getCostCategories, getCosts } from '../database/database';
import SmartEntitySelector from '../components/common/SmartEntitySelector';
import { CostCenterLibraryService } from '../services/LibraryServices';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function CustosScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [categoria, setCategoria] = useState(null);
    const [quantidade, setQuantidade] = useState('1');
    const [valorUnitario, setValorUnitario] = useState('');
    const [observacao, setObservacao] = useState('');
    const [history, setHistory] = useState([]);
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            await getCostCategories();
            const costs = await getCosts();
            setHistory(costs || []);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const calcularTotal = () => {
        const q = parseFloat(quantidade) || 0;
        const v = parseFloat(valorUnitario) || 0;
        return (q * v).toFixed(2);
    };

    const salvar = async () => {
        if (!categoria || !quantidade || !valorUnitario) {
            Alert.alert('Atenção', 'Preencha os campos obrigatórios (*)');
            return;
        }

        const dados = {
            category_id: categoria.id,
            category_name: categoria.nome || categoria.name,
            quantity: parseFloat(quantidade) || 0,
            unit_value: parseFloat(valorUnitario) || 0,
            notes: observacao.toUpperCase(),
        };

        try {
            await insertCost(dados);
            Alert.alert('Sucesso', 'Custo registrado!', [{ text: 'OK', onPress: () => navigation.goBack() }]);
        } catch {
            Alert.alert('Erro', 'Não foi possível registrar o custo.');
        }
    };

    const getTotalMensal = () => {
        const now = new Date();
        const month = now.getMonth();
        const year = now.getFullYear();
        return history
            .filter((c) => {
                const d = new Date(c.created_at);
                return d.getMonth() === month && d.getFullYear() === year;
            })
            .reduce((acc, curr) => acc + (curr.total_value || 0), 0);
    };

    return (
        <BaseInternalScreen
            title="Controle de Custos"
            subtitle="Despesas operacionais da fazenda"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            state={loading ? 'loading' : 'success'}
        >
            <AgroCard variant="danger" style={styles.summaryCard}>
                <Text style={styles.summaryLabel}>CUSTOS NO MÊS</Text>
                <Text style={styles.summaryValue}>
                    R$ {getTotalMensal().toLocaleString('pt-BR', { minimumFractionDigits: 2 })}
                </Text>
            </AgroCard>

            <AgroCard title="Novo Lançamento de Custo" variant="accent" style={styles.formCard}>
                <SmartEntitySelector
                    label="CATEGORIA DA DESPESA *"
                    value={categoria?.name || categoria?.nome || ''}
                    onSelect={(val) => setCategoria(val)}
                    service={CostCenterLibraryService}
                    placeholder="Buscar categoria..."
                    icon="pricetag-outline"
                />

                <View style={styles.row}>
                    <View style={styles.col1}>
                        <AgroInput
                            label="Qtd *"
                            value={quantidade}
                            onChangeText={setQuantidade}
                            placeholder="1"
                            keyboardType="decimal-pad"
                        />
                    </View>
                    <View style={styles.col15}>
                        <AgroInput
                            label="Valor Unit. (R$) *"
                            value={valorUnitario}
                            onChangeText={setValorUnitario}
                            placeholder="0.00"
                            keyboardType="decimal-pad"
                        />
                    </View>
                </View>

                <View style={styles.totalBox}>
                    <Text style={styles.totalLabel}>TOTAL DO LANÇAMENTO</Text>
                    <Text style={styles.totalValue}>R$ {calcularTotal()}</Text>
                </View>

                <AgroInput
                    label="Notas / Observação"
                    value={observacao}
                    onChangeText={(t) => setObservacao(t.toUpperCase())}
                    placeholder="Detalhes da despesa..."
                    icon="document-text-outline"
                />

                <AgroButton title="Salvar Registro" variant="danger" icon="trending-down-outline" onPress={salvar} />
            </AgroCard>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    summaryCard: { alignItems: 'center', paddingVertical: 14 },
    summaryLabel: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.danger },
    summaryValue: { fontSize: 24, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 4 },
    formCard: { gap: 12 },
    row: { flexDirection: 'row', gap: 10 },
    col1: { flex: 1 },
    col15: { flex: 1.5 },
    totalBox: {
        backgroundColor: AGRO_COLORS.dangerBg,
        borderWidth: 1,
        borderColor: AGRO_COLORS.dangerBorder,
        borderRadius: AGRO_RADIUS.md,
        padding: 14,
        alignItems: 'center',
    },
    totalLabel: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.danger },
    totalValue: { fontSize: 22, fontWeight: '800', color: AGRO_COLORS.textPrimary, marginTop: 4 },
});
