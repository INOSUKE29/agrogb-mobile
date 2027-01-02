import React, { useMemo } from 'react';
import { View, Text, StyleSheet, Share } from 'react-native';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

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

    const createdDateLabel = recommendation?.created_at
        ? `Emitido em ${new Date(recommendation.created_at).toLocaleDateString('pt-BR')}`
        : 'Receituário técnico';

    const handleShare = async () => {
        const productLines = products.map(
            (p) => `- ${p.product || p.name || p.produto || 'Insumo'}: ${p.dosage || 'Conforme receita'}${p.unit ? ` ${p.unit}` : ''}`
        );
        const message = [
            `AgroGB — Receituário #${shortId}`,
            `Produtor: ${clientName || 'Produtor vinculado'}`,
            `Título: ${recommendation?.title || 'Prescrição Técnica'}`,
            `Status: ${getStatusText()}`,
            '',
            'Insumos recomendados:',
            ...(productLines.length > 0 ? productLines : ['- Nenhum produto listado']),
            '',
            `Orientações: ${instructions || 'Nenhuma instrução adicional.'}`,
        ].join('\n');

        try {
            await Share.share({ message });
        } catch {
            // Cancelado pelo usuário
        }
    };

    return (
        <BaseInternalScreen
            title={`Receituário #${shortId}`}
            subtitle={createdDateLabel}
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable
        >
            {/* CARD RESUMO (STITCH) */}
            <AgroCard variant="accent" style={styles.summaryCard}>
                <View style={styles.summaryTop}>
                    <Text style={styles.farmName} numberOfLines={1}>
                        {clientName || 'Produtor vinculado'}
                    </Text>
                    <View style={[styles.statusPill, { backgroundColor: statusBg }]}>
                        <Text style={[styles.statusPillText, { color: statusFg }]}>
                            {isAppliedOrApproved ? 'Aplicada' : isPending ? 'Pendente' : isCancelled ? 'Recusada' : 'Rascunho'}
                        </Text>
                    </View>
                </View>

                <Text style={styles.cultureTitle}>
                    {recommendation?.title || `Prescrição ${recommendation?.application_type || 'Técnica'}`}
                </Text>
                <Text style={styles.statusDetail}>{getStatusText()}</Text>
            </AgroCard>

            {/* INSUMOS RECOMENDADOS */}
            <Text style={styles.sectionTitle}>INSUMOS RECOMENDADOS</Text>
            {products.length > 0 ? (
                products.map((p, index) => (
                    <AgroCard key={index} style={styles.productCard}>
                        <View style={styles.productTop}>
                            <Text style={styles.productName}>
                                {p.product || p.name || p.produto || 'Insumo'}
                            </Text>
                            {p.category ? (
                                <View style={styles.catBadge}>
                                    <Text style={styles.catBadgeText}>{p.category}</Text>
                                </View>
                            ) : null}
                        </View>
                        <Text style={styles.productDosage}>
                            Dose: {p.dosage || 'Conforme receita'}
                            {p.unit ? ` ${p.unit}` : ''}
                        </Text>
                    </AgroCard>
                ))
            ) : (
                <AgroCard>
                    <Text style={styles.emptyText}>Nenhum produto listado nesta prescrição.</Text>
                </AgroCard>
            )}

            {/* ORIENTAÇÕES TÉCNICAS */}
            <Text style={styles.sectionTitle}>ORIENTAÇÕES TÉCNICAS</Text>
            <AgroCard>
                <Text style={styles.instructionsText}>
                    {instructions || 'Nenhuma instrução adicional.'}
                </Text>
            </AgroCard>

            {recommendation?.created_at ? (
                <Text style={styles.dateFooter}>
                    Enviada em {new Date(recommendation.created_at).toLocaleDateString('pt-BR')} às{' '}
                    {new Date(recommendation.created_at).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                    })}
                </Text>
            ) : null}

            <AgroButton
                title="Compartilhar com produtor"
                icon="share-social-outline"
                onPress={handleShare}
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        summaryCard: { gap: 6 },
        summaryTop: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
        },
        farmName: {
            flex: 1,
            color: colors.textPrimary,
            fontSize: 17,
            fontWeight: '800',
        },
        statusPill: {
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: AGRO_RADIUS.pill,
        },
        statusPillText: {
            fontSize: 11,
            fontWeight: '800',
        },
        cultureTitle: {
            color: colors.textSecondary,
            fontSize: 14,
            fontWeight: '600',
        },
        statusDetail: {
            color: colors.textMuted,
            fontSize: 12,
            fontWeight: '600',
            marginTop: 2,
        },
        sectionTitle: {
            color: colors.textMuted,
            fontSize: 11,
            fontWeight: '800',
            letterSpacing: 0.8,
            marginTop: 4,
        },
        productCard: { gap: 4 },
        productTop: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 8,
        },
        productName: {
            flex: 1,
            color: colors.textPrimary,
            fontSize: 15,
            fontWeight: '800',
        },
        catBadge: {
            paddingHorizontal: 9,
            paddingVertical: 3,
            borderRadius: AGRO_RADIUS.pill,
            backgroundColor: colors.primarySoftBg,
        },
        catBadgeText: {
            color: colors.primary,
            fontSize: 11,
            fontWeight: '700',
        },
        productDosage: {
            color: colors.textSecondary,
            fontSize: 13,
            fontWeight: '500',
        },
        emptyText: {
            color: colors.textMuted,
            fontSize: 14,
        },
        instructionsText: {
            color: colors.textPrimary,
            fontSize: 14,
            lineHeight: 22,
        },
        dateFooter: {
            color: colors.textMuted,
            fontSize: 12,
            textAlign: 'center',
            marginTop: 2,
        },
    });
