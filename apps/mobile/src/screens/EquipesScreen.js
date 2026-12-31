import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Modal, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { v4 as uuidv4 } from 'uuid';
import { useFocusEffect } from '@react-navigation/native';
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

export default function EquipesScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [equipe, setEquipe] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [form, setForm] = useState({ nome: '', cargo: 'OPERADOR', documento: '' });
    const [editItem, setEditItem] = useState(null);
    const [selectedItemActions, setSelectedItemActions] = useState(null);

    const resetForm = () => {
        setEditItem(null);
        setForm({ nome: '', cargo: 'OPERADOR', documento: '' });
    };

    const handleEdit = (item) => {
        setEditItem(item);
        setForm({ nome: item.nome, cargo: item.cargo, documento: item.documento || '' });
        setModalVisible(true);
    };

    const loadData = useCallback(async () => {
        try {
            const res = await executeQuery('SELECT * FROM equipes WHERE is_deleted = 0 ORDER BY nome ASC');
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
            setEquipe(rows);
        } catch (e) {
            console.error('[EquipesScreen] Erro ao carregar equipes:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const handleSave = async () => {
        if (!form.nome.trim()) return Alert.alert('Aviso', 'Nome é obrigatório');
        try {
            const now = new Date().toISOString();
            if (editItem) {
                await executeQuery(
                    'UPDATE equipes SET nome = ?, cargo = ?, documento = ?, last_updated = ? WHERE uuid = ?',
                    [form.nome.trim().toUpperCase(), form.cargo, form.documento.trim(), now, editItem.uuid]
                );
                Alert.alert('Sucesso', 'Colaborador atualizado!');
            } else {
                await executeQuery(
                    'INSERT INTO equipes (uuid, nome, cargo, documento, last_updated) VALUES (?, ?, ?, ?, ?)',
                    [uuidv4(), form.nome.trim().toUpperCase(), form.cargo, form.documento.trim(), now]
                );
                Alert.alert('Sucesso', 'Colaborador cadastrado!');
            }
            setModalVisible(false);
            resetForm();
            loadData();
        } catch (e) {
            Alert.alert('Erro', 'Falha ao salvar colaborador');
        }
    };

    const handleDelete = (item) => {
        Alert.alert('Excluir Colaborador', `Deseja realmente remover o colaborador ${item.nome}?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Remover',
                style: 'destructive',
                onPress: async () => {
                    await executeQuery('UPDATE equipes SET is_deleted = 1 WHERE uuid = ?', [item.uuid]);
                    loadData();
                },
            },
        ]);
    };

    const renderItem = ({ item }) => {
        const isGerente = item.cargo === 'GERENTE';
        return (
            <TouchableOpacity
                activeOpacity={0.85}
                onPress={() => handleEdit(item)}
                onLongPress={() => setSelectedItemActions(item)}
            >
                <AgroCard variant={isGerente ? 'accent' : 'default'} style={styles.itemCard}>
                    <View style={styles.itemHeader}>
                        <View style={styles.avatar}>
                            <Text style={styles.avatarText}>
                                {(item.nome || '  ').substring(0, 2).toUpperCase()}
                            </Text>
                        </View>
                        <View style={styles.itemBody}>
                            <Text style={styles.itemName}>{item.nome || 'SEM NOME'}</Text>
                            <View style={styles.badgeRow}>
                                <View style={[styles.badge, isGerente && styles.badgeGerente]}>
                                    <Text style={[styles.badgeText, isGerente && styles.badgeTextGerente]}>
                                        {item.cargo}
                                    </Text>
                                </View>
                                {item.documento ? (
                                    <Text style={styles.docText}>{item.documento}</Text>
                                ) : null}
                            </View>
                        </View>
                        <Ionicons name="chevron-forward" size={20} color={AGRO_COLORS.textMuted} />
                    </View>
                </AgroCard>
            </TouchableOpacity>
        );
    };

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Gestão de Equipes"
                subtitle="Colaboradores e funções de campo"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={equipe}
                    renderItem={renderItem}
                    keyExtractor={(item) => item.uuid}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum colaborador cadastrado"
                            description="Cadastre gerentes, capatazes e operadores para organizar a equipe da fazenda."
                            actionLabel="Novo colaborador"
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
                accessibilityLabel="Adicionar colaborador"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => {
                    resetForm();
                    setModalVisible(true);
                }}
            >
                <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.overlay}>
                    <View style={styles.modal}>
                        <Text style={styles.modalTitle}>
                            {editItem ? 'Editar Colaborador' : 'Novo Colaborador'}
                        </Text>

                        <AgroInput
                            label="Nome completo"
                            placeholder="Ex: João Silva"
                            icon="person-outline"
                            value={form.nome}
                            onChangeText={(t) => setForm({ ...form, nome: t })}
                        />

                        <AgroInput
                            label="Documento (CPF/RG)"
                            placeholder="Opcional"
                            icon="card-outline"
                            value={form.documento}
                            onChangeText={(t) => setForm({ ...form, documento: t })}
                        />

                        <View style={styles.cargoSection}>
                            <Text style={styles.label}>Cargo / Nível</Text>
                            <View style={styles.cargoRow}>
                                {['GERENTE', 'CAPATAZ', 'OPERADOR'].map((c) => {
                                    const active = form.cargo === c;
                                    return (
                                        <TouchableOpacity
                                            key={c}
                                            style={[styles.cargoBtn, active && styles.cargoBtnActive]}
                                            onPress={() => setForm({ ...form, cargo: c })}
                                        >
                                            <Text style={[styles.cargoText, active && styles.cargoTextActive]}>
                                                {c}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.modalButtons}>
                            <AgroButton
                                title="Cancelar"
                                variant="secondary"
                                onPress={() => setModalVisible(false)}
                                style={styles.modalBtn}
                            />
                            <AgroButton
                                title={editItem ? 'Salvar' : 'Cadastrar'}
                                onPress={handleSave}
                                style={styles.modalBtn}
                            />
                        </View>
                    </View>
                </View>
            </Modal>

            <AgroOptionsModal
                visible={!!selectedItemActions}
                onClose={() => setSelectedItemActions(null)}
                title={selectedItemActions?.nome || ''}
                subtitle={selectedItemActions?.cargo || ''}
                onEdit={() => handleEdit(selectedItemActions)}
                onDelete={() => handleDelete(selectedItemActions)}
                editLabel="Editar Colaborador"
                deleteLabel="Excluir Colaborador"
            />
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: {
        flex: 1,
    },
    listWrap: {
        paddingTop: 10,
        paddingBottom: 0,
    },
    listContent: {
        paddingBottom: 100,
        gap: 12,
    },
    itemCard: {
        padding: 14,
    },
    itemHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    avatar: {
        width: 44,
        height: 44,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        borderWidth: 1.5,
        borderColor: AGRO_COLORS.primarySoftBorder,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarText: {
        color: AGRO_COLORS.primary,
        fontWeight: '800',
        fontSize: 15,
    },
    itemBody: {
        flex: 1,
    },
    itemName: {
        fontSize: 15,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
    },
    badgeRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        marginTop: 4,
    },
    badge: {
        paddingHorizontal: 9,
        paddingVertical: 3,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surfaceMuted,
    },
    badgeGerente: {
        backgroundColor: AGRO_COLORS.primarySoftBadge,
    },
    badgeText: {
        fontSize: 10.5,
        fontWeight: '800',
        color: AGRO_COLORS.textSecondary,
    },
    badgeTextGerente: {
        color: AGRO_COLORS.primary,
    },
    docText: {
        fontSize: 12,
        color: AGRO_COLORS.textMuted,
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
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(15,23,42,0.55)',
        justifyContent: 'center',
        padding: 20,
    },
    modal: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.sheet,
        padding: 22,
        gap: 14,
    },
    modalTitle: {
        fontSize: 18,
        fontWeight: '800',
        color: AGRO_COLORS.textPrimary,
        textAlign: 'center',
    },
    cargoSection: {
        gap: 8,
    },
    label: {
        fontSize: 13,
        fontWeight: '700',
        color: AGRO_COLORS.textLabel,
    },
    cargoRow: {
        flexDirection: 'row',
        gap: 8,
    },
    cargoBtn: {
        flex: 1,
        minHeight: 44,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: AGRO_RADIUS.input,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    cargoBtnActive: {
        backgroundColor: AGRO_COLORS.primary,
        borderColor: AGRO_COLORS.primary,
    },
    cargoText: {
        fontSize: 11.5,
        fontWeight: '800',
        color: AGRO_COLORS.textSecondary,
    },
    cargoTextActive: {
        color: AGRO_COLORS.textOnDark,
    },
    modalButtons: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 6,
    },
    modalBtn: {
        flex: 1,
    },
});
