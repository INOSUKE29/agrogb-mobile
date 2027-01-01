import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../database/database';
import { useAuth } from '../context/AuthContext';
import {
    BaseInternalScreen,
    AgroCard,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

export default function AnalisesSoloScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { role } = useAuth();
    const [loading, setLoading] = useState(true);
    const [analises, setAnalises] = useState([]);

    const loadAnalises = useCallback(async () => {
        setLoading(true);
        try {
            const query = `
                SELECT a.*,
                       COALESCE(t.nome, fl.nome, tl.nome, 'Talhão') as talhao_nome,
                       COALESCE(f.nome, fm.nome, 'Propriedade') as fazenda_nome
                FROM v2_analise_solo a
                LEFT JOIN v2_talhoes t ON t.id = a.talhao_id
                LEFT JOIN v2_fazendas f ON f.id = t.fazenda_id
                LEFT JOIN fields fl ON fl.uuid = a.talhao_id
                LEFT JOIN farms fm ON fm.uuid = fl.farm_uuid
                LEFT JOIN talhoes tl ON tl.uuid = a.talhao_id
                ORDER BY a.data_analise DESC
            `;
            const result = await executeQuery(query);
            const loaded = [];
            for (let i = 0; i < result.rows.length; i++) {
                loaded.push(result.rows.item(i));
            }
            setAnalises(loaded);
        } catch (error) {
            console.error('Erro ao buscar análises:', error);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadAnalises();
        const unsubscribe = navigation.addListener('focus', () => {
            loadAnalises();
        });
        return unsubscribe;
    }, [navigation, loadAnalises]);

    const normalizedRole = String(role || '').toUpperCase();
    const canCreate = normalizedRole === 'AGRONOMO' || normalizedRole === 'ADMIN';

    const renderCard = ({ item }) => (
        <AgroCard variant="accent" style={styles.card}>
            <View style={styles.cardHeader}>
                <View style={styles.badge}>
                    <Ionicons name="flask-outline" size={14} color={AGRO_COLORS.info} />
                    <Text style={styles.badgeText}>Solo / Foliar</Text>
                </View>
                <Text style={styles.dateText}>{item.data_analise}</Text>
            </View>

            <Text style={styles.title}>
                {item.fazenda_nome} • {item.talhao_nome}
            </Text>
            {item.laboratorio ? <Text style={styles.labText}>Laboratório: {item.laboratorio}</Text> : null}

            <View style={styles.metricsGrid}>
                {item.ph ? (
                    <View style={styles.metricBox}>
                        <Text style={styles.metricLabel}>pH</Text>
                        <Text style={styles.metricValue}>{item.ph}</Text>
                    </View>
                ) : null}
                {item.ctc ? (
                    <View style={styles.metricBox}>
                        <Text style={styles.metricLabel}>CTC</Text>
                        <Text style={styles.metricValue}>{item.ctc}</Text>
                    </View>
                ) : null}
                {item.saturacao_bases ? (
                    <View style={styles.metricBox}>
                        <Text style={styles.metricLabel}>V%</Text>
                        <Text style={styles.metricValue}>{item.saturacao_bases}</Text>
                    </View>
                ) : null}
                {item.materia_organica ? (
                    <View style={styles.metricBox}>
                        <Text style={styles.metricLabel}>M.O.</Text>
                        <Text style={styles.metricValue}>{item.materia_organica}</Text>
                    </View>
                ) : null}
            </View>
        </AgroCard>
    );

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Análises de Solo"
                subtitle="Laudos laboratoriais e fertilidade"
                roleLabel={canCreate ? 'Agrônomo' : 'Produtor'}
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={analises}
                    keyExtractor={(item) => String(item.id || item.uuid)}
                    initialNumToRender={8}
                    maxToRenderPerBatch={10}
                    windowSize={5}
                    removeClippedSubviews
                    showsVerticalScrollIndicator={false}
                    contentContainerStyle={styles.listContent}
                    renderItem={renderCard}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum laudo de solo cadastrado"
                            description={
                                canCreate
                                    ? 'Toque no botão + abaixo para registrar laudos laboratoriais de pH, CTC e saturação por bases.'
                                    : 'Nenhum laudo laboratorial registrado para seus talhões ainda.'
                            }
                        />
                    }
                />
            </BaseInternalScreen>

            {canCreate ? (
                <TouchableOpacity
                    accessibilityRole="button"
                    accessibilityLabel="Adicionar análise de solo"
                    style={[styles.fab, AGRO_SHADOWS.floating]}
                    onPress={() => navigation.navigate('AnaliseSoloForm')}
                >
                    <Ionicons name="add" size={30} color={AGRO_COLORS.textOnDark} />
                </TouchableOpacity>
            ) : null}
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    card: { gap: 8 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    badge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 5,
        backgroundColor: AGRO_COLORS.infoBg,
        paddingHorizontal: 9,
        paddingVertical: 4,
        borderRadius: AGRO_RADIUS.pill,
    },
    badgeText: { color: AGRO_COLORS.info, fontSize: 10.5, fontWeight: '800' },
    dateText: { color: AGRO_COLORS.textMuted, fontSize: 12, fontWeight: '600' },
    title: { color: AGRO_COLORS.textPrimary, fontSize: 15.5, fontWeight: '800' },
    labText: { color: AGRO_COLORS.textSecondary, fontSize: 12.5 },
    metricsGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        borderTopWidth: 1,
        borderTopColor: AGRO_COLORS.divider,
        paddingTop: 10,
    },
    metricBox: {
        backgroundColor: AGRO_COLORS.background,
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: AGRO_RADIUS.sm,
        minWidth: 64,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    metricLabel: { color: AGRO_COLORS.textMuted, fontSize: 10, fontWeight: '800' },
    metricValue: { color: AGRO_COLORS.textPrimary, fontSize: 14.5, fontWeight: '800', marginTop: 2 },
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
