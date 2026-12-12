import React, { useState, useEffect, useCallback } from 'react';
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
    BackHandler,
    Pressable,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { executeQuery } from '../database/database';
import { useAuth } from '../context/AuthContext';
import SyncService from '../services/SyncService';
import AgroOptionsModal from '../components/common/AgroOptionsModal';
import SearchableSelect from '../components/common/SearchableSelect';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    AGRO_COLORS,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

export default function PropriedadesScreen({ navigation }) {
    const { user } = useAuth();
    const userRole = String(user?.role || user?.nivel || '').toUpperCase().trim();
    const isAgronomist = userRole === 'AGRONOMO' || userRole === 'AGRÔNOMO';

    const [propriedades, setPropriedades] = useState([]);
    const [clientes, setClientes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [modalVisible, setModalVisible] = useState(false);
    const [editItem, setEditItem] = useState(null);
    const [form, setForm] = useState({ nome: '', cidade: '', estado: '', area_total: '', owner_id: '' });
    const [selectedItemActions, setSelectedItemActions] = useState(null);

    const closeModal = useCallback(() => {
        if (!saving) {
            setModalVisible(false);
        }
    }, [saving]);

    useEffect(() => {
        loadData();
    }, []);

    useEffect(() => {
        if (!modalVisible) return undefined;
        const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
            closeModal();
            return true;
        });
        return () => subscription.remove();
    }, [modalVisible, closeModal]);

    const loadData = async () => {
        try {
            let resFarms;
            try {
                resFarms = await executeQuery(`
                    SELECT f.*, COALESCE(vc.nome, c.nome) as proprietario_nome 
                    FROM farms f 
                    LEFT JOIN v2_clientes vc ON f.owner_id = vc.uuid AND vc.is_deleted = 0
                    LEFT JOIN clientes c ON f.owner_id = c.uuid AND c.is_deleted = 0
                    WHERE f.is_deleted = 0 OR f.is_deleted IS NULL
                    ORDER BY f.nome ASC
                `);
            } catch {
                resFarms = await executeQuery(`
                    SELECT f.*, '' as proprietario_nome
                    FROM farms f
                    WHERE f.is_deleted = 0 OR f.is_deleted IS NULL
                    ORDER BY f.nome ASC
                `);
            }
            const rowsFarms = [];
            for (let i = 0; i < (resFarms?.rows?.length || 0); i++) rowsFarms.push(resFarms.rows.item(i));
            setPropriedades(rowsFarms);

            let resClientes = { rows: { length: 0, item: () => null } };
            try {
                resClientes = await executeQuery(`
                    SELECT uuid as id, nome as name FROM v2_clientes WHERE is_deleted = 0
                    UNION
                    SELECT uuid as id, nome as name FROM clientes WHERE is_deleted = 0 AND uuid NOT IN (SELECT uuid FROM v2_clientes WHERE is_deleted = 0)
                    ORDER BY name ASC
                `);
            } catch {
                try {
                    resClientes = await executeQuery('SELECT uuid as id, nome as name FROM clientes WHERE is_deleted = 0 ORDER BY nome ASC');
                } catch {
                    // Sem tabela de clientes ainda
                }
            }
            const rowsClientes = [];
            for (let i = 0; i < (resClientes?.rows?.length || 0); i++) rowsClientes.push(resClientes.rows.item(i));
            setClientes(rowsClientes);
        } catch (e) {
            console.error('Erro ao carregar propriedades:', e);
        } finally {
            setLoading(false);
        }
    };

    const openNewModal = () => {
        setEditItem(null);
        setForm({
            nome: '',
            cidade: '',
            estado: '',
            area_total: '',
            owner_id: isAgronomist ? '' : (user?.id || ''),
        });
        setModalVisible(true);
    };

    const handleEdit = (item) => {
        setEditItem(item);
        setForm({
            nome: item.nome,
            cidade: item.cidade || '',
            estado: item.estado || '',
            area_total: String(item.area_total || ''),
            owner_id: item.owner_id || (isAgronomist ? '' : (user?.id || '')),
        });
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (saving) return;
        const cleanNome = (form.nome || '').trim();
        if (!cleanNome) {
            return Alert.alert('Aviso', 'O nome da fazenda é obrigatório.');
        }

        setSaving(true);
        try {
            const json = await AsyncStorage.getItem('user_session');
            const cachedSession = json ? JSON.parse(json) : null;
            const sessionId = user?.id || cachedSession?.id || '';
            const resolvedOwnerId = isAgronomist ? form.owner_id : (form.owner_id || sessionId);

            if (isAgronomist && !resolvedOwnerId) {
                setSaving(false);
                return Alert.alert('Aviso', 'Selecione o cliente (proprietário) da fazenda.');
            }
            if (!resolvedOwnerId) {
                setSaving(false);
                return Alert.alert('Aviso', 'Não foi possível identificar o proprietário da conta. Faça login novamente.');
            }

            const now = new Date().toISOString();
            const cleanCidade = (form.cidade || '').trim();
            const cleanEstado = (form.estado || '').trim();
            const parsedArea = parseFloat(String(form.area_total || '').replace(',', '.')) || 0;

            if (editItem) {
                await executeQuery(
                    `UPDATE farms 
                     SET nome = ?, cidade = ?, estado = ?, area_total = ?, owner_id = ?, updated_by = ?, last_updated = ?, sync_status = 0 
                     WHERE uuid = ?`,
                    [
                        cleanNome,
                        cleanCidade,
                        cleanEstado,
                        parsedArea,
                        resolvedOwnerId,
                        sessionId || resolvedOwnerId,
                        now,
                        editItem.uuid,
                    ]
                );

                const payload = JSON.stringify({
                    uuid: editItem.uuid,
                    nome: cleanNome,
                    cidade: cleanCidade,
                    estado: cleanEstado,
                    area_total: parsedArea,
                    owner_id: resolvedOwnerId,
                    updated_by: sessionId || resolvedOwnerId,
                });

                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
                    [uuidv4(), 'farms', editItem.uuid, 'UPDATE', payload, now],
                    { skipAudit: true }
                );
            } else {
                const farmUuid = uuidv4();
                await executeQuery(
                    `INSERT INTO farms (uuid, owner_id, nome, cidade, estado, area_total, source_platform, created_by, last_updated, sync_status) 
                     VALUES (?, ?, ?, ?, ?, ?, 'mobile', ?, ?, 0)`,
                    [
                        farmUuid,
                        resolvedOwnerId,
                        cleanNome,
                        cleanCidade,
                        cleanEstado,
                        parsedArea,
                        sessionId || resolvedOwnerId,
                        now,
                    ]
                );

                const payload = JSON.stringify({
                    uuid: farmUuid,
                    owner_id: resolvedOwnerId,
                    nome: cleanNome,
                    cidade: cleanCidade,
                    estado: cleanEstado,
                    area_total: parsedArea,
                    source_platform: 'mobile',
                    created_by: sessionId || resolvedOwnerId,
                });

                await executeQuery(
                    `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
                    [uuidv4(), 'farms', farmUuid, 'INSERT', payload, now],
                    { skipAudit: true }
                );
            }

            await SyncService.refreshOutboxCount().catch(() => {});
            setModalVisible(false);
            setEditItem(null);
            setForm({ nome: '', cidade: '', estado: '', area_total: '', owner_id: isAgronomist ? '' : (user?.id || '') });
            loadData();
        } catch (err) {
            console.error('[PropriedadesScreen] Falha ao salvar propriedade:', err?.message || err);
            Alert.alert('Erro', 'Falha ao salvar propriedade.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir', `Deseja excluir a propriedade ${item.nome}?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'EXCLUIR',
                style: 'destructive',
                onPress: async () => {
                    const now = new Date().toISOString();
                    await executeQuery('UPDATE farms SET is_deleted = 1, sync_status = 0, last_updated = ? WHERE uuid = ?', [now, item.uuid]);
                    const payload = JSON.stringify({ uuid: item.uuid, is_deleted: 1 });
                    await executeQuery(
                        `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
                        [uuidv4(), 'farms', item.uuid, 'UPDATE', payload, now],
                        { skipAudit: true }
                    );
                    await SyncService.refreshOutboxCount().catch(() => {});
                    loadData();
                },
            },
        ]);
    };

    const navigateToAreas = (farm) => {
        navigation.navigate('Areas', { farmId: farm.uuid, farmName: farm.nome });
    };

    const renderItem = ({ item }) => (
        <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => navigateToAreas(item)}
            onLongPress={() => setSelectedItemActions(item)}
        >
            <AgroCard variant="accent" style={styles.itemCard}>
                <View style={styles.itemHeader}>
                    <View style={styles.iconContainer}>
                        <Ionicons name="home-outline" size={22} color={AGRO_COLORS.primary} />
                    </View>
                    <View style={styles.itemBody}>
                        <Text style={styles.itemName}>{item.nome}</Text>
                        <Text style={styles.itemSub}>
                            {item.proprietario_nome
                                ? `Cliente: ${item.proprietario_nome}`
                                : item.owner_id && item.owner_id === user?.id
                                    ? `Proprietário: ${user?.nome_completo || 'Você'}`
                                    : 'Minha propriedade'}
                        </Text>
                        <Text style={styles.itemMeta}>
                            {item.cidade ? `${item.cidade}-${item.estado}` : 'Local não informado'} • {item.area_total || 0} ha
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
                title="Propriedades"
                subtitle="Fazendas e áreas vinculadas"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={propriedades}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.uuid}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhuma propriedade cadastrada"
                            description="Adicione sua primeira fazenda para organizar talhões, plantios e custos."
                            actionLabel="Nova propriedade"
                            onAction={openNewModal}
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Adicionar propriedade"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={openNewModal}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal
                visible={modalVisible}
                animationType="slide"
                transparent
                statusBarTranslucent
                onRequestClose={closeModal}
            >
                <Pressable style={styles.overlay} onPress={closeModal}>
                    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.kbWrap}>
                        <Pressable style={styles.modal} onPress={() => {}}>
                            <ScrollView
                                keyboardShouldPersistTaps="handled"
                                showsVerticalScrollIndicator={false}
                                contentContainerStyle={styles.modalBody}
                            >
                                <View style={styles.modalHeader}>
                                    <Text style={styles.modalTitle}>
                                        {editItem ? 'Editar Propriedade' : 'Nova Propriedade'}
                                    </Text>
                                    <TouchableOpacity
                                        accessibilityRole="button"
                                        accessibilityLabel="Fechar modal"
                                        onPress={closeModal}
                                        style={styles.modalCloseBtn}
                                    >
                                        <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                                    </TouchableOpacity>
                                </View>

                                {isAgronomist ? (
                                    <SearchableSelect
                                        label="CLIENTE (PROPRIETÁRIO) *"
                                        value={form.owner_id}
                                        options={clientes}
                                        onSelect={(id) => setForm({ ...form, owner_id: id })}
                                        icon="person-outline"
                                        allowCustom={false}
                                    />
                                ) : null}

                                <AgroInput
                                    label="Nome da Fazenda *"
                                    placeholder="Ex: Fazenda Santa Fé"
                                    value={form.nome}
                                    onChangeText={(t) => setForm({ ...form, nome: t })}
                                    icon="home-outline"
                                />

                                <View style={styles.row}>
                                    <View style={styles.col2}>
                                        <AgroInput
                                            label="Cidade"
                                            placeholder="Ex: Rio Verde"
                                            value={form.cidade}
                                            onChangeText={(t) => setForm({ ...form, cidade: t })}
                                        />
                                    </View>
                                    <View style={styles.col1}>
                                        <AgroInput
                                            label="UF"
                                            placeholder="GO"
                                            value={form.estado}
                                            onChangeText={(t) => setForm({ ...form, estado: t.toUpperCase() })}
                                            maxLength={2}
                                        />
                                    </View>
                                </View>

                                <AgroInput
                                    label="Área Total (ha)"
                                    placeholder="Ex: 120"
                                    value={form.area_total}
                                    keyboardType="numeric"
                                    onChangeText={(t) => setForm({ ...form, area_total: t })}
                                    icon="scan-outline"
                                />

                                <View style={styles.modalButtons}>
                                    <AgroButton
                                        title="Cancelar"
                                        variant="secondary"
                                        onPress={closeModal}
                                        style={styles.flexBtn}
                                    />
                                    <AgroButton
                                        title="Salvar"
                                        onPress={handleSave}
                                        loading={saving}
                                        style={styles.flexBtn}
                                    />
                                </View>
                            </ScrollView>
                        </Pressable>
                    </KeyboardAvoidingView>
                </Pressable>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.nome || ''}
                subtitle={`${selectedItemActions?.area_total || 0} ha`}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions)}
                editLabel="Editar Fazenda"
                deleteLabel="Excluir Fazenda"
            />
        </View>
    );
}

const styles = StyleSheet.create({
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
    modalHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    modalCloseBtn: {
        width: 36,
        height: 36,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    row: { flexDirection: 'row', gap: 10 },
    col2: { flex: 2 },
    col1: { flex: 1 },
    modalButtons: { flexDirection: 'row', gap: 10, marginTop: 8 },
    flexBtn: { flex: 1 },
});
