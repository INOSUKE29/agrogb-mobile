import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    Modal,
    Alert,
    ActivityIndicator,
    ScrollView,
    Linking,
} from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery, insertCliente, updateCliente, deleteCliente } from '../database/database';
import SyncService from '../services/SyncService';
import AgroOptionsModal from '../components/common/AgroOptionsModal';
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

export default function ClientesScreen({ navigation }) {
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [saving, setSaving] = useState(false);
    const [gpsLoading, setGpsLoading] = useState(false);

    const [nome, setNome] = useState('');
    const [telefone, setTelefone] = useState('');
    const [endereco, setEndereco] = useState('');
    const [cpf, setCpf] = useState('');
    const [observacao, setObservacao] = useState('');

    const [selectedItemActions, setSelectedItemActions] = useState(null);
    const [editingItem, setEditingItem] = useState(null);

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const result = await executeQuery('SELECT * FROM v2_clientes WHERE is_deleted = 0 ORDER BY nome');
            const rows = [];
            for (let i = 0; i < result.rows.length; i++) rows.push(result.rows.item(i));
            setItems(rows);
        } catch (e) {
            console.error('Erro ao carregar clientes:', e);
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setEditingItem(null);
        setNome('');
        setTelefone('');
        setEndereco('');
        setCpf('');
        setObservacao('');
    };

    const handleEdit = (item) => {
        setEditingItem(item);
        setNome(item.nome || '');
        setTelefone(item.telefone || '');
        setEndereco(item.endereco || '');
        setCpf(item.cpf_cnpj || '');
        setObservacao(item.observacao || '');
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (saving) return;
        if (!nome.trim()) return Alert.alert('Atenção', 'O nome do cliente ou empresa é obrigatório.');
        setSaving(true);
        try {
            const payload = {
                uuid: editingItem ? (editingItem.uuid || editingItem.id) : uuidv4(),
                nome: nome.trim().toUpperCase(),
                telefone: telefone.trim(),
                endereco: endereco.trim().toUpperCase(),
                cpf_cnpj: cpf.trim(),
                observacao: observacao.trim().toUpperCase(),
            };

            if (editingItem) {
                await updateCliente(payload);
                Alert.alert('Sucesso', 'Parceiro comercial atualizado!');
            } else {
                await insertCliente(payload);
                Alert.alert('Sucesso', 'Parceiro comercial cadastrado!');
            }

            await SyncService.refreshOutboxCount().catch(() => {});
            setModalVisible(false);
            resetForm();
            loadData();
        } catch (err) {
            console.error('[ClientesScreen] Erro ao salvar dados do cliente:', err?.message || err);
            Alert.alert('Erro', 'Falha ao salvar dados do cliente.');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Remover Parceiro', `Deseja realmente excluir ${item.nome} da sua lista de contatos?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Remover Agora',
                style: 'destructive',
                onPress: async () => {
                    try {
                        await deleteCliente(item.uuid || item.id);
                        await SyncService.refreshOutboxCount().catch(() => {});
                        loadData();
                    } catch (err) {
                        console.error('[ClientesScreen] Erro ao excluir cliente:', err?.message || err);
                        Alert.alert('Erro', 'Falha ao excluir.');
                    }
                },
            },
        ]);
    };

    const handleWhatsApp = (phone) => {
        if (!phone) return;
        const clean = phone.replace(/\D/g, '');
        const fullPhone = clean.length <= 11 ? `55${clean}` : clean;
        Linking.openURL(`https://wa.me/${fullPhone}`).catch(() =>
            Alert.alert('Erro', 'Não foi possível abrir o WhatsApp.')
        );
    };

    const handleCall = (phone) => {
        if (!phone) return;
        Linking.openURL(`tel:${phone}`).catch(() =>
            Alert.alert('Erro', 'Não foi possível efetuar a ligação.')
        );
    };

    const captureGPS = async () => {
        setGpsLoading(true);
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert('Permissão Negada', 'Acesso à localização é necessário para capturar coordenadas.');
                return;
            }
            const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            setEndereco(`LAT: ${loc.coords.latitude.toFixed(6)}, LNG: ${loc.coords.longitude.toFixed(6)}`);
            Alert.alert('Coordenadas Capturadas', 'Localização GPS vinculada com sucesso ao endereço!');
        } catch {
            Alert.alert('Erro', 'Não foi possível capturar a localização atual.');
        } finally {
            setGpsLoading(false);
        }
    };

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Clientes e Parceiros"
                subtitle="Contatos comerciais e CRM agrícola"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={items}
                    keyExtractor={(item) => String(item.uuid || item.id)}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => (
                        <TouchableOpacity
                            activeOpacity={0.85}
                            onPress={() => handleEdit(item)}
                            onLongPress={() => setSelectedItemActions(item)}
                        >
                            <AgroCard variant="accent" style={styles.itemCard}>
                                <View style={styles.cardInner}>
                                    <View style={styles.avatarBox}>
                                        <Text style={styles.avatarTxt}>{(item.nome || '?').charAt(0)}</Text>
                                    </View>
                                    <View style={styles.cardInfo}>
                                        <Text style={styles.cardTitle} numberOfLines={1}>{item.nome}</Text>
                                        {item.telefone ? (
                                            <View style={styles.infoRow}>
                                                <Ionicons name="call-outline" size={13} color={AGRO_COLORS.textMuted} />
                                                <Text style={styles.cardSub}>{item.telefone}</Text>
                                            </View>
                                        ) : null}
                                        {item.endereco ? (
                                            <View style={styles.infoRow}>
                                                <Ionicons name="location-outline" size={13} color={AGRO_COLORS.textMuted} />
                                                <Text style={styles.cardSub} numberOfLines={1}>{item.endereco}</Text>
                                            </View>
                                        ) : null}
                                    </View>

                                    {item.telefone ? (
                                        <View style={styles.cardActions}>
                                            <TouchableOpacity
                                                style={styles.whatsappBtn}
                                                onPress={() => handleWhatsApp(item.telefone)}
                                            >
                                                <Ionicons name="logo-whatsapp" size={18} color={AGRO_COLORS.primary} />
                                            </TouchableOpacity>
                                            <TouchableOpacity
                                                style={styles.callBtn}
                                                onPress={() => handleCall(item.telefone)}
                                            >
                                                <Ionicons name="call" size={18} color={AGRO_COLORS.info} />
                                            </TouchableOpacity>
                                        </View>
                                    ) : null}
                                </View>
                            </AgroCard>
                        </TouchableOpacity>
                    )}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum parceiro cadastrado"
                            description="Cadastre clientes e compradores para agilizar vendas e encomendas."
                            actionLabel="Novo parceiro"
                            onAction={() => {
                                resetForm();
                                setModalVisible(true);
                            }}
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Adicionar cliente"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => {
                    resetForm();
                    setModalVisible(true);
                }}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal
                visible={modalVisible}
                transparent
                animationType="slide"
                onRequestClose={() => {
                    if (!saving) setModalVisible(false);
                }}
            >
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>
                                {editingItem ? 'Editar Parceiro' : 'Novo Parceiro'}
                            </Text>
                            <TouchableOpacity
                                onPress={() => {
                                    if (!saving) setModalVisible(false);
                                }}
                                style={styles.closeBtn}
                            >
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView
                            keyboardShouldPersistTaps="handled"
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.modalBody}
                        >
                            <AgroInput
                                label="Nome Completo / Empresa *"
                                value={nome}
                                onChangeText={(t) => setNome(t.toUpperCase())}
                                autoCapitalize="characters"
                                icon="person-outline"
                            />
                            <AgroInput
                                label="Telefone / WhatsApp"
                                value={telefone}
                                onChangeText={setTelefone}
                                keyboardType="phone-pad"
                                icon="call-outline"
                            />
                            <AgroInput
                                label="CPF / CNPJ"
                                value={cpf}
                                onChangeText={setCpf}
                                icon="card-outline"
                            />
                            <AgroInput
                                label="Endereço / Localização"
                                value={endereco}
                                onChangeText={(t) => setEndereco(t.toUpperCase())}
                                autoCapitalize="characters"
                                icon="location-outline"
                                rightSlot={
                                    <TouchableOpacity
                                        style={styles.gpsBadge}
                                        onPress={captureGPS}
                                        disabled={gpsLoading}
                                    >
                                        {gpsLoading ? (
                                            <ActivityIndicator size="small" color={AGRO_COLORS.primary} />
                                        ) : (
                                            <>
                                                <Ionicons name="pin" size={13} color={AGRO_COLORS.primary} />
                                                <Text style={styles.gpsText}>GPS</Text>
                                            </>
                                        )}
                                    </TouchableOpacity>
                                }
                            />
                            <AgroInput
                                label="Observações Adicionais"
                                value={observacao}
                                onChangeText={setObservacao}
                                multiline
                                placeholder="Preferências do cliente, restrições, etc."
                                icon="create-outline"
                            />
                            <AgroButton
                                title={editingItem ? 'Salvar Alterações' : 'Cadastrar Parceiro'}
                                onPress={handleSave}
                                loading={saving}
                            />
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.nome || ''}
                subtitle={selectedItemActions?.telefone || 'Sem Telefone'}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions)}
                editLabel="Editar Contato"
                deleteLabel="Excluir Contato"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    itemCard: { padding: 14 },
    cardInner: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    avatarBox: {
        width: 46,
        height: 46,
        borderRadius: AGRO_RADIUS.md,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarTxt: { fontSize: 19, fontWeight: '800', color: AGRO_COLORS.primary },
    cardInfo: { flex: 1, gap: 2 },
    cardTitle: { fontSize: 15.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    infoRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    cardSub: { fontSize: 12.5, color: AGRO_COLORS.textSecondary },
    cardActions: { flexDirection: 'row', gap: 8 },
    whatsappBtn: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    callBtn: {
        width: 38,
        height: 38,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.infoBg,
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
    overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
    modalContent: {
        backgroundColor: AGRO_COLORS.surface,
        borderTopLeftRadius: AGRO_RADIUS.sheet,
        borderTopRightRadius: AGRO_RADIUS.sheet,
        padding: 22,
        maxHeight: '88%',
    },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modalBody: { gap: 14, paddingBottom: 20 },
    gpsBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 3,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        paddingHorizontal: 9,
        paddingVertical: 5,
        borderRadius: AGRO_RADIUS.pill,
    },
    gpsText: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.primary },
});
