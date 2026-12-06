import React, { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import {
    TIMELINE_EVENT_TYPES,
    formatTimelineDate,
    getFieldTimeline,
} from '../services/FieldTimelineService';
import {
    exportFieldTraceabilityPdf,
    exportFieldTraceabilityXlsx,
} from '../services/TraceabilityDossierService';
import QuickMonitoramentoModal from './QuickMonitoramentoModal';

const FILTERS = [
    { id: 'TODOS', label: 'Todos' },
    { id: TIMELINE_EVENT_TYPES.PLANTIO, label: 'Plantios' },
    { id: TIMELINE_EVENT_TYPES.MONITORAMENTO, label: 'Monitoramento' },
    { id: TIMELINE_EVENT_TYPES.COLHEITA, label: 'Colheitas' },
];

const ICON_BY_TYPE = {
    [TIMELINE_EVENT_TYPES.PLANTIO]: 'leaf-outline',
    [TIMELINE_EVENT_TYPES.MONITORAMENTO]: 'eye-outline',
    [TIMELINE_EVENT_TYPES.COLHEITA]: 'basket-outline',
    [TIMELINE_EVENT_TYPES.ALERTA]: 'warning-outline',
};

export default function FieldTimelineModal({ visible, field, onClose }) {
    const { colors, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;

    const [events, setEvents] = useState([]);
    const [activeFilter, setActiveFilter] = useState('TODOS');
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [quickMonVisible, setQuickMonVisible] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');

    const loadTimeline = useCallback(async () => {
        if (!field?.uuid) return;
        setLoading(true);
        setErrorMessage('');
        try {
            const list = await getFieldTimeline({
                fieldUuid: field.uuid,
                fieldName: field.nome || '',
            });
            setEvents(list);
        } catch (err) {
            console.error('[FieldTimelineModal] Erro ao carregar timeline:', err?.message || err);
            setErrorMessage(
                'Não foi possível carregar o histórico deste talhão agora. Toque em "Tentar novamente".'
            );
        } finally {
            setLoading(false);
        }
    }, [field?.uuid, field?.nome]);

    useEffect(() => {
        if (visible && field?.uuid) {
            setActiveFilter('TODOS');
            loadTimeline();
        }
    }, [visible, field?.uuid, loadTimeline]);

    const handleExportDossier = async (format = 'pdf') => {
        if (exporting || !field?.uuid) return;
        setExporting(true);
        try {
            const result =
                format === 'xlsx'
                    ? await exportFieldTraceabilityXlsx({ field, events })
                    : await exportFieldTraceabilityPdf({ field, events });
            if (!result.ok) {
                Alert.alert('Não foi possível exportar', result.error || 'Tente novamente.');
            } else if (!result.shared) {
                Alert.alert(
                    'Dossiê Gerado',
                    `Arquivo ${format.toUpperCase()} salvo no aparelho com selo de integridade ${result.sealCode}.`
                );
            }
        } catch (err) {
            console.error('[FieldTimelineModal] Erro ao exportar dossiê:', err?.message || err);
            Alert.alert(
                'Erro ao Exportar',
                `Não foi possível gerar o arquivo ${format.toUpperCase()} do dossiê agora. Tente novamente.`
            );
        } finally {
            setExporting(false);
        }
    };

    const filteredEvents =
        activeFilter === 'TODOS'
            ? events
            : events.filter((ev) => ev.type === activeFilter);

    const renderEventItem = ({ item }) => {
        const isAlert = item.type === TIMELINE_EVENT_TYPES.ALERTA;
        const accentColor = isAlert ? colors.warning : colors.primary;
        const badgeBg = isAlert ? colors.amberBg : colors.trustBg;
        const badgeText = isAlert ? colors.warningDeep : colors.trustText;

        return (
            <View style={styles.timelineRow}>
                <View style={styles.railCol}>
                    <View style={[styles.railDot, { backgroundColor: accentColor }]} />
                    <View style={[styles.railLine, { backgroundColor: colors.border }]} />
                </View>

                <View
                    style={[
                        styles.eventCard,
                        {
                            backgroundColor: colors.card,
                            borderColor: colors.border,
                        },
                    ]}
                >
                    <View style={styles.eventHeader}>
                        <View style={styles.eventTitleRow}>
                            <Ionicons
                                name={ICON_BY_TYPE[item.type] || 'ellipse-outline'}
                                size={18}
                                color={accentColor}
                            />
                            <Text
                                style={[styles.eventTitle, { color: colors.textPrimary }]}
                                numberOfLines={1}
                            >
                                {item.title}
                            </Text>
                        </View>
                        <Text style={[styles.eventDate, { color: colors.textSecondary }]}>
                            {formatTimelineDate(item.date)}
                        </Text>
                    </View>

                    {item.subtitle ? (
                        <Text style={[styles.eventSubtitle, { color: colors.textSecondary }]}>
                            {item.subtitle}
                        </Text>
                    ) : null}

                    {(item.quantity !== null || item.statusLabel) ? (
                        <View style={styles.badgesRow}>
                            {item.quantity !== null ? (
                                <View style={[styles.badge, { backgroundColor: colors.leafTagBg }]}>
                                    <Text style={[styles.badgeText, { color: colors.primary }]}>
                                        {item.quantity} {item.unit || ''}
                                    </Text>
                                </View>
                            ) : null}
                            {item.statusLabel ? (
                                <View style={[styles.badge, { backgroundColor: badgeBg }]}>
                                    <Text style={[styles.badgeText, { color: badgeText }]}>
                                        {item.statusLabel}
                                    </Text>
                                </View>
                            ) : null}
                        </View>
                    ) : null}
                </View>
            </View>
        );
    };

    return (
        <Modal
            visible={Boolean(visible)}
            transparent
            animationType="slide"
            onRequestClose={onClose}
        >
            <View style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}>
                <View style={[styles.sheet, { backgroundColor: colors.bg, borderColor: colors.border }]}>
                    <View style={[styles.handle, { backgroundColor: colors.inputBorder }]} />

                    <View style={styles.header}>
                        <View style={styles.headerTitleWrap}>
                            <Ionicons name="time-outline" size={22} color={colors.primary} />
                            <View style={styles.headerTextCol}>
                                <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
                                    Linha do Tempo
                                </Text>
                                <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                                    {field?.nome || 'Talhão'}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            testID="field-timeline-add-occurrence"
                            accessibilityRole="button"
                            accessibilityLabel="Registrar ocorrência rápida neste talhão"
                            onPress={() => setQuickMonVisible(true)}
                            style={[
                                styles.addOccurrenceBtn,
                                {
                                    minHeight: minTouchHeight,
                                    backgroundColor: colors.trustBg,
                                    borderColor: colors.trustBorder,
                                },
                            ]}
                        >
                            <Ionicons name="add-outline" size={18} color={colors.trustText} />
                            <Text style={[styles.addOccurrenceText, { color: colors.trustText }]}>
                                Ocorrência
                            </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                            testID="field-timeline-close"
                            accessibilityRole="button"
                            accessibilityLabel="Fechar linha do tempo"
                            onPress={onClose}
                            style={[styles.closeBtn, { minWidth: minTouchHeight, minHeight: minTouchHeight }]}
                        >
                            <Ionicons name="close" size={24} color={colors.textPrimary} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.filtersRow}
                        style={styles.filtersScroll}
                    >
                        {FILTERS.map((filter) => {
                            const selected = activeFilter === filter.id;
                            return (
                                <TouchableOpacity
                                    key={filter.id}
                                    accessibilityRole="button"
                                    onPress={() => setActiveFilter(filter.id)}
                                    style={[
                                        styles.filterChip,
                                        {
                                            minHeight: minTouchHeight,
                                            backgroundColor: selected ? colors.primary : colors.card,
                                            borderColor: selected ? colors.primary : colors.border,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.filterChipText,
                                            { color: selected ? colors.textOnPrimary : colors.textPrimary },
                                        ]}
                                    >
                                        {filter.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </ScrollView>

                    {loading ? (
                        <View style={styles.centerBox}>
                            <ActivityIndicator size="large" color={colors.primary} />
                            <Text style={[styles.centerText, { color: colors.textSecondary }]}>
                                Carregando histórico do talhão...
                            </Text>
                        </View>
                    ) : errorMessage ? (
                        <View style={styles.centerBox}>
                            <Ionicons name="alert-circle-outline" size={32} color={colors.error} />
                            <Text style={[styles.centerText, { color: colors.textPrimary }]}>
                                {errorMessage}
                            </Text>
                            <TouchableOpacity
                                accessibilityRole="button"
                                onPress={loadTimeline}
                                style={[
                                    styles.retryBtn,
                                    { minHeight: minTouchHeight, backgroundColor: colors.primary },
                                ]}
                            >
                                <Text style={[styles.retryBtnText, { color: colors.textOnPrimary }]}>
                                    Tentar novamente
                                </Text>
                            </TouchableOpacity>
                        </View>
                    ) : (
                        <FlatList
                            data={filteredEvents}
                            keyExtractor={(item) => item.id}
                            renderItem={renderEventItem}
                            showsVerticalScrollIndicator={false}
                            contentContainerStyle={styles.listContent}
                            ListEmptyComponent={
                                <View style={styles.centerBox}>
                                    <Ionicons name="calendar-outline" size={32} color={colors.textMuted} />
                                    <Text style={[styles.centerText, { color: colors.textSecondary }]}>
                                        Nenhum evento registrado para este filtro ainda.
                                    </Text>
                                </View>
                            }
                        />
                    )}

                    <View style={styles.exportRow}>
                        <TouchableOpacity
                            testID="field-timeline-export-pdf"
                            accessibilityRole="button"
                            accessibilityLabel="Exportar dossiê de rastreabilidade em PDF"
                            onPress={() => handleExportDossier('pdf')}
                            disabled={exporting || loading}
                            activeOpacity={0.85}
                            style={[
                                styles.exportBtn,
                                {
                                    minHeight: minTouchHeight,
                                    backgroundColor: exporting || loading ? colors.buttonDisabledBg : colors.primary,
                                },
                            ]}
                        >
                            {exporting ? (
                                <ActivityIndicator size="small" color={colors.textOnPrimary} />
                            ) : (
                                <>
                                    <Ionicons name="document-text-outline" size={20} color={colors.textOnPrimary} />
                                    <Text style={[styles.exportBtnText, { color: colors.textOnPrimary }]}>
                                        Dossiê PDF
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>

                        <TouchableOpacity
                            testID="field-timeline-export-xlsx"
                            accessibilityRole="button"
                            accessibilityLabel="Exportar dossiê de rastreabilidade em planilha Excel"
                            onPress={() => handleExportDossier('xlsx')}
                            disabled={exporting || loading}
                            activeOpacity={0.85}
                            style={[
                                styles.exportBtn,
                                styles.exportSecondaryBtn,
                                {
                                    minHeight: minTouchHeight,
                                    backgroundColor: colors.trustBg,
                                    borderColor: colors.trustBorder,
                                },
                            ]}
                        >
                            <Ionicons name="grid-outline" size={20} color={colors.trustText} />
                            <Text style={[styles.exportBtnText, { color: colors.trustText }]}>
                                Planilha XLSX
                            </Text>
                        </TouchableOpacity>
                    </View>
                </View>

                <QuickMonitoramentoModal
                    visible={quickMonVisible}
                    field={field}
                    onClose={() => setQuickMonVisible(false)}
                    onSaved={() => loadTimeline()}
                />
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    sheet: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderTopWidth: 1,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 20,
        height: '82%',
    },
    handle: {
        width: 44,
        height: 5,
        borderRadius: 999,
        alignSelf: 'center',
        marginBottom: 10,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 10,
    },
    headerTitleWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
        flex: 1,
    },
    headerTextCol: {
        flex: 1,
    },
    title: {
        fontSize: 18,
        fontWeight: '800',
    },
    subtitle: {
        fontSize: 14,
        fontWeight: '600',
    },
    closeBtn: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    addOccurrenceBtn: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 4,
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 12,
        marginRight: 4,
    },
    addOccurrenceText: {
        fontSize: 14,
        fontWeight: '700',
    },
    filtersScroll: {
        maxHeight: 56,
        marginBottom: 12,
    },
    filtersRow: {
        gap: 8,
        alignItems: 'center',
    },
    filterChip: {
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        justifyContent: 'center',
    },
    filterChipText: {
        fontSize: 14,
        fontWeight: '700',
    },
    listContent: {
        paddingBottom: 24,
    },
    timelineRow: {
        flexDirection: 'row',
        gap: 10,
        marginBottom: 12,
    },
    railCol: {
        width: 16,
        alignItems: 'center',
    },
    railDot: {
        width: 12,
        height: 12,
        borderRadius: 6,
        marginTop: 6,
    },
    railLine: {
        width: 2,
        flex: 1,
        marginTop: 4,
    },
    eventCard: {
        flex: 1,
        borderWidth: 1,
        borderRadius: 14,
        padding: 12,
        gap: 6,
    },
    eventHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    eventTitleRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
        flex: 1,
    },
    eventTitle: {
        fontSize: 16,
        fontWeight: '700',
        flex: 1,
    },
    eventDate: {
        fontSize: 13,
        fontWeight: '600',
    },
    eventSubtitle: {
        fontSize: 14,
        lineHeight: 20,
    },
    badgesRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
        marginTop: 2,
    },
    badge: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    badgeText: {
        fontSize: 12,
        fontWeight: '700',
    },
    centerBox: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
        gap: 12,
    },
    centerText: {
        fontSize: 16,
        textAlign: 'center',
        lineHeight: 22,
    },
    retryBtn: {
        borderRadius: 12,
        paddingHorizontal: 20,
        justifyContent: 'center',
        alignItems: 'center',
    },
    retryBtnText: {
        fontSize: 16,
        fontWeight: '700',
    },
    exportRow: {
        flexDirection: 'row',
        gap: 10,
        marginTop: 8,
    },
    exportBtn: {
        flex: 1,
        borderRadius: 14,
        paddingHorizontal: 14,
        paddingVertical: 12,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    exportSecondaryBtn: {
        borderWidth: 1,
    },
    exportBtnText: {
        fontSize: 16,
        fontWeight: '800',
    },
});
