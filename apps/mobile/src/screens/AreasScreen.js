import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    StyleSheet,
    View,
    Text,
    FlatList,
    TouchableOpacity,
    Modal,
    Alert,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { v4 as uuidv4 } from 'uuid';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { executeQuery } from '../database/database';
import AgroOptionsModal from '../components/common/AgroOptionsModal';
import FieldTimelineModal from '../components/FieldTimelineModal';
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

export default function AreasScreen({ route, navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { farmId, farmName } = route.params || {};

    const [currentFarmId, setCurrentFarmId] = useState(farmId || null);
    const [currentFarmName, setCurrentFarmName] = useState(farmName || '');
    const [areas, setAreas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [editItem, setEditItem] = useState(null);
    const [form, setForm] = useState({ nome: '', area: '', plant_count: '' });
    const [selectedItemActions, setSelectedItemActions] = useState(null);
    const [timelineField, setTimelineField] = useState(null);

    useEffect(() => {
        async function resolveFarmAndLoad() {
            if (farmId) {
                setCurrentFarmId(farmId);
                setCurrentFarmName(farmName || 'Fazenda');
                await loadData(farmId);
                return;
            }

            try {
                const resFarms = await executeQuery('SELECT * FROM farms WHERE is_deleted = 0 ORDER BY nome ASC');
                if (resFarms.rows.length === 0) {
                    setLoading(false);
                    Alert.alert(
                        'Nenhuma Fazenda Cadastrada',
                        'Para cadastrar ou visualizar áreas, cadastre uma propriedade primeiro.',
                        [
                            { text: 'Voltar', style: 'cancel', onPress: () => navigation.goBack() },
                            { text: 'Cadastrar Fazenda', onPress: () => navigation.replace('Propriedades') },
                        ]
                    );
                } else if (resFarms.rows.length === 1) {
                    const singleFarm = resFarms.rows.item(0);
                    setCurrentFarmId(singleFarm.uuid);
                    setCurrentFarmName(singleFarm.nome);
                    await loadData(singleFarm.uuid);
                } else {
                    setLoading(false);
                    Alert.alert(
                        'Selecione uma Propriedade',
                        'Você possui mais de uma fazenda cadastrada. Escolha a fazenda desejada para gerenciar suas áreas.',
                        [
                            { text: 'Voltar', style: 'cancel', onPress: () => navigation.goBack() },
                            { text: 'Ver Fazendas', onPress: () => navigation.replace('Propriedades') },
                        ]
                    );
                }
            } catch (err) {
                console.error('Erro ao resolver fazenda em AreasScreen:', err);
                setLoading(false);
            }
        }

        resolveFarmAndLoad();
    }, [farmId]);

    const loadData = async (targetFarmId = currentFarmId) => {
        if (!targetFarmId) {
            setLoading(false);
            return;
        }
        try {
            const res = await executeQuery(
                `SELECT * FROM fields WHERE is_deleted = 0 AND farm_uuid = ? ORDER BY nome ASC`,
                [targetFarmId]
            );
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
            setAreas(rows);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            if (currentFarmId) {
                loadData(currentFarmId);
            }
        }, [currentFarmId])
    );

    const openNewModal = () => {
        navigation.navigate('Cadastro', {
            autoOpenCreate: true,
            initialTipo: 'AREA',
            farmId: currentFarmId || farmId,
            farmName: currentFarmName || farmName,
            returnTo: 'Areas',
        });
    };

    const handleEdit = (item) => {
        setEditItem(item);
        setForm({
            nome: item.nome,
            area: String(item.area || ''),
            plant_count: String(item.plant_count || ''),
        });
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (!form.nome) {
            return Alert.alert('Aviso', 'O nome da área é obrigatório.');
        }

        try {
            const json = await AsyncStorage.getItem('user_session');
            const session = json ? JSON.parse(json) : { id: 'unknown' };
            const now = new Date().toISOString();

            if (editItem) {
                await executeQuery(
                    `UPDATE fields 
                     SET nome = ?, area = ?, plant_count = ?, updated_by = ?, last_updated = ?, sync_status = 0 
                     WHERE uuid = ?`,
                    [
                        (form.nome || '').trim(),
                        parseFloat(form.area) || 0,
                        parseInt(form.plant_count, 10) || 0,
                        session.id,
                        now,
                        editItem.uuid,
                    ]
                );

                const payload = JSON.stringify({
                    uuid: editItem.uuid,
                    nome: (form.nome || '').trim(),
                    area: parseFloat(form.area) || 0,
                    plant_count: parseInt(form.plant_count, 10) || 0,
                    updated_by: session.id,
                });

                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
                    [uuidv4(), 'fields', editItem.uuid, 'UPDATE', payload, now]
                );
            } else {
                const targetFarmUuid = currentFarmId || farmId;
                if (!targetFarmUuid) {
                    return Alert.alert('Erro', 'Nenhuma fazenda vinculada para criar a área.');
                }
                const fieldUuid = uuidv4();
                await executeQuery(
                    `INSERT INTO fields (uuid, farm_uuid, nome, area, plant_count, source_platform, created_by, last_updated, sync_status) 
                     VALUES (?, ?, ?, ?, ?, 'mobile', ?, ?, 0)`,
                    [
                        fieldUuid,
                        targetFarmUuid,
                        (form.nome || '').trim(),
                        parseFloat(form.area) || 0,
                        parseInt(form.plant_count, 10) || 0,
                        session.id,
                        now,
                    ]
                );

                const payload = JSON.stringify({
                    uuid: fieldUuid,
                    farm_uuid: targetFarmUuid,
                    nome: (form.nome || '').trim(),
                    area: parseFloat(form.area) || 0,
                    plant_count: parseInt(form.plant_count, 10) || 0,
                    source_platform: 'mobile',
                    created_by: session.id,
                });

                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
                    [uuidv4(), 'fields', fieldUuid, 'INSERT', payload, now]
                );
            }

            setModalVisible(false);
            setEditItem(null);
            setForm({ nome: '', area: '', plant_count: '' });
            loadData(currentFarmId || farmId);
        } catch {
            Alert.alert('Erro', 'Falha ao salvar a área');
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir', `Deseja excluir a área ${item.nome}?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'EXCLUIR',
                style: 'destructive',
                onPress: async () => {
                    const now = new Date().toISOString();
                    await executeQuery('UPDATE fields SET is_deleted = 1, sync_status = 0, last_updated = ? WHERE uuid = ?', [now, item.uuid]);
                    const payload = JSON.stringify({ uuid: item.uuid, is_deleted: 1 });
                    await executeQuery(
                        `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
                        [uuidv4(), 'fields', item.uuid, 'UPDATE', payload, now]
                    );
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => (
        <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => handleEdit(item)}
            onLongPress={() => setSelectedItemActions(item)}
        >
            <AgroCard variant="accent" style={styles.itemCard}>
                <View style={styles.itemHeader}>
                    <View style={styles.iconContainer}>
                        <Ionicons name="leaf-outline" size={22} color={AGRO_COLORS.primary} />
                    </View>
                    <View style={styles.itemBody}>
                        <Text style={styles.itemName}>{item.nome}</Text>
                        <Text style={styles.itemSub}>
                            {item.area ? `${item.area} hectares` : 'Área não informada'}
                        </Text>
                        {item.plant_count > 0 ? (
                            <Text style={styles.itemMeta}>{item.plant_count} plantas</Text>
                        ) : null}
                    </View>
                    <TouchableOpacity
                        testID={`area-timeline-${item.uuid}`}
                        accessibilityRole="button"
                        accessibilityLabel={`Ver linha do tempo de ${item.nome}`}
                        onPress={() => setTimelineField(item)}
                        style={styles.timelineBtn}
                    >
                        <Ionicons name="time-outline" size={20} color={AGRO_COLORS.primary} />
                    </TouchableOpacity>
                    <Ionicons name="chevron-forward" size={20} color={AGRO_COLORS.textMuted} />
                </View>
            </AgroCard>
        </TouchableOpacity>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title={currentFarmName || farmName || 'Áreas e Talhões'}
                subtitle="Gestão de áreas produtivas"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={areas}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.uuid}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum talhão cadastrado"
                            description={`Adicione a primeira área na ${currentFarmName || farmName || 'propriedade'} para começar.`}
                            actionLabel="Nova área"
                            onAction={openNewModal}
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Adicionar área"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={openNewModal}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent
                onRequestClose={() => setModalVisible(false)}
            >
                <View style={styles.overlay}>
                    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.kbWrap}>
                        <View style={styles.modal}>
                            <ScrollView
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                                contentContainerStyle={styles.modalBody}
                            >
                                <Text style={styles.modalTitle}>
                                    {editItem ? 'Editar Área' : 'Nova Área / Talhão'}
                                </Text>

                                <AgroInput
                                    label="Nome do Talhão *"
                                    placeholder="Ex: Talhão 01"
                                    value={form.nome}
                                    onChangeText={(t) => setForm({ ...form, nome: t })}
                                    icon="leaf-outline"
                                />

                                <View style={styles.row}>
                                    <View style={styles.col}>
                                        <AgroInput
                                            label="Área (ha)"
                                            placeholder="Ex: 15.5"
                                            value={form.area}
                                            keyboardType="numeric"
                                            onChangeText={(t) => setForm({ ...form, area: t })}
                                            icon="scan-outline"
                                        />
                                    </View>
                                    <View style={styles.col}>
                                        <AgroInput
                                            label="Nº Plantas"
                                            placeholder="Opcional"
                                            value={form.plant_count}
                                            keyboardType="numeric"
                                            onChangeText={(t) => setForm({ ...form, plant_count: t })}
                                            icon="analytics-outline"
                                        />
                                    </View>
                                </View>

                                <View style={styles.modalButtons}>
                                    <AgroButton
                                        title="Cancelar"
                                        variant="secondary"
                                        onPress={() => setModalVisible(false)}
                                        style={styles.col}
                                    />
                                    <AgroButton
                                        title="Salvar"
                                        onPress={handleSave}
                                        style={styles.col}
                                    />
                                </View>
                            </ScrollView>
                        </View>
                    </KeyboardAvoidingView>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.nome || ''}
                subtitle={`${selectedItemActions?.area || 0} ha`}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions)}
                editLabel="Editar Área"
                deleteLabel="Excluir Área"
            />

            <FieldTimelineModal
                visible={!!timelineField}
                field={timelineField}
                onClose={() => setTimelineField(null)}
            />
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    itemCard: { padding: 14 },
    itemHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconContainer: {
        width: 44,
        height: 44,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemBody: { flex: 1 },
    itemName: { fontSize: 15.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    itemSub: { fontSize: 13, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    itemMeta: { fontSize: 11.5, color: AGRO_COLORS.textMuted, marginTop: 2 },
    timelineBtn: {
        minWidth: 48,
        minHeight: 48,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.primarySoftBg,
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
    overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', padding: 20 },
    kbWrap: { flex: 1, justifyContent: 'center' },
    modal: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sheet,
        padding: 22,
        maxHeight: '90%',
    },
    modalBody: { gap: 14 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary, textAlign: 'center' },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    modalButtons: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
