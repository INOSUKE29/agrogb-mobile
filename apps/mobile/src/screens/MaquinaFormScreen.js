import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { v4 as uuidv4 } from 'uuid';
import { insertMaquina, updateMaquinaRevisao } from '../database/database';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { showToast } from '../components/ui/Toast';
import {
    BaseInternalScreen,
    AgroCard,
    AgroInput,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

const TIPOS = [
    { id: 'TRATOR', label: 'Trator', icon: 'tractor' },
    { id: 'CAMINHAO', label: 'Caminhão', icon: 'truck-outline' },
    { id: 'IMPLEMENTO', label: 'Implemento', icon: 'tools' },
    { id: 'OUTRO', label: 'Outro', icon: 'car-outline' },
];

export default function MaquinaFormScreen({ navigation, route }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const editItem = route.params?.editItem;

    const [nome, setNome] = useState('');
    const [tipo, setTipo] = useState('TRATOR');
    const [placa, setPlaca] = useState('');
    const [horimetro, setHorimetro] = useState('');
    const [revisao, setRevisao] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (editItem) {
            setNome(editItem.nome);
            setTipo(editItem.tipo || 'TRATOR');
            setPlaca(editItem.placa || '');
            setHorimetro(editItem.horimetro_atual?.toString() || '0');
            setRevisao(editItem.intervalo_revisao?.toString() || '250');
        }
    }, [editItem]);

    const handleSave = async () => {
        if (!nome.trim()) {
            return Alert.alert('Atenção', 'O nome da máquina é obrigatório.');
        }

        const hNum = parseFloat(horimetro) || 0;
        const rNum = parseFloat(revisao) || 0;

        setSaving(true);
        try {
            if (editItem) {
                await updateMaquinaRevisao(editItem.uuid, hNum, rNum);
                showToast('Máquina atualizada!');
            } else {
                await insertMaquina({
                    uuid: uuidv4(),
                    nome: nome.toUpperCase(),
                    tipo: tipo,
                    placa: placa.toUpperCase(),
                    horimetro_atual: hNum,
                    intervalo_revisao: rNum,
                    local_atual: 'Base Principal',
                    consumo: '0 L/h',
                });
                showToast('Máquina cadastrada com sucesso!');
            }
            navigation.goBack();
        } catch {
            Alert.alert('Erro', 'Não foi possível salvar a máquina.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <BaseInternalScreen
            title={editItem ? 'Editar Máquina' : 'Nova Máquina'}
            subtitle="Cadastro de Frota"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard style={styles.formCard}>
                <AgroInput
                    label="Nome / Identificação *"
                    icon="pencil-outline"
                    placeholder="Ex: TRATOR JOHN DEERE 6125"
                    value={nome}
                    onChangeText={setNome}
                />

                <View style={styles.sectionBlock}>
                    <Text style={styles.label}>Tipo de Veículo</Text>
                    <View style={styles.tipoGrid}>
                        {TIPOS.map((t) => {
                            const isActive = tipo === t.id;
                            return (
                                <TouchableOpacity
                                    key={t.id}
                                    style={[
                                        styles.tipoItem,
                                        isActive && styles.tipoItemActive,
                                    ]}
                                    onPress={() => setTipo(t.id)}
                                    activeOpacity={0.75}
                                >
                                    {isActive && (
                                        <View style={styles.activeBadge}>
                                            <Ionicons name="checkmark-circle" size={18} color={AGRO_COLORS.primary} />
                                        </View>
                                    )}
                                    <View style={[styles.iconWrapper, isActive && styles.iconWrapperActive]}>
                                        <MaterialCommunityIcons
                                            name={t.icon}
                                            size={30}
                                            color={isActive ? AGRO_COLORS.primary : AGRO_COLORS.textMuted}
                                        />
                                    </View>
                                    <Text style={[styles.tipoLabel, isActive && styles.tipoLabelActive]}>
                                        {t.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                <AgroInput
                    label="Placa / Chassi (Opcional)"
                    icon="barcode-outline"
                    placeholder="ABC-1234"
                    value={placa}
                    onChangeText={setPlaca}
                    autoCapitalize="characters"
                />

                <View style={styles.row}>
                    <View style={styles.col}>
                        <AgroInput
                            label="Horímetro / KM"
                            icon="speedometer-outline"
                            placeholder="0"
                            value={horimetro}
                            onChangeText={setHorimetro}
                            keyboardType="numeric"
                        />
                    </View>
                    <View style={styles.col}>
                        <AgroInput
                            label="Revisão (h/km)"
                            icon="build-outline"
                            placeholder="250"
                            value={revisao}
                            onChangeText={setRevisao}
                            keyboardType="numeric"
                        />
                    </View>
                </View>

                <AgroButton
                    title={editItem ? 'Salvar Alterações' : 'Cadastrar Máquina'}
                    icon="checkmark-circle-outline"
                    onPress={handleSave}
                    loading={saving}
                    style={styles.submitBtn}
                />
            </AgroCard>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    formCard: {
        gap: 16,
    },
    sectionBlock: {
        gap: 8,
    },
    label: {
        fontSize: 13,
        fontWeight: '700',
        color: AGRO_COLORS.textLabel,
    },
    tipoGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'space-between',
        gap: 10,
    },
    tipoItem: {
        width: '48%',
        backgroundColor: AGRO_COLORS.background,
        paddingVertical: 16,
        borderRadius: AGRO_RADIUS.card,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.border,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        position: 'relative',
        minHeight: 112,
    },
    tipoItemActive: {
        borderColor: AGRO_COLORS.primary,
        backgroundColor: AGRO_COLORS.primarySoftBg,
    },
    activeBadge: {
        position: 'absolute',
        top: 8,
        right: 10,
    },
    iconWrapper: {
        width: 50,
        height: 50,
        borderRadius: 25,
        backgroundColor: AGRO_COLORS.surface,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    iconWrapperActive: {
        borderColor: AGRO_COLORS.primarySoftBorder,
    },
    tipoLabel: {
        fontSize: 14,
        fontWeight: '700',
        color: AGRO_COLORS.textMuted,
    },
    tipoLabelActive: {
        color: AGRO_COLORS.primary,
    },
    row: {
        flexDirection: 'row',
        gap: 12,
    },
    col: {
        flex: 1,
    },
    submitBtn: {
        marginTop: 8,
    },
});
