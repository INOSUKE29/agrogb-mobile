import React, { useCallback, useMemo, useState } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    ScrollView,
    TouchableOpacity,
    TextInput,
    RefreshControl,
    StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';

import { useTheme } from '../theme/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { executeQuery } from '../database/database';
import { getSupabase } from '../services/supabase';
import AgroButton from '../components/common/AgroButton';

/**
 * Histórico Técnico de Aplicações (RBAC-safe: ZERO valores R$).
 * Funciona 100% offline-first lendo SQLite (aplicacoes + talhoes + fertirrigacao opcional).
 */
function formatDateBR(raw) {
    if (!raw) return '-';
    const datePart = String(raw).split('T')[0];
    const parts = datePart.split('-');
    if (parts.length !== 3) return String(raw);
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

function getTodayISO() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, '0');
    const d = String(now.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
}

function extractISODate(raw) {
    if (!raw) return '';
    return String(raw).split('T')[0];
}

export default function HistoricoAplicacoesScreen({ route, navigation }) {
    const insets = useSafeAreaInsets();
    const { colors, isDark } = useTheme();
    const { user } = useAuth();
    const clientId = route?.params?.clientId || null;

    const [talhoes, setTalhoes] = useState([]);
    const [records, setRecords] = useState([]);
    const [selectedTalhao, setSelectedTalhao] = useState('ALL');
    const [carenciaFilter, setCarenciaFilter] = useState('all'); // 'all' | 'active' | 'released'
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const todayISO = getTodayISO();
    const roleUpper = String(user?.role || '').toUpperCase();
    const roleLabel =
        roleUpper === 'AGRONOMO'
            ? 'Agrônomo'
            : roleUpper === 'ADMIN'
                ? 'Admin'
                : 'Produtor';

    const loadData = useCallback(async () => {
        try {
            // 1. Talhões (mescla fields canônica + talhoes legado)
            const seenT = new Set();
            const tRows = [];
            try {
                const resF = await executeQuery(
                    'SELECT uuid, nome FROM fields WHERE is_deleted = 0 ORDER BY nome ASC'
                );
                for (let i = 0; i < resF.rows.length; i++) {
                    const row = resF.rows.item(i);
                    const key = String(row.nome || '').trim().toUpperCase();
                    if (key && !seenT.has(key)) {
                        seenT.add(key);
                        tRows.push(row);
                    }
                }
            } catch {
                // Fallback para talhoes
            }
            try {
                const resT = await executeQuery(
                    'SELECT uuid, nome FROM talhoes WHERE is_deleted = 0 ORDER BY nome ASC'
                );
                for (let i = 0; i < resT.rows.length; i++) {
                    const row = resT.rows.item(i);
                    const key = String(row.nome || '').trim().toUpperCase();
                    if (key && !seenT.has(key)) {
                        seenT.add(key);
                        tRows.push(row);
                    }
                }
            } catch {
                // Ignora
            }
            tRows.sort((a, b) => String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR'));
            setTalhoes(tRows);

            // 2. Aplicações (sem valores financeiros)
            const resA = await executeQuery(
                `SELECT a.uuid, a.talhao_uuid, a.produto_nome, a.praga_alvo,
                        a.dose_ha, a.volume_calda_l, a.carencia_dias,
                        a.data, a.data_liberacao,
                        a.fora_do_plano, a.recommendation_uuid, a.notificado_agronomo,
                        COALESCE(f.nome, t.nome, a.talhao_nome, 'Talhão') as talhao_nome
                 FROM aplicacoes a
                 LEFT JOIN fields f ON a.talhao_uuid = f.uuid
                 LEFT JOIN talhoes t ON a.talhao_uuid = t.uuid
                 WHERE a.is_deleted = 0
                 ORDER BY a.data DESC`
            );
            const combined = [];
            const seenAppKeys = new Set();
            for (let i = 0; i < resA.rows.length; i++) {
                const row = resA.rows.item(i);
                const appKey = `apl-${row.uuid}`;
                seenAppKeys.add(appKey);
                const libISO = extractISODate(row.data_liberacao);
                const inCarencia = Boolean(libISO && libISO > todayISO);
                const foraDoPlano = Number(row.fora_do_plano) === 1 || String(row.praga_alvo || '').toUpperCase().includes('FORA DO PLANO');
                combined.push({
                    key: appKey,
                    kind: 'Aplicação',
                    talhaoUuid: row.talhao_uuid || '',
                    talhaoNome: row.talhao_nome || 'Talhão',
                    produtoNome: row.produto_nome || 'Produto não informado',
                    pragaAlvo: row.praga_alvo || '',
                    dose: row.dose_ha || '',
                    volumeCalda: row.volume_calda_l || '',
                    carenciaDias: row.carencia_dias,
                    data: extractISODate(row.data),
                    dataLiberacao: libISO,
                    inCarencia,
                    foraDoPlano,
                    recommendationUuid: row.recommendation_uuid || null,
                    notificadoAgronomo: Number(row.notificado_agronomo) === 1,
                });
            }

            // P0-3b: Quando aberto pelo agrônomo com cliente vinculado, mescla aplicações remotas (zero R$)
            const targetClientId = clientId || (roleUpper === 'AGRONOMO' ? null : user?.id || null);
            if (targetClientId) {
                try {
                    const supabase = getSupabase();
                    if (supabase) {
                        const { data: remoteApps } = await supabase
                            .from('aplicacoes')
                            .select('uuid, id, talhao_uuid, produto_nome, produto, praga_alvo, dose_ha, volume_calda_l, carencia_dias, data, data_liberacao')
                            .eq('user_id', targetClientId)
                            .eq('is_deleted', 0)
                            .order('data', { ascending: false })
                            .limit(60);
                        if (Array.isArray(remoteApps)) {
                            for (const row of remoteApps) {
                                const appKey = `apl-${row.uuid || row.id}`;
                                if (seenAppKeys.has(appKey)) continue;
                                seenAppKeys.add(appKey);
                                const libISO = extractISODate(row.data_liberacao);
                                const inCarencia = Boolean(libISO && libISO > todayISO);
                                const foraDoPlano = String(row.praga_alvo || '').toUpperCase().includes('FORA DO PLANO');
                                combined.push({
                                    key: appKey,
                                    kind: 'Aplicação',
                                    talhaoUuid: row.talhao_uuid || '',
                                    talhaoNome: 'Talhão',
                                    produtoNome: row.produto_nome || row.produto || 'Produto não informado',
                                    pragaAlvo: row.praga_alvo || '',
                                    dose: row.dose_ha || '',
                                    volumeCalda: row.volume_calda_l || '',
                                    carenciaDias: row.carencia_dias ?? null,
                                    data: extractISODate(row.data),
                                    dataLiberacao: libISO,
                                    inCarencia,
                                    foraDoPlano,
                                    recommendationUuid: null,
                                    notificadoAgronomo: true,
                                });
                            }
                        }
                    }
                } catch {
                    // Offline ou RLS — mantém SQLite local
                }
            }

            // 3. Fertirrigação (opcional — não quebra caso tabela não exista)
            try {
                const resF = await executeQuery(
                    `SELECT f.uuid, f.talhao_uuid, f.produto_nome, f.dosagem,
                            f.volume_agua_l, f.data, t.nome as talhao_nome
                     FROM fertirrigacao f
                     LEFT JOIN talhoes t ON f.talhao_uuid = t.uuid
                     WHERE (f.is_deleted = 0 OR f.is_deleted IS NULL)
                     ORDER BY f.data DESC`
                );
                for (let i = 0; i < resF.rows.length; i++) {
                    const row = resF.rows.item(i);
                    combined.push({
                        key: `fert-${row.uuid}`,
                        kind: 'Fertirrigação',
                        talhaoUuid: row.talhao_uuid || '',
                        talhaoNome: row.talhao_nome || 'Talhão',
                        produtoNome: row.produto_nome || 'Fertirrigação',
                        pragaAlvo: '',
                        dose: row.dosagem || '',
                        volumeCalda: row.volume_agua_l || '',
                        carenciaDias: null,
                        data: extractISODate(row.data),
                        dataLiberacao: '',
                        inCarencia: false,
                    });
                }
            } catch {
                // Tabela ou colunas de fertirrigacao indisponíveis nesta instalação
            }

            combined.sort((a, b) => (b.data || '').localeCompare(a.data || ''));
            setRecords(combined);
        } catch (err) {
            console.error('[HistoricoAplicacoesScreen] Erro ao carregar histórico:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, [todayISO, clientId, roleUpper, user?.id]);

    useFocusEffect(
        useCallback(() => {
            loadData();
        }, [loadData])
    );

    const onRefresh = () => {
        setRefreshing(true);
        loadData();
    };

    const filteredRecords = useMemo(() => {
        const q = searchTerm.trim().toLowerCase();
        return records.filter((item) => {
            if (selectedTalhao !== 'ALL' && item.talhaoUuid !== selectedTalhao) return false;
            if (carenciaFilter === 'active' && !item.inCarencia) return false;
            if (carenciaFilter === 'released' && item.inCarencia) return false;
            if (q) {
                const hay = `${item.produtoNome} ${item.pragaAlvo} ${item.talhaoNome} ${item.kind}`.toLowerCase();
                if (!hay.includes(q)) return false;
            }
            return true;
        });
    }, [records, selectedTalhao, carenciaFilter, searchTerm]);

    const renderItem = ({ item }) => {
        const isFert = item.kind === 'Fertirrigação';
        const badgeStyle = isFert
            ? {
                  bg: isDark ? '#132644' : '#E0F2FE',
                  fg: isDark ? '#93C5FD' : '#075985',
                  label: 'Fertirrigação',
              }
            : item.inCarencia
                ? {
                      bg: isDark ? '#2E230F' : '#FEF3C7',
                      fg: isDark ? '#FBBF24' : '#92400E',
                      label: 'Em carência',
                  }
                : {
                      bg: isDark ? '#0F2E1E' : '#DCFCE7',
                      fg: isDark ? '#4ADE80' : '#166534',
                      label: 'Liberada',
                  };

        const metaParts = [item.kind, item.talhaoNome];
        if (item.pragaAlvo) metaParts.push(`Alvo: ${item.pragaAlvo}`);
        if (item.foraDoPlano) metaParts.push('FORA DO PLANO');
        else if (item.recommendationUuid) metaParts.push('CONFORME PLANO');
        if (item.notificadoAgronomo) metaParts.push('Agrônomo avisado');

        return (
            <View
                style={[
                    styles.card,
                    { backgroundColor: colors.surface, borderColor: colors.outline },
                ]}
            >
                <View style={styles.cardHeader}>
                    <View style={styles.flex}>
                        <Text style={[styles.cardDate, { color: colors.primary }]}>
                            {formatDateBR(item.data)}
                        </Text>
                        <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
                            {item.produtoNome}
                            {item.dose ? ` (${item.dose})` : ''}
                        </Text>
                    </View>
                    <View style={[styles.statusPill, { backgroundColor: badgeStyle.bg }]}>
                        <Text style={[styles.statusText, { color: badgeStyle.fg }]}>
                            {badgeStyle.label}
                        </Text>
                    </View>
                </View>

                <Text style={[styles.cardMeta, { color: colors.onSurfaceVariant }]}>
                    {metaParts.join(' • ')}
                </Text>

                {(item.volumeCalda || item.dataLiberacao || item.carenciaDias !== null) && (
                    <View style={[styles.detailRow, { borderTopColor: colors.outlineVariant }]}>
                        {item.volumeCalda ? (
                            <Text style={[styles.detailText, { color: colors.onSurfaceVariant }]}>
                                Calda: {item.volumeCalda} L
                            </Text>
                        ) : null}
                        {item.carenciaDias !== null && item.carenciaDias !== undefined ? (
                            <Text style={[styles.detailText, { color: colors.onSurfaceVariant }]}>
                                Carência: {item.carenciaDias}d
                            </Text>
                        ) : null}
                        {item.dataLiberacao ? (
                            <Text style={[styles.detailText, { color: colors.onSurface }]}>
                                Liberação: {formatDateBR(item.dataLiberacao)}
                            </Text>
                        ) : null}
                    </View>
                )}
            </View>
        );
    };

    return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" backgroundColor={colors.heroStart} />

            {/* Hero Header */}
            <LinearGradient
                colors={colors.heroGradient}
                style={[styles.hero, { paddingTop: Math.max(insets.top, 16) + 8 }]}
            >
                <View style={styles.heroRow}>
                    <TouchableOpacity
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Voltar"
                        style={styles.backBtn}
                    >
                        <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                    </TouchableOpacity>
                    <View style={styles.flex}>
                        <Text style={styles.heroTitle}>Histórico Técnico</Text>
                        <Text style={styles.heroSubtitle}>Aplicações realizadas por talhão</Text>
                    </View>
                    <View style={styles.rolePill}>
                        <Text style={styles.rolePillText}>{roleLabel}</Text>
                    </View>
                </View>

                <View style={styles.waveWrap} pointerEvents="none">
                    <Svg viewBox="0 0 412 24" style={styles.waveSvg} preserveAspectRatio="none">
                        <Path
                            d="M0,12 C110,26 290,0 412,14 L412,24 L0,24 Z"
                            fill={colors.background}
                            fillOpacity={0.45}
                        />
                        <Path
                            d="M0,16 C130,28 280,4 412,18 L412,24 L0,24 Z"
                            fill={colors.background}
                        />
                    </Svg>
                </View>
            </LinearGradient>

            <View style={styles.controls}>
                {/* Busca em alto contraste (INPUT_HIGH_CONTRAST_LOCK) */}
                <View
                    style={[
                        styles.searchWrap,
                        {
                            backgroundColor: colors.inputBg,
                            borderColor: colors.inputBorder,
                        },
                    ]}
                >
                    <Ionicons name="search-outline" size={20} color={colors.placeholder} />
                    <TextInput
                        value={searchTerm}
                        onChangeText={setSearchTerm}
                        placeholder="Buscar produto, alvo ou talhão..."
                        placeholderTextColor={colors.placeholder}
                        style={[styles.searchInput, { color: colors.inputText }]}
                    />
                </View>

                {/* Filtro por Talhão */}
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.chipsScroll}
                >
                    <TouchableOpacity
                        onPress={() => setSelectedTalhao('ALL')}
                        style={[
                            styles.chip,
                            {
                                backgroundColor:
                                    selectedTalhao === 'ALL' ? colors.primary : colors.surface,
                                borderColor:
                                    selectedTalhao === 'ALL' ? colors.primary : colors.outline,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.chipText,
                                {
                                    color:
                                        selectedTalhao === 'ALL'
                                            ? colors.onPrimary
                                            : colors.onSurface,
                                },
                            ]}
                        >
                            Todos
                        </Text>
                    </TouchableOpacity>
                    {talhoes.map((t) => {
                        const active = selectedTalhao === t.uuid;
                        return (
                            <TouchableOpacity
                                key={t.uuid}
                                onPress={() => setSelectedTalhao(t.uuid)}
                                style={[
                                    styles.chip,
                                    {
                                        backgroundColor: active ? colors.primary : colors.surface,
                                        borderColor: active ? colors.primary : colors.outline,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.chipText,
                                        { color: active ? colors.onPrimary : colors.onSurface },
                                    ]}
                                >
                                    {t.nome}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>

                {/* Filtro por Carência */}
                <View style={styles.statusFilterRow}>
                    {[
                        { id: 'all', label: 'Todas' },
                        { id: 'active', label: 'Em carência' },
                        { id: 'released', label: 'Liberadas' },
                    ].map((s) => {
                        const active = carenciaFilter === s.id;
                        return (
                            <TouchableOpacity
                                key={s.id}
                                onPress={() => setCarenciaFilter(s.id)}
                                style={[
                                    styles.statusFilterChip,
                                    {
                                        backgroundColor: active
                                            ? colors.primaryContainer
                                            : colors.surface,
                                        borderColor: active ? colors.primary : colors.outline,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.statusFilterText,
                                        {
                                            color: active
                                                ? colors.onPrimaryContainer
                                                : colors.onSurfaceVariant,
                                        },
                                    ]}
                                >
                                    {s.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                    <Text style={[styles.countText, { color: colors.onSurfaceVariant }]}>
                        {filteredRecords.length} reg.
                    </Text>
                </View>
            </View>

            <FlatList
                data={filteredRecords}
                keyExtractor={(item) => item.key}
                renderItem={renderItem}
                contentContainerStyle={[
                    styles.listContent,
                    { paddingBottom: Math.max(insets.bottom, 24) + 24 },
                ]}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={onRefresh}
                        tintColor={colors.primary}
                    />
                }
                ListEmptyComponent={
                    !loading ? (
                        <View
                            style={[
                                styles.emptyBox,
                                { backgroundColor: colors.surface, borderColor: colors.outline },
                            ]}
                        >
                            <Ionicons
                                name="flask-outline"
                                size={36}
                                color={colors.onSurfaceVariant}
                            />
                            <Text style={[styles.emptyTitle, { color: colors.onSurface }]}>
                                Nenhuma aplicação encontrada
                            </Text>
                            <Text style={[styles.emptyDesc, { color: colors.onSurfaceVariant }]}>
                                Ajuste os filtros ou registre uma nova aplicação em campo.
                            </Text>
                            <AgroButton
                                title="Registrar aplicação"
                                uppercase={false}
                                onPress={() => navigation.navigate('Aplicacoes')}
                                style={styles.emptyBtn}
                            />
                        </View>
                    ) : null
                }
            />
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    flex: { flex: 1 },
    hero: { paddingHorizontal: 16, paddingBottom: 28, position: 'relative' },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    backBtn: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: 'rgba(255,255,255,0.14)',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    heroSubtitle: { fontSize: 13, color: '#D1FAE5', marginTop: 1 },
    rolePill: {
        paddingHorizontal: 10,
        paddingVertical: 5,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
    },
    rolePillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
    waveWrap: { position: 'absolute', bottom: 0, left: 0, right: 0 },
    waveSvg: { width: '100%', height: 22 },
    controls: { paddingHorizontal: 16, paddingTop: 10, gap: 10 },
    searchWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        minHeight: 48,
        borderWidth: 1.5,
        borderRadius: 12,
        paddingHorizontal: 12,
    },
    searchInput: { flex: 1, fontSize: 16, minHeight: 44 },
    chipsScroll: { gap: 8, paddingVertical: 2 },
    chip: {
        minHeight: 40,
        paddingHorizontal: 14,
        borderRadius: 999,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipText: { fontSize: 13, fontWeight: '700' },
    statusFilterRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    statusFilterChip: {
        minHeight: 36,
        paddingHorizontal: 12,
        borderRadius: 999,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
    },
    statusFilterText: { fontSize: 12, fontWeight: '700' },
    countText: { marginLeft: 'auto', fontSize: 12, fontWeight: '700' },
    listContent: { paddingHorizontal: 16, paddingTop: 12, gap: 12 },
    card: {
        borderRadius: 16,
        borderWidth: 1,
        padding: 15,
        gap: 6,
    },
    cardHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 8,
    },
    cardDate: { fontSize: 12, fontWeight: '700' },
    cardTitle: { fontSize: 15.5, fontWeight: '800', marginTop: 2 },
    statusPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
    statusText: { fontSize: 11, fontWeight: '700' },
    cardMeta: { fontSize: 13, lineHeight: 18 },
    detailRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 12,
        marginTop: 6,
        paddingTop: 8,
        borderTopWidth: 1,
    },
    detailText: { fontSize: 12, fontWeight: '600' },
    emptyBox: {
        borderRadius: 18,
        borderWidth: 1,
        padding: 28,
        alignItems: 'center',
        gap: 8,
        marginTop: 24,
    },
    emptyTitle: { fontSize: 16, fontWeight: '800' },
    emptyDesc: { fontSize: 13.5, textAlign: 'center', lineHeight: 20 },
    emptyBtn: { marginTop: 8, alignSelf: 'stretch' },
});
