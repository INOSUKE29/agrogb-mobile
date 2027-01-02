import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { StyleSheet, View, Text, FlatList, TouchableOpacity, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../database/database';
import { showToast } from '../components/ui/Toast';
import { LoggingService } from '../modules/system/services/LoggingService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function AuditScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const [activeTab, setActiveTab] = useState('audit');
    const [auditLogs, setAuditLogs] = useState([]);
    const [errorLogs, setErrorLogs] = useState([]);
    const [loading, setLoading] = useState(false);

    const loadLogs = useCallback(async () => {
        setLoading(true);
        try {
            if (activeTab === 'audit') {
                const res = await executeQuery('SELECT * FROM audit_logs ORDER BY id DESC LIMIT 150');
                setAuditLogs(res.rows._array || []);
            } else {
                const res = await executeQuery('SELECT * FROM error_logs ORDER BY id DESC LIMIT 150');
                setErrorLogs(res.rows._array || []);
            }
        } catch (e) {
            console.error('[AuditScreen] Error loading logs:', e);
            showToast('Erro ao carregar logs');
        } finally {
            setLoading(false);
        }
    }, [activeTab]);

    useEffect(() => {
        loadLogs();
    }, [loadLogs]);

    const handleExport = async () => {
        try {
            showToast('Gerando relatório...');
            const res = await LoggingService.exportLogs();
            if (res.success) {
                showToast('Exportado com sucesso!');
            } else {
                Alert.alert('Exportação', res.message);
            }
        } catch (e) {
            Alert.alert('Erro', e.message);
        }
    };

    const getActionTone = (action) => {
        if (action === 'INSERT') return { color: AGRO_COLORS.primary, bg: AGRO_COLORS.primarySoftBg };
        if (action === 'UPDATE') return { color: AGRO_COLORS.info, bg: AGRO_COLORS.infoBg };
        if (action === 'DELETE') return { color: AGRO_COLORS.danger, bg: AGRO_COLORS.dangerBg };
        return { color: AGRO_COLORS.textSecondary, bg: AGRO_COLORS.surfaceMuted || AGRO_COLORS.border };
    };

    const renderAuditItem = ({ item }) => {
        const tone = getActionTone(item.acao);
        return (
            <AgroCard style={styles.logCard}>
                <View style={styles.logHeader}>
                    <View style={[styles.badge, { backgroundColor: tone.bg }]}>
                        <Text style={[styles.badgeText, { color: tone.color }]}>{item.acao}</Text>
                    </View>
                    <Text style={styles.logTime}>
                        {new Date(item.data).toLocaleTimeString()} • {new Date(item.data).toLocaleDateString('pt-BR')}
                    </Text>
                </View>
                <Text style={styles.logText}>
                    Tabela: <Text style={styles.bold}>{item.tabela}</Text>
                </Text>
                {item.detalhes ? (
                    <Text style={styles.logDetails} numberOfLines={2}>
                        {item.detalhes}
                    </Text>
                ) : null}
                <Text style={styles.logUser}>User UUID: {item.usuario_uuid || 'SISTEMA'}</Text>
            </AgroCard>
        );
    };

    const renderErrorItem = ({ item }) => (
        <AgroCard variant="danger" style={styles.logCard}>
            <View style={styles.logHeader}>
                <View style={[styles.badge, { backgroundColor: AGRO_COLORS.dangerBg }]}>
                    <Text style={[styles.badgeText, { color: AGRO_COLORS.danger }]}>ERRO</Text>
                </View>
                <Text style={styles.logTime}>{item.created_at || item.data}</Text>
            </View>
            <Text style={styles.logText}>
                Tela: <Text style={styles.bold}>{item.tela || 'N/A'}</Text>
            </Text>
            <Text style={styles.logErrorText}>{item.erro}</Text>
            {item.stack ? (
                <Text style={styles.logStack} numberOfLines={3}>
                    {item.stack}
                </Text>
            ) : null}
        </AgroCard>
    );

    return (
        <BaseInternalScreen
            title="Auditoria e Logs"
            subtitle="Rastreabilidade local e erros"
            roleLabel="Sistema"
            onBack={() => navigation.goBack()}
            scrollable={false}
            state={loading ? 'loading' : 'success'}
            rightSlot={
                <TouchableOpacity onPress={handleExport} style={styles.exportBtn} accessibilityLabel="Exportar logs">
                    <Ionicons name="share-outline" size={18} color="#FFFFFF" />
                </TouchableOpacity>
            }
        >
            <View style={styles.tabs}>
                <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'audit' && styles.tabPillActive]}
                    onPress={() => setActiveTab('audit')}
                >
                    <Ionicons
                        name="shield-outline"
                        size={16}
                        color={activeTab === 'audit' ? (AGRO_COLORS.textOnPrimary || '#FFFFFF') : AGRO_COLORS.textSecondary}
                    />
                    <Text style={[styles.tabText, activeTab === 'audit' && styles.tabTextActive]}>
                        Auditoria
                    </Text>
                </TouchableOpacity>
                <TouchableOpacity
                    style={[styles.tabPill, activeTab === 'errors' && styles.tabPillActive]}
                    onPress={() => setActiveTab('errors')}
                >
                    <Ionicons
                        name="bug-outline"
                        size={16}
                        color={activeTab === 'errors' ? (AGRO_COLORS.textOnPrimary || '#FFFFFF') : AGRO_COLORS.textSecondary}
                    />
                    <Text style={[styles.tabText, activeTab === 'errors' && styles.tabTextActive]}>
                        Erros
                    </Text>
                </TouchableOpacity>
            </View>

            <FlatList
                data={activeTab === 'audit' ? auditLogs : errorLogs}
                keyExtractor={(item) => String(item.id)}
                initialNumToRender={8}
                maxToRenderPerBatch={10}
                windowSize={5}
                removeClippedSubviews
                renderItem={activeTab === 'audit' ? renderAuditItem : renderErrorItem}
                contentContainerStyle={styles.listContent}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title="Nenhum log registrado"
                        description="Nenhum evento encontrado para esta categoria."
                    />
                }
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        exportBtn: {
            width: 38,
            height: 38,
            borderRadius: 19,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        tabs: { flexDirection: 'row', gap: 10 },
        tabPill: {
            flex: 1,
            minHeight: 42,
            borderRadius: AGRO_RADIUS.pill,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
        },
        tabPillActive: {
            backgroundColor: colors.primary,
            borderColor: colors.primary,
        },
        tabText: { fontSize: 13, fontWeight: '700', color: colors.textSecondary },
        tabTextActive: { color: colors.textOnPrimary || '#FFFFFF', fontWeight: '800' },
        listContent: { paddingBottom: 32, gap: 12 },
        logCard: { gap: 6 },
        logHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 8,
        },
        badge: { paddingHorizontal: 9, paddingVertical: 3, borderRadius: AGRO_RADIUS.pill },
        badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.4 },
        logTime: { fontSize: 11, fontWeight: '600', color: colors.textMuted },
        logText: { fontSize: 13, fontWeight: '600', color: colors.textPrimary },
        bold: { fontWeight: '800' },
        logDetails: { fontSize: 12, color: colors.textSecondary, lineHeight: 17 },
        logErrorText: { fontSize: 12, fontWeight: '700', color: colors.danger },
        logStack: { fontSize: 10, color: colors.textMuted, fontFamily: 'monospace' },
        logUser: { fontSize: 10, fontWeight: '600', color: colors.textMuted },
    });
