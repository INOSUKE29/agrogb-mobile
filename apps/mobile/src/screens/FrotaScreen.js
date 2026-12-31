import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, Alert } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { getMaquinas, updateMaquinaRevisao, deleteMaquina, insertManutencaoFrota } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

const getStatusStyle = (h, r, AGRO_COLORS) => {
    const diff = r - h;
    if (diff < 0) {
        return {
            bg: AGRO_COLORS.dangerBg,
            text: AGRO_COLORS.danger,
            label: 'ATRASADO',
            bar: AGRO_COLORS.danger,
            cardVariant: 'danger',
        };
    }
    if (diff < r * 0.15) {
        return {
            bg: AGRO_COLORS.amberSoft,
            text: AGRO_COLORS.amberDark,
            label: 'ATENÇÃO',
            bar: AGRO_COLORS.amber,
            cardVariant: 'amber',
        };
    }
    return {
        bg: AGRO_COLORS.primarySoftBadge,
        text: AGRO_COLORS.primary,
        label: 'EM DIA',
        bar: AGRO_COLORS.primary,
        cardVariant: 'accent',
    };
};

export default function FrotaScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);

    const [serviceModalVisible, setServiceModalVisible] = useState(false);
    const [updateModalVisible, setUpdateModalVisible] = useState(false);

    const [selectedId, setSelectedId] = useState(null);
    const [servicoDesc, setServicoDesc] = useState('');
    const [servicoValor, setServicoValor] = useState('');
    const [novoHorimetro, setNovoHorimetro] = useState('');

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const data = await getMaquinas();
            setItems(data || []);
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

    const handleUpdateKM = async () => {
        if (!novoHorimetro.trim()) return;
        try {
            const currentItem = items.find((i) => i.uuid === selectedId);
            await updateMaquinaRevisao(
                selectedId,
                parseFloat(novoHorimetro),
                currentItem ? currentItem.intervalo_revisao : 10000
            );
            setUpdateModalVisible(false);
            setNovoHorimetro('');
            loadData();
            Alert.alert('Sucesso', 'KM/Horímetro atualizado!');
        } catch {
            Alert.alert('Erro', 'Falha ao atualizar.');
        }
    };

    const handleSaveService = async () => {
        if (!servicoDesc.trim()) return;
        try {
            await insertManutencaoFrota({
                uuid: uuidv4(),
                maquina_uuid: selectedId,
                data: new Date().toLocaleDateString('pt-BR'),
                descricao: servicoDesc.toUpperCase(),
                valor: parseFloat(servicoValor.replace(',', '.') || 0),
            });
            setServiceModalVisible(false);
            setServicoDesc('');
            setServicoValor('');
            Alert.alert('Sucesso', 'Manutenção registrada!');
        } catch {
            Alert.alert('Erro', 'Falha ao registrar serviço.');
        }
    };

    const deleteItem = (uuid) => {
        Alert.alert('Excluir', 'Confirmar exclusão?', [
            { text: 'Não', style: 'cancel' },
            {
                text: 'Sim',
                style: 'destructive',
                onPress: async () => {
                    await deleteMaquina(uuid);
                    loadData();
                },
            },
        ]);
    };

    const alertCount = items.filter(
        (i) => i.intervalo_revisao - i.horimetro_atual < i.intervalo_revisao * 0.15
    ).length;

    const listHeader = (
        <View style={styles.headerStack}>
            <View style={styles.summaryRow}>
                <AgroCard variant={alertCount > 0 ? 'amber' : 'default'} style={styles.summaryCard}>
                    <Text style={[styles.summaryVal, alertCount > 0 && { color: AGRO_COLORS.amberDark }]}>
                        {alertCount}
                    </Text>
                    <Text style={styles.summaryLbl}>ALERTAS REVISÃO</Text>
                </AgroCard>
                <AgroCard variant="accent" style={styles.summaryCard}>
                    <Text style={[styles.summaryVal, { color: AGRO_COLORS.primary }]}>{items.length}</Text>
                    <Text style={styles.summaryLbl}>TOTAL VEÍCULOS</Text>
                </AgroCard>
            </View>
            <View style={styles.shortcutsRow}>
                <TouchableOpacity
                    style={styles.shortcutBtn}
                    onPress={() => navigation.navigate('ManutencaoMaquinas')}
                    accessibilityRole="button"
                >
                    <Ionicons name="build-outline" size={18} color={AGRO_COLORS.primary} />
                    <Text style={styles.shortcutText}>Manutenção</Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={styles.shortcutBtn}
                    onPress={() => navigation.navigate('ControleCombustivel')}
                    accessibilityRole="button"
                >
                    <Ionicons name="water-outline" size={18} color={AGRO_COLORS.primary} />
                    <Text style={styles.shortcutText}>Combustível</Text>
                </TouchableOpacity>
            </View>
        </View>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Gestão de Frota"
                subtitle="Máquinas, horímetros e revisões"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={items}
                    keyExtractor={(item) => item.uuid}
                    ListHeaderComponent={listHeader}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => {
                        const isCar = ['CARRO', 'CAMINHAO', 'UTILITARIO'].includes(item.tipo);
                        const unit = isCar ? 'KM' : 'H';
                        const st = getStatusStyle(item.horimetro_atual, item.intervalo_revisao, AGRO_COLORS);
                        const pct = Math.min(1, Math.max(0, item.horimetro_atual / (item.intervalo_revisao || 1)));
                        const remaining = item.intervalo_revisao - item.horimetro_atual;

                        return (
                            <AgroCard variant={st.cardVariant} style={styles.card}>
                                <View style={styles.cardHeader}>
                                    <View style={styles.iconBox}>
                                        <Ionicons
                                            name={isCar ? 'car-outline' : 'construct-outline'}
                                            size={22}
                                            color={AGRO_COLORS.primary}
                                        />
                                    </View>
                                    <View style={styles.headerBody}>
                                        <Text style={styles.cardTitle}>{item.nome}</Text>
                                        <Text style={styles.cardSub}>
                                            {item.tipo} {item.placa ? `• ${item.placa}` : ''}
                                        </Text>
                                    </View>
                                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                                        <Text style={[styles.statusText, { color: st.text }]}>{st.label}</Text>
                                    </View>
                                </View>

                                <View style={styles.statsRow}>
                                    <View>
                                        <Text style={styles.statVal}>
                                            {Number(item.horimetro_atual || 0).toLocaleString()}{' '}
                                            <Text style={styles.statUnit}>{unit}</Text>
                                        </Text>
                                        <Text style={styles.statLabel}>Atual</Text>
                                    </View>
                                    <View style={styles.alignEnd}>
                                        <Text style={styles.statVal}>
                                            {Number(item.intervalo_revisao || 0).toLocaleString()}{' '}
                                            <Text style={styles.statUnit}>{unit}</Text>
                                        </Text>
                                        <Text style={styles.statLabel}>Próx. Revisão</Text>
                                    </View>
                                </View>

                                <View style={styles.progressContainer}>
                                    <View style={styles.progressBar}>
                                        <View style={[styles.progressFill, { width: `${pct * 100}%`, backgroundColor: st.bar }]} />
                                    </View>
                                    <Text style={[styles.remainText, { color: st.text }]}>
                                        {remaining >= 0
                                            ? `Faltam ${remaining} ${unit}`
                                            : `Vencido há ${Math.abs(remaining)} ${unit}`}
                                    </Text>
                                </View>

                                <View style={styles.actions}>
                                    <AgroButton
                                        title={`+ ${unit}`}
                                        variant="secondary"
                                        onPress={() => {
                                            setSelectedId(item.uuid);
                                            setUpdateModalVisible(true);
                                        }}
                                        style={styles.actionBtn}
                                    />
                                    <AgroButton
                                        title="Serviço"
                                        onPress={() => {
                                            setSelectedId(item.uuid);
                                            setServiceModalVisible(true);
                                        }}
                                        style={styles.actionBtn}
                                    />
                                    <TouchableOpacity
                                        style={styles.deleteBtn}
                                        onPress={() => deleteItem(item.uuid)}
                                    >
                                        <Ionicons name="trash-outline" size={20} color={AGRO_COLORS.danger} />
                                    </TouchableOpacity>
                                </View>
                            </AgroCard>
                        );
                    }}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum veículo cadastrado"
                            description="Cadastre tratores, pulverizadores e veículos para controlar revisões."
                            actionLabel="Cadastrar máquina"
                            onAction={() => navigation.navigate('MaquinaForm')}
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Adicionar máquina"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => navigation.navigate('MaquinaForm')}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={updateModalVisible} transparent animationType="fade">
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>Atualizar KM / Horímetro</Text>
                        <AgroInput
                            label="Novo valor total"
                            placeholder="Ex: 1250"
                            keyboardType="numeric"
                            value={novoHorimetro}
                            onChangeText={setNovoHorimetro}
                            autoFocus
                        />
                        <View style={styles.modalActions}>
                            <AgroButton
                                title="Cancelar"
                                variant="secondary"
                                onPress={() => setUpdateModalVisible(false)}
                                style={styles.actionBtn}
                            />
                            <AgroButton title="Atualizar" onPress={handleUpdateKM} style={styles.actionBtn} />
                        </View>
                    </View>
                </View>
            </Modal>

            <Modal visible={serviceModalVisible} transparent animationType="slide">
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>Registrar Manutenção</Text>
                        <AgroInput
                            label="Descrição *"
                            value={servicoDesc}
                            onChangeText={(t) => setServicoDesc(t.toUpperCase())}
                            placeholder="Ex: TROCA DE ÓLEO"
                        />
                        <AgroInput
                            label="Valor (R$)"
                            keyboardType="numeric"
                            value={servicoValor}
                            onChangeText={setServicoValor}
                            placeholder="0,00"
                        />
                        <View style={styles.modalActions}>
                            <AgroButton
                                title="Cancelar"
                                variant="secondary"
                                onPress={() => setServiceModalVisible(false)}
                                style={styles.actionBtn}
                            />
                            <AgroButton title="Confirmar" onPress={handleSaveService} style={styles.actionBtn} />
                        </View>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    headerStack: { gap: 10, marginBottom: 4 },
    summaryRow: { flexDirection: 'row', gap: 10 },
    shortcutsRow: { flexDirection: 'row', gap: 10 },
    shortcutBtn: {
        flex: 1,
        minHeight: 48,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    shortcutText: { fontSize: 13.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    summaryCard: { flex: 1, alignItems: 'center', paddingVertical: 12 },
    summaryVal: { fontSize: 22, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    summaryLbl: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted, marginTop: 2 },
    card: { gap: 12 },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBox: {
        width: 44,
        height: 44,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerBody: { flex: 1 },
    cardTitle: { fontSize: 15.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    cardSub: { fontSize: 12, color: AGRO_COLORS.textMuted, fontWeight: '600', marginTop: 2 },
    statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: AGRO_RADIUS.pill },
    statusText: { fontSize: 10.5, fontWeight: '800' },
    statsRow: { flexDirection: 'row', justifyContent: 'space-between' },
    alignEnd: { alignItems: 'flex-end' },
    statVal: { fontSize: 17, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    statUnit: { fontSize: 11.5, color: AGRO_COLORS.textMuted },
    statLabel: { fontSize: 11, color: AGRO_COLORS.textMuted, marginTop: 2 },
    progressContainer: { gap: 6 },
    progressBar: { height: 8, backgroundColor: AGRO_COLORS.surfaceMuted, borderRadius: 4, overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 4 },
    remainText: { fontSize: 11.5, fontWeight: '700', textAlign: 'right' },
    actions: { flexDirection: 'row', gap: 8, alignItems: 'center' },
    actionBtn: { flex: 1, minHeight: 44, paddingVertical: 10 },
    deleteBtn: {
        width: 44,
        height: 44,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.dangerBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    fab: {
        position: 'absolute',
        bottom: 26,
        right: 22,
        width: 60,
        height: 60,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.primary,
        alignItems: 'center',
        justifyContent: 'center',
    },
    overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 },
    modal: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sheet,
        padding: 22,
        gap: 14,
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary, textAlign: 'center' },
    modalActions: { flexDirection: 'row', gap: 10, marginTop: 6 },
});
