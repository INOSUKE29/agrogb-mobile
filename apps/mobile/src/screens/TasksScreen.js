import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { executeQuery } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroStateView,
    AGRO_COLORS,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

const ALLOWED_CREATE_ROLES = new Set(['ADMIN', 'AGRONOMO', 'PRODUTOR', 'AGRICULTOR', 'CLIENTE']);

const formatRoleLabel = (rawRole) => {
    const normalized = String(rawRole || '').trim().toUpperCase();
    if (normalized === 'ADMIN' || normalized === 'ADM' || normalized === 'ADMINISTRADOR') return 'Administrador';
    if (normalized === 'AGRONOMO' || normalized === 'AGRÔNOMO') return 'Agrônomo';
    if (normalized === 'STAFF') return 'Equipe de Campo';
    return 'Produtor';
};

const getPriorityMeta = (prioridade) => {
    switch (prioridade) {
        case 'URGENTE':
            return { color: AGRO_COLORS.danger, variant: 'danger' };
        case 'ALTA':
            return { color: AGRO_COLORS.amberDark, variant: 'amber' };
        case 'BAIXA':
            return { color: AGRO_COLORS.info, variant: 'default' };
        default:
            return { color: AGRO_COLORS.primary, variant: 'accent' };
    }
};

const getIconForType = (tipo) => {
    switch (tipo) {
        case 'VISITA_TECNICA':
            return 'briefcase-outline';
        case 'MANUTENCAO':
            return 'build-outline';
        default:
            return 'leaf-outline';
    }
};

export default function TasksScreen({ navigation }) {
    const { role } = useAuth();
    const [tasks, setTasks] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('PENDENTE');

    const loadTasks = useCallback(async () => {
        try {
            const query = `
                SELECT t.*, f.nome as fazenda_nome, tal.nome as talhao_nome 
                FROM v2_tarefas t
                LEFT JOIN v2_fazendas f ON f.id = t.fazenda_id
                LEFT JOIN v2_talhoes tal ON tal.id = t.talhao_id
                WHERE t.status = ?
                ORDER BY t.data_agendada ASC
            `;
            const result = await executeQuery(query, [filter]);
            const loaded = [];
            for (let i = 0; i < result.rows.length; i++) {
                loaded.push(result.rows.item(i));
            }
            setTasks(loaded);
        } catch (error) {
            console.error('Erro ao buscar tarefas:', error);
        } finally {
            setLoading(false);
        }
    }, [filter]);

    useEffect(() => {
        loadTasks();
        const unsubscribe = navigation.addListener('focus', () => {
            loadTasks();
        });
        return unsubscribe;
    }, [navigation, loadTasks]);

    const toggleTaskStatus = async (task) => {
        const novoStatus = task.status === 'PENDENTE' ? 'CONCLUIDO' : 'PENDENTE';
        try {
            await executeQuery(
                `UPDATE v2_tarefas SET status = ?, updated_at = datetime('now'), sync_status = 0 WHERE id = ?`,
                [novoStatus, task.id]
            );
            loadTasks();
            if (novoStatus === 'CONCLUIDO') {
                Alert.alert('Sucesso!', 'Tarefa concluída com sucesso!');
            }
        } catch {
            Alert.alert('Erro', 'Não foi possível atualizar a tarefa.');
        }
    };

    const canCreate = ALLOWED_CREATE_ROLES.has(String(role || '').toUpperCase());

    const renderTaskCard = ({ item }) => {
        const meta = getPriorityMeta(item.prioridade);
        const isDone = item.status === 'CONCLUIDO';
        return (
            <AgroCard variant={meta.variant} style={styles.card}>
                <View style={styles.cardHeader}>
                    <View style={styles.badgeContainer}>
                        <Ionicons name={getIconForType(item.tipo)} size={14} color={AGRO_COLORS.primary} />
                        <Text style={styles.badgeText}>{(item.tipo || 'TAREFA').replace('_', ' ')}</Text>
                    </View>
                    <Text style={styles.dateText}>
                        {item.data_agendada ? new Date(item.data_agendada).toLocaleDateString('pt-BR') : 'Sem data'}
                    </Text>
                </View>

                <Text style={styles.title}>{item.titulo}</Text>
                {item.descricao ? <Text style={styles.description}>{item.descricao}</Text> : null}

                {item.fazenda_nome || item.talhao_nome ? (
                    <View style={styles.locationRow}>
                        <Ionicons name="location-outline" size={14} color={AGRO_COLORS.textMuted} />
                        <Text style={styles.locationText}>
                            {item.fazenda_nome || ''} {item.talhao_nome ? `• ${item.talhao_nome}` : ''}
                        </Text>
                    </View>
                ) : null}

                <View style={styles.footer}>
                    <Text style={[styles.priority, { color: meta.color }]}>{item.prioridade || 'NORMAL'}</Text>
                    <TouchableOpacity
                        style={[styles.checkBtn, isDone && styles.checkBtnDone]}
                        onPress={() => toggleTaskStatus(item)}
                    >
                        <Ionicons
                            name={isDone ? 'checkmark-circle' : 'ellipse-outline'}
                            size={20}
                            color={isDone ? AGRO_COLORS.primary : AGRO_COLORS.textSecondary}
                        />
                        <Text style={[styles.checkBtnText, isDone && styles.checkBtnTextDone]}>
                            {isDone ? 'Concluído' : 'Concluir'}
                        </Text>
                    </TouchableOpacity>
                </View>
            </AgroCard>
        );
    };

    const listHeader = (
        <View style={styles.tabs}>
            <TouchableOpacity
                style={[styles.tab, filter === 'PENDENTE' && styles.tabActive]}
                onPress={() => setFilter('PENDENTE')}
            >
                <Text style={[styles.tabText, filter === 'PENDENTE' && styles.tabTextActive]}>Pendentes</Text>
            </TouchableOpacity>
            <TouchableOpacity
                style={[styles.tab, filter === 'CONCLUIDO' && styles.tabActive]}
                onPress={() => setFilter('CONCLUIDO')}
            >
                <Text style={[styles.tabText, filter === 'CONCLUIDO' && styles.tabTextActive]}>Concluídas</Text>
            </TouchableOpacity>
        </View>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Visitas e Tarefas"
                subtitle="Agenda operacional de campo"
                roleLabel={formatRoleLabel(role)}
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={tasks}
                    keyExtractor={(item) => String(item.id || item.uuid)}
                    ListHeaderComponent={listHeader}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    renderItem={renderTaskCard}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title={filter === 'PENDENTE' ? 'Nenhuma tarefa pendente' : 'Nenhuma tarefa concluída'}
                            description="Crie tarefas e visitas técnicas para acompanhar a rotina da fazenda."
                            actionLabel={canCreate ? 'Nova tarefa' : undefined}
                            onAction={canCreate ? () => navigation.navigate('TaskForm') : undefined}
                        />
                    }
                />
            </BaseInternalScreen>

            {canCreate ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Adicionar tarefa"
                    style={[styles.fab, AGRO_SHADOWS.floating]}
                    onPress={() => navigation.navigate('TaskForm')}
                >
                    <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    tabs: {
        flexDirection: 'row',
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: AGRO_RADIUS.md,
        padding: 4,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        marginBottom: 4,
    },
    tab: { flex: 1, paddingVertical: 10, alignItems: 'center', borderRadius: AGRO_RADIUS.sm },
    tabActive: { backgroundColor: AGRO_COLORS.primary },
    tabText: { fontSize: 13.5, fontWeight: '700', color: AGRO_COLORS.textSecondary },
    tabTextActive: { color: AGRO_COLORS.textOnDark },
    card: { gap: 8 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    badgeContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: AGRO_COLORS.primarySoftBg,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: AGRO_RADIUS.pill,
    },
    badgeText: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.primary },
    dateText: { fontSize: 12, color: AGRO_COLORS.textMuted, fontWeight: '600' },
    title: { fontSize: 16, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    description: { fontSize: 13.5, color: AGRO_COLORS.textSecondary, lineHeight: 19 },
    locationRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    locationText: { fontSize: 12, color: AGRO_COLORS.textMuted },
    footer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderTopWidth: 1,
        borderTopColor: AGRO_COLORS.divider,
        paddingTop: 10,
        marginTop: 4,
    },
    priority: { fontSize: 11.5, fontWeight: '800' },
    checkBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        paddingHorizontal: 12,
        paddingVertical: 7,
        borderRadius: AGRO_RADIUS.pill,
    },
    checkBtnDone: { backgroundColor: AGRO_COLORS.primarySoftBg },
    checkBtnText: { fontSize: 12.5, fontWeight: '700', color: AGRO_COLORS.textSecondary },
    checkBtnTextDone: { color: AGRO_COLORS.primary },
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
});
