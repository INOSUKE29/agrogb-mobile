import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { executeQuery } from '../database/database';
import { useAuth } from '../context/AuthContext';
import { v4 as uuidv4 } from 'uuid';
import {
    BaseInternalScreen,
    AgroCard,
    AgroInput,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function TaskFormScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { user } = useAuth();

    const [titulo, setTitulo] = useState('');
    const [descricao, setDescricao] = useState('');
    const [tipo, setTipo] = useState('OPERACAO_CAMPO');
    const [prioridade, setPrioridade] = useState('MEDIA');
    const [dataAgendada, setDataAgendada] = useState('');
    const [saving, setSaving] = useState(false);

    const [fazendas, setFazendas] = useState([]);
    const [selectedFazenda, setSelectedFazenda] = useState(null);

    useEffect(() => {
        loadFazendas();
    }, []);

    const loadFazendas = async () => {
        try {
            let loaded = [];
            try {
                const farmsRes = await executeQuery(
                    `SELECT uuid as id, nome FROM farms WHERE is_deleted IS NULL OR is_deleted = 0 ORDER BY nome ASC`
                );
                for (let i = 0; i < farmsRes.rows.length; i++) {
                    loaded.push(farmsRes.rows.item(i));
                }
            } catch {
                // Fallback para tabela legada v2_fazendas
            }

            if (loaded.length === 0) {
                const result = await executeQuery(`SELECT id, nome FROM v2_fazendas ORDER BY nome ASC`);
                for (let i = 0; i < result.rows.length; i++) {
                    loaded.push(result.rows.item(i));
                }
            }

            setFazendas(loaded);
        } catch (e) {
            console.error('Erro ao carregar fazendas', e);
        }
    };

    const handleSave = async () => {
        if (!titulo.trim()) {
            Alert.alert('Erro', 'O título da tarefa é obrigatório.');
            return;
        }

        setSaving(true);
        try {
            const taskId = uuidv4();
            const criadorId = user?.id || null;

            await executeQuery(`
                INSERT INTO v2_tarefas (id, titulo, descricao, tipo, status, prioridade, data_agendada, fazenda_id, criador_id, sync_status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')
            `, [taskId, titulo.trim(), descricao.trim(), tipo, 'PENDENTE', prioridade, dataAgendada.trim(), selectedFazenda, criadorId]);

            Alert.alert('Sucesso', 'Tarefa criada com sucesso!');
            navigation.goBack();
        } catch (error) {
            console.error('Erro ao salvar tarefa', error);
            Alert.alert('Erro', 'Ocorreu um erro ao salvar a tarefa.');
        } finally {
            setSaving(false);
        }
    };

    const renderOptionSelector = (label, options, selectedValue, onSelect) => (
        <View style={styles.inputGroup}>
            <Text style={styles.label}>{label}</Text>
            <View style={styles.optionsRow}>
                {options.map((opt) => {
                    const active = selectedValue === opt.value;
                    return (
                        <TouchableOpacity
                            key={opt.value}
                            style={[styles.optionBtn, active && styles.optionBtnActive]}
                            onPress={() => onSelect(opt.value)}
                            activeOpacity={0.75}
                        >
                            <Text style={[styles.optionText, active && styles.optionTextActive]}>
                                {opt.label}
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </View>
        </View>
    );

    return (
        <BaseInternalScreen
            title="Nova Tarefa"
            subtitle="Agendamento Operacional"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard style={styles.formCard}>
                <AgroInput
                    label="Título da Tarefa *"
                    icon="create-outline"
                    value={titulo}
                    onChangeText={setTitulo}
                    placeholder="Ex: Pulverizar Soja"
                />

                <AgroInput
                    label="Descrição"
                    icon="document-text-outline"
                    value={descricao}
                    onChangeText={setDescricao}
                    placeholder="Instruções adicionais..."
                    multiline
                />

                <AgroInput
                    label="Data Agendada (YYYY-MM-DD)"
                    icon="calendar-outline"
                    value={dataAgendada}
                    onChangeText={setDataAgendada}
                    placeholder="Ex: 2026-06-10"
                />

                {renderOptionSelector(
                    'Tipo de Tarefa',
                    [
                        { label: 'Visita Técnica', value: 'VISITA_TECNICA' },
                        { label: 'Operação', value: 'OPERACAO_CAMPO' },
                        { label: 'Manutenção', value: 'MANUTENCAO' },
                    ],
                    tipo,
                    setTipo
                )}

                {renderOptionSelector(
                    'Prioridade',
                    [
                        { label: 'Baixa', value: 'BAIXA' },
                        { label: 'Média', value: 'MEDIA' },
                        { label: 'Alta', value: 'ALTA' },
                        { label: 'Urgente', value: 'URGENTE' },
                    ],
                    prioridade,
                    setPrioridade
                )}

                <View style={styles.inputGroup}>
                    <Text style={styles.label}>Vincular à Fazenda (Opcional)</Text>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontalRow}>
                        <TouchableOpacity
                            style={[styles.optionBtn, !selectedFazenda && styles.optionBtnActive]}
                            onPress={() => setSelectedFazenda(null)}
                        >
                            <Text style={[styles.optionText, !selectedFazenda && styles.optionTextActive]}>
                                Nenhuma
                            </Text>
                        </TouchableOpacity>
                        {fazendas.map((f) => (
                            <TouchableOpacity
                                key={f.id}
                                style={[styles.optionBtn, selectedFazenda === f.id && styles.optionBtnActive]}
                                onPress={() => setSelectedFazenda(f.id)}
                            >
                                <Text style={[styles.optionText, selectedFazenda === f.id && styles.optionTextActive]}>
                                    {f.nome}
                                </Text>
                            </TouchableOpacity>
                        ))}
                    </ScrollView>
                </View>

                <AgroButton
                    title="Salvar Tarefa"
                    icon="checkmark-circle-outline"
                    onPress={handleSave}
                    loading={saving}
                    style={styles.saveBtn}
                />
            </AgroCard>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    formCard: {
        gap: 16,
    },
    inputGroup: {
        gap: 8,
    },
    label: {
        color: AGRO_COLORS.textLabel,
        fontSize: 13,
        fontWeight: '700',
    },
    optionsRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    horizontalRow: {
        flexDirection: 'row',
        gap: 8,
        paddingVertical: 2,
    },
    optionBtn: {
        minHeight: 44,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: AGRO_RADIUS.chip,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.border,
        justifyContent: 'center',
        alignItems: 'center',
    },
    optionBtnActive: {
        backgroundColor: AGRO_COLORS.primarySoftBg,
        borderColor: AGRO_COLORS.primary,
    },
    optionText: {
        color: AGRO_COLORS.textMuted,
        fontSize: 13,
        fontWeight: '700',
    },
    optionTextActive: {
        color: AGRO_COLORS.primary,
    },
    saveBtn: {
        marginTop: 6,
    },
});
