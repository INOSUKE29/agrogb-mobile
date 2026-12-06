import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    FlatList,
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

export default function BibliotecaGlobalScreen({ navigation }) {
    const { theme } = useTheme();
    const [searchQuery, setSearchQuery] = useState('');
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);

    const THEME = {
        bg: theme?.colors?.background ?? theme?.colors?.bg ?? '#F8FAFC',
        card: theme?.colors?.surface ?? theme?.colors?.card ?? '#FFFFFF',
        text: theme?.colors?.textPrimary ?? theme?.colors?.text ?? '#0F172A',
        textSub: theme?.colors?.textMuted ?? '#64748B',
        primary: theme?.colors?.primary ?? '#15803D',
        border: theme?.colors?.border ?? '#E2E8F0',
        warning: theme?.colors?.amber ?? theme?.colors?.warning ?? '#D97706',
    };

    const cacheGlobalItemsLocally = async (remoteItems) => {
        const now = new Date().toISOString();
        for (const item of remoteItems) {
            try {
                await executeQuery(
                    `INSERT OR REPLACE INTO v2_produtos (
                        id, nome, categoria, fabricante, dose_padrao, principio_ativo,
                        status_curadoria, created_at, sync_status, is_deleted
                    ) VALUES (?, ?, ?, ?, ?, ?, 'APROVADO', ?, 'synced', 0)`,
                    [
                        item.id,
                        item.nome,
                        item.categoria || 'INSUMO',
                        item.fabricante || '',
                        item.dose_padrao || '',
                        item.principio_ativo || '',
                        item.created_at || now,
                    ]
                );
            } catch {
                // Silencioso caso alguma coluna opcional divirja em versões antigas do SQLite
            }
        }
    };

    const loadItems = async (isRefresh = false) => {
        try {
            if (isRefresh) setRefreshing(true);
            else setLoading(true);

            const byKey = new Map();

            // 1. Busca itens globais aprovados no Supabase (v2_produtos + kb_products)
            try {
                const supabase = getSupabase();
                if (supabase) {
                    const [v2Res, kbRes] = await Promise.all([
                        supabase
                            .from('v2_produtos')
                            .select('id, nome, categoria, fabricante, dose_padrao, principio_ativo, status_aprovacao, is_global, created_at')
                            .or('is_global.eq.true,status_aprovacao.eq.APROVADO')
                            .order('nome', { ascending: true }),
                        supabase
                            .from('kb_products')
                            .select('id, name, category, created_at')
                            .eq('scope', 'GLOBAL')
                            .order('name', { ascending: true }),
                    ]);

                    const remoteApproved = [];

                    if (!v2Res.error && Array.isArray(v2Res.data)) {
                        for (const row of v2Res.data) {
                            const key = normalizeName(row.nome);
                            if (!key) continue;
                            const mapped = {
                                id: String(row.id),
                                uuid: String(row.id),
                                nome: String(row.nome).trim(),
                                tipo: row.categoria || 'INSUMO',
                                categoria: row.categoria || 'INSUMO',
                                fabricante: row.fabricante || '',
                                principio_ativo: row.principio_ativo || '',
                                dose_padrao: row.dose_padrao || '',
                                status_curadoria: 'APROVADO',
                                created_at: row.created_at,
                            };
                            byKey.set(key, mapped);
                            remoteApproved.push(mapped);
                        }
                    }

                    if (!kbRes.error && Array.isArray(kbRes.data)) {
                        for (const row of kbRes.data) {
                            const key = normalizeName(row.name);
                            if (!key || byKey.has(key)) continue;
                            const mapped = {
                                id: String(row.id),
                                uuid: String(row.id),
                                nome: String(row.name).trim(),
                                tipo: row.category || 'INSUMO',
                                categoria: row.category || 'INSUMO',
                                fabricante: '',
                                principio_ativo: '',
                                dose_padrao: '',
                                status_curadoria: 'APROVADO',
                                created_at: row.created_at,
                            };
                            byKey.set(key, mapped);
                            remoteApproved.push(mapped);
                        }
                    }

                    if (remoteApproved.length > 0) {
                        await cacheGlobalItemsLocally(remoteApproved);
                    }
                }
            } catch (remoteErr) {
                if (__DEV__) console.warn('[BibliotecaGlobal] Modo offline — usando cache SQLite:', remoteErr?.message);
            }

            // 2. Mescla com cache local e sugestões pendentes do próprio usuário em v2_produtos
            try {
                const localRes = await executeQuery(
                    `SELECT * FROM v2_produtos WHERE is_deleted = 0 OR is_deleted IS NULL ORDER BY nome ASC`
                );
                for (let i = 0; i < localRes.rows.length; i++) {
                    const row = localRes.rows.item(i);
                    const key = normalizeName(row.nome);
                    if (!key || byKey.has(key)) continue;
                    byKey.set(key, {
                        id: String(row.id || row.uuid || `local-${i}`),
                        uuid: String(row.id || row.uuid || `local-${i}`),
                        nome: row.nome,
                        tipo: row.categoria || row.tipo || 'INSUMO',
                        categoria: row.categoria || row.tipo || 'INSUMO',
                        fabricante: row.fabricante || '',
                        principio_ativo: row.principio_ativo || '',
                        dose_padrao: row.dose_padrao || '',
                        status_curadoria: row.status_curadoria || 'APROVADO',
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

        const getIcon = () => {
            switch (String(item.tipo || '').toLowerCase()) {
                case 'defensivo':
                    return 'shield-checkmark';
                case 'fertilizante':
                    return 'flask';
                case 'semente':
                    return 'leaf';
                default:
                    return 'cube';
            }
        };

        return (
            <View style={[styles.card, { backgroundColor: THEME.card, borderColor: THEME.border }]}>
                <View style={styles.cardHeader}>
                    <View style={styles.cardHeaderLeft}>
                        <View style={[styles.iconBox, { backgroundColor: 'rgba(21, 128, 61, 0.12)' }]}>
                            <Ionicons name={getIcon()} size={20} color={THEME.primary} />
                        </View>
                        <View style={{ flex: 1, marginLeft: 12 }}>
                            <Text style={[styles.title, { color: THEME.text }]}>{item.nome}</Text>
                            <Text style={[styles.subtitle, { color: THEME.textSub }]}>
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
                            { backgroundColor: isPending ? 'rgba(217, 119, 6, 0.12)' : 'rgba(21, 128, 61, 0.12)' },
                        ]}
                    >
                        <Ionicons
                            name={isPending ? 'time-outline' : 'checkmark-circle'}
                            size={14}
                            color={isPending ? THEME.warning : THEME.primary}
                        />
                        <Text style={[styles.statusText, { color: isPending ? THEME.warning : THEME.primary }]}>
                            {isPending ? 'Aguardando Aprovação do Admin' : 'Aprovado Global'}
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
                <View style={[styles.searchBox, { backgroundColor: '#FFFFFF', borderColor: '#CBD5E1' }]}>
                    <Ionicons name="search" size={20} color="#64748B" />
                    <TextInput
                        style={styles.searchInput}
                        placeholder="Buscar produto, fabricante ou princípio ativo..."
                        placeholderTextColor="#64748B"
                        value={searchQuery}
                        onChangeText={setSearchQuery}
                    />
                    {searchQuery.length > 0 && (
                        <TouchableOpacity onPress={() => setSearchQuery('')}>
                            <Ionicons name="close-circle" size={20} color="#64748B" />
                        </TouchableOpacity>
                    )}
                </View>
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
                            Toque em "+" para sugerir um novo produto para aprovação do Administrador.
                        </Text>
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
            >
                <Ionicons name="add" size={30} color="#FFF" />
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1 },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 50, paddingBottom: 15 },
    backBtn: { minWidth: 48, minHeight: 48, justifyContent: 'center', alignItems: 'center' },
    headerTitle: { fontSize: 18, fontWeight: 'bold' },
    searchContainer: { paddingHorizontal: 20, paddingBottom: 15 },
    searchBox: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, minHeight: 48, borderRadius: 12, borderWidth: 1 },
    searchInput: { flex: 1, marginLeft: 10, fontSize: 16, color: '#0F172A' },
    content: { flex: 1 },
    centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 30 },
    centerText: { textAlign: 'center' },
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
