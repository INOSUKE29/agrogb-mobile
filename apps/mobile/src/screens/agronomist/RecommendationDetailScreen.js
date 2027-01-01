import React, { useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAgroColors } from '../../design-system';

export default function RecommendationDetailScreen({ route, navigation }) {
    const { recommendation, clientName } = route?.params || {};
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const statusUpper = String(recommendation?.status || 'PENDING').toUpperCase();
    const isPending = statusUpper === 'PENDING';
    const isAppliedOrApproved = statusUpper === 'APPLIED' || statusUpper === 'APPROVED';
    const isCancelled = statusUpper === 'CANCELLED';

    // Prioriza recipe_data estruturado (Fase 1/4), com fallback seguro para description JSON legado
    let products = [];
    let instructions = '';

    if (Array.isArray(recommendation?.recipe_data)) {
        products = recommendation.recipe_data;
    } else if (typeof recommendation?.recipe_data === 'string' && recommendation.recipe_data.trim()) {
        try {
            const parsedRecipe = JSON.parse(recommendation.recipe_data);
            if (Array.isArray(parsedRecipe)) products = parsedRecipe;
        } catch {
            products = [];
        }
    }

    try {
        const parsedDesc = JSON.parse(recommendation?.description || '{}');
        if (products.length === 0 && Array.isArray(parsedDesc?.products)) {
            products = parsedDesc.products;
        }
        instructions = recommendation?.notes || parsedDesc?.instructions || '';
    } catch {
        instructions = recommendation?.notes || recommendation?.description || '';
    }

    const getStatusText = () => {
        if (statusUpper === 'APPLIED') return 'Aplicada pelo produtor';
        if (statusUpper === 'APPROVED') return 'Aprovada';
        if (statusUpper === 'PENDING') return 'Pendente - Aguardando produtor';
        if (statusUpper === 'DRAFT') return 'Rascunho';
        if (statusUpper === 'CANCELLED') return 'Recusada pelo produtor';
        return statusUpper;
    };

    const statusBg = isPending
        ? AGRO_COLORS.amberSoft
        : isAppliedOrApproved
            ? AGRO_COLORS.primarySoftBg
            : isCancelled
                ? AGRO_COLORS.dangerBg
                : AGRO_COLORS.surfaceMuted;
    const statusFg = isPending
        ? AGRO_COLORS.amberDark
        : isAppliedOrApproved
            ? AGRO_COLORS.primary
            : isCancelled
                ? AGRO_COLORS.danger
                : AGRO_COLORS.textSecondary;

    const shortId = recommendation?.id
        ? String(recommendation.id).substring(0, 6).toUpperCase()
        : recommendation?.uuid
            ? String(recommendation.uuid).substring(0, 6).toUpperCase()
            : '------';

    return (
        <SafeAreaView style={styles.container}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={AGRO_COLORS.textPrimary} />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Detalhe da Recomendação</Text>
                <View style={{ width: 40 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <View style={styles.headerCard}>
                    <Text style={styles.recId}>Recomendação #{shortId}</Text>
                    <Text style={styles.farmName}>{clientName || 'Produtor vinculado'}</Text>
                    <Text style={styles.cultureName}>
                        {recommendation?.title || `Prescrição ${recommendation?.application_type || 'Técnica'}`}
                    </Text>

                    <View style={[styles.statusBox, { backgroundColor: statusBg }]}>
                        <Text style={[styles.statusText, { color: statusFg }]}>
                            {getStatusText()}
                        </Text>
                    </View>
                </View>

                <Text style={styles.sectionTitle}>Produtos</Text>
                {products.length > 0 ? (
                    products.map((p, index) => (
                        <View key={index} style={styles.productCard}>
                            <Text style={styles.productName}>{p.product || p.name || p.produto || 'Insumo'}</Text>
                            <Text style={styles.productDosage}>
                                {p.dosage || 'Conforme receita'}{p.unit ? ` ${p.unit}` : ''}
                            </Text>
                        </View>
                    ))
                ) : (
                    <Text style={styles.emptyText}>Nenhum produto listado.</Text>
                )}

                <Text style={[styles.sectionTitle, { marginTop: 20 }]}>Instruções</Text>
                <View style={styles.instructionsCard}>
                    <Text style={styles.instructionsText}>{instructions || 'Nenhuma instrução adicional.'}</Text>
                </View>

                {recommendation?.created_at ? (
                    <Text style={styles.dateText}>
                        Enviada em {new Date(recommendation.created_at).toLocaleDateString('pt-BR')} às{' '}
                        {new Date(recommendation.created_at).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                    </Text>
                ) : null}
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    container: { flex: 1, backgroundColor: AGRO_COLORS.bg },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: 20,
        paddingTop: Platform.OS === 'android' ? 40 : 20,
        backgroundColor: AGRO_COLORS.surface,
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.border,
    },
    backBtn: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        justifyContent: 'center',
        alignItems: 'center',
    },
    headerTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    content: { padding: 20 },
    headerCard: {
        backgroundColor: AGRO_COLORS.surface,
        borderRadius: 16,
        padding: 20,
        marginBottom: 25,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
    },
    recId: { color: AGRO_COLORS.textPrimary, fontSize: 18, fontWeight: '900', marginBottom: 5 },
    farmName: { color: AGRO_COLORS.textSecondary, fontSize: 14, fontWeight: '600' },
    cultureName: { color: AGRO_COLORS.textMuted, fontSize: 13, marginBottom: 15 },
    statusBox: { padding: 12, borderRadius: 8, marginTop: 5 },
    statusText: { fontWeight: '800', fontSize: 13 },
    sectionTitle: { color: AGRO_COLORS.textPrimary, fontSize: 16, fontWeight: '800', marginBottom: 15 },
    productCard: {
        backgroundColor: AGRO_COLORS.surface,
        padding: 15,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        marginBottom: 10,
    },
    productName: { color: AGRO_COLORS.textPrimary, fontSize: 15, fontWeight: '800', marginBottom: 4 },
    productDosage: { color: AGRO_COLORS.textSecondary, fontSize: 13, fontWeight: '500' },
    emptyText: { color: AGRO_COLORS.textMuted, fontSize: 14 },
    instructionsCard: {
        backgroundColor: AGRO_COLORS.surface,
        padding: 15,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: AGRO_COLORS.border,
        marginBottom: 25,
    },
    instructionsText: { color: AGRO_COLORS.textPrimary, fontSize: 14, lineHeight: 22 },
    dateText: { color: AGRO_COLORS.textMuted, fontSize: 12, textAlign: 'center', marginTop: 10, marginBottom: 30 },
});
