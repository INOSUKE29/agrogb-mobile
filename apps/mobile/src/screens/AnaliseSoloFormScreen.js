import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { executeQuery } from '../database/database';
import AgroInput from '../components/common/AgroInput';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function AnaliseSoloFormScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const [talhoes, setTalhoes] = useState([]);
    const [selectedTalhao, setSelectedTalhao] = useState(null);

    const [dataAnalise, setDataAnalise] = useState(new Date().toISOString().split('T')[0]);
    const [laboratorio, setLaboratorio] = useState('');

    // Nutrientes
    const [ph, setPh] = useState('');
    const [ctc, setCtc] = useState('');
    const [v, setV] = useState('');
    const [mo, setMo] = useState('');
    const [p, setP] = useState('');
    const [k, setK] = useState('');
    const [ca, setCa] = useState('');
    const [mg, setMg] = useState('');

    useEffect(() => {
        loadTalhoes();
    }, []);

    const loadTalhoes = async () => {
        const seen = new Set();
        const loaded = [];
        const addItem = (id, nome) => {
            const cleanNome = String(nome || '').trim().toUpperCase();
            if (!id || !cleanNome || seen.has(cleanNome)) return;
            seen.add(cleanNome);
            loaded.push({ id, nome: cleanNome });
        };
        try {
            const resV2 = await executeQuery('SELECT id, nome FROM v2_talhoes ORDER BY nome ASC');
            for (let i = 0; i < resV2.rows.length; i++) addItem(resV2.rows.item(i).id, resV2.rows.item(i).nome);
        } catch {
            // Fallback para fields / talhoes
        }
        try {
            const resF = await executeQuery('SELECT uuid AS id, nome FROM fields WHERE is_deleted = 0 ORDER BY nome ASC');
            for (let i = 0; i < resF.rows.length; i++) addItem(resF.rows.item(i).id, resF.rows.item(i).nome);
        } catch {
            // Ignora
        }
        try {
            const resT = await executeQuery('SELECT uuid AS id, nome FROM talhoes WHERE is_deleted = 0 ORDER BY nome ASC');
            for (let i = 0; i < resT.rows.length; i++) addItem(resT.rows.item(i).id, resT.rows.item(i).nome);
        } catch {
            // Ignora
        }
        loaded.sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
        setTalhoes(loaded);
    };

    const handleSave = async () => {
        if (!selectedTalhao || !dataAnalise) {
            Alert.alert('Atenção', 'Talhão e Data da Análise são obrigatórios.');
            return;
        }

        try {
            const analiseId = uuidv4();

            await executeQuery(
                `INSERT INTO v2_analise_solo
                (id, talhao_id, data_analise, laboratorio, ph, ctc, saturacao_bases, materia_organica, fosforo, potassio, calcio, magnesio, sync_status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`,
                [
                    analiseId, selectedTalhao, dataAnalise, laboratorio,
                    ph || null, ctc || null, v || null, mo || null,
                    p || null, k || null, ca || null, mg || null,
                ]
            );

            Alert.alert('Sucesso', 'Laudo salvo com sucesso!');
            navigation.goBack();
        } catch (error) {
            console.error('Erro ao salvar laudo', error);
            Alert.alert('Erro', 'Falha ao salvar a análise de solo.');
        }
    };

    return (
        <BaseInternalScreen
            title="Novo Laudo"
            subtitle="Análise de solo e nutrientes"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard style={styles.card}>
                <Text style={styles.eyebrow}>TALHÃO E LABORATÓRIO *</Text>
                <Text style={styles.label}>Selecione o Talhão *</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
                    {talhoes.map((t) => {
                        const active = selectedTalhao === t.id;
                        return (
                            <TouchableOpacity
                                key={t.id}
                                style={[styles.chip, active && styles.chipActive]}
                                onPress={() => setSelectedTalhao(t.id)}
                            >
                                <Text style={[styles.chipText, active && styles.chipTextActive]}>
                                    {t.nome}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                <AgroInput
                    label="Data da Análise (AAAA-MM-DD) *"
                    icon="calendar-outline"
                    value={dataAnalise}
                    onChangeText={setDataAnalise}
                />

                <AgroInput
                    label="Laboratório"
                    icon="business-outline"
                    value={laboratorio}
                    onChangeText={setLaboratorio}
                    placeholder="Ex: SoloFértil Lab"
                />
            </AgroCard>

            <AgroCard style={styles.card}>
                <Text style={styles.eyebrow}>ATRIBUTOS QUÍMICOS (OPCIONAL)</Text>
                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput label="pH" value={ph} onChangeText={setPh} keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                        <AgroInput label="CTC" value={ctc} onChangeText={setCtc} keyboardType="numeric" />
                    </View>
                </View>

                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput label="V% (Saturação)" value={v} onChangeText={setV} keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                        <AgroInput label="M.O. (Mat. Orgânica)" value={mo} onChangeText={setMo} keyboardType="numeric" />
                    </View>
                </View>
            </AgroCard>

            <AgroCard style={styles.card}>
                <Text style={styles.eyebrow}>MACRONUTRIENTES</Text>
                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput label="P (Fósforo)" value={p} onChangeText={setP} keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                        <AgroInput label="K (Potássio)" value={k} onChangeText={setK} keyboardType="numeric" />
                    </View>
                </View>

                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput label="Ca (Cálcio)" value={ca} onChangeText={setCa} keyboardType="numeric" />
                    </View>
                    <View style={styles.col}>
                        <AgroInput label="Mg (Magnésio)" value={mg} onChangeText={setMg} keyboardType="numeric" />
                    </View>
                </View>
            </AgroCard>

            <AgroButton
                title="Salvar Laudo"
                icon="checkmark-circle-outline"
                onPress={handleSave}
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        card: { gap: 10 },
        eyebrow: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            letterSpacing: 0.7,
        },
        label: {
            fontSize: 13,
            fontWeight: '700',
            color: colors.textSecondary,
        },
        chipRow: { gap: 8, paddingVertical: 2 },
        chip: {
            paddingHorizontal: 14,
            paddingVertical: 8,
            borderRadius: AGRO_RADIUS.pill,
            backgroundColor: colors.surfaceMuted || colors.background,
            borderWidth: 1,
            borderColor: colors.border,
        },
        chipActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        chipText: {
            color: colors.textPrimary,
            fontSize: 13,
            fontWeight: '700',
        },
        chipTextActive: {
            color: colors.textOnPrimary || '#FFFFFF',
            fontWeight: '800',
        },
        row: { flexDirection: 'row', gap: 10 },
        col: { flex: 1 },
    });
