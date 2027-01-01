import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, ScrollView, TouchableOpacity, Alert, Share, RefreshControl } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { isProducerRole, isAgronomoRole } from '@agrogb/types';
import { useAuth } from '../context/AuthContext';
import { RecommendationService } from '../services/RecommendationService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

const getStatusStyle = (status, AGRO_COLORS) => {
    switch (status) {
        case 'APPLIED':
            return { bg: AGRO_COLORS.primarySoftBadge, text: AGRO_COLORS.primary, label: 'APLICADO', variant: 'accent' };
        case 'CANCELLED':
            return { bg: AGRO_COLORS.dangerBg, text: AGRO_COLORS.danger, label: 'RECUSADO', variant: 'danger' };
        default:
            return { bg: AGRO_COLORS.amberSoft, text: AGRO_COLORS.amberDark, label: 'PENDENTE', variant: 'amber' };
    }
};

export default function RecommendationsListScreen({ navigation, isTabbed }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { user, role } = useAuth();
    const [recommendations, setRecommendations] = useState([]);
    const [loading, setLoading] = useState(false);
    const [refreshing, setRefreshing] = useState(false);
    const [expandedId, setExpandedId] = useState(null);

    const isAgro = isAgronomoRole(role);
    const isProd = isProducerRole(role);

    const loadRecommendations = useCallback(async () => {
        setLoading(true);
        try {
            const data = await RecommendationService.getRecommendations(user?.uuid || user?.id, role);
            setRecommendations(data || []);
        } catch (e) {
            console.log(e);
        } finally {
            setLoading(false);
        }
    }, [user, role]);

    useEffect(() => {
        loadRecommendations();
    }, [loadRecommendations]);

    const handleRefresh = async () => {
        setRefreshing(true);
        try {
            const data = await RecommendationService.getRecommendations(user?.uuid || user?.id, role);
            setRecommendations(data || []);
        } catch (e) {
            console.log(e);
        } finally {
            setRefreshing(false);
        }
    };

    const toggleExpand = (id) => {
        setExpandedId(expandedId === id ? null : id);
    };

    const handleUpdateStatus = (uuid, newStatus) => {
        const title = newStatus === 'APPLIED' ? 'Confirmar Aplicação' : 'Recusar Prescrição';
        const msg =
            newStatus === 'APPLIED'
                ? 'Deseja marcar essa adubação como aplicada na lavoura agora? Isso atualizará o histórico de atividades.'
                : 'Deseja realmente recusar essa recomendação?';

        Alert.alert(title, msg, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Sim, Confirmar',
                onPress: async () => {
                    try {
                        const res = await RecommendationService.updateRecommendationStatus(uuid, newStatus);
                        if (res.success) {
                            Alert.alert(
                                'Sucesso!',
                                newStatus === 'APPLIED'
                                    ? 'Aplicação registrada no histórico como dentro do plano e enviada ao agrônomo.'
                                    : 'Prescrição marcada como RECUSADA.'
                            );
                            loadRecommendations();
                        } else {
                            Alert.alert('Erro', res.error || 'Não foi possível atualizar.');
                        }
                    } catch {
                        Alert.alert('Erro', 'Falha ao processar.');
                    }
                },
            },
        ]);
    };

    const handleShare = async (item) => {
        try {
            const dateStr = new Date(item.last_updated).toLocaleDateString('pt-BR');
            const tipoLabel = item.application_type || item.recipe_type || 'Técnica';
            const notesText = item.notes || item.description || '';
            let recipeLines = '';
            if (Array.isArray(item.recipe_data)) {
                item.recipe_data.forEach((r, idx) => {
                    const pName = r.product || r.name || r.produto || 'Insumo';
                    recipeLines += `• *Insumo #${idx + 1}:* ${pName} — ${r.dosage || 'Conforme receita'} ${r.unit || ''}\n`;
                });
            }

            const message =
                `🌱 *AgroGB — Receita e Prescrição Técnica*\n\n` +
                `👤 *Agrônomo:* ${item.agronomist_name || 'Técnico'}\n` +
                `🌾 *Cliente:* ${item.client_name || 'Produtor'}\n` +
                `📅 *Data Emissão:* ${dateStr}\n` +
                `🧪 *Método:* ${tipoLabel}\n\n` +
                `⚡ *RECEITUÁRIO:*\n${recipeLines}\n` +
                `📝 *Observações:* ${notesText || 'Nenhuma.'}\n\n` +
                `_Gerado automaticamente pelo aplicativo AgroGB._`;

            await Share.share({ message });
        } catch (e) {
            console.log(e);
        }
    };

    const listBody = (
        <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={handleRefresh} colors={[AGRO_COLORS.primary]} />
            }
        >
            {recommendations.length === 0 ? (
                <AgroStateView
                    state="empty"
                    title="Nenhuma recomendação"
                    description={
                        isAgro
                            ? 'Crie sua primeira prescrição técnica clicando no botão abaixo.'
                            : 'Aguarde seu agrônomo vinculado enviar as primeiras prescrições técnicas.'
                    }
                />
            ) : (
                recommendations.map((item) => {
                    const isExpanded = expandedId === item.uuid;
                    const status = getStatusStyle(item.status, AGRO_COLORS);
                    const dateStr = item.last_updated ? new Date(item.last_updated).toLocaleDateString('pt-BR') : '--';

                    return (
                        <AgroCard key={item.uuid} variant={status.variant} style={styles.itemCard}>
                            <TouchableOpacity
                                activeOpacity={0.85}
                                onPress={() => toggleExpand(item.uuid)}
                                style={styles.cardHeader}
                            >
                                <View style={styles.headerLeft}>
                                    <Text style={styles.cardTitle}>
                                        {item.title || `Prescrição ${item.application_type || item.recipe_type || 'Técnica'}`}
                                    </Text>
                                    <Text style={styles.cardMeta}>
                                        {isAgro
                                            ? `Destinatário: ${item.client_name || 'Produtor vinculado'}`
                                            : `Emitido por: ${item.agronomist_name || 'Agrônomo'}`}
                                    </Text>
                                    <Text style={styles.cardDate}>Emissão: {dateStr}</Text>
                                </View>

                                <View style={styles.headerRight}>
                                    <View style={[styles.badge, { backgroundColor: status.bg }]}>
                                        <Text style={[styles.badgeText, { color: status.text }]}>{status.label}</Text>
                                    </View>
                                    <Ionicons
                                        name={isExpanded ? 'chevron-up' : 'chevron-down'}
                                        size={20}
                                        color={AGRO_COLORS.textMuted}
                                    />
                                </View>
                            </TouchableOpacity>

                            {isExpanded ? (
                                <View style={styles.expandedContent}>
                                    <View style={styles.divider} />
                                    <Text style={styles.gridTitle}>FÓRMULA / PRESCRIÇÃO</Text>

                                    <View style={styles.grid}>
                                        <View style={styles.gridHeader}>
                                            <Text style={[styles.gridCol, styles.col3]}>PRODUTO</Text>
                                            <Text style={[styles.gridCol, styles.col1, styles.alignRight]}>DOSE</Text>
                                            <Text style={[styles.gridCol, styles.col1, styles.alignCenter]}>UNID.</Text>
                                        </View>
                                        {Array.isArray(item.recipe_data) &&
                                            item.recipe_data.map((r, i) => (
                                                <View key={i} style={styles.gridRow}>
                                                    <Text style={[styles.gridText, styles.col3]}>
                                                        {r.product || r.name || r.produto || 'Insumo'}
                                                    </Text>
                                                    <Text style={[styles.gridText, styles.col1, styles.alignRight, styles.bold]}>
                                                        {r.dosage || '—'}
                                                    </Text>
                                                    <Text
                                                        style={[
                                                            styles.gridText,
                                                            styles.col1,
                                                            styles.alignCenter,
                                                            { color: AGRO_COLORS.primary, fontWeight: '800' },
                                                        ]}
                                                    >
                                                        {r.unit || ''}
                                                    </Text>
                                                </View>
                                            ))}
                                    </View>

                                    {(item.notes || item.description) ? (
                                        <View style={styles.notesContainer}>
                                            <Text style={styles.notesTitle}>Instruções Técnicas</Text>
                                            <Text style={styles.notesText}>{item.notes || item.description}</Text>
                                        </View>
                                    ) : null}

                                    <View style={styles.actionsRow}>
                                        <AgroButton
                                            title="Enviar"
                                            variant="secondary"
                                            icon="logo-whatsapp"
                                            onPress={() => handleShare(item)}
                                            style={styles.smallBtn}
                                        />
                                        {isProd && item.status === 'PENDING' ? (
                                            <>
                                                <AgroButton
                                                    title="Aplicar"
                                                    icon="checkmark-circle-outline"
                                                    onPress={() => handleUpdateStatus(item.uuid, 'APPLIED')}
                                                    style={styles.smallBtn}
                                                />
                                                <AgroButton
                                                    title="Recusar"
                                                    variant="danger"
                                                    onPress={() => handleUpdateStatus(item.uuid, 'CANCELLED')}
                                                    style={styles.smallBtn}
                                                />
                                            </>
                                        ) : null}
                                    </View>
                                </View>
                            ) : null}
                        </AgroCard>
                    );
                })
            )}
        </ScrollView>
    );

    if (isTabbed) {
        return <View style={styles.tabbedRoot}>{listBody}</View>;
    }

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Receitas e Prescrições"
                subtitle="Adubação, gotejo e aplicação foliar"
                roleLabel={isAgro ? 'Agrônomo' : 'Produtor'}
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading && recommendations.length === 0 ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                {listBody}
            </BaseInternalScreen>

            {isAgro ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Nova prescrição"
                    style={[styles.fab, AGRO_SHADOWS.floating]}
                    onPress={() => navigation.navigate('CreateRecommendation')}
                >
                    <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    tabbedRoot: { flex: 1, backgroundColor: AGRO_COLORS.background, paddingHorizontal: 18 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    scroll: { paddingBottom: 100, gap: 12 },
    itemCard: { padding: 14 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    headerLeft: { flex: 1, gap: 3 },
    headerRight: { alignItems: 'flex-end', gap: 6 },
    cardTitle: { fontSize: 15.5, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    cardMeta: { fontSize: 12.5, color: AGRO_COLORS.textSecondary, fontWeight: '600' },
    cardDate: { fontSize: 11, color: AGRO_COLORS.textMuted },
    badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: AGRO_RADIUS.pill },
    badgeText: { fontSize: 10, fontWeight: '800' },
    expandedContent: { marginTop: 12, gap: 10 },
    divider: { height: 1, backgroundColor: AGRO_COLORS.divider },
    gridTitle: { fontSize: 10.5, fontWeight: '800', color: AGRO_COLORS.textMuted, letterSpacing: 0.6 },
    grid: {
        backgroundColor: AGRO_COLORS.background,
        borderRadius: AGRO_RADIUS.input,
        padding: 12,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        gap: 8,
    },
    gridHeader: { flexDirection: 'row', borderBottomWidth: 1, borderColor: AGRO_COLORS.border, paddingBottom: 6 },
    gridCol: { fontSize: 10, fontWeight: '800', color: AGRO_COLORS.textMuted },
    gridRow: { flexDirection: 'row', alignItems: 'center' },
    gridText: { fontSize: 12.5, color: AGRO_COLORS.textPrimary, fontWeight: '600' },
    col3: { flex: 3 },
    col1: { flex: 1 },
    alignRight: { textAlign: 'right' },
    alignCenter: { textAlign: 'center' },
    bold: { fontWeight: '800' },
    notesContainer: {
        backgroundColor: AGRO_COLORS.primarySoftBg,
        borderRadius: AGRO_RADIUS.input,
        padding: 12,
        borderLeftWidth: 3,
        borderLeftColor: AGRO_COLORS.primary,
    },
    notesTitle: { fontSize: 11.5, fontWeight: '800', color: AGRO_COLORS.primaryDarkText },
    notesText: { fontSize: 12.5, color: AGRO_COLORS.primaryDarkText, lineHeight: 18, marginTop: 3 },
    actionsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
    smallBtn: { flex: 1, minHeight: 42, paddingVertical: 8, paddingHorizontal: 10 },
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
