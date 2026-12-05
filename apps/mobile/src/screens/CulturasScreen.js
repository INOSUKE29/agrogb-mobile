import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    TouchableOpacity,
    Modal,
    Alert,
    ScrollView,
} from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import {
    getAllPlantings,
    insertPlanting,
    updatePlanting,
    deletePlanting,
    getFields,
    insertField,
    getDashboardCropStats,
} from '../database/database';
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

const STATUS_OPCOES = ['SEMENTE', 'DESENVOLVIMENTO', 'PRODUÇÃO', 'FINALIZADO'];
const FILTROS = ['TODAS', ...STATUS_OPCOES];

const getStatusColor = (st) => {
    switch (st) {
        case 'SEMENTE':
            return AGRO_COLORS.amber;
        case 'DESENVOLVIMENTO':
            return AGRO_COLORS.info;
        case 'PRODUÇÃO':
            return AGRO_COLORS.primary;
        case 'FINALIZADO':
            return AGRO_COLORS.textMuted;
        default:
            return AGRO_COLORS.primary;
    }
};

export default function CulturasScreen({ navigation }) {
    const [plantings, setPlantings] = useState([]);
    const [fields, setFields] = useState([]);
    const [stats, setStats] = useState({ totalCulturas: 0, areaTotal: 0, emProducao: 0 });
    const [loading, setLoading] = useState(true);
    const [filterStatus, setFilterStatus] = useState('TODAS');
    const [searchText, setSearchText] = useState('');

    const [modalVisible, setModalVisible] = useState(false);
    const [talhaoModalVisible, setTalhaoModalVisible] = useState(false);
    const [editingItem, setEditingItem] = useState(null);
    const [selectedItemActions, setSelectedItemActions] = useState(null);

    const [fieldUuid, setFieldUuid] = useState('');
    const [cropName, setCropName] = useState('');
    const [varietyName, setVarietyName] = useState('');
    const [plantingDate, setPlantingDate] = useState('');
    const [expectedYield, setExpectedYield] = useState('');
    const [status, setStatus] = useState('SEMENTE');

    const [talhaoNome, setTalhaoNome] = useState('');
    const [talhaoArea, setTalhaoArea] = useState('');

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [dataPlantings, dataFields, dataStats] = await Promise.all([
                getAllPlantings(),
                getFields(),
                getDashboardCropStats(),
            ]);
            setPlantings(dataPlantings || []);
            setFields(dataFields || []);
            setStats(dataStats || { totalCulturas: 0, areaTotal: 0, emProducao: 0 });
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const resetForm = () => {
        setEditingItem(null);
        setFieldUuid(fields.length > 0 ? fields[0].uuid : '');
        setCropName('');
        setVarietyName('');
        setPlantingDate(new Date().toISOString().split('T')[0]);
        setExpectedYield('');
        setStatus('SEMENTE');
    };

    const handleEdit = (item) => {
        setEditingItem(item);
        setFieldUuid(item.field_uuid);
        setCropName(item.crop_name);
        setVarietyName(item.variety_name || '');
        setPlantingDate(item.planting_date);
        setExpectedYield(item.expected_yield ? item.expected_yield.toString() : '');
        setStatus(item.status || 'SEMENTE');
        setSelectedItemActions(null);
        setModalVisible(true);
    };

    const handleSavePlanting = async () => {
        if (!fieldUuid || !cropName.trim() || !plantingDate.trim()) {
            return Alert.alert('Atenção', 'Talhão, Cultura e Data são obrigatórios.');
        }

        try {
            const payload = {
                uuid: editingItem ? editingItem.uuid : uuidv4(),
                field_uuid: fieldUuid,
                crop_name: cropName.toUpperCase(),
                variety_name: varietyName.toUpperCase(),
                planting_date: plantingDate,
                expected_yield: parseFloat(expectedYield) || 0,
                status,
            };

            if (editingItem) {
                await updatePlanting(payload);
                Alert.alert('Sucesso', 'Cultura atualizada com sucesso!');
            } else {
                await insertPlanting(payload);
                Alert.alert('Sucesso', 'Cultura cadastrada com sucesso!');
            }

            setModalVisible(false);
            loadData();
        } catch {
            Alert.alert('Erro', 'Não foi possível salvar a cultura.');
        }
    };

    const handleSaveTalhao = async () => {
        if (!talhaoNome.trim()) return Alert.alert('Atenção', 'O nome do talhão é obrigatório.');
        try {
            await insertField({
                uuid: uuidv4(),
                nome: talhaoNome.toUpperCase(),
                area: parseFloat(talhaoArea) || 0,
            });
            Alert.alert('Sucesso', 'Talhão criado!');
            setTalhaoModalVisible(false);
            setTalhaoNome('');
            setTalhaoArea('');
            loadData();
        } catch {
            Alert.alert('Erro', 'Não foi possível criar o talhão.');
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir Cultura', `Deseja realmente remover ${item.crop_name} do sistema?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Sim, Excluir',
                style: 'destructive',
                onPress: async () => {
                    await deletePlanting(item.uuid);
                    setSelectedItemActions(null);
                    loadData();
                },
            },
        ]);
    };

    const filteredPlantings = plantings.filter((p) => {
        const matchStatus = filterStatus === 'TODAS' || p.status === filterStatus;
        const matchText =
            (p.crop_name || '').includes(searchText.toUpperCase()) ||
            (p.variety_name && p.variety_name.includes(searchText.toUpperCase()));
        return matchStatus && matchText;
    });

    const listHeader = (
        <View style={styles.topSection}>
            <View style={styles.kpiRow}>
                <AgroCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>{stats.totalCulturas}</Text>
                    <Text style={styles.kpiLabel}>CULTURAS</Text>
                </AgroCard>
                <AgroCard style={styles.kpiCard}>
                    <Text style={styles.kpiValue}>{Number(stats.areaTotal || 0).toFixed(1)}</Text>
                    <Text style={styles.kpiLabel}>ÁREA (HA)</Text>
                </AgroCard>
                <AgroCard variant="accent" style={styles.kpiCard}>
                    <Text style={[styles.kpiValue, { color: AGRO_COLORS.primary }]}>{stats.emProducao}</Text>
                    <Text style={styles.kpiLabel}>PRODUÇÃO</Text>
                </AgroCard>
            </View>

            <AgroInput
                placeholder="Buscar por cultura ou variedade..."
                icon="search-outline"
                value={searchText}
                onChangeText={setSearchText}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filtersRow}>
                {FILTROS.map((f) => {
                    const active = filterStatus === f;
                    const color = f === 'TODAS' ? AGRO_COLORS.primary : getStatusColor(f);
                    return (
                        <TouchableOpacity
                            key={f}
                            style={[styles.pill, active && { backgroundColor: color, borderColor: color }]}
                            onPress={() => setFilterStatus(f)}
                        >
                            <Text style={[styles.pillText, active && styles.pillTextActive]}>{f}</Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>
        </View>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Gestão de Culturas"
                subtitle="Safras, variedades e estimativas"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={filteredPlantings}
                    keyExtractor={(item) => item.uuid}
                    ListHeaderComponent={listHeader}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    renderItem={({ item }) => {
                        const statusColor = getStatusColor(item.status);
                        return (
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => handleEdit(item)}
                                onLongPress={() => setSelectedItemActions(item)}
                            >
                                <AgroCard variant="accent" style={styles.itemCard}>
                                    <View style={styles.cardHeader}>
                                        <View style={styles.cardTitleRow}>
                                            <MaterialCommunityIcons name="leaf" size={20} color={statusColor} />
                                            <Text style={styles.cardTitle}>{item.crop_name}</Text>
                                        </View>
                                        <View style={[styles.statusTag, { backgroundColor: `${statusColor}18`, borderColor: statusColor }]}>
                                            <Text style={[styles.statusText, { color: statusColor }]}>{item.status}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.cardBody}>
                                        <View style={styles.infoCol}>
                                            <Text style={styles.infoLabel}>TALHÃO / ÁREA</Text>
                                            <Text style={styles.infoValue}>
                                                {item.field_nome || '--'} ({item.field_area || 0} ha)
                                            </Text>
                                        </View>
                                        <View style={styles.infoCol}>
                                            <Text style={styles.infoLabel}>VARIEDADE</Text>
                                            <Text style={styles.infoValue}>{item.variety_name || '--'}</Text>
                                        </View>
                                    </View>

                                    <View style={styles.cardFooter}>
                                        <Ionicons name="calendar-outline" size={14} color={AGRO_COLORS.textMuted} />
                                        <Text style={styles.footerText}>Plantio: {item.planting_date}</Text>
                                        <View style={styles.spacer} />
                                        <Text style={styles.footerYield}>Est.: {item.expected_yield || 0} kg</Text>
                                    </View>
                                </AgroCard>
                            </TouchableOpacity>
                        );
                    }}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhuma cultura cadastrada"
                            description="Cadastre sua primeira safra ou cultura para iniciar o ciclo de manejo."
                            actionLabel="Novo plantio"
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
                accessibilityLabel="Adicionar cultura"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => {
                    resetForm();
                    setModalVisible(true);
                }}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={modalVisible} transparent animationType="slide">
                <View style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeader}>
                            <Text style={styles.modalTitle}>{editingItem ? 'Editar Cultura' : 'Novo Plantio'}</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
                            {fields.length === 0 ? (
                                <AgroCard
                                    variant="amber"
                                    title="Talhão necessário"
                                    subtitle="Cadastre um talhão antes de registrar um plantio."
                                >
                                    <AgroButton
                                        title="Criar Talhão"
                                        onPress={() => setTalhaoModalVisible(true)}
                                        style={styles.mt10}
                                    />
                                </AgroCard>
                            ) : (
                                <>
                                    <Text style={styles.inputLabel}>Talhão (Área de Plantio)</Text>
                                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.fieldRow}>
                                        {fields.map((f) => {
                                            const active = fieldUuid === f.uuid;
                                            return (
                                                <TouchableOpacity
                                                    key={f.uuid}
                                                    style={[styles.fieldSelectBtn, active && styles.fieldSelectBtnActive]}
                                                    onPress={() => setFieldUuid(f.uuid)}
                                                >
                                                    <Text style={[styles.fieldSelectTxt, active && styles.pillTextActive]}>
                                                        {f.nome} ({f.area}ha)
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </ScrollView>

                                    <AgroInput
                                        label="Cultura *"
                                        value={cropName}
                                        onChangeText={(t) => setCropName(t.toUpperCase())}
                                        placeholder="Ex: MORANGO, MILHO"
                                        icon="leaf-outline"
                                    />
                                    <AgroInput
                                        label="Variedade / Tipo"
                                        value={varietyName}
                                        onChangeText={(t) => setVarietyName(t.toUpperCase())}
                                        placeholder="Ex: ALBION, PIONEER"
                                        icon="pricetag-outline"
                                    />
                                    <View style={styles.row}>
                                        <View style={styles.col}>
                                            <AgroInput
                                                label="Data Plantio *"
                                                value={plantingDate}
                                                onChangeText={setPlantingDate}
                                                placeholder="AAAA-MM-DD"
                                                icon="calendar-outline"
                                            />
                                        </View>
                                        <View style={styles.col}>
                                            <AgroInput
                                                label="Estimativa (kg)"
                                                value={expectedYield}
                                                onChangeText={setExpectedYield}
                                                keyboardType="numeric"
                                                placeholder="Ex: 5000"
                                                icon="stats-chart-outline"
                                            />
                                        </View>
                                    </View>

                                    <Text style={styles.inputLabel}>Status da Cultura</Text>
                                    <View style={styles.statusSelectRow}>
                                        {STATUS_OPCOES.map((st) => {
                                            const active = status === st;
                                            const col = getStatusColor(st);
                                            return (
                                                <TouchableOpacity
                                                    key={st}
                                                    style={[styles.statusOptBtn, active && { backgroundColor: col, borderColor: col }]}
                                                    onPress={() => setStatus(st)}
                                                >
                                                    <Text style={[styles.statusOptTxt, active && styles.pillTextActive]}>{st}</Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>

                                    <AgroButton
                                        title={editingItem ? 'Salvar Alterações' : 'Iniciar Plantio'}
                                        onPress={handleSavePlanting}
                                    />
                                </>
                            )}
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <Modal visible={talhaoModalVisible} transparent animationType="fade">
                <View style={styles.overlayCenter}>
                    <View style={styles.smallModal}>
                        <Text style={styles.modalTitle}>Novo Talhão / Área</Text>
                        <AgroInput
                            label="Nome do Talhão"
                            value={talhaoNome}
                            onChangeText={(t) => setTalhaoNome(t.toUpperCase())}
                            placeholder="Ex: ESTUFA 01"
                        />
                        <AgroInput
                            label="Tamanho (hectares)"
                            value={talhaoArea}
                            onChangeText={setTalhaoArea}
                            keyboardType="numeric"
                            placeholder="Ex: 2.5"
                        />
                        <View style={styles.row}>
                            <AgroButton
                                title="Cancelar"
                                variant="secondary"
                                onPress={() => setTalhaoModalVisible(false)}
                                style={styles.col}
                            />
                            <AgroButton title="Criar" onPress={handleSaveTalhao} style={styles.col} />
                        </View>
                    </View>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.crop_name || ''}
                subtitle={`Plantado em: ${selectedItemActions?.planting_date}`}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions)}
                editLabel="Editar Cultura"
                deleteLabel="Excluir Registro"
            />
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    topSection: { gap: 12, marginBottom: 4 },
    kpiRow: { flexDirection: 'row', gap: 10 },
    kpiCard: { flex: 1, alignItems: 'center', paddingVertical: 12, paddingHorizontal: 8 },
    kpiValue: { fontSize: 20, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    kpiLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted, marginTop: 2 },
    filtersRow: { gap: 8, paddingVertical: 2 },
    pill: {
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    pillText: { color: AGRO_COLORS.textSecondary, fontSize: 12, fontWeight: '700' },
    pillTextActive: { color: AGRO_COLORS.textOnDark },
    itemCard: { gap: 12 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    cardTitle: { fontSize: 16, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    statusTag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: AGRO_RADIUS.pill, borderWidth: 1 },
    statusText: { fontSize: 10.5, fontWeight: '800' },
    cardBody: {
        flexDirection: 'row',
        backgroundColor: AGRO_COLORS.background,
        borderRadius: AGRO_RADIUS.input,
        padding: 12,
        gap: 10,
    },
    infoCol: { flex: 1 },
    infoLabel: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted, marginBottom: 3 },
    infoValue: { fontSize: 13.5, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    cardFooter: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    footerText: { fontSize: 12, color: AGRO_COLORS.textSecondary },
    spacer: { flex: 1 },
    footerYield: { fontSize: 12.5, fontWeight: '800', color: AGRO_COLORS.primary },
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
        maxHeight: '85%',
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
    modalBody: { gap: 14, paddingBottom: 16 },
    inputLabel: { fontSize: 13, fontWeight: '700', color: AGRO_COLORS.textLabel },
    fieldRow: { gap: 8 },
    fieldSelectBtn: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    fieldSelectBtnActive: { backgroundColor: AGRO_COLORS.primary, borderColor: AGRO_COLORS.primary },
    fieldSelectTxt: { color: AGRO_COLORS.textSecondary, fontSize: 12.5, fontWeight: '700' },
    statusSelectRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    statusOptBtn: {
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    statusOptTxt: { color: AGRO_COLORS.textSecondary, fontSize: 11.5, fontWeight: '800' },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    mt10: { marginTop: 10 },
    overlayCenter: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        padding: 22,
    },
    smallModal: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sheet,
        padding: 22,
        gap: 14,
    },
});
