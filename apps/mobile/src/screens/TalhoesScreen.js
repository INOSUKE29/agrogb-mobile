import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, Modal, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import { executeQuery, insertField, updateField, deleteField } from '../database/database';
import { formatPlantCount } from '../utils/plantCount';
import AgroOptionsModal from '../components/common/AgroOptionsModal';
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

export default function TalhoesScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [talhoes, setTalhoes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [editItem, setEditItem] = useState(null);
    const [form, setForm] = useState({ nome: '', area_ha: '', observacao: '' });
    const [selectedItemActions, setSelectedItemActions] = useState(null);

    useEffect(() => {
        loadTalhoes();
    }, []);

    const loadTalhoes = async () => {
        try {
            const byUuid = new Map();
            const byName = new Map();
            const merged = [];

            const resLegacy = await executeQuery('SELECT * FROM talhoes WHERE is_deleted = 0 ORDER BY nome ASC');
            const obsByUuid = new Map();
            for (let i = 0; i < resLegacy.rows.length; i++) {
                const t = resLegacy.rows.item(i);
                if (t.uuid) obsByUuid.set(t.uuid, t.observacao || '');
            }

            const resFields = await executeQuery('SELECT uuid, nome, area AS area_ha, last_updated FROM fields WHERE is_deleted = 0 ORDER BY nome ASC');
            for (let i = 0; i < resFields.rows.length; i++) {
                const f = resFields.rows.item(i);
                const keyName = String(f.nome || '').trim().toUpperCase();
                if (!keyName) continue;
                const item = {
                    uuid: f.uuid,
                    nome: keyName,
                    area_ha: f.area_ha || 0,
                    observacao: obsByUuid.get(f.uuid) || '',
                    last_updated: f.last_updated,
                    origem: 'fields',
                };
                byUuid.set(f.uuid, item);
                byName.set(keyName, item);
                merged.push(item);
            }

            for (let i = 0; i < resLegacy.rows.length; i++) {
                const t = resLegacy.rows.item(i);
                const keyName = String(t.nome || '').trim().toUpperCase();
                if (!keyName || byUuid.has(t.uuid) || byName.has(keyName)) continue;
                const item = {
                    ...t,
                    nome: keyName,
                    origem: 'talhoes',
                };
                byUuid.set(t.uuid, item);
                byName.set(keyName, item);
                merged.push(item);
            }

            merged.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
            setTalhoes(merged);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const openNewModal = () => {
        setEditItem(null);
        setForm({ nome: '', area_ha: '', observacao: '' });
        setModalVisible(true);
    };

    const handleEdit = (item) => {
        setEditItem(item);
        setForm({
            nome: item.nome || '',
            area_ha: String(item.area_ha || ''),
            observacao: item.observacao || '',
        });
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (!form.nome.trim()) return Alert.alert('Aviso', 'Nome é obrigatório');
        const cleanNome = form.nome.trim().toUpperCase();
        const areaNum = parseFloat(String(form.area_ha || '').replace(',', '.')) || 0;
        const cleanObs = (form.observacao || '').trim().toUpperCase();
        const now = new Date().toISOString();
        try {
            if (editItem) {
                await updateField({
                    uuid: editItem.uuid,
                    nome: cleanNome,
                    area: areaNum,
                    plant_count: editItem.plant_count || 0,
                });
                await executeQuery(
                    'UPDATE talhoes SET nome = ?, area_ha = ?, observacao = ?, last_updated = ? WHERE uuid = ?',
                    [cleanNome, areaNum, cleanObs, now, editItem.uuid]
                );
                // Garante presença na tabela legada caso o registro viesse apenas de fields
                await executeQuery(
                    'INSERT OR IGNORE INTO talhoes (uuid, nome, area_ha, observacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, 0, 0)',
                    [editItem.uuid, cleanNome, areaNum, cleanObs, now]
                );
            } else {
                const newUuid = uuidv4();
                await insertField({
                    uuid: newUuid,
                    nome: cleanNome,
                    area: areaNum,
                    observacao: cleanObs,
                });
            }
            setModalVisible(false);
            setEditItem(null);
            setForm({ nome: '', area_ha: '', observacao: '' });
            loadTalhoes();
        } catch {
            Alert.alert('Erro', 'Falha ao salvar talhão');
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir', `Deseja excluir o talhão ${item.nome}?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'EXCLUIR',
                style: 'destructive',
                onPress: async () => {
                    await deleteField(item.uuid);
                    await executeQuery('UPDATE talhoes SET is_deleted = 1 WHERE uuid = ?', [item.uuid]);
                    loadTalhoes();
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
                        <Ionicons name="leaf" size={20} color={AGRO_COLORS.primary} />
                    </View>
                    <View style={styles.itemBody}>
                        <Text style={styles.itemName}>{item.nome}</Text>
                        <Text style={styles.itemSub}>
                            {item.area_ha || 0} hectares • {formatPlantCount(item.plant_count)}
                        </Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color={AGRO_COLORS.textMuted} />
                </View>
            </AgroCard>
        </TouchableOpacity>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Gestão de Talhões"
                subtitle="Áreas produtivas da fazenda"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={talhoes}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.uuid}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum talhão cadastrado"
                            description="Toque no botão + abaixo para adicionar um talhão e começar a monitorar a fazenda."
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Adicionar talhão"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={openNewModal}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>
                            {editItem ? 'Editar Talhão' : 'Novo Talhão'}
                        </Text>
                        <AgroInput
                            label="Nome do Talhão *"
                            uppercase
                            placeholder="Ex: Talhão 01"
                            value={form.nome}
                            onChangeText={(t) => setForm({ ...form, nome: t })}
                            icon="leaf-outline"
                        />
                        <AgroInput
                            label="Área (ha)"
                            placeholder="Ex: 12.5"
                            value={form.area_ha}
                            keyboardType="numeric"
                            onChangeText={(t) => setForm({ ...form, area_ha: t })}
                            icon="scan-outline"
                        />
                        <AgroInput
                            label="Observações"
                            uppercase
                            placeholder="Solo, irrigação, declividade..."
                            value={form.observacao}
                            multiline
                            numberOfLines={3}
                            onChangeText={(t) => setForm({ ...form, observacao: t })}
                        />
                        <View style={styles.modalButtons}>
                            <AgroButton
                                title="Cancelar"
                                variant="secondary"
                                onPress={() => setModalVisible(false)}
                                style={styles.col}
                            />
                            <AgroButton title="Salvar" onPress={handleSave} style={styles.col} />
                        </View>
                    </View>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.nome || ''}
                subtitle={`${selectedItemActions?.area_ha || 0} ha`}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions)}
                editLabel="Editar Talhão"
                deleteLabel="Excluir Talhão"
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
    itemSub: { fontSize: 12.5, color: AGRO_COLORS.textSecondary, marginTop: 2 },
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
    modalButtons: { flexDirection: 'row', gap: 10, marginTop: 6 },
    col: { flex: 1 },
});
