import React, { useState, useEffect, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Image } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation, useIsFocused } from '@react-navigation/native';
import { executeQuery } from '../database/database';
import { resolvePrivateMediaUri } from '../services/privateMedia';
import { formatMonitoramentoDisplay } from '../utils/monitoramentoFormat';
import {
    BaseInternalScreen,
    AgroCard,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

const formatDate = (isoString) => {
    if (!isoString) return '';
    const d = new Date(isoString);
    return `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

export default function DiagnosticosScreen() {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const navigation = useNavigation();
    const isFocused = useIsFocused();
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        if (isFocused) {
            loadData();
        }
    }, [isFocused]);

    const loadData = async () => {
        setLoading(true);
        try {
            const sql = `
                SELECT m.*, 
                       (SELECT caminho_arquivo FROM v2_monitoramentos_midia WHERE monitoramento_uuid = m.uuid AND tipo = 'IMAGEM' LIMIT 1) as imagem_capa
                FROM v2_monitoramentos m
                ORDER BY m.criado_em DESC
                LIMIT 50
            `;
            const res = await executeQuery(sql);
            const results = [];
            for (let i = 0; i < res.rows.length; i++) {
                const row = res.rows.item(i);
                if (row.imagem_capa) {
                    row.imagem_capa = await resolvePrivateMediaUri(row.imagem_capa);
                }
                results.push(row);
            }
            setItems(results);
        } catch (e) {
            console.error('Erro ao carregar diagnósticos:', e);
        } finally {
            setLoading(false);
        }
    };

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Diagnósticos de Campo"
                subtitle="Ocorrências e laudos agronômicos"
                roleLabel="Técnico"
                onBack={() => navigation.goBack()}
                scrollable={false}
                state={loading ? 'loading' : 'success'}
                contentContainerStyle={styles.listWrap}
            >
                <FlatList
                    data={items}
                    keyExtractor={(item) => item.uuid}
                    contentContainerStyle={styles.listContent}
                    showsVerticalScrollIndicator={false}
                    renderItem={({ item }) => {
                        const formatted = formatMonitoramentoDisplay(item);
                        const isTecnico = item.nivel_confianca === 'TECNICO';
                        const isOffline = item.sync_status === 0;
                        const badgeLabel = formatted.isHarvestMirror
                            ? 'COLHEITA'
                            : isTecnico
                                ? 'LAUDO TÉCNICO'
                                : 'EM ANÁLISE';
                        const badgeColor = formatted.isHarvestMirror || isTecnico
                            ? AGRO_COLORS.primary
                            : AGRO_COLORS.amberDark;
                        return (
                            <AgroCard variant={formatted.isHarvestMirror || isTecnico ? 'accent' : 'amber'} style={styles.itemCard}>
                                <View style={styles.cardHeader}>
                                    <Text style={styles.dateText}>{formatDate(item.criado_em)}</Text>
                                    <View style={[styles.syncBadge, isOffline ? styles.badgeOffline : styles.badgeOnline]}>
                                        <Ionicons
                                            name={isOffline ? 'cloud-offline-outline' : 'cloud-done-outline'}
                                            size={12}
                                            color={isOffline ? AGRO_COLORS.amberDark : AGRO_COLORS.primary}
                                        />
                                        <Text
                                            style={[
                                                styles.syncText,
                                                { color: isOffline ? AGRO_COLORS.amberDark : AGRO_COLORS.primary },
                                            ]}
                                        >
                                            {isOffline ? 'OFFLINE' : 'SINCRONIZADO'}
                                        </Text>
                                    </View>
                                </View>

                                <View style={styles.cardBody}>
                                    {item.imagem_capa ? (
                                        <Image source={{ uri: item.imagem_capa }} style={styles.thumbnail} />
                                    ) : (
                                        <View style={styles.thumbnailPlaceholder}>
                                            <Ionicons name={formatted.isHarvestMirror ? 'leaf-outline' : 'image-outline'} size={24} color={AGRO_COLORS.textMuted} />
                                        </View>
                                    )}

                                    <View style={styles.cardInfo}>
                                        <Text style={styles.obsText} numberOfLines={2}>
                                            {formatted.description || 'Sem descrição inserida.'}
                                        </Text>
                                        <View style={[styles.trustBadge, !(formatted.isHarvestMirror || isTecnico) && styles.trustPending]}>
                                            <Ionicons
                                                name={formatted.isHarvestMirror ? 'leaf' : isTecnico ? 'shield-checkmark' : 'alert-circle'}
                                                size={12}
                                                color={badgeColor}
                                            />
                                            <Text
                                                style={[
                                                    styles.trustTxt,
                                                    { color: badgeColor },
                                                ]}
                                            >
                                                {badgeLabel}
                                            </Text>
                                        </View>
                                    </View>
                                </View>
                            </AgroCard>
                        );
                    }}
                    ListEmptyComponent={
                        <AgroStateView
                            state="empty"
                            title="Nenhum diagnóstico registrado"
                            description="Toque no botão de câmera abaixo para capturar ocorrências no campo e gerar análise técnica."
                        />
                    }
                />
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Registrar diagnóstico"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => navigation.navigate('DiagnosticoForm')}
            >
                <Ionicons name="camera" size={26} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    listWrap: { paddingTop: 10, paddingBottom: 0 },
    listContent: { paddingBottom: 100, gap: 12 },
    itemCard: { gap: 10, padding: 14 },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottomWidth: 1,
        borderBottomColor: AGRO_COLORS.divider,
        paddingBottom: 8,
    },
    dateText: { fontSize: 11.5, fontWeight: '600', color: AGRO_COLORS.textMuted },
    syncBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: AGRO_RADIUS.pill,
    },
    badgeOffline: { backgroundColor: AGRO_COLORS.amberSoft },
    badgeOnline: { backgroundColor: AGRO_COLORS.primarySoftBadge },
    syncText: { fontSize: 9.5, fontWeight: '800' },
    cardBody: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    thumbnail: { width: 60, height: 60, borderRadius: AGRO_RADIUS.sm },
    thumbnailPlaceholder: {
        width: 60,
        height: 60,
        borderRadius: AGRO_RADIUS.sm,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    cardInfo: { flex: 1, gap: 6 },
    obsText: { fontSize: 13.5, fontWeight: '600', color: AGRO_COLORS.textPrimary, lineHeight: 19 },
    trustBadge: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
        alignSelf: 'flex-start',
        backgroundColor: AGRO_COLORS.primarySoftBg,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: AGRO_RADIUS.pill,
    },
    trustPending: { backgroundColor: AGRO_COLORS.amberSoft },
    trustTxt: { fontSize: 10, fontWeight: '800' },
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
