import React, { useState, useEffect, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, Modal, Alert, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import { executeQuery } from '../database/database';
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

export default function IrrigacaoScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [history, setHistory] = useState([]);
    const [talhoes, setTalhoes] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [talhaoModal, setTalhaoModal] = useState(false);

    const [form, setForm] = useState({
        talhao_uuid: '',
        talhao_nome: '',
        turno: 'DIURNO',
        duracao_min: '',
        volumetria_m3: '',
        observacao: '',
    });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const resH = await executeQuery(
                'SELECT i.*, t.nome as talhao_nome FROM irrigacao i LEFT JOIN talhoes t ON i.talhao_uuid = t.uuid WHERE i.is_deleted = 0 ORDER BY i.data DESC LIMIT 20'
            );
            const rowsH = [];
            for (let i = 0; i < resH.rows.length; i++) rowsH.push(resH.rows.item(i));
            setHistory(rowsH);

            const resT = await executeQuery('SELECT * FROM talhoes WHERE is_deleted = 0 ORDER BY nome ASC');
            const rowsT = [];
            for (let i = 0; i < resT.rows.length; i++) rowsT.push(resT.rows.item(i));
            setTalhoes(rowsT);
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        if (!form.talhao_uuid || !form.duracao_min) {
            return Alert.alert('Aviso', 'Talhão e Duração são obrigatórios');
        }
        try {
            const now = new Date().toISOString();
            await executeQuery(
                'INSERT INTO irrigacao (uuid, talhao_uuid, turno, duracao_min, volumetria_m3, data, observacao, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                [
                    uuidv4(),
                    form.talhao_uuid,
                    form.turno,
                    parseInt(form.duracao_min, 10),
                    parseFloat(form.volumetria_m3) || 0,
                    now.split('T')[0],
                    form.observacao.toUpperCase(),
                    now,
                ]
            );
            setModalVisible(false);
            setForm({ talhao_uuid: '', talhao_nome: '', turno: 'DIURNO', duracao_min: '', volumetria_m3: '', observacao: '' });
            loadData();
            Alert.alert('Sucesso', 'Turno de irrigação registrado!');
        } catch {
            Alert.alert('Erro', 'Falha ao registrar irrigação');
        }
    };

    const renderItem = ({ item }) => (
        <AgroCard variant="accent" style={styles.itemCard}>
            <View style={styles.itemHeader}>
                <View style={styles.iconContainer}>
                    <Ionicons name="water" size={22} color={AGRO_COLORS.info} />
                </View>
                <View style={styles.itemBody}>
                    <Text style={styles.itemName}>{item.talhao_nome || 'Talhão Excluído'}</Text>
                    <Text style={styles.itemSub}>
                        {item.turno} • {item.duracao_min} min • {(item.data || '').split('-').reverse().join('/')}
                    </Text>
                </View>
                <View style={styles.statusBadge}>
                    <Text style={styles.statusText}>{item.volumetria_m3 || 0} m³</Text>
                </View>
            </View>
        </AgroCard>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Controle de Irrigação"
                subtitle="Turnos, duração e volumetria"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={history}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.uuid}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListHeaderComponent={
                        history.length > 0 ? <Text style={styles.sectionTitle}>HISTÓRICO RECENTE</Text> : null
                    }
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum turno registrado"
                            description="Registre os turnos de irrigação por talhão para acompanhar duração e consumo hídrico."
                            actionLabel="Novo turno"
                            onAction={() => setModalVisible(true)}
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Registrar irrigação"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => setModalVisible(true)}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>Novo Turno de Irrigação</Text>
                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.modalBody}>
                            <Text style={styles.label}>Talhão / Área *</Text>
                            <TouchableOpacity style={styles.selectBtn} onPress={() => setTalhaoModal(true)}>
                                <Text style={[styles.selectText, !form.talhao_nome && styles.selectPlaceholder]}>
                                    {form.talhao_nome || 'Selecionar Talhão...'}
                                </Text>
                                <Ionicons name="map-outline" size={20} color={AGRO_COLORS.primary} />
                            </TouchableOpacity>

                            <View style={styles.row}>
                                <TouchableOpacity
                                    style={[styles.turnoBtn, form.turno === 'DIURNO' && styles.turnoBtnActive]}
                                    onPress={() => setForm({ ...form, turno: 'DIURNO' })}
                                >
                                    <Ionicons
                                        name="sunny-outline"
                                        size={18}
                                        color={form.turno === 'DIURNO' ? AGRO_COLORS.textOnDark : AGRO_COLORS.textSecondary}
                                    />
                                    <Text style={[styles.turnoText, form.turno === 'DIURNO' && styles.turnoTextActive]}>
                                        DIURNO
                                    </Text>
                                </TouchableOpacity>
                                <TouchableOpacity
                                    style={[styles.turnoBtn, form.turno === 'NOTURNO' && styles.turnoBtnNight]}
                                    onPress={() => setForm({ ...form, turno: 'NOTURNO' })}
                                >
                                    <Ionicons
                                        name="moon-outline"
                                        size={18}
                                        color={form.turno === 'NOTURNO' ? AGRO_COLORS.textOnDark : AGRO_COLORS.textSecondary}
                                    />
                                    <Text style={[styles.turnoText, form.turno === 'NOTURNO' && styles.turnoTextActive]}>
                                        NOTURNO
                                    </Text>
                                </TouchableOpacity>
                            </View>

                            <View style={styles.row}>
                                <View style={styles.col}>
                                    <AgroInput
                                        label="Duração (min) *"
                                        placeholder="Ex: 45"
                                        value={form.duracao_min}
                                        keyboardType="numeric"
                                        onChangeText={(t) => setForm({ ...form, duracao_min: t })}
                                    />
                                </View>
                                <View style={styles.col}>
                                    <AgroInput
                                        label="Volumetria (m³)"
                                        placeholder="Ex: 12.5"
                                        value={form.volumetria_m3}
                                        keyboardType="numeric"
                                        onChangeText={(t) => setForm({ ...form, volumetria_m3: t })}
                                    />
                                </View>
                            </View>

                            <AgroInput
                                label="Observações"
                                placeholder="Opcional"
                                value={form.observacao}
                                multiline
                                numberOfLines={2}
                                onChangeText={(t) => setForm({ ...form, observacao: t })}
                            />

                            <View style={styles.row}>
                                <AgroButton
                                    title="Cancelar"
                                    variant="secondary"
                                    onPress={() => setModalVisible(false)}
                                    style={styles.col}
                                />
                                <AgroButton title="Registrar" onPress={handleSave} style={styles.col} />
                            </View>
                        </ScrollView>
                    </View>
                </View>
            </Modal>

            <Modal visible={talhaoModal} animationType="fade" transparent>
                <View style={styles.overlay}>
                    <View style={[styles.modal, styles.smallModal]}>
                        <Text style={styles.modalTitle}>Selecionar Talhão</Text>
                        <FlatList
                            data={talhoes}
                            keyExtractor={(i) => i.uuid}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={styles.talhaoRow}
                                    onPress={() => {
                                        setForm({ ...form, talhao_uuid: item.uuid, talhao_nome: item.nome });
                                        setTalhaoModal(false);
                                    }}
                                >
                                    <Text style={styles.talhaoName}>{item.nome}</Text>
                                    <Text style={styles.talhaoArea}>{item.area_ha || 0} ha</Text>
                                </TouchableOpacity>
                            )}
                        />
                        <AgroButton title="Fechar" variant="secondary" onPress={() => setTalhaoModal(false)} />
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
    sectionTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.7,
    },
    itemCard: { padding: 14 },
    itemHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconContainer: {
        width: 44,
        height: 44,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.infoBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    itemBody: { flex: 1 },
    itemName: { fontSize: 15, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    itemSub: { fontSize: 12.5, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    statusBadge: {
        backgroundColor: AGRO_COLORS.infoBg,
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: AGRO_RADIUS.pill,
    },
    statusText: { fontSize: 11.5, fontWeight: '800', color: AGRO_COLORS.info },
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
        gap: 12,
    },
    smallModal: { maxHeight: '65%' },
    modalBody: { gap: 14 },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary, textAlign: 'center' },
    label: { fontSize: 13, fontWeight: '700', color: AGRO_COLORS.textLabel },
    selectBtn: {
        minHeight: 50,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.borderInput,
        borderRadius: AGRO_RADIUS.input,
        paddingHorizontal: 14,
    },
    selectText: { fontSize: 15, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    selectPlaceholder: { color: AGRO_COLORS.textMuted, fontWeight: '500' },
    row: { flexDirection: 'row', gap: 10 },
    col: { flex: 1 },
    turnoBtn: {
        flex: 1,
        minHeight: 46,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    turnoBtnActive: { backgroundColor: AGRO_COLORS.info, borderColor: AGRO_COLORS.info },
    turnoBtnNight: { backgroundColor: AGRO_COLORS.forestDark, borderColor: AGRO_COLORS.forestDark },
    turnoText: { fontSize: 12.5, fontWeight: '800', color: AGRO_COLORS.textSecondary },
    turnoTextActive: { color: AGRO_COLORS.textOnDark },
    talhaoRow: {
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.divider,
        flexDirection: 'row',
        justifyContent: 'space-between',
    },
    talhaoName: { fontSize: 15, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    talhaoArea: { fontSize: 12.5, color: AGRO_COLORS.textMuted, fontWeight: '600' },
});
