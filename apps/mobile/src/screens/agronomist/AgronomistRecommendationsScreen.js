import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from '../../services/supabaseClient';
import { useAuth } from '../../context/AuthContext';
import {
    BaseInternalScreen,
    AgroAddButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

const TABS = [
    { key: 'Aprovadas', label: 'Aprovadas' },
    { key: 'Enviadas', label: 'Enviadas' },
    { key: 'Rascunhos', label: 'Rascunhos' },
    { key: 'Recusadas', label: 'Recusadas' },
];

export default function AgronomistRecommendationsScreen({ route, navigation }) {
    const { clientId, clientName } = route?.params || {};
    const { user } = useAuth();
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const [activeTab, setActiveTab] = useState('Aprovadas');
    const [recommendations, setRecommendations] = useState([]);
    const [loading, setLoading] = useState(true);

    const fetchRecommendations = useCallback(async () => {
        try {
            setLoading(true);
            let query = supabase
                .from('recommendations')
                .select('*')
                .order('created_at', { ascending: false });

            if (clientId) {
                query = query.eq('client_id', clientId);
            } else if (user?.id) {
                query = query.eq('agronomist_id', user.id);
            }

            const { data, error } = await query;
            if (error) throw error;

            const mapped = (data || []).map((r) => ({
                id: r.id ? String(r.id).substring(0, 6).toUpperCase() : '------',
                full_id: r.id,
                status:
                    r.status === 'PENDING'
                        ? 'Pendente'
                        : r.status === 'APPLIED'
                            ? 'Aplicada'
                            : r.status === 'APPROVED'
                                ? 'Aprovada'
                                : r.status === 'DRAFT'
                                    ? 'Rascunho'
                                    : 'Rejeitada',
                farm: clientName || 'Produtor vinculado',
                culture: r.title || `Prescrição ${r.application_type || 'Técnica'}`,
                subtitle: r.notes || r.application_type || 'Recomendação técnica',
                date: r.created_at ? new Date(r.created_at).toLocaleDateString('pt-BR') : '',
                type:
                    r.status === 'DRAFT'
                        ? 'Rascunhos'
                        : r.status === 'APPROVED' || r.status === 'APPLIED'
                            ? 'Aprovadas'
                            : r.status === 'CANCELLED' || r.status === 'REJECTED'
                                ? 'Recusadas'
                                : 'Enviadas',
                raw: r,
            }));
            setRecommendations(mapped);
        } catch (error) {
            console.log('Error fetching recommendations:', error);
            setRecommendations([]);
        } finally {
            setLoading(false);
        }
    }, [clientId, clientName, user?.id]);

    useEffect(() => {
        fetchRecommendations();
    }, [fetchRecommendations]);

    const counts = useMemo(() => {
        const c = { Aprovadas: 0, Enviadas: 0, Rascunhos: 0, Recusadas: 0 };
        recommendations.forEach((r) => {
            if (c[r.type] !== undefined) c[r.type] += 1;
        });
        return c;
    }, [recommendations]);

    const getStatusStyle = (status) => {
        switch (status) {
            case 'Pendente':
                return { color: AGRO_COLORS.amberDark || AGRO_COLORS.warning, bg: AGRO_COLORS.amberSoft || 'rgba(245,158,11,0.15)' };
            case 'Aplicada':
            case 'Aprovada':
                return { color: AGRO_COLORS.primary, bg: AGRO_COLORS.primarySoftBg };
            case 'Rejeitada':
                return { color: AGRO_COLORS.danger, bg: AGRO_COLORS.dangerBg };
            default:
                return { color: AGRO_COLORS.textSecondary, bg: AGRO_COLORS.surfaceMuted || AGRO_COLORS.border };
        }
    };

    const filtered = recommendations.filter((r) => r.type === activeTab);

    return (
        <BaseInternalScreen
            title="Recomendações"
            subtitle={`${clientName || 'Todos os clientes'} • Por cliente`}
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            state={loading ? 'loading' : 'success'}
            scrollable
            rightSlot={
                <TouchableOpacity
                    onPress={fetchRecommendations}
                    style={styles.refreshBtn}
                    accessibilityLabel="Atualizar recomendações"
                >
                    <Ionicons name="refresh" size={18} color="#FFFFFF" />
                </TouchableOpacity>
            }
        >
            <AgroAddButton
                title="Nova recomendação"
                onPress={() => navigation.navigate('CreateRecommendation', { clientId, clientName })}
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabsRow}>
                {TABS.map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                        <TouchableOpacity
                            key={tab.key}
                            style={[styles.tabPill, active && styles.tabPillActive]}
                            onPress={() => setActiveTab(tab.key)}
                        >
                            <Text style={[styles.tabText, active && styles.tabTextActive]}>
                                {tab.label} ({counts[tab.key] || 0})
                            </Text>
                        </TouchableOpacity>
                    );
                })}
            </ScrollView>

            {filtered.length === 0 ? (
                <AgroStateView
                    state="empty"
                    title="Nenhuma recomendação nesta aba"
                    description="Toque em nova recomendação para emitir uma prescrição técnica ao produtor."
                    actionLabel="Nova recomendação"
                    onAction={() => navigation.navigate('CreateRecommendation', { clientId, clientName })}
                />
            ) : (
                <View style={styles.list}>
                    {filtered.map((item) => {
                        const statusCfg = getStatusStyle(item.status);
                        const isApproved = item.type === 'Aprovadas';
                        return (
                            <TouchableOpacity
                                key={item.full_id}
                                style={[styles.card, isApproved && styles.cardAccent]}
                                activeOpacity={0.78}
                                onPress={() =>
                                    navigation.navigate('RecommendationDetail', {
                                        recommendation: item.raw,
                                        clientName: item.farm,
                                    })
                                }
                            >
                                <View style={styles.cardTop}>
                                    <Text style={styles.cardEyebrow}>
                                        {item.date || 'Sem data'} • {item.farm}
                                    </Text>
                                    <View style={[styles.badge, { backgroundColor: statusCfg.bg }]}>
                                        <Text style={[styles.badgeText, { color: statusCfg.color }]}>
                                            {item.status}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.cardTitle}>{item.culture}</Text>
                                <Text style={styles.cardSub} numberOfLines={2}>
                                    {item.subtitle}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </View>
            )}
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        refreshBtn: {
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        tabsRow: {
            gap: 8,
            paddingVertical: 2,
        },
        tabPill: {
            minHeight: 40,
            paddingHorizontal: 14,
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
        tabText: {
            fontSize: 12,
            fontWeight: '700',
            color: colors.textSecondary,
        },
        tabTextActive: {
            color: colors.textOnPrimary || '#FFFFFF',
            fontWeight: '800',
        },
        list: {
            gap: 12,
        },
        card: {
            backgroundColor: colors.surface,
            borderRadius: AGRO_RADIUS.card,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 16,
            gap: 6,
        },
        cardAccent: {
            borderLeftWidth: 4,
            borderLeftColor: colors.primary,
        },
        cardTop: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
        },
        cardEyebrow: {
            flex: 1,
            fontSize: 12,
            fontWeight: '700',
            color: colors.primary,
        },
        badge: {
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: AGRO_RADIUS.pill,
        },
        badgeText: {
            fontSize: 11,
            fontWeight: '800',
        },
        cardTitle: {
            color: colors.textPrimary,
            fontSize: 16,
            fontWeight: '800',
        },
        cardSub: {
            color: colors.textSecondary,
            fontSize: 13,
            lineHeight: 19,
        },
    });
