import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    TouchableOpacity,
    StyleSheet,
    Modal,
    Alert,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { executeQuery, insertCadernoNota } from '../database/database';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    AgroInput,
    useAgroColors,
    AGRO_RADIUS,
    AGRO_SHADOWS,
} from '../design-system';

const getIconMeta = (tipo, AGRO_COLORS) => {
    switch (tipo) {
        case 'COLHEITA':
        case 'ADUBAÇÃO':
            return { name: tipo === 'COLHEITA' ? 'leaf' : 'flask', color: AGRO_COLORS.primary, bg: AGRO_COLORS.primarySoftBg, variant: 'accent' };
        case 'VENDA':
            return { name: 'cash', color: AGRO_COLORS.info, bg: AGRO_COLORS.infoBg, variant: 'default' };
        case 'CUSTO':
            return { name: 'trending-down', color: AGRO_COLORS.danger, bg: AGRO_COLORS.dangerBg, variant: 'danger' };
        case 'COMPRA':
            return { name: 'cart', color: AGRO_COLORS.amberDark, bg: AGRO_COLORS.amberSoft, variant: 'amber' };
        case 'PLANTIO':
            return { name: 'analytics', color: AGRO_COLORS.primary, bg: AGRO_COLORS.primarySoftBg, variant: 'accent' };
        default:
            return { name: 'document-text', color: AGRO_COLORS.textSecondary, bg: AGRO_COLORS.surfaceMuted, variant: 'default' };
    }
};

export default function CadernoCampoScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [timeline, setTimeline] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalVisible, setModalVisible] = useState(false);
    const [notaTexto, setNotaTexto] = useState('');

    const loadTimeline = useCallback(async () => {
        setLoading(true);
        try {
            const query = `
                SELECT 'COLHEITA' as tipo, data, cultura || ' - ' || produto || ' (' || quantidade || 'kg)' as descricao, observacao
                FROM colheitas WHERE is_deleted = 0
                UNION ALL
                SELECT 'VENDA' as tipo, data, cliente || ' - ' || produto || ' (R$ ' || valor || ')' as descricao, observacao
                FROM vendas WHERE is_deleted = 0
                UNION ALL
                SELECT 'CUSTO' as tipo, data, tipo || ' - ' || produto || ' (R$ ' || valor_total || ')' as descricao, observacao
                FROM custos WHERE is_deleted = 0
                UNION ALL
                SELECT 'COMPRA' as tipo, data, item || ' (R$ ' || valor || ')' as descricao, observacao
                FROM compras WHERE is_deleted = 0
                UNION ALL
                SELECT 'PLANTIO' as tipo, data, cultura || ' (' || quantidade_pes || ' area/pes)' as descricao, observacao
                FROM plantio WHERE is_deleted = 0
                UNION ALL
                SELECT 'ANOTAÇÃO' as tipo, data, 'Nota Manual' as descricao, observacao
                FROM caderno_notas WHERE is_deleted = 0
                ORDER BY data DESC
                LIMIT 50
            `;

            const res = await executeQuery(query);
            const data = [];
            for (let i = 0; i < res.rows.length; i++) {
                const row = { ...res.rows.item(i) };
                if (row.tipo === 'ANOTAÇÃO' && row.observacao && row.observacao.toUpperCase().startsWith('[ADUBAÇÃO')) {
                    row.tipo = 'ADUBAÇÃO';
                }
                data.push(row);
            }
            setTimeline(data);
        } catch (e) {
            console.error('Timeline Error:', e);
        } finally {
            setLoading(false);
        }
    }, []);

    useFocusEffect(
        useCallback(() => {
            loadTimeline();
        }, [loadTimeline])
    );

    const handleSaveNota = async () => {
        if (!notaTexto.trim()) {
            Alert.alert('Aviso', 'Escreva a anotação do seu dia na fazenda antes de salvar!');
            return;
        }
        try {
            await insertCadernoNota({ observacao: notaTexto.trim(), data: new Date().toISOString() });
            setNotaTexto('');
            setModalVisible(false);
            loadTimeline();
            Alert.alert('Nota Salva', 'Anotação adicionada ao caderno de campo com sucesso!');
        } catch {
            Alert.alert('Erro', 'Não conseguimos salvar a sua anotação agora.');
        }
    };

    const screenState = loading ? 'loading' : timeline.length === 0 ? 'empty' : 'success';

    return (
        <View style={styles.root}>
            <BaseInternalScreen
                title="Caderno de Campo"
                subtitle="Linha do tempo da fazenda"
                roleLabel="Produtor"
                onBack={() => navigation.goBack()}
                state={screenState}
                stateTitle="Sem registros no momento"
                stateDescription="Suas colheitas, plantios, movimentações e anotações aparecerão aqui."
                stateActionLabel="Nova anotação"
                onStateAction={() => setModalVisible(true)}
                contentContainerStyle={styles.scrollContent}
            >
                {timeline.map((item, index) => {
                    const iconCfg = getIconMeta(item.tipo, AGRO_COLORS);
                    const date = item.data?.includes('T') ? item.data.split('T')[0] : item.data;
                    const formattedDate = date ? date.split('-').reverse().join('/') : '--/--/--';

                    return (
                        <View key={`${item.tipo}-${index}`} style={styles.timelineRow}>
                            <View style={styles.timelineLeft}>
                                <View style={[styles.iconCircle, { backgroundColor: iconCfg.bg, borderColor: iconCfg.color }]}>
                                    <Ionicons name={iconCfg.name} size={16} color={iconCfg.color} />
                                </View>
                                {index < timeline.length - 1 ? <View style={styles.verticalLine} /> : null}
                            </View>

                            <View style={styles.timelineContent}>
                                <Text style={styles.dateText}>{formattedDate}</Text>
                                <AgroCard variant={iconCfg.variant} style={styles.itemCard}>
                                    <Text style={[styles.tipoBadge, { color: iconCfg.color }]}>{item.tipo}</Text>
                                    <Text style={styles.descText}>{item.descricao}</Text>
                                    {item.observacao ? (
                                        <View style={styles.obsBox}>
                                            <Ionicons
                                                name="chatbubble-ellipses-outline"
                                                size={14}
                                                color={AGRO_COLORS.textMuted}
                                            />
                                            <Text style={styles.obsText} selectable>
                                                {item.observacao}
                                            </Text>
                                        </View>
                                    ) : null}
                                </AgroCard>
                            </View>
                        </View>
                    );
                })}
            </BaseInternalScreen>

            <TouchableOpacity
                accessibilityRole="button"
                accessibilityLabel="Nova anotação"
                style={[styles.fab, AGRO_SHADOWS.floating]}
                onPress={() => setModalVisible(true)}
            >
                <Ionicons name="pencil" size={26} color={AGRO_COLORS.textOnDark} />
            </TouchableOpacity>

            <Modal visible={modalVisible} transparent animationType="slide">
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.overlay}>
                    <View style={styles.modalContent}>
                        <View style={styles.modalHeaderRow}>
                            <Text style={styles.modalTitle}>Nova Anotação</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.closeBtn}>
                                <Ionicons name="close" size={22} color={AGRO_COLORS.textSecondary} />
                            </TouchableOpacity>
                        </View>

                        <AgroInput
                            label="O que aconteceu hoje?"
                            uppercase
                            placeholder="Descreva detalhes climáticos, adubação ou observações..."
                            value={notaTexto}
                            onChangeText={setNotaTexto}
                            multiline
                            inputStyle={styles.multilineInput}
                        />

                        <AgroButton title="Salvar no Caderno" icon="checkmark-circle-outline" onPress={handleSaveNota} />
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const createStyles = (AGRO_COLORS) => StyleSheet.create({
    root: { flex: 1 },
    scrollContent: { paddingBottom: 100, gap: 0 },
    timelineRow: { flexDirection: 'row' },
    timelineLeft: { alignItems: 'center', width: 38, marginRight: 12 },
    iconCircle: {
        width: 34,
        height: 34,
        borderRadius: AGRO_RADIUS.pill,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1.5,
    },
    verticalLine: { width: 2, flex: 1, backgroundColor: AGRO_COLORS.border, marginVertical: 4 },
    timelineContent: { flex: 1, paddingBottom: 18 },
    dateText: { fontSize: 11, fontWeight: '800', color: AGRO_COLORS.textMuted, marginBottom: 6 },
    itemCard: { gap: 6, padding: 14 },
    tipoBadge: { fontSize: 10.5, fontWeight: '800', letterSpacing: 0.5 },
    descText: { fontSize: 14.5, fontWeight: '700', color: AGRO_COLORS.textPrimary },
    obsBox: {
        marginTop: 6,
        padding: 10,
        backgroundColor: AGRO_COLORS.background,
        borderRadius: AGRO_RADIUS.sm,
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: 6,
    },
    obsText: { fontSize: 12.5, color: AGRO_COLORS.textSecondary, flex: 1, lineHeight: 18 },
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
    overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
    modalContent: {
        backgroundColor: AGRO_COLORS.surface,
        borderTopLeftRadius: AGRO_RADIUS.sheet,
        borderTopRightRadius: AGRO_RADIUS.sheet,
        padding: 22,
        paddingBottom: 32,
        gap: 16,
    },
    modalHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    modalTitle: { fontSize: 18, fontWeight: '800', color: AGRO_COLORS.textPrimary },
    closeBtn: {
        width: 36,
        height: 36,
        borderRadius: AGRO_RADIUS.pill,
        backgroundColor: AGRO_COLORS.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    multilineInput: { minHeight: 110, textAlignVertical: 'top' },
});
