import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import { useFocusEffect } from '@react-navigation/native';
import { executeQuery } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function FertirrigacaoScreen({ navigation, isTabbed }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [talhoes, setTalhoes] = useState([]);
    const [history, setHistory] = useState([]);
    const [modalTalhao, setModalTalhao] = useState(false);

    const [form, setForm] = useState({
        talhao_uuid: '',
        talhao_nome: '',
        formula: '',
        volume_agua_l: '',
        dosagem_insumo_kg: '',
        observacao: '',
    });

    const loadData = useCallback(async () => {
        try {
            const resT = await executeQuery('SELECT uuid, nome FROM talhoes WHERE is_deleted = 0');
            const rowsT = [];
            for (let i = 0; i < resT.rows.length; i++) rowsT.push(resT.rows.item(i));
            setTalhoes(rowsT);

            const resH = await executeQuery(
                `SELECT f.*, t.nome as talhao_nome 
                 FROM fertirrigacao f 
                 LEFT JOIN talhoes t ON f.talhao_uuid = t.uuid 
                 WHERE f.is_deleted = 0 
                 ORDER BY f.data DESC LIMIT 10`
            );
            const rowsH = [];
            for (let i = 0; i < resH.rows.length; i++) rowsH.push(resH.rows.item(i));
            setHistory(rowsH);
        } catch (e) {
            console.error(e);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const handleSave = async () => {
        if (!form.talhao_uuid || !form.formula) {
            return Alert.alert('Aviso', 'Selecione o talhão e defina a fórmula.');
        }
        try {
            const now = new Date().toISOString();
            await executeQuery(
                'INSERT INTO fertirrigacao (uuid, talhao_uuid, formula, volume_agua_l, dosagem_insumo_kg, data, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?)',
                [
                    uuidv4(),
                    form.talhao_uuid,
                    form.formula.toUpperCase(),
                    parseFloat(form.volume_agua_l) || 0,
                    parseFloat(form.dosagem_insumo_kg) || 0,
                    now.split('T')[0],
                    now,
                ]
            );
            Alert.alert('Sucesso', 'Fertirrigação registrada!');
            setForm({ talhao_uuid: '', talhao_nome: '', formula: '', volume_agua_l: '', dosagem_insumo_kg: '', observacao: '' });
            loadData();
        } catch {
            Alert.alert('Erro', 'Falha ao salvar registro.');
        }
    };

    const bodyContent = (
        <>
            <AgroCard title="Novo Registro" subtitle="Nutrição via rede de irrigação" variant="accent" style={styles.formCard}>
                <TouchableOpacity style={styles.selectBtn} onPress={() => setModalTalhao(true)}>
                    <Text style={[styles.selectText, !form.talhao_nome && styles.selectPlaceholder]}>
                        {form.talhao_nome || 'Selecionar Talhão / Área *'}
                    </Text>
                    <Ionicons name="location-outline" size={20} color={AGRO_COLORS.primary} />
                </TouchableOpacity>

                <AgroInput
                    label="Fórmula / Mistura *"
                    placeholder="Ex: NPK 20-00-20"
                    value={form.formula}
                    onChangeText={(t) => setForm({ ...form, formula: t })}
                />

                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput
                            label="Volume Água (L)"
                            placeholder="0"
                            value={form.volume_agua_l}
                            keyboardType="numeric"
                            onChangeText={(t) => setForm({ ...form, volume_agua_l: t })}
                        />
                    </View>
                    <View style={styles.col}>
                        <AgroInput
                            label="Dosagem (kg)"
                            placeholder="0.0"
                            value={form.dosagem_insumo_kg}
                            keyboardType="numeric"
                            onChangeText={(t) => setForm({ ...form, dosagem_insumo_kg: t })}
                        />
                    </View>
                </View>

                <AgroButton title="Registrar Nutrição" icon="flask-outline" onPress={handleSave} />
            </AgroCard>

            <Text style={styles.historyTitle}>ÚLTIMOS TURNOS</Text>
            {history.length === 0 ? (
                <AgroStateView
                    state="empty"
                    title="Sem registros de fertirrigação"
                    description="Os turnos de nutrição registrados aparecerão aqui."
                />
            ) : (
                history.map((item) => (
                    <AgroCard key={item.uuid} style={styles.histCard}>
                        <View style={styles.histRow}>
                            <View style={styles.histIcon}>
                                <Ionicons name="flask-outline" size={20} color={AGRO_COLORS.info} />
                            </View>
                            <View style={styles.flex}>
                                <Text style={styles.histTalhao}>{item.talhao_nome || 'Talhão'}</Text>
                                <Text style={styles.histFormula}>{item.formula}</Text>
                                <Text style={styles.histMeta}>
                                    {item.volume_agua_l}L • {item.dosagem_insumo_kg}kg
                                </Text>
                            </View>
                            <Text style={styles.histDate}>
                                {(item.data || '').split('-').reverse().join('/')}
                            </Text>
                        </View>
                    </AgroCard>
                ))
            )}

            <Modal visible={modalTalhao} animationType="fade" transparent>
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>Selecionar Área</Text>
                        <FlatList
                            data={talhoes}
                            keyExtractor={(i) => i.uuid}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={styles.talhaoItem}
                                    onPress={() => {
                                        setForm({ ...form, talhao_uuid: item.uuid, talhao_nome: item.nome });
                                        setModalTalhao(false);
                                    }}
                                >
                                    <Text style={styles.talhaoText}>{item.nome}</Text>
                                    <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                                </TouchableOpacity>
                            )}
                        />
                        <AgroButton title="Fechar" variant="secondary" onPress={() => setModalTalhao(false)} />
                    </View>
                </View>
            </Modal>
        </>
    );

    if (isTabbed) {
        return (
            <ScrollView
                style={styles.tabbedContainer}
                contentContainerStyle={styles.tabbedBody}
                showsVerticalScrollIndicator={false}
            >
                {bodyContent}
            </ScrollView>
        );
    }

    return (
        <BaseInternalScreen
            title="Fertirrigação"
            subtitle="Nutrição de precisão via rede de água"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
        >
            {bodyContent}
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    flex: { flex: 1 },
    tabbedContainer: { flex: 1, backgroundColor: AGRO_COLORS.background },
    tabbedBody: { padding: 18, paddingBottom: 40, gap: 14 },
    formCard: { gap: 12 },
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
    historyTitle: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.7,
        marginTop: 6,
    },
    histCard: { padding: 14 },
    histRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    histIcon: {
        width: 40,
        height: 40,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.infoBg,
        alignItems: 'center',
        justifyContent: 'center',
    },
    histTalhao: { fontSize: 14.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    histFormula: { fontSize: 12.5, color: AGRO_COLORS.info, fontWeight: '800', marginTop: 2 },
    histMeta: { fontSize: 12, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    histDate: { fontSize: 11, color: AGRO_COLORS.textMuted, fontWeight: '700' },
    overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 },
    modal: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sheet,
        padding: 22,
        maxHeight: '78%',
        gap: 12,
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary, textAlign: 'center' },
    talhaoItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.divider,
    },
    talhaoText: { fontSize: 15, fontWeight: '700', color: AGRO_COLORS.textPrimary },
});
