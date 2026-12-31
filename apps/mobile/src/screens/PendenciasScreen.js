import React, { useState, useCallback, useMemo } from 'react';
import { View, Text, StyleSheet, Alert, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { getAlertasAtivos, resolverAlerta } from '../database/database';
import LocalReminderModal from '../components/LocalReminderModal';
import { getReminderCategoryMeta } from '../services/LocalReminderService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

export default function PendenciasScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [alertas, setAlertas] = useState([]);
    const [loading, setLoading] = useState(true);
    const [reminderModalVisible, setReminderModalVisible] = useState(false);

    const loadAlertas = useCallback(async () => {
        try {
            const data = await getAlertasAtivos();
            setAlertas(Array.isArray(data) ? data : []);
        } catch (err) {
            console.error('[PendenciasScreen] Erro ao carregar alertas:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadAlertas();
        }, [loadAlertas])
    );

    const handleResolver = (alerta) => {
        Alert.alert(
            'Resolver Pendência',
            'Tem certeza que já resolveu esta pendência e deseja limpar este aviso?',
            [
                { text: 'Cancelar', style: 'cancel' },
                {
                    text: 'Sim, Resolvido',
                    onPress: async () => {
                        await resolverAlerta(alerta.uuid);
                        loadAlertas();
                    },
                },
            ]
        );
    };

    const screenState = loading ? 'loading' : alertas.length === 0 ? 'empty' : 'success';

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Pendências"
                subtitle="Alertas de estoque, cadastros e lembretes"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                state={screenState}
                stateTitle={loading ? 'Verificando pendências...' : 'Tudo Limpo!'}
                stateDescription="Nenhuma pendência encontrada. Você pode agendar lembretes offline tocando no botão + abaixo."
            >
                {alertas.map((alerta) => {
                    const isEstoque = alerta.tipo === 'ESTOQUE_NEGATIVO';
                    const reminderMeta = getReminderCategoryMeta(alerta.tipo);
                    const iconName = isEstoque
                        ? 'cube-outline'
                        : reminderMeta?.icon || 'document-text-outline';
                    const badgeColor = isEstoque
                        ? AGRO_COLORS.danger
                        : reminderMeta
                        ? AGRO_COLORS.primary
                        : AGRO_COLORS.amberDark;
                    const badgeBg = isEstoque
                        ? AGRO_COLORS.dangerBg
                        : reminderMeta
                        ? AGRO_COLORS.primarySoftBg
                        : AGRO_COLORS.amberSoft;
                    const titleLabel = isEstoque
                        ? 'ESTOQUE NEGATIVO'
                        : reminderMeta
                        ? `LEMBRETE • ${reminderMeta.label.toUpperCase()}`
                        : 'FICHA TÉCNICA FALTANTE';
                    const cardVariant = isEstoque ? 'danger' : reminderMeta ? 'accent' : 'amber';

                    return (
                        <AgroCard
                            key={alerta.uuid}
                            variant={cardVariant}
                            style={styles.card}
                        >
                            <View style={styles.cardHeader}>
                                <View style={[styles.iconBox, { backgroundColor: badgeBg }]}>
                                    <Ionicons name={iconName} size={20} color={badgeColor} />
                                </View>
                                <View style={styles.headerInfo}>
                                    <Text style={[styles.tipo, { color: badgeColor }]}>
                                        {titleLabel}
                                    </Text>
                                    <Text style={styles.data}>
                                        {alerta.data_criacao
                                            ? new Date(alerta.data_criacao).toLocaleString('pt-BR')
                                            : ''}
                                    </Text>
                                </View>
                            </View>

                            <Text style={styles.mensagem}>{alerta.mensagem}</Text>

                            <AgroButton
                                title="Marcar como resolvido"
                                icon="checkmark-circle-outline"
                                onPress={() => handleResolver(alerta)}
                                style={styles.resolveBtn}
                            />
                        </AgroCard>
                    );
                })}
            </BaseInternalScreen>

            <TouchableOpacity
                testID="pendencias-add-reminder"
                accessibilityRole="button"
                accessibilityLabel="Agendar novo lembrete offline"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => setReminderModalVisible(true)}
            >
                <Ionicons name="alarm-outline" size={26} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <LocalReminderModal
                visible={reminderModalVisible}
                onClose={() => setReminderModalVisible(false)}
                onSaved={(result) => {
                    loadAlertas();
                    Alert.alert(
                        'Lembrete Salvo',
                        result?.notificationScheduled
                            ? 'Lembrete agendado no aparelho (funciona mesmo sem internet).'
                            : 'Lembrete salvo em Pendências. Ative as notificações do aparelho se desejar aviso sonoro.'
                    );
                }}
            />
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: {
        flex: 1,
    },
    card: {
        gap: 12,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    iconBox: {
        width: 40,
        height: 40,
        borderRadius: AGRO_RADIUS.sm,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerInfo: {
        flex: 1,
    },
    tipo: {
        fontSize: 12,
        fontWeight: '800',
        letterSpacing: 0.4,
    },
    data: {
        fontSize: 11.5,
        color: AGRO_COLORS.textMuted,
        marginTop: 2,
    },
    mensagem: {
        fontSize: 14.5,
        fontWeight: '500',
        color: AGRO_COLORS.textPrimary,
        lineHeight: 21,
    },
    resolveBtn: {
        marginTop: 2,
    },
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
