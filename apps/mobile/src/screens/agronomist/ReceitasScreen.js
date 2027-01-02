import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, FlatList } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { executeQuery } from '../../database/database';
import {
    BaseInternalScreen,
    AgroAddButton,
    AgroStateView,
    useAgroColors,
    AGRO_RADIUS,
} from '../../design-system';

export default function ReceitasScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);

    const [loading, setLoading] = useState(true);
    const [receitas, setReceitas] = useState([]);

    const loadReceitas = useCallback(async () => {
        setLoading(true);
        try {
            const query = `
                SELECT
                    r.uuid, r.title, r.scheduled_date, r.status, r.application_type,
                    c.nome as cliente_nome, f.nome as farm_nome
                FROM recommendations r
                LEFT JOIN v2_clientes c ON r.client_id = c.uuid
                LEFT JOIN farms f ON r.farm_uuid = f.uuid
                WHERE r.is_deleted = 0
                ORDER BY r.scheduled_date DESC
            `;
            const res = await executeQuery(query);
            const rows = [];
            for (let i = 0; i < res.rows.length; i++) {
                rows.push(res.rows.item(i));
            }
            setReceitas(rows);
        } catch (e) {
            console.error('Erro ao carregar receitas:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const unsubscribe = navigation.addListener('focus', loadReceitas);
        loadReceitas();
        return unsubscribe;
    }, [navigation, loadReceitas]);

    const getStatusStyle = (status) => {
        switch (status) {
            case 'PENDING':
                return { bg: AGRO_COLORS.amberSoft, text: AGRO_COLORS.amberDark, label: 'Pendente' };
            case 'COMPLETED':
            case 'APPLIED':
                return { bg: AGRO_COLORS.primarySoftBg, text: AGRO_COLORS.primary, label: 'Aplicado' };
            case 'CANCELLED':
                return { bg: AGRO_COLORS.dangerBg, text: AGRO_COLORS.danger, label: 'Cancelado' };
            default:
                return { bg: AGRO_COLORS.surfaceMuted, text: AGRO_COLORS.textSecondary, label: status || 'Rascunho' };
        }
    };

    const renderItem = ({ item }) => {
        const st = getStatusStyle(item.status);
        const dateLabel = item.scheduled_date
            ? new Date(item.scheduled_date).toLocaleDateString('pt-BR')
            : 'Sem data';

        return (
            <View style={styles.card}>
                <View style={styles.cardHeader}>
                    <View style={styles.iconContainer}>
                        <Ionicons name="document-text-outline" size={22} color={AGRO_COLORS.primary} />
                    </View>
                    <View style={styles.titleBlock}>
                        <Text style={styles.fieldTitle}>{item.title}</Text>
                        <Text style={styles.farmName}>
                            {item.cliente_nome || 'Produtor'} • {item.farm_nome || 'Fazenda'}
                        </Text>
                    </View>
                    <View style={[styles.statusBadge, { backgroundColor: st.bg }]}>
                        <Text style={[styles.statusText, { color: st.text }]}>{st.label}</Text>
                    </View>
                </View>

                <View style={styles.cardFooter}>
                    <View style={styles.infoBadge}>
                        <Ionicons name="calendar-outline" size={14} color={AGRO_COLORS.textSecondary} />
                        <Text style={styles.infoText}>{dateLabel}</Text>
                    </View>
                    <View style={styles.infoBadge}>
                        <Ionicons name="flask-outline" size={14} color={AGRO_COLORS.textSecondary} />
                        <Text style={styles.infoText}>{item.application_type || 'Técnica'}</Text>
                    </View>
                </View>
            </View>
        );
    };

    return (
        <BaseInternalScreen
            title="Receitas"
            subtitle="Prescrições agronômicas locais"
            roleLabel="Agrônomo"
            onBack={() => navigation.goBack()}
            scrollable={false}
            state={loading ? 'loading' : 'success'}
        >
            <AgroAddButton
                title="Nova receita agronômica"
                onPress={() => navigation.navigate('NovaReceita')}
            />

            <FlatList
                data={receitas}
                renderItem={renderItem}
                keyExtractor={(item) => item.uuid}
                contentContainerStyle={styles.list}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                    <AgroStateView
                        state="empty"
                        title="Nenhuma receita emitida"
                        description="Toque em nova receita agronômica para cadastrar uma prescrição offline."
                        actionLabel="Nova receita"
                        onAction={() => navigation.navigate('NovaReceita')}
                    />
                }
            />
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        list: { paddingBottom: 32, gap: 12 },
        card: {
            backgroundColor: colors.surface,
            borderRadius: AGRO_RADIUS.card,
            borderWidth: 1,
            borderColor: colors.border,
            padding: 16,
            gap: 12,
        },
        cardHeader: {
            flexDirection: 'row',
            alignItems: 'flex-start',
            gap: 12,
        },
        iconContainer: {
            width: 44,
            height: 44,
            borderRadius: 12,
            backgroundColor: colors.primarySoftBg,
            alignItems: 'center',
            justifyContent: 'center',
        },
        titleBlock: { flex: 1 },
        fieldTitle: { fontSize: 15, fontWeight: '800', color: colors.textPrimary, marginBottom: 2 },
        farmName: { fontSize: 12, fontWeight: '600', color: colors.textSecondary },
        statusBadge: {
            paddingHorizontal: 10,
            paddingVertical: 4,
            borderRadius: AGRO_RADIUS.pill,
        },
        statusText: { fontSize: 11, fontWeight: '800' },
        cardFooter: {
            flexDirection: 'row',
            alignItems: 'center',
            borderTopWidth: 1,
            borderTopColor: colors.border,
            paddingTop: 10,
            gap: 12,
        },
        infoBadge: {
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            backgroundColor: colors.surfaceMuted || colors.background,
            paddingHorizontal: 10,
            paddingVertical: 5,
            borderRadius: 8,
        },
        infoText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
    });
