import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, Modal, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import { executeQuery } from '../database/database';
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
            const res = await executeQuery('SELECT * FROM talhoes WHERE is_deleted = 0 ORDER BY nome ASC');
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
            setTalhoes(rows);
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
        try {
            if (editItem) {
                await executeQuery(
                    'UPDATE talhoes SET nome = ?, area_ha = ?, observacao = ?, last_updated = ? WHERE uuid = ?',
                    [
                        form.nome.trim().toUpperCase(),
                        parseFloat(form.area_ha) || 0,
                        (form.observacao || '').toUpperCase(),
                        new Date().toISOString(),
                        editItem.uuid,
                    ]
                );
            } else {
                await executeQuery(
                    'INSERT INTO talhoes (uuid, nome, area_ha, observacao, last_updated) VALUES (?, ?, ?, ?, ?)',
                    [
                        uuidv4(),
                        form.nome.trim().toUpperCase(),
                        parseFloat(form.area_ha) || 0,
                        (form.observacao || '').toUpperCase(),
                        new Date().toISOString(),
                    ]
                );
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
                        <Text style={styles.itemSub}>{item.area_ha || 0} hectares</Text>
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
                            description="Adicione um talhão para começar a monitorar e registrar aplicações na fazenda."
                            actionLabel="Novo talhão"
                            onAction={openNewModal}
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
