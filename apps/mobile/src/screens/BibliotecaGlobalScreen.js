import React, { useState, useCallback, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
    ScrollView,
    TouchableOpacity,
    TextInput,
    ActivityIndicator,
    RefreshControl,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { executeQuery } from '../database/database';
import { getSupabase } from '../services/supabase';
import { useTheme } from '../theme/ThemeContext';

const normalizeName = (value) =>
    String(value || '')
        .trim()
        .toUpperCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');

const FILTER_TABS = [
    { key: 'TODOS', label: 'Todos' },
    { key: 'PRODUTO', label: 'Produtos' },
    { key: 'CULTURA', label: 'Culturas' },
    { key: 'PRAGA', label: 'Pragas' },
    { key: 'DOENCA', label: 'Doenças' },
];

export default function BibliotecaGlobalScreen({ navigation }) {
    const { colors, isDark } = useTheme();
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedTab, setSelectedTab] = useState('TODOS');
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const THEME = useMemo(() => ({
        bg: colors?.background ?? colors?.bg ?? (isDark ? '#0B1220' : '#F8FAFC'),
        card: colors?.surface ?? colors?.card ?? (isDark ? '#1E293B' : '#FFFFFF'),
        text: colors?.textPrimary ?? (isDark ? '#F8FAFC' : '#0F172A'),
        textSub: colors?.textSecondary ?? (isDark ? '#CBD5E1' : '#475569'),
        primary: colors?.primary ?? (isDark ? '#4ADE80' : '#15803D'),
        onPrimary: colors?.onPrimary ?? (isDark ? '#052E16' : '#FFFFFF'),
        border: colors?.border ?? (isDark ? '#334155' : '#E2E8F0'),
        warning: colors?.amber ?? '#D97706',
        info: isDark ? '#60A5FA' : '#2563EB',
        danger: isDark ? '#F87171' : '#DC2626',
        inputBg: colors?.inputBg ?? '#FFFFFF',
        inputText: colors?.inputText ?? '#0F172A',
        placeholder: colors?.placeholder ?? '#64748B',
    }), [colors, isDark]);

    const cacheGlobalItemsLocally = async (remoteItems) => {
        const now = new Date().toISOString();
        for (const item of remoteItems) {
            try {
                await executeQuery(
                    `INSERT OR REPLACE INTO v2_produtos (
                        id, nome, categoria, unidade_medida, fabricante, dose_recomendada, principio_ativo,
                        kb_product_id, is_global, status_aprovacao, created_at, last_updated, sync_status, is_deleted
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'APROVADO', ?, ?, 1, 0)`,
                    [
                        item.id,
                        item.nome,
                        item.categoria || 'INSUMO',
                        item.unidade_medida || 'UN',
                        item.fabricante || '',
                        item.dose_recomendada || item.dose_padrao || '',
                        item.principio_ativo || '',
                        item.kb_product_id || null,
                        item.created_at || now,
                        now,
                    ]
                );
            } catch {
                // Fallback seguro caso o banco local ainda não possua kb_product_id
            }
        }
    };

    const loadItems = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoading(true);

            const byKey = new Map();

            // 1. Busca fontes canônicas GLOBAIS em paralelo (kb_products, kb_crops, kb_pests, kb_diseases)
            try {
                const supabase = getSupabase();
                if (supabase) {
                    const [prodRes, cropRes, pestRes, diseaseRes] = await Promise.allSettled([
                        supabase
                            .from('kb_products')
                            .select('id, name, category, manufacturer, principio_ativo, recommended_dose, nr_registro, status_verificacao, fonte, created_at')
                            .eq('scope', 'GLOBAL')
                            .order('name', { ascending: true }),
                        supabase
                            .from('kb_crops')
                            .select('*')
                            .limit(100),
                        supabase
                            .from('kb_pests')
                            .select('*')
                            .limit(100),
                        supabase
                            .from('kb_diseases')
                            .select('*')
                            .limit(100),
                    ]);

                    const remoteApprovedProducts = [];

                    if (prodRes.status === 'fulfilled' && !prodRes.value.error && Array.isArray(prodRes.value.data)) {
                        for (const row of prodRes.value.data) {
                            const key = `PRODUTO:${normalizeName(row.name)}`;
                            if (!row.name || byKey.has(key)) continue;
                            const mapped = {
                                id: String(row.id),
                                uuid: `prod-${row.id}`,
                                kb_product_id: String(row.id),
                                kbGroup: 'PRODUTO',
                                nome: String(row.name).trim(),
                                tipo: row.category || 'INSUMO',
                                categoria: row.category || 'INSUMO',
                                unidade_medida: 'UN',
                                fabricante: row.manufacturer || '',
                                principio_ativo: row.principio_ativo || '',
                                dose_recomendada: row.recommended_dose || '',
                                status_curadoria: 'APROVADO',
                                created_at: row.created_at,
                            };
                            byKey.set(key, mapped);
                            remoteApprovedProducts.push(mapped);
                        }
                    }

                    if (remoteApprovedProducts.length > 0) {
                        await cacheGlobalItemsLocally(remoteApprovedProducts);
                    }

                    const mapSimpleKb = (settled, group, defaultLabel) => {
                        if (settled.status !== 'fulfilled' || settled.value.error || !Array.isArray(settled.value.data)) return;
                        for (const row of settled.value.data) {
                            const title = String(row.name || row.nome || row.title || '').trim();
                            const key = `${group}:${normalizeName(title)}`;
                            if (!title || byKey.has(key)) continue;
                            byKey.set(key, {
                                id: String(row.id || key),
                                uuid: `${group.toLowerCase()}-${row.id || normalizeName(title)}`,
                                kbGroup: group,
                                nome: title,
                                tipo: defaultLabel,
                                categoria: row.category || row.categoria || defaultLabel,
                                fabricante: row.scientific_name || row.nome_cientifico || '',
                                principio_ativo: row.symptoms || row.sintomas || row.description || row.descricao || '',
                                status_curadoria: 'APROVADO',
                            });
                        }
                    };

                    mapSimpleKb(cropRes, 'CULTURA', 'CULTURA');
                    mapSimpleKb(pestRes, 'PRAGA', 'PRAGA');
                    mapSimpleKb(diseaseRes, 'DOENCA', 'DOENÇA');
                }
            } catch (remoteErr) {
                if (__DEV__) console.warn('[BibliotecaGlobal] Modo offline — usando cache SQLite:', remoteErr?.message);
            }

            // 2. Mescla cache local e sugestões pendentes de produtos em v2_produtos
            try {
                const localRes = await executeQuery(
                    `SELECT * FROM v2_produtos WHERE is_deleted = 0 OR is_deleted IS NULL ORDER BY nome ASC`
                );
                for (let i = 0; i < localRes.rows.length; i++) {
                    const row = localRes.rows.item(i);
                    const key = `PRODUTO:${normalizeName(row.nome)}`;
                    if (!row.nome || byKey.has(key)) continue;
                    byKey.set(key, {
                        id: String(row.id || row.uuid || `local-${i}`),
                        uuid: String(row.id || row.uuid || `local-${i}`),
                        kbGroup: 'PRODUTO',
                        nome: row.nome,
                        tipo: row.categoria || row.tipo || 'INSUMO',
                        categoria: row.categoria || row.tipo || 'INSUMO',
                        fabricante: row.fabricante || '',
                        principio_ativo: row.principio_ativo || '',
                        dose_recomendada: row.dose_recomendada || row.dose_padrao || '',
                        status_curadoria: row.status_curadoria || row.status_aprovacao || 'APROVADO',
                    });
                }
            } catch {
                // fallback silencioso
            }

            const mergedList = Array.from(byKey.values()).sort((a, b) =>
                String(a.nome || '').localeCompare(String(b.nome || ''), 'pt-BR')
            );
            setItems(mergedList);
        } catch (error) {
            console.error('Erro ao carregar biblioteca:', error);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    };

    useFocusEffect(
        useCallback(() => {
            loadItems(false);
        }, [])
    );

    const filteredItems = items.filter((i) => {
        if (selectedTab !== 'TODOS' && i.kbGroup !== selectedTab) return false;
        const q = searchQuery.trim().toLowerCase();
        if (!q) return true;
        return (
            i.nome?.toLowerCase().includes(q) ||
            i.fabricante?.toLowerCase().includes(q) ||
            i.tipo?.toLowerCase().includes(q) ||
            i.principio_ativo?.toLowerCase().includes(q)
        );
    });

    const renderItem = ({ item }) => {
        const status = String(item.status_curadoria || 'APROVADO').toUpperCase();
        const isPending = status.includes('PENDENTE');

        let iconName = 'cube';
        let accentColor = THEME.primary;
        if (item.kbGroup === 'CULTURA') {
            iconName = 'leaf';
            accentColor = THEME.primary;
        } else if (item.kbGroup === 'PRAGA') {
            iconName = 'bug';
            accentColor = THEME.warning;
        } else if (item.kbGroup === 'DOENCA') {
            iconName = 'medkit';
            accentColor = THEME.danger;
        } else {
            const t = String(item.tipo || '').toLowerCase();
            if (t.includes('defensivo')) iconName = 'shield-checkmark';
            else if (t.includes('fertilizante')) iconName = 'flask';
            else if (t.includes('semente')) iconName = 'leaf';
        }

        return (
            <View style={[styles.card, { backgroundColor: THEME.card, borderColor: THEME.border }]}>
                <View style={styles.cardHeader}>
                    <View style={styles.cardHeaderLeft}>
                        <View style={[styles.iconBox, { backgroundColor: `${accentColor}20` }]}>
                            <Ionicons name={iconName} size={20} color={accentColor} />
                        </View>
                        <View style={{ flex: 1, marginLeft: 12 }}>
                            <Text style={[styles.title, { color: THEME.text }]}>{item.nome}</Text>
                            <Text style={[styles.subtitle, { color: THEME.textSub }]} numberOfLines={2}>
                                {item.tipo || 'Insumo'}
                                {item.fabricante ? ` • ${item.fabricante}` : ''}
                                {item.principio_ativo ? ` • ${item.principio_ativo}` : ''}
                            </Text>
                        </View>
                    </View>
                </View>

                <View style={[styles.cardFooter, { borderTopColor: THEME.border }]}>
                    <View
                        style={[
                            styles.statusBadge,
                            { backgroundColor: isPending ? `${THEME.warning}20` : `${accentColor}1A` },
                        ]}
                    >
                        <Ionicons
                            name={isPending ? 'time-outline' : 'checkmark-circle'}
                            size={14}
                            color={isPending ? THEME.warning : accentColor}
                        />
                        <Text style={[styles.statusText, { color: isPending ? THEME.warning : accentColor }]}>
                            {isPending ? 'Aguardando Aprovação do Admin' : `${item.kbGroup === 'PRODUTO' ? 'Aprovado Global' : item.tipo}`}
                        </Text>
                    </View>
                </View>
            </View>
        );
    };

    return (
        <View style={[styles.container, { backgroundColor: THEME.bg }]}>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
                    <Ionicons name="arrow-back" size={24} color={THEME.text} />
                </TouchableOpacity>
                <Text style={[styles.headerTitle, { color: THEME.text }]}>Biblioteca Global</Text>
                <TouchableOpacity onPress={() => loadItems(true)} style={styles.backBtn}>
                    <Ionicons name="refresh" size={22} color={THEME.primary} />
                </TouchableOpacity>
            </View>

            <View style={styles.searchContainer}>
                <View style={[styles.searchBox, { backgroundColor: THEME.inputBg, borderColor: THEME.border }]}>
                    <Ionicons name="search" size={20} color={THEME.placeholder} />
                    <TextInput
                        style={[styles.searchInput, { color: THEME.inputText }]}
                        placeholder="Buscar produto, cultura, praga ou doença..."
                        placeholderTextColor={THEME.placeholder}
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                        autoCapitalize="characters"
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Ionicons name="close-circle" size={20} color={THEME.placeholder} />
                        </TouchableOpacity>
                    )}
                </View>

                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterRow}>
                    {FILTER_TABS.map((tab) => {
                        const active = selectedTab === tab.key;
                        return (
                            <TouchableOpacity
                                key={tab.key}
                                onPress={() => setSelectedTab(tab.key)}
                                style={[
                                    styles.filterChip,
                                    {
                                        backgroundColor: active ? THEME.primary : THEME.card,
                                        borderColor: active ? THEME.primary : THEME.border,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.filterChipText,
                                        { color: active ? THEME.onPrimary : THEME.textSub },
                                    ]}
                                >
                                    {tab.label}
                                </Text>
                            </TouchableOpacity>
                        );
                    })}
                </ScrollView>
            </View>

            <View style={styles.content}>
                {loading ? (
                    <View style={styles.centerContainer}>
                        <ActivityIndicator size="large" color={THEME.primary} />
                        <Text style={[styles.centerText, { color: THEME.textSub, marginTop: 12 }]}>
                            Sincronizando catálogo global...
                        </Text>
                    </View>
                ) : filteredItems.length === 0 ? (
                    <View style={styles.centerContainer}>
                        <Ionicons name="library-outline" size={60} color={THEME.textSub} style={{ opacity: 0.5 }} />
                        <Text style={[styles.centerText, { color: THEME.text, fontSize: 16, marginTop: 15, fontWeight: 'bold' }]}>
                            Nenhum item encontrado.
                        </Text>
                        <Text style={[styles.centerText, { color: THEME.textSub, marginTop: 8 }]}>
                            Verifique a conexão e toque para tentar de novo, ou toque em "+" para sugerir um novo produto.
                        </Text>
                        <TouchableOpacity
                            style={[styles.retryBtn, { backgroundColor: THEME.primary }]}
                            onPress={() => loadItems(true)}
                        >
                            <Ionicons name="refresh" size={16} color={THEME.onPrimary} />
                            <Text style={[styles.retryBtnText, { color: THEME.onPrimary }]}>Tentar novamente</Text>
                        </TouchableOpacity>
                    </View>
                ) : (
                    <FlatList
                        data={filteredItems}
                        keyExtractor={(item) => String(item.uuid || item.id)}
                        renderItem={renderItem}
                        contentContainerStyle={{ padding: 20, paddingBottom: 100 }}
                        showsVerticalScrollIndicator={false}
                        refreshControl={
                            <RefreshControl refreshing={refreshing} onRefresh={() => loadItems(true)} tintColor={THEME.primary} />
                        }
                    />
                )}
            </View>

            <TouchableOpacity
                style={[styles.fab, { backgroundColor: THEME.primary }]}
                onPress={() => navigation.navigate('BibliotecaForm')}
                accessibilityRole="button"
                accessibilityLabel="Sugerir produto para Biblioteca Global"
            >
                <Ionicons name="add" size={30} color={THEME.onPrimary} />
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 12 },
    backBtn: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: 'bold' },
    searchContainer: { paddingHorizontal: 20, paddingBottom: 10, gap: 10 },
    searchBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 48, borderRadius: 12, borderWidth: 1 },
    searchInput: { flex: 1, marginLeft: 10, fontSize: 16 },
    filterRow: { flexDirection: 'row', gap: 8, paddingVertical: 2 },
    filterChip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, borderWidth: 1 },
    filterChipText: { fontSize: 13, fontWeight: '700' },
    content: { flex: 1 },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
    centerText: { textAlign: 'center' },
    retryBtn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 18, paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
    retryBtnText: { fontSize: 14, fontWeight: '800' },
    card: { borderWidth: 1, borderRadius: 14, marginBottom: 12, padding: 15 },
    cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' },
    cardHeaderLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
    iconBox: { width: 40, height: 40, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
    title: { fontSize: 15, fontWeight: 'bold', marginBottom: 2 },
    subtitle: { fontSize: 13 },
    cardFooter: { flexDirection: 'row', justifyContent: 'flex-start', marginTop: 12, paddingTop: 10, borderTopWidth: 1 },
    statusBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8 },
    statusText: { fontSize: 11, fontWeight: 'bold', textTransform: 'uppercase' },
    fab: { position: 'absolute', bottom: 25, right: 25, width: 58, height: 58, borderRadius: 29, justifyContent: 'center', alignItems: 'center', elevation: 5, shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.3, shadowRadius: 3 },
});
