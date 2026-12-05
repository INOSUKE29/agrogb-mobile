import React, { useState, useCallback } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { getAlertasAtivos, resolverAlerta } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AGRO_COLORS,
    AGRO_RADIUS,
} from '../design-system';

export default function PendenciasScreen({ navigation }) {
    const [alertas, setAlertas] = useState([]);
    const [loading, setLoading] = useState(true);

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
        <BaseInternalScreen
            title="Pendências"
            subtitle="Alertas de estoque e cadastros"
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            state={screenState}
            stateTitle={loading ? 'Verificando pendências...' : 'Tudo Limpo!'}
            stateDescription="Nenhuma pendência encontrada. Sua operação está 100% em dia."
        >
            {alertas.map((alerta) => {
                const isEstoque = alerta.tipo === 'ESTOQUE_NEGATIVO';
                const iconName = isEstoque ? 'cube-outline' : 'document-text-outline';
                const badgeColor = isEstoque ? AGRO_COLORS.danger : AGRO_COLORS.amberDark;
                const badgeBg = isEstoque ? AGRO_COLORS.dangerBg : AGRO_COLORS.amberSoft;

                return (
                    <AgroCard
                        key={alerta.uuid}
                        variant={isEstoque ? 'danger' : 'amber'}
                        style={styles.card}
                    >
                        <View style={styles.cardHeader}>
                            <View style={[styles.iconBox, { backgroundColor: badgeBg }]}>
                                <Ionicons name={iconName} size={20} color={badgeColor} />
                            </View>
                            <View style={styles.headerInfo}>
                                <Text style={[styles.tipo, { color: badgeColor }]}>
                                    {isEstoque ? 'ESTOQUE NEGATIVO' : 'FICHA TÉCNICA FALTANTE'}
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
    );
}

const styles = StyleSheet.create({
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
});
