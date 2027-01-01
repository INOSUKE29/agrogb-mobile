import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation, useFocusEffect } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { AgronomistService } from '../../services/AgronomistService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

const INITIAL_METRICS = {
    mesReferencia: '',
    clientesAtivos: 0,
    propriaFazendaVinculada: false,
    visitasRealizadasMes: 0,
    visitasPendentes: 0,
    receitasTotal: 0,
    receitasAplicadas: 0,
    receitasPendentes: 0,
    taxaAplicacao: 0,
    diagnosticosMes: 0,
    proximasVisitas: [],
    ultimasReceitas: [],
};

export default function ConsultorDashboardScreen() {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const navigation = useNavigation();
    const { user } = useAuth();

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [metrics, setMetrics] = useState(INITIAL_METRICS);

    const loadIndicators = useCallback(async () => {
        setLoading(true);
        setError(false);
        try {
            const data = await AgronomistService.getConsultantIndicators(user?.uuid || user?.id || null);
            setMetrics(data || INITIAL_METRICS);
        } catch (err) {
            console.error('[ConsultorDashboard] Erro ao carregar indicadores:', err);
            setError(true);
        } finally {
            setLoading(false);
        }
    }, [user?.uuid, user?.id]);

    useFocusEffect(
        useCallback(() => {
            loadIndicators();
        }, [loadIndicators])
    );

    const screenState = loading ? 'loading' : error ? 'error' : 'success';

    return (
        <BaseInternalScreen
            title="Indicadores do Consultor"
            subtitle={`Desempenho técnico em campo (${metrics.mesReferencia || 'Mês atual'})`}
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            state={screenState}
            stateTitle="Falha ao carregar indicadores"
            stateDescription="Não foi possível consolidar os dados técnicos locais."
            stateActionLabel="Tentar novamente"
            onStateAction={loadIndicators}
            rightSlot={
                <TouchableOpacity
                    onPress={loadIndicators}
                    style={styles.refreshBtn}
                    accessibilityLabel="Atualizar indicadores"
                >
                    <Ionicons name="refresh" size={20} color="#FFF" />
                </TouchableOpacity>
            }
            scrollable
        >
            {/* RESUMO DE ADESÃO TÉCNICA */}
            <AgroCard variant="accent" style={styles.heroCard}>
                <View style={styles.heroRow}>
                    <View style={styles.heroTextWrap}>
                        <Text style={styles.heroEyebrow}>TAXA DE APLICAÇÃO DE RECEITAS</Text>
                        <Text style={styles.heroValue}>{metrics.taxaAplicacao}%</Text>
                        <Text style={styles.heroSub}>
                            {metrics.receitasAplicadas} aplicadas de {metrics.receitasTotal} prescritas ({metrics.receitasPendentes} pendentes)
                        </Text>
                    </View>
                    <View style={styles.heroIconBox}>
                        <MaterialCommunityIcons name="chart-arc" size={34} color={AGRO_COLORS.primary} />
                    </View>
                </View>

                <View style={styles.progressTrack}>
                    <View
                        style={[
                            styles.progressFill,
                            { width: `${Math.min(100, Math.max(0, metrics.taxaAplicacao))}%` },
                        ]}
                    />
                </View>
            </AgroCard>

            {/* GRADE DE KPIs OPERACIONAIS (ZERO FINANCEIRO) */}
            <View style={styles.grid}>
                <AgroCard style={styles.kpiCard}>
                    <View style={[styles.kpiIcon, { backgroundColor: AGRO_COLORS.primarySoftBg }]}>
                        <Ionicons name="checkmark-done-outline" size={22} color={AGRO_COLORS.primary} />
                    </View>
                    <Text style={styles.kpiValue}>{metrics.visitasRealizadasMes}</Text>
                    <Text style={styles.kpiLabel}>Visitas Realizadas (Mês)</Text>
                </AgroCard>

                <AgroCard style={styles.kpiCard}>
                    <View style={[styles.kpiIcon, { backgroundColor: 'rgba(217, 119, 6, 0.12)' }]}>
                        <Ionicons name="time-outline" size={22} color={AGRO_COLORS.warning} />
                    </View>
                    <Text style={styles.kpiValue}>{metrics.visitasPendentes}</Text>
                    <Text style={styles.kpiLabel}>Visitas Pendentes</Text>
                </AgroCard>
            </View>

            <View style={styles.grid}>
                <AgroCard style={styles.kpiCard}>
                    <View style={[styles.kpiIcon, { backgroundColor: 'rgba(37, 99, 235, 0.12)' }]}>
                        <Ionicons name="people-outline" size={22} color="#2563EB" />
                    </View>
                    <Text style={styles.kpiValue}>{metrics.clientesAtivos}</Text>
                    <Text style={styles.kpiLabel}>
                        {metrics.propriaFazendaVinculada
                            ? 'Produtores (inclui própria fazenda)'
                            : 'Produtores Vinculados'}
                    </Text>
                </AgroCard>

                <AgroCard style={styles.kpiCard}>
                    <View style={[styles.kpiIcon, { backgroundColor: 'rgba(124, 58, 237, 0.12)' }]}>
                        <Ionicons name="bug-outline" size={22} color="#7C3AED" />
                    </View>
                    <Text style={styles.kpiValue}>{metrics.diagnosticosMes}</Text>
                    <Text style={styles.kpiLabel}>Diagnósticos (Mês)</Text>
                </AgroCard>
            </View>

            {/* PRÓXIMAS VISITAS TÉCNICAS */}
            <AgroCard style={styles.listCard}>
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>PRÓXIMAS VISITAS TÉCNICAS</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('ScheduleVisitForm')}>
                        <Text style={styles.sectionLink}>+ Agendar</Text>
                    </TouchableOpacity>
                </View>

                {metrics.proximasVisitas.length === 0 ? (
                    <Text style={styles.emptyText}>Nenhuma visita técnica pendente registrada.</Text>
                ) : (
                    metrics.proximasVisitas.map((visita, idx) => (
                        <View
                            key={visita.id || idx}
                            style={[
                                styles.listRow,
                                idx === metrics.proximasVisitas.length - 1 && styles.listRowLast,
                            ]}
                        >
                            <View style={styles.listRowLeft}>
                                <Text style={styles.listTitle}>{visita.titulo}</Text>
                                <Text style={styles.listSub}>
                                    {visita.data_agendada || 'Sem data definida'} • Prioridade {visita.prioridade || 'MÉDIA'}
                                </Text>
                            </View>
                            <View style={styles.badgePending}>
                                <Text style={styles.badgePendingText}>{visita.status || 'PENDENTE'}</Text>
                            </View>
                        </View>
                    ))
                )}
            </AgroCard>

            {/* ÚLTIMAS PRESCRIÇÕES */}
            <AgroCard style={styles.listCard}>
                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionTitle}>ÚLTIMAS PRESCRIÇÕES EMITIDAS</Text>
                    <TouchableOpacity onPress={() => navigation.navigate('CreateRecommendation')}>
                        <Text style={styles.sectionLink}>+ Nova</Text>
                    </TouchableOpacity>
                </View>

                {metrics.ultimasReceitas.length === 0 ? (
                    <Text style={styles.emptyText}>Nenhuma recomendação agronômica emitida ainda.</Text>
                ) : (
                    metrics.ultimasReceitas.map((rec, idx) => {
                        const isApplied = String(rec.status || '').toUpperCase() === 'APPLIED';
                        return (
                            <View
                                key={rec.uuid || idx}
                                style={[
                                    styles.listRow,
                                    idx === metrics.ultimasReceitas.length - 1 && styles.listRowLast,
                                ]}
                            >
                                <View style={styles.listRowLeft}>
                                    <Text style={styles.listTitle}>
                                        {rec.client_name || 'Produtor'} • {rec.recipe_type || 'GOTEJO'}
                                    </Text>
                                    <Text style={styles.listSub}>
                                        {rec.last_updated ? String(rec.last_updated).slice(0, 10) : 'Recente'}
                                    </Text>
                                </View>
                                <View style={isApplied ? styles.badgeDone : styles.badgePending}>
                                    <Text style={isApplied ? styles.badgeDoneText : styles.badgePendingText}>
                                        {isApplied ? 'APLICADA' : 'PENDENTE'}
                                    </Text>
                                </View>
                            </View>
                        );
                    })
                )}
            </AgroCard>

            {/* ATALHOS OPERACIONAIS */}
            <View style={styles.actionsRow}>
                <AgroButton
                    title="Nova Prescrição"
                    icon="document-text-outline"
                    onPress={() => navigation.navigate('CreateRecommendation')}
                    style={styles.actionBtn}
                />
                <AgroButton
                    title="Registrar Diagnóstico"
                    variant="secondary"
                    icon="medkit-outline"
                    onPress={() => navigation.navigate('Diagnosticos')}
                    style={styles.actionBtn}
                />
            </View>
        </BaseInternalScreen>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    refreshBtn: {
        width: 44,
        height: 44,
        borderRadius: 12,
        backgroundColor: 'rgba(255,255,255,0.16)',
        justifyContent: 'center',
        alignItems: 'center',
    },
    heroCard: {
        gap: 12,
    },
    heroRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    heroTextWrap: {
        flex: 1,
    },
    heroEyebrow: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
        letterSpacing: 0.8,
    },
    heroValue: {
        fontSize: 34,
        fontWeight: '900',
        color: AGRO_COLORS.textPrimary,
        marginVertical: 2,
    },
    heroSub: {
        fontSize: 13,
        color: AGRO_COLORS.textMuted,
        fontWeight: '600',
    },
    heroIconBox: {
        width: 56,
        height: 56,
        borderRadius: 16,
        backgroundColor: AGRO_COLORS.surface,
        borderWidth: 1,
        borderColor: AGRO_COLORS.primarySoftBorder,
        justifyContent: 'center',
        alignItems: 'center',
    },
    progressTrack: {
        height: 8,
        borderRadius: 4,
        backgroundColor: AGRO_COLORS.border,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 4,
        backgroundColor: AGRO_COLORS.primary,
    },
    grid: {
        flexDirection: 'row',
        gap: 12,
    },
    kpiCard: {
        flex: 1,
        alignItems: 'flex-start',
        gap: 6,
    },
    kpiIcon: {
        width: 40,
        height: 40,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center',
    },
    kpiValue: {
        fontSize: 26,
        fontWeight: '900',
        color: AGRO_COLORS.textPrimary,
    },
    kpiLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: AGRO_COLORS.textMuted,
    },
    listCard: {
        gap: 8,
    },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 4,
    },
    sectionTitle: {
        fontSize: 12,
        fontWeight: '800',
        color: AGRO_COLORS.textLabel,
        letterSpacing: 0.7,
    },
    sectionLink: {
        fontSize: 13,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
    },
    emptyText: {
        fontSize: 14,
        color: AGRO_COLORS.textMuted,
        paddingVertical: 10,
    },
    listRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.border,
        gap: 10,
    },
    listRowLast: {
        borderBottomWidth: 0,
        paddingBottom: 2,
    },
    listRowLeft: {
        flex: 1,
    },
    listTitle: {
        fontSize: 15,
        fontWeight: '700',
        color: AGRO_COLORS.textPrimary,
    },
    listSub: {
        fontSize: 12,
        color: AGRO_COLORS.textMuted,
        marginTop: 2,
    },
    badgeDone: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: AGRO_RADIUS.chip,
        backgroundColor: AGRO_COLORS.primarySoftBg,
    },
    badgeDoneText: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.primary,
    },
    badgePending: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: AGRO_RADIUS.chip,
        backgroundColor: 'rgba(217, 119, 6, 0.12)',
    },
    badgePendingText: {
        fontSize: 11,
        fontWeight: '800',
        color: AGRO_COLORS.warning,
    },
    actionsRow: {
        gap: 10,
    },
    actionBtn: {
        width: '100%',
    },
});
