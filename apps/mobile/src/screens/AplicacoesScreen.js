import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { executeQuery } from '../database/database';
import { ManejoService } from '../services/ManejoService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function AplicacoesScreen({ navigation, isTabbed }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [talhoes, setTalhoes] = useState([]);
    const [history, setHistory] = useState([]);
    const [modalTalhao, setModalTalhao] = useState(false);
    const [modalProduto, setModalProduto] = useState(false);
    const [produtosCatalogo, setProdutosCatalogo] = useState([]);

    const [form, setForm] = useState({
        talhao_uuid: '',
        talhao_nome: '',
        produto_nome: '',
        produto_uuid: '',
        praga_alvo: '',
        dose_ha: '',
        volume_calda_l: '',
        carencia_dias: '7',
        area_hectares: 0,
        preco_unitario: 0,
    });

    const loadData = useCallback(async () => {
        try {
            const seenT = new Set();
            const rowsT = [];
            try {
                const resF = await executeQuery('SELECT uuid, nome, area as area_hectares FROM fields WHERE is_deleted = 0 ORDER BY nome ASC');
                for (let i = 0; i < resF.rows.length; i++) {
                    const f = resF.rows.item(i);
                    const key = String(f.nome || '').trim().toUpperCase();
                    if (key && !seenT.has(key)) {
                        seenT.add(key);
                        rowsT.push(f);
                    }
                }
            } catch {
                // Fallback para talhoes
            }
            try {
                const resT = await executeQuery('SELECT uuid, nome, area_ha as area_hectares FROM talhoes WHERE is_deleted = 0 ORDER BY nome ASC');
                for (let i = 0; i < resT.rows.length; i++) {
                    const t = resT.rows.item(i);
                    const key = String(t.nome || '').trim().toUpperCase();
                    if (key && !seenT.has(key)) {
                        seenT.add(key);
                        rowsT.push(t);
                    }
                }
            } catch {
                // Ignora caso talhoes não exista
            }
            rowsT.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
            setTalhoes(rowsT);

            const resH = await executeQuery(
                `SELECT a.*, COALESCE(f.nome, t.nome, a.talhao_nome) as talhao_nome 
                 FROM aplicacoes a 
                 LEFT JOIN fields f ON a.talhao_uuid = f.uuid 
                 LEFT JOIN talhoes t ON a.talhao_uuid = t.uuid 
                 WHERE a.is_deleted = 0 
                 ORDER BY a.data DESC LIMIT 10`
            );
            const rowsH = [];
            for (let i = 0; i < resH.rows.length; i++) rowsH.push(resH.rows.item(i));
            setHistory(rowsH);

            const resP = await executeQuery('SELECT id AS uuid, id, nome, 0 AS preco_unitario FROM v2_produtos WHERE is_deleted = 0 ORDER BY nome ASC');
            const rowsP = [];
            for (let i = 0; i < resP.rows.length; i++) rowsP.push(resP.rows.item(i));
            setProdutosCatalogo(rowsP);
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
        if (!form.talhao_uuid || !form.produto_nome) {
            return Alert.alert('Aviso', 'Preencha o talhão e o produto.');
        }
        try {
            const res = await ManejoService.registrarManejo(form);
            if (res.success) {
                const statusInfo = res.foraDoPlano
                    ? 'Marcada como FORA DO PLANO e enviada ao agrônomo para acompanhamento.'
                    : 'Marcada como dentro do plano (recomendação) e enviada ao agrônomo.';
                Alert.alert(
                    res.foraDoPlano ? 'Aplicação registrada (fora do plano)' : 'Sucesso',
                    `${statusInfo}\nLiberado para colheita em: ${res.dataLibStr.split('-').reverse().join('/')}`
                );
                setForm({
                    talhao_uuid: '',
                    talhao_nome: '',
                    produto_nome: '',
                    produto_uuid: '',
                    praga_alvo: '',
                    dose_ha: '',
                    volume_calda_l: '',
                    carencia_dias: '7',
                    area_hectares: 0,
                    preco_unitario: 0,
                });
                loadData();
            } else {
                Alert.alert('Erro', res.error || 'Falha ao salvar aplicação.');
            }
        } catch {
            Alert.alert('Erro', 'Falha ao salvar aplicação.');
        }
    };

    const bodyContent = (
        <>
            <AgroCard title="Nova Aplicação" subtitle="Defensivos, bioestimulantes e carência" variant="accent" style={styles.formCard}>
                <TouchableOpacity style={styles.selectBtn} onPress={() => setModalTalhao(true)}>
                    <Text style={[styles.selectText, !form.talhao_nome && styles.selectPlaceholder]}>
                        {form.talhao_nome || 'Selecionar Talhão / Área *'}
                    </Text>
                    <Ionicons name="location-outline" size={20} color={AGRO_COLORS.primary} />
                </TouchableOpacity>

                <TouchableOpacity style={styles.selectBtn} onPress={() => setModalProduto(true)}>
                    <Text style={[styles.selectText, !form.produto_nome && styles.selectPlaceholder]}>
                        {form.produto_nome || 'Selecionar Produto (Cadastro) *'}
                    </Text>
                    <Ionicons name="flask-outline" size={20} color={AGRO_COLORS.primary} />
                </TouchableOpacity>

                <AgroInput
                    label="Praga Alvo / Motivo"
                    uppercase
                    placeholder="Ex: Ácaro, Preventivo..."
                    value={form.praga_alvo}
                    onChangeText={(t) => setForm({ ...form, praga_alvo: t })}
                />

                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput
                            label="Dose / ha"
                            placeholder="0.0"
                            value={form.dose_ha}
                            keyboardType="numeric"
                            onChangeText={(t) => setForm({ ...form, dose_ha: t })}
                        />
                    </View>
                    <View style={styles.col}>
                        <AgroInput
                            label="Carência (dias)"
                            placeholder="7"
                            value={form.carencia_dias}
                            keyboardType="numeric"
                            onChangeText={(t) => setForm({ ...form, carencia_dias: t })}
                        />
                    </View>
                </View>

                <AgroButton title="Registrar Aplicação" icon="shield-checkmark-outline" onPress={handleSave} />
            </AgroCard>

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 4 }}>
                <Text style={styles.historyTitle}>HISTÓRICO DE MANEJO</Text>
                <TouchableOpacity
                    onPress={() => navigation.navigate('HistoricoAplicacoes')}
                    accessibilityRole="button"
                    style={{ minHeight: 36, justifyContent: 'center', paddingHorizontal: 4 }}
                >
                    <Text style={{ fontSize: 13, fontWeight: '700', color: AGRO_COLORS.primary }}>
                        Ver histórico completo →
                    </Text>
                </TouchableOpacity>
            </View>
            {history.length === 0 ? (
                <AgroStateView
                    state="empty"
                    title="Nenhuma aplicação registrada"
                    description="As aplicações registradas aparecerão aqui com a data de liberação de colheita."
                />
            ) : (
                history.map((item) => {
                    const isOffPlan = Number(item.fora_do_plano) === 1 || String(item.praga_alvo || '').includes('FORA DO PLANO');
                    const hasPlan = Boolean(item.recommendation_uuid);
                    return (
                    <AgroCard key={item.uuid} variant={isOffPlan ? 'amber' : 'accent'} style={styles.histCard}>
                        <View style={styles.histRow}>
                            <View style={styles.histIcon}>
                                <Ionicons
                                    name={isOffPlan ? 'alert-circle-outline' : 'shield-checkmark-outline'}
                                    size={20}
                                    color={isOffPlan ? AGRO_COLORS.amberDark : AGRO_COLORS.primary}
                                />
                            </View>
                            <View style={styles.flex}>
                                <Text style={styles.histTalhao}>{item.talhao_nome || 'Talhão'}</Text>
                                <Text style={styles.histProd}>{item.produto_nome}</Text>
                                <Text style={styles.histCarencia}>
                                    Carência: {item.carencia_dias} dias • Liberação:{' '}
                                    {(item.data_liberacao || '').split('-').reverse().join('/')}
                                    {item.notificado_agronomo ? ' • Agrônomo avisado' : ''}
                                </Text>
                            </View>
                            <View
                                style={[
                                    styles.statusBadge,
                                    { backgroundColor: isOffPlan ? AGRO_COLORS.amberBg : AGRO_COLORS.primarySoftBg },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.statusText,
                                        { color: isOffPlan ? AGRO_COLORS.amberDark : AGRO_COLORS.primaryDarkText },
                                    ]}
                                >
                                    {isOffPlan ? 'FORA DO PLANO' : hasPlan ? 'NO PLANO' : 'ATIVO'}
                                </Text>
                            </View>
                        </View>
                    </AgroCard>
                    );
                })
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
                                    style={styles.modalItem}
                                    onPress={() => {
                                        setForm({
                                            ...form,
                                            talhao_uuid: item.uuid,
                                            talhao_nome: item.nome,
                                            area_hectares: item.area_hectares || 1,
                                        });
                                        setModalTalhao(false);
                                    }}
                                >
                                    <Text style={styles.modalItemText}>{item.nome}</Text>
                                    <Ionicons name="chevron-forward" size={18} color={AGRO_COLORS.textMuted} />
                                </TouchableOpacity>
                            )}
                            ListEmptyComponent={
                                <Text style={styles.emptyModal}>Nenhum talhão cadastrado.</Text>
                            }
                        />
                        <AgroButton title="Fechar" variant="secondary" onPress={() => setModalTalhao(false)} />
                    </View>
                </View>
            </Modal>

            <Modal visible={modalProduto} animationType="fade" transparent>
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>Selecionar Produto</Text>
                        <FlatList
                            data={produtosCatalogo}
                            keyExtractor={(i) => String(i.uuid)}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={styles.modalItem}
                                    onPress={() => {
                                        setForm({
                                            ...form,
                                            produto_nome: item.nome,
                                            produto_uuid: item.uuid,
                                            preco_unitario: item.preco_unitario || 0,
                                        });
                                        setModalProduto(false);
                                    }}
                                >
                                    <Text style={styles.modalItemText}>{item.nome}</Text>
                                    <Ionicons name="checkmark-circle-outline" size={18} color={AGRO_COLORS.primary} />
                                </TouchableOpacity>
                            )}
                            ListEmptyComponent={
                                <Text style={styles.emptyModal}>Nenhum produto cadastrado na Biblioteca.</Text>
                            }
                        />
                        <AgroButton title="Fechar" variant="secondary" onPress={() => setModalProduto(false)} />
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
            title="Aplicações em Campo"
            subtitle="Controle fitossanitário e carência"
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
        backgroundColor: AGRO_COLORS.amberSoft,
        alignItems: 'center',
        justifyContent: 'center',
    },
    histTalhao: { fontSize: 14.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    histProd: { fontSize: 12.5, fontWeight: '800', color: AGRO_COLORS.amberDark, marginTop: 2 },
    histCarencia: { fontSize: 11.5, color: AGRO_COLORS.textSecondary, marginTop: 2 },
    statusBadge: {
        backgroundColor: AGRO_COLORS.amberSoft,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: AGRO_RADIUS.pill,
    },
    statusText: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.amberDark },
    overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 },
    modal: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sheet,
        padding: 22,
        maxHeight: '78%',
        gap: 12,
    },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary, textAlign: 'center' },
    modalItem: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.divider,
    },
    modalItemText: { fontSize: 15, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    emptyModal: { textAlign: 'center', padding: 20, color: AGRO_COLORS.textMuted },
});
