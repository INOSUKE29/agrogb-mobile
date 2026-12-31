import React, { useState, useEffect, useMemo } from 'react';
import {
    StyleSheet,
    View,
    Text,
    FlatList,
    TouchableOpacity,
    Modal,
    Alert,
    ScrollView,
} from 'react-native';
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

export default function FornecedoresScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [fornecedores, setFornecedores] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [editItem, setEditItem] = useState(null);
    const [form, setForm] = useState({ nome: '', contato: '', telefone: '', email: '', observacao: '' });
    const [selectedItemActions, setSelectedItemActions] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const res = await executeQuery('SELECT * FROM fornecedores WHERE is_deleted = 0 ORDER BY nome ASC');
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
            setFornecedores(rows);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const openNewModal = () => {
        setEditItem(null);
        setForm({ nome: '', contato: '', telefone: '', email: '', observacao: '' });
        setModalVisible(true);
    };

    const handleEdit = (item) => {
        setEditItem(item);
        setForm({
            nome: item.nome || '',
            contato: item.contato || '',
            telefone: item.telefone || '',
            email: item.email || '',
            observacao: item.observacao || '',
        });
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (!form.nome.trim()) return Alert.alert('Aviso', 'Nome é obrigatório');
        try {
            const now = new Date().toISOString();
            if (editItem) {
                await executeQuery(
                    'UPDATE fornecedores SET nome = ?, contato = ?, telefone = ?, email = ?, observacao = ?, last_updated = ? WHERE uuid = ?',
                    [
                        form.nome.trim().toUpperCase(),
                        (form.contato || '').toUpperCase(),
                        form.telefone || '',
                        (form.email || '').toLowerCase(),
                        (form.observacao || '').toUpperCase(),
                        now,
                        editItem.uuid,
                    ]
                );
            } else {
                await executeQuery(
                    'INSERT INTO fornecedores (uuid, nome, contato, telefone, email, observacao, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [
                        uuidv4(),
                        form.nome.trim().toUpperCase(),
                        (form.contato || '').toUpperCase(),
                        form.telefone || '',
                        (form.email || '').toLowerCase(),
                        (form.observacao || '').toUpperCase(),
                        now,
                    ]
                );
            }
            setModalVisible(false);
            setEditItem(null);
            setForm({ nome: '', contato: '', telefone: '', email: '', observacao: '' });
            loadData();
        } catch {
            Alert.alert('Erro', 'Falha ao salvar fornecedor');
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir', `Deseja excluir o fornecedor ${item.nome}?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'EXCLUIR',
                style: 'destructive',
                onPress: async () => {
                    await executeQuery('UPDATE fornecedores SET is_deleted = 1 WHERE uuid = ?', [item.uuid]);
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
                        <Ionicons name="business-outline" size={22} color={AGRO_COLORS.primary} />
                    </View>
                    <View style={styles.itemBody}>
                        <Text style={styles.itemName}>{item.nome}</Text>
                        <Text style={styles.itemSub}>
                            {item.contato || 'Sem contato'} • {item.telefone || 'Sem fone'}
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
                title="Fornecedores"
                subtitle="Parceiros de insumos e serviços"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={fornecedores}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.uuid}
                    ListHeaderComponent={
                        <TouchableOpacity
                            style={styles.shortcutBtn}
                            onPress={() => navigation.navigate('ContratosFornecedores')}
                            accessibilityRole="button"
                        >
                            <Ionicons name="document-text-outline" size={18} color={AGRO_COLORS.primary} />
                            <Text style={styles.shortcutText}>Contratos com Fornecedores</Text>
                            <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                        </TouchableOpacity>
                    }
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum fornecedor cadastrado"
                            description="Cadastre seus fornecedores de insumos para agilizar compras e cotações."
                            actionLabel="Novo fornecedor"
                            onAction={openNewModal}
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Adicionar fornecedor"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={openNewModal}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>
                            {editItem ? 'Editar Fornecedor' : 'Novo Fornecedor'}
                        </Text>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
                            <AgroInput
                                label="Nome / Razão Social *"
                                placeholder="Ex: Agropec Brasil"
                                value={form.nome}
                                onChangeText={(t) => setForm({ ...form, nome: t })}
                                icon="business-outline"
                            />
                            <AgroInput
                                label="Nome do Contato"
                                placeholder="Ex: Carlos Mendes"
                                value={form.contato}
                                onChangeText={(t) => setForm({ ...form, contato: t })}
                                icon="person-outline"
                            />
                            <View style={styles.row}>
                                <View style={styles.col}>
                                    <AgroInput
                                        label="Telefone"
                                        placeholder="(62) 99999-9999"
                                        value={form.telefone}
                                        keyboardType="phone-pad"
                                        onChangeText={(t) => setForm({ ...form, telefone: t })}
                                    />
                                </View>
                                <View style={styles.col}>
                                    <AgroInput
                                        label="E-mail"
                                        placeholder="contato@empresa.com"
                                        value={form.email}
                                        keyboardType="email-address"
                                        autoCapitalize="none"
                                        onChangeText={(t) => setForm({ ...form, email: t })}
                                    />
                                </View>
                            </View>
                            <AgroInput
                                label="Observações"
                                placeholder="Condições de pagamento, prazo..."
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
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.nome || ''}
                subtitle={selectedItemActions?.contato || 'Sem Contato'}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions)}
                editLabel="Editar Fornecedor"
                deleteLabel="Excluir Fornecedor"
            />
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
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
    },
    shortcutText: { flex: 1, fontSize: 13.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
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
        maxHeight: '85%',
    },
    modalBody: { gap: 14 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary, textAlign: 'center', marginBottom: 12 },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    modalButtons: { flexDirection: 'row', gap: 10, marginTop: 8 },
});
