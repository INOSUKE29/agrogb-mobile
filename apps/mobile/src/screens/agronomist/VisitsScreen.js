import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Ionicons } from '@expo/vector-icons';
import { TechnicalVisitService } from '../../services/TechnicalVisitService';
import { useAuth } from '../../context/AuthContext';
import {
    BaseInternalScreen,
    AgroAddButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

export default function VisitsScreen({ navigation }) {
    const { user } = useAuth();
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const [visits, setVisits] = useState([]);
    const [activeTab, setActiveTab] = useState('futuras');

    const loadVisits = useCallback(async () => {
        const rows = await TechnicalVisitService.listVisits(user?.id || null);
        setVisits(
            rows.map((v) => ({
                id: v.uuid,
                uuid: v.uuid,
                date: v.visit_date || '--/--',
                time: v.visit_time || 'Horário não informado',
                client: v.client_name || 'Produtor',
                farm: v.farm_name || 'Propriedade',
                notes: v.notes || '',
                status: v.status || 'PENDENTE',
            }))
        );
    }, [user?.id]);

    useFocusEffect(
        useCallback(() => {
            loadVisits();
        }, [loadVisits])
    );

    const handleCompleteVisit = async (visitUuid) => {
        try {
            await TechnicalVisitService.completeVisit(visitUuid);
            await loadVisits();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Não foi possível concluir a visita.');
        }
    };

    const upcomingVisits = visits.filter((v) => v.status === 'PENDENTE');
    const doneVisits = visits.filter((v) => v.status === 'CONCLUIDA');
    const filteredVisits = activeTab === 'futuras' ? upcomingVisits : doneVisits;

    const renderVisit = ({ item }) => {
        const isPending = item.status === 'PENDENTE';
        return (
            <View style={[styles.card, isPending && styles.cardPending]}>
                <View style={styles.cardTopRow}>
                    <Text style={styles.dateTimeText}>
                        {item.date} • {item.time}
                    </Text>
                    <View style={[styles.statusBadge, isPending ? styles.statusPending : styles.statusDone]}>
                        <Text style={[styles.statusText, isPending ? styles.statusTextPending : styles.statusTextDone]}>
                            {isPending ? 'Pendente' : 'Concluída'}
                        </Text>
                    </View>
                </View>

                <Text style={styles.farmName}>{item.farm}</Text>
                <Text style={styles.clientName}>
                    <Ionicons name="person-outline" size={13} color={AGRO_COLORS.textSecondary} /> {item.client}
                </Text>
                {item.notes ? <Text style={styles.notesText}>{item.notes}</Text> : null}

                {isPending ? (
                    <View style={styles.cardFooter}>
                        <TouchableOpacity
                            style={styles.completeBtn}
                            onPress={() => handleCompleteVisit(item.uuid)}
                            activeOpacity={0.8}
                        >
                            <Ionicons name="checkmark-circle-outline" size={18} color={AGRO_COLORS.primary} />
                            <Text style={styles.completeBtnText}>Marcar como concluída</Text>
                        </TouchableOpacity>
                    </View>
                ) : null}
            </View>
        );
    };

    return (
        <BaseInternalScreen
            title="Agenda Técnica"
            subtitle="Visitas e vistorias em campo"
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable={false}
        >
            <AgroAddButton
                title="Agendar visita técnica"
                onPress={() => navigation.navigate('ScheduleVisitForm')}
            />

            <View style={styles.tabs}>
                <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'futuras' && styles.tabPillActive]}
                    onPress={() => setActiveTab('futuras')}
                >
                    <Text style={[styles.tabText, activeTab === 'futuras' && styles.tabTextActive]}>
                        Próximas ({upcomingVisits.length})
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'passadas' && styles.tabPillActive]}
                    onPress={() => setActiveTab('passadas')}
                >
                    <Text style={[styles.tabText, activeTab === 'passadas' && styles.tabTextActive]}>
                        Concluídas ({doneVisits.length})
                    </Text>
                </TouchableOpacity>
            </View>

            <FlatList
                data={filteredVisits}
                keyExtractor={(item) => item.id}
                initialNumToRender={8}
                maxToRenderPerBatch={10}
                windowSize={5}
                renderItem={renderVisit}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title="Nenhuma visita encontrada"
                        description="Toque em agendar visita técnica para organizar seu roteiro em campo."
                        actionLabel="Nova visita"
                        onAction={() => navigation.navigate('ScheduleVisitForm')}
                    />
                }
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        tabs: { flexDirection: 'row', gap: 10 },
        tabPill: {
            flex: 1,
            minHeight: 42,
            borderRadius: AGRO_RADIUS.pill,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
        },
        tabPillActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        tabText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
        tabTextActive: { color: colors.textOnPrimary || '#FFFFFF', fontWeight: '800' },
        listContent: { paddingBottom: 32, gap: 12 },
        card: {
            backgroundColor: colors.surface,
            borderRadius: AGRO_RADIUS.card,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 16,
            gap: 6,
        },
        cardPending: {
            borderColor: colors.amberBorder || colors.border,
            borderLeftWidth: 4,
            borderLeftColor: colors.amber || colors.warning,
        },
        cardTopRow: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
        },
        dateTimeText: {
            fontSize: 12,
            fontWeight: '800',
            color: colors.primary,
        },
        statusBadge: {
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: AGRO_RADIUS.pill,
        },
        statusPending: { backgroundColor: colors.amberSoft || 'rgba(217,119,6,0.14)' },
        statusDone: { backgroundColor: colors.primarySoftBg },
        statusText: { fontSize: 11, fontWeight: '800' },
        statusTextPending: { color: colors.amberDark || colors.warning },
        statusTextDone: { color: colors.primary },
        farmName: { fontSize: 16, fontWeight: '800', color: colors.textPrimary },
        clientName: { fontSize: 13, color: colors.textSecondary, fontWeight: '600' },
        notesText: { fontSize: 13, color: colors.textSecondary, lineHeight: 19, marginTop: 2 },
        cardFooter: {
            marginTop: 8,
            paddingTop: 10,
            borderTopWidth: 1,
            borderTopColor: colors.border,
        },
        completeBtn: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 6,
            minHeight: 40,
            borderRadius: 12,
            backgroundColor: colors.primarySoftBg,
            borderWidth: 1,
            borderColor: colors.primarySoftBorder,
        },
        completeBtnText: { fontSize: 13, fontWeight: '800', color: colors.primary },
    });
