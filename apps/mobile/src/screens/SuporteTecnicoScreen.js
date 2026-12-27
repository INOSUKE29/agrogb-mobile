import React, { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
    RefreshControl,
    ScrollView,
    StatusBar,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { getSupabase } from '../services/supabase';
import { showToast } from '../components/ui/Toast';

const FAQ_ITEMS = [
    {
        id: 'sync',
        q: 'Como sincronizar apontamentos offline?',
        a: 'Assim que o aparelho voltar a ter sinal 4G ou Wi-Fi, os registros pendentes entram na fila automática de sincronização. Você também pode conferir o status em Sincronização.',
    },
    {
        id: 'rbac',
        q: 'Como liberar acesso ao agrônomo sem mostrar dados financeiros?',
        a: 'Cadastre ou vincule o profissional com o perfil Agrônomo. O AgroGB oculta automaticamente telas de caixa, vendas, custos, manutenção e contratos.',
    },
    {
        id: 'sha256',
        q: 'Como funciona o selo SHA-256 da rastreabilidade?',
        a: 'Cada lote gera um código criptográfico único a partir de cultura, origem, data e volume. Ao exportar a etiqueta em PDF, o selo comprova a integridade do lote no Desktop e no Mobile.',
    },
    {
        id: 'frota',
        q: 'Onde lanço manutenção de máquinas e abastecimento?',
        a: 'Abra Gestão de Frota e toque nos atalhos Manutenção ou Combustível no topo. No Desktop, também é possível lançar o valor direto no Financeiro.',
    },
];

const CATEGORIAS = [
    { value: 'SINCRONIZACAO', label: 'Sincronização' },
    { value: 'ACESSO', label: 'Acesso' },
    { value: 'CAMPO', label: 'Campo' },
    { value: 'FINANCEIRO', label: 'Financeiro' },
    { value: 'OUTRO', label: 'Outro' },
];

const STATUS_META = {
    ABERTO: { label: 'Aberto', bg: '#FEF3C7', fg: '#92400E', darkBg: '#2E230F', darkFg: '#FBBF24' },
    EM_ATENDIMENTO: { label: 'Em atendimento', bg: '#E0F2FE', fg: '#075985', darkBg: '#132644', darkFg: '#7DD3FC' },
    RESOLVIDO: { label: 'Resolvido', bg: '#DCFCE7', fg: '#166534', darkBg: '#0F2E1E', darkFg: '#4ADE80' },
};

function formatDateBR(raw) {
    if (!raw) return '-';
    const p = String(raw).split('T')[0].split('-');
    return p.length === 3 ? `${p[2]}/${p[1]}/${p[0]}` : String(raw);
}

function isMissingRelationError(err) {
    if (!err) return false;
    const code = String(err.code || '').toUpperCase();
    const msg = String(err.message || '').toLowerCase();
    return (
        code === '42P01' ||
        code === 'PGRST205' ||
        msg.includes('could not find the table') ||
        msg.includes('does not exist')
    );
}

export default function SuporteTecnicoScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();

    const [openFaqId, setOpenFaqId] = useState(FAQ_ITEMS[0].id);
    const [tickets, setTickets] = useState([]);
    const [isConnected, setIsConnected] = useState(false);
    const [offlineNotice, setOfflineNotice] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    // Modal Abrir Chamado
    const [modalVisible, setModalVisible] = useState(false);
    const [assunto, setAssunto] = useState('');
    const [categoria, setCategoria] = useState('OUTRO');
    const [descricao, setDescricao] = useState('');
    const [saving, setSaving] = useState(false);

    const roleUpper = String(user?.role || 'PRODUTOR').trim().toUpperCase();

    const loadData = useCallback(async () => {
        try {
            const supabase = getSupabase();
            if (!supabase || !user?.id) {
                setIsConnected(false);
                setOfflineNotice('Sem conexão com a nuvem ou sessão ativa.');
                setTickets([]);
                return;
            }

            const { data, error } = await supabase
                .from('suporte_chamados')
                .select('*')
                .eq('is_deleted', 0)
                .order('created_at', { ascending: false });

            if (error) {
                if (isMissingRelationError(error)) {
                    setIsConnected(true);
                    setOfflineNotice('Aguardando aplicação da migration 20261227000006_campo_contratos_suporte.sql no Supabase.');
                } else {
                    setIsConnected(false);
                    setOfflineNotice('Não foi possível carregar seus chamados agora.');
                }
                setTickets([]);
            } else {
                setIsConnected(true);
                setOfflineNotice('');
                setTickets(Array.isArray(data) ? data : []);
            }
        } catch {
            setIsConnected(false);
            setOfflineNotice('Modo offline: sem acesso ao servidor.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [user?.id]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const openNewModal = () => {
        setAssunto('');
        setCategoria('OUTRO');
        setDescricao('');
        setModalVisible(true);
    };

    const handleSave = async () => {
        if (assunto.trim().length < 3) {
            Alert.alert('Atenção', 'Informe o assunto do chamado.');
            return;
        }
        if (descricao.trim().length < 6) {
            Alert.alert('Atenção', 'Descreva o problema ou dúvida com mais detalhes.');
            return;
        }

        const supabase = getSupabase();
        if (!supabase || !user?.id) {
            Alert.alert('Sem conexão', 'É necessário estar conectado ao servidor para abrir chamados.');
            return;
        }

        setSaving(true);
        try {
            const { error } = await supabase.from('suporte_chamados').insert({
                user_id: user.id,
                assunto: assunto.trim(),
                categoria,
                descricao: descricao.trim(),
                app_versao: 'AgroGB Mobile',
                perfil_usuario: roleUpper,
                status: 'ABERTO',
                last_updated: new Date().toISOString(),
            });
            if (error) {
                Alert.alert('Erro', error.message || 'Falha ao abrir chamado.');
                return;
            }
            setModalVisible(false);
            showToast('Chamado enviado com sucesso!', 'success');
            await loadData();
        } catch (err) {
            Alert.alert('Erro', err?.message || 'Falha ao enviar chamado.');
        } finally {
            setSaving(false);
        }
    };

    const handleDeleteTicket = (ticket) => {
        Alert.alert('Remover Chamado', `Excluir o chamado "${ticket.assunto}"?`, [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'Excluir',
                style: 'destructive',
                onPress: async () => {
                    const supabase = getSupabase();
                    if (!supabase) return;
                    const { error } = await supabase
                        .from('suporte_chamados')
                        .update({ is_deleted: 1, last_updated: new Date().toISOString() })
                        .eq('uuid', ticket.uuid);
                    if (error) {
                        Alert.alert('Erro', error.message || 'Falha ao remover.');
                        return;
                    }
                    showToast('Chamado removido.', 'success');
                    loadData();
                },
            },
        ]);
    };

    return (
        <View style={[styles.root, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" />

            <LinearGradient
                colors={colors.heroGradient}
                style={[styles.hero, { paddingTop: Math.max(insets.top, 12) + 8 }]}
            >
                <View style={styles.heroRow}>
                    <TouchableOpacity style={styles.iconBtn} onPress={() => navigation.goBack()} accessibilityLabel="Voltar">
                        <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.heroTitle}>Suporte Técnico</Text>
                        <Text style={styles.heroSubtitle}>Ajuda rápida, diagnóstico e chamados</Text>
                    </View>
                    <TouchableOpacity style={styles.iconBtn} onPress={openNewModal} accessibilityLabel="Abrir chamado">
                        <Ionicons name="add" size={24} color="#FFFFFF" />
                    </TouchableOpacity>
                </View>
                <Svg width="100%" height={24} viewBox="0 0 1440 48" preserveAspectRatio="none" style={styles.wave}>
                    <Path d="M0,24 C360,52 1080,-4 1440,24 L1440,48 L0,48 Z" fill={colors.background} />
                </Svg>
            </LinearGradient>

            <ScrollView
                showsVerticalScrollIndicator={false}
                contentContainerStyle={[styles.scrollContent, { paddingBottom: Math.max(insets.bottom, 24) + 24 }]}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={() => {
                            setRefreshing(true);
                            loadData();
                        }}
                        tintColor={colors.primary}
                    />
                }
            >
                {offlineNotice ? (
                    <View
                        style={[
                            styles.noticeBanner,
                            {
                                backgroundColor: isDark ? '#2E230F' : '#FEF3C7',
                                borderColor: isDark ? '#78350F' : '#FCD34D',
                            },
                        ]}
                    >
                        <Ionicons name="warning-outline" size={18} color={isDark ? '#FBBF24' : '#92400E'} />
                        <Text style={[styles.noticeText, { color: isDark ? '#FDE68A' : '#92400E' }]}>
                            {offlineNotice}
                        </Text>
                    </View>
                ) : null}

                {/* Diagnóstico da conta */}
                <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                    <View style={styles.diagHeader}>
                        <Ionicons name="headset-outline" size={22} color={colors.primary} />
                        <View style={{ flex: 1 }}>
                            <Text style={[styles.cardTitle, { color: colors.text }]}>Atendimento AgroGB</Text>
                            <Text style={[styles.subText, { color: colors.textSecondary }]}>Seg a Sáb • 07:00 às 19:00</Text>
                        </View>
                        <View
                            style={[
                                styles.badge,
                                {
                                    backgroundColor: isConnected
                                        ? (isDark ? '#0F2E1E' : '#DCFCE7')
                                        : (isDark ? '#3B1518' : '#FEE2E2'),
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.badgeText,
                                    {
                                        color: isConnected
                                            ? (isDark ? '#4ADE80' : '#166534')
                                            : (isDark ? '#FCA5A5' : '#991B1B'),
                                    },
                                ]}
                            >
                                {isConnected ? 'Online' : 'Offline'}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.diagGrid}>
                        <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                            Conta: <Text style={{ color: colors.text, fontWeight: '700' }}>{user?.email || '-'}</Text>
                        </Text>
                        <Text style={[styles.metaLine, { color: colors.textSecondary }]}>
                            Perfil: <Text style={{ color: colors.text, fontWeight: '700' }}>{roleUpper}</Text>
                        </Text>
                    </View>

                    <TouchableOpacity
                        style={[styles.primaryBtn, { backgroundColor: colors.primary }]}
                        onPress={openNewModal}
                    >
                        <Ionicons name="chatbubble-ellipses-outline" size={18} color="#FFFFFF" />
                        <Text style={styles.primaryBtnText}>Abrir Chamado</Text>
                    </TouchableOpacity>
                </View>

                {/* FAQ Acordeão */}
                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>DÚVIDAS FREQUENTES</Text>
                <View style={styles.faqGroup}>
                    {FAQ_ITEMS.map((faq) => {
                        const expanded = openFaqId === faq.id;
                        return (
                            <TouchableOpacity
                                key={faq.id}
                                activeOpacity={0.85}
                                style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}
                                onPress={() => setOpenFaqId(expanded ? null : faq.id)}
                            >
                                <View style={styles.faqRow}>
                                    <Text style={[styles.faqQ, { color: colors.text }]}>{faq.q}</Text>
                                    <Ionicons
                                        name={expanded ? 'chevron-up' : 'chevron-down'}
                                        size={20}
                                        color={colors.textSecondary}
                                    />
                                </View>
                                {expanded ? (
                                    <Text style={[styles.faqA, { color: colors.textSecondary }]}>{faq.a}</Text>
                                ) : null}
                            </TouchableOpacity>
                        );
                    })}
                </View>

                {/* Meus Chamados */}
                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                    MEUS CHAMADOS ({tickets.length})
                </Text>

                {loading ? (
                    <ActivityIndicator size="small" color={colors.primary} style={{ marginVertical: 16 }} />
                ) : tickets.length === 0 ? (
                    <View style={[styles.emptyBox, { backgroundColor: colors.card, borderColor: colors.border }]}>
                        <Ionicons name="mail-open-outline" size={28} color={colors.textSecondary} />
                        <Text style={[styles.subText, { color: colors.textSecondary, textAlign: 'center' }]}>
                            Nenhum chamado aberto até o momento.
                        </Text>
                    </View>
                ) : (
                    <View style={styles.faqGroup}>
                        {tickets.map((t) => {
                            const meta = STATUS_META[t.status] || STATUS_META.ABERTO;
                            return (
                                <View key={t.uuid} style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
                                    <View style={styles.faqRow}>
                                        <View style={{ flex: 1 }}>
                                            <Text style={[styles.cardTitle, { color: colors.text }]}>{t.assunto}</Text>
                                            <Text style={[styles.subText, { color: colors.textSecondary }]}>
                                                {t.categoria} • {formatDateBR(t.created_at)}
                                            </Text>
                                        </View>
                                        <View style={[styles.badge, { backgroundColor: isDark ? meta.darkBg : meta.bg }]}>
                                            <Text style={[styles.badgeText, { color: isDark ? meta.darkFg : meta.fg }]}>
                                                {meta.label}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={[styles.faqA, { color: colors.textSecondary }]}>{t.descricao}</Text>
                                    <TouchableOpacity
                                        style={[styles.deleteSmallBtn, { backgroundColor: isDark ? '#3B1518' : '#FEE2E2' }]}
                                        onPress={() => handleDeleteTicket(t)}
                                    >
                                        <Ionicons name="trash-outline" size={16} color={isDark ? '#FCA5A5' : '#DC2626'} />
                                        <Text style={{ color: isDark ? '#FCA5A5' : '#DC2626', fontSize: 13, fontWeight: '700' }}>
                                            Remover
                                        </Text>
                                    </TouchableOpacity>
                                </View>
                            );
                        })}
                    </View>
                )}
            </ScrollView>

            <Modal visible={modalVisible} animationType="slide" transparent>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalSheet, { backgroundColor: colors.card }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.text }]}>Abrir Chamado</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)} style={styles.modalClose}>
                                <Ionicons name="close" size={22} color={colors.text} />
                            </TouchableOpacity>
                        </View>

                        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.formBody}>
                            <Text style={[styles.label, { color: colors.text }]}>Categoria</Text>
                            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
                                {CATEGORIAS.map((c) => (
                                    <TouchableOpacity
                                        key={c.value}
                                        style={[
                                            styles.chip,
                                            {
                                                borderColor: categoria === c.value ? colors.primary : colors.border,
                                                backgroundColor: categoria === c.value ? colors.primary : colors.background,
                                            },
                                        ]}
                                        onPress={() => setCategoria(c.value)}
                                    >
                                        <Text style={{ color: categoria === c.value ? '#FFFFFF' : colors.text, fontWeight: '700', fontSize: 13 }}>
                                            {c.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </ScrollView>

                            <Text style={[styles.label, { color: colors.text }]}>Assunto *</Text>
                            <TextInput
                                style={styles.input}
                                value={assunto}
                                onChangeText={setAssunto}
                                placeholder="Ex.: Dúvida na sincronização"
                                placeholderTextColor="#64748B"
                            />

                            <Text style={[styles.label, { color: colors.text }]}>Descrição *</Text>
                            <TextInput
                                style={[styles.input, { minHeight: 110, textAlignVertical: 'top' }]}
                                value={descricao}
                                onChangeText={setDescricao}
                                placeholder="Explique o que aconteceu ou o que você precisa..."
                                placeholderTextColor="#64748B"
                                multiline
                            />

                            <TouchableOpacity
                                style={[styles.submitBtn, { backgroundColor: colors.primary }]}
                                onPress={handleSave}
                                disabled={saving}
                            >
                                {saving ? (
                                    <ActivityIndicator color="#FFFFFF" />
                                ) : (
                                    <Text style={styles.submitBtnText}>Enviar Chamado</Text>
                                )}
                            </TouchableOpacity>
                        </ScrollView>
                    </View>
                </View>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    root: { flex: 1 },
    hero: { paddingHorizontal: 16, paddingBottom: 24, position: 'relative' },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    iconBtn: {
        width: 48,
        height: 48,
        borderRadius: 24,
        backgroundColor: 'rgba(255,255,255,0.16)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    heroSubtitle: { fontSize: 13, color: 'rgba(255,255,255,0.85)', marginTop: 2 },
    wave: { position: 'absolute', bottom: -1, left: 0, right: 0 },
    scrollContent: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
    noticeBanner: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 12, borderWidth: 1 },
    noticeText: { flex: 1, fontSize: 13, fontWeight: '600', lineHeight: 18 },
    sectionTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6, marginTop: 6 },
    faqGroup: { gap: 10 },
    card: { borderRadius: 16, borderWidth: 1, padding: 14, gap: 8 },
    diagHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    diagGrid: { gap: 4 },
    cardTitle: { fontSize: 16, fontWeight: '800' },
    subText: { fontSize: 13, fontWeight: '600' },
    metaLine: { fontSize: 13 },
    badge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    badgeText: { fontSize: 11, fontWeight: '800' },
    primaryBtn: { minHeight: 48, borderRadius: 12, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 4 },
    primaryBtnText: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
    faqRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
    faqQ: { flex: 1, fontSize: 14.5, fontWeight: '800' },
    faqA: { fontSize: 13.5, lineHeight: 20 },
    emptyBox: { borderRadius: 16, borderWidth: 1, padding: 20, alignItems: 'center', gap: 8 },
    deleteSmallBtn: {
        alignSelf: 'flex-start',
        minHeight: 40,
        paddingHorizontal: 12,
        borderRadius: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'flex-end' },
    modalSheet: { maxHeight: '88%', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 16, paddingHorizontal: 18, paddingBottom: 24 },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
    modalTitle: { fontSize: 18, fontWeight: '800' },
    modalClose: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
    formBody: { gap: 10, paddingBottom: 16 },
    label: { fontSize: 13, fontWeight: '700', marginTop: 4 },
    input: {
        minHeight: 48,
        borderRadius: 12,
        backgroundColor: '#FFFFFF',
        color: '#0F172A',
        borderWidth: 1,
        borderColor: '#CBD5E1',
        paddingHorizontal: 14,
        paddingVertical: 10,
        fontSize: 16,
    },
    chipsScroll: { gap: 8 },
    chip: { minHeight: 44, paddingHorizontal: 14, borderRadius: 10, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
    submitBtn: { minHeight: 52, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginTop: 10 },
    submitBtnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
});
