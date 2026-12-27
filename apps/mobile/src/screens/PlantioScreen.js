import React, { useState, useCallback } from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { insertPlantio, executeQuery } from '../database/database';
import SmartEntitySelector from '../components/common/SmartEntitySelector';
import { TalhaoLibraryService, CropLibraryService } from '../services/LibraryServices';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    AGRO_COLORS,
    AGRO_RADIUS,
} from '../design-system';

export default function PlantioScreen({ navigation }) {
    const [talhao, setTalhao] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [variedade, setVariedade] = useState('');
    const [previsao, setPrevisao] = useState('');
    const [observacao, setObservacao] = useState('');
    const [history, setHistory] = useState([]);
    const [selectedUnit, setSelectedUnit] = useState('PÉS');

    const loadHistory = useCallback(async () => {
        try {
            const res = await executeQuery('SELECT * FROM plantio ORDER BY data DESC LIMIT 20');
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
            setHistory(rows);
        } catch (e) {
            console.error(e);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadHistory();
        }, [loadHistory])
    );

    const salvar = async () => {
        if (!talhao || !quantidade || !variedade) {
            Alert.alert('Atenção', 'Área, Cultura e Quantidade são obrigatórios.');
            return;
        }

        const dados = {
            uuid: uuidv4(),
            cultura: variedade.toUpperCase(),
            tipo_plantio: talhao.toUpperCase(),
            quantidade_pes: parseInt(quantidade, 10) || 0,
            data: new Date().toISOString().split('T')[0],
            observacao: `PREV: ${previsao} | ${observacao}`.toUpperCase(),
        };

        try {
            await insertPlantio(dados);
            Alert.alert('Sucesso', 'Plantio registrado!');
            setTalhao('');
            setQuantidade('');
            setVariedade('');
            setPrevisao('');
            setObservacao('');
            loadHistory();
        } catch {
            Alert.alert('Erro', 'Falha ao registrar.');
        }
    };

    const handleLongPress = (item) => {
        Alert.alert('Gerenciar Plantio', `Deseja excluir: ${item.cultura} em ${item.tipo_plantio}?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'EXCLUIR',
                style: 'destructive',
                onPress: async () => {
                    await executeQuery('DELETE FROM plantio WHERE uuid = ?', [item.uuid]);
                    loadHistory();
                },
            },
        ]);
    };

    return (
        <BaseInternalScreen
            title="Ciclo de Plantio"
            subtitle="Registro de novas culturas em campo"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
        >
            <TouchableOpacity
                style={styles.shortcutBtn}
                onPress={() => navigation.navigate('PlanejamentoSafraAnual')}
                accessibilityRole="button"
            >
                <Ionicons name="calendar-outline" size={18} color={AGRO_COLORS.primary} />
                <Text style={styles.shortcutText}>Planejamento de Safra Anual</Text>
                <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
            </TouchableOpacity>

            <AgroCard title="Novo Plantio" variant="accent" style={styles.formCard}>
                <SmartEntitySelector
                    label="ÁREA DE PLANTIO (ONDE?) *"
                    value={talhao}
                    onSelect={(val) => setTalhao(val ? val.nome : '')}
                    service={TalhaoLibraryService}
                    title="SELECIONAR ÁREA"
                    placeholder="Selecionar área..."
                    entityLabel="Nova área"
                    icon="map-outline"
                    createRoute="TalhoesScreen"
                />

                <SmartEntitySelector
                    label="CULTURA (O QUE?) *"
                    value={variedade}
                    onSelect={(val) => {
                        setVariedade(val ? val.nome : '');
                        if (val?.unidade) setSelectedUnit(val.unidade);
                    }}
                    service={CropLibraryService}
                    title="SELECIONAR CULTURA"
                    placeholder="Selecionar cultura..."
                    entityLabel="Nova cultura"
                    icon="leaf-outline"
                    createRoute="CulturasScreen"
                />

                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput
                            label={`Qtd (${selectedUnit}) *`}
                            placeholder="0"
                            value={quantidade}
                            onChangeText={setQuantidade}
                            keyboardType="numeric"
                        />
                    </View>
                    <View style={styles.col}>
                        <AgroInput
                            label="Previsão Colheita"
                            placeholder="MÊS/ANO"
                            value={previsao}
                            onChangeText={(t) => setPrevisao(t.toUpperCase())}
                        />
                    </View>
                </View>

                <AgroInput
                    label="Observações"
                    placeholder="Opcional"
                    value={observacao}
                    onChangeText={(t) => setObservacao(t.toUpperCase())}
                />

                <AgroButton
                    title="Registrar Plantio"
                    icon="leaf-outline"
                    onPress={salvar}
                    style={styles.submitBtn}
                />
            </AgroCard>

            <Text style={styles.histTitle}>HISTÓRICO RECENTE</Text>
            {history.length === 0 ? (
                <AgroStateView
                    state="empty"
                    title="Nenhum plantio registrado"
                    description="Preencha os campos acima para registrar seu primeiro ciclo de plantio."
                />
            ) : (
                history.map((item) => (
                    <TouchableOpacity
                        key={item.uuid}
                        activeOpacity={0.85}
                        onLongPress={() => handleLongPress(item)}
                    >
                        <AgroCard style={styles.histCard}>
                            <View style={styles.histRow}>
                                <View style={styles.histIcon}>
                                    <Ionicons name="leaf" size={20} color={AGRO_COLORS.primary} />
                                </View>
                                <View style={styles.histInfo}>
                                    <Text style={styles.histCultura}>{item.cultura}</Text>
                                    <Text style={styles.histLocal}>
                                        {item.tipo_plantio} • {item.quantidade_pes} mudas
                                    </Text>
                                </View>
                                <View style={styles.dateBadge}>
                                    <Text style={styles.histDate}>
                                        {(item.data || '').split('-').reverse().slice(0, 2).join('/')}
                                    </Text>
                                </View>
                            </View>
                        </AgroCard>
                    </TouchableOpacity>
                ))
            )}
        </BaseInternalScreen>
    );
}

const styles = StyleSheet.create({
    formCard: { gap: 12 },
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
        marginBottom: 10,
    },
    shortcutText: { flex: 1, fontSize: 13.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    submitBtn: { marginTop: 4 },
    histTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.7,
        marginTop: 6,
    },
    histCard: { padding: 14 },
    histRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    histIcon: {
        width: 42,
        height: 42,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    histInfo: { flex: 1 },
    histCultura: { fontSize: 15, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    histLocal: { fontSize: 12.5, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    dateBadge: {
        backgroundColor: AGRO_COLORS.surfaceMuted,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: AGRO_RADIUS.pill,
    },
    histDate: { fontSize: 11, fontWeight: '800', color: AGRO_COLORS.textSecondary },
});
