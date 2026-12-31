// LibraryPickerModal.js - Light-surface Bottom Sheet for Smart Selection, Recents, Favorites, and Quick Adds
import React, { useState, useEffect } from 'react';
import {
    StyleSheet,
    View,
    Text,
    Modal,
    TouchableOpacity,
    TextInput,
    FlatList,
    ActivityIndicator,
    KeyboardAvoidingView,
    Platform,
    ScrollView,
    Alert,
} from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';
import { AgroAddButton } from '../../design-system/components/AgroAddButton';
import { registerCadastroCallback } from '../../utils/cadastroBridge';
import QuickAddModal from './QuickAddModal';

const inferEntityAddLabel = (title = '', placeholder = '', explicitLabel = null) => {
    if (explicitLabel) return explicitLabel;
    const text = `${title} ${placeholder}`.toLowerCase();
    if (text.includes('cliente') || text.includes('parceiro')) return 'Novo cliente';
    if (text.includes('produto') || text.includes('carga') || text.includes('insumo')) return 'Novo produto';
    if (text.includes('área') || text.includes('area') || text.includes('talhão') || text.includes('talhao')) return 'Nova área';
    if (text.includes('cultura') || text.includes('variedade')) return 'Nova cultura';
    if (text.includes('plantio')) return 'Novo plantio';
    return 'Novo cadastro';
};

export default function LibraryPickerModal({
    visible,
    onClose,
    onSelect,
    service,
    title = 'SELECIONAR',
    placeholder = 'Digite para pesquisar...',
    filterType = null,
    createRoute = null,
    createParams = {},
    entityLabel = null,
}) {
    const { colors } = useTheme();
    const navigation = useNavigation();

    const [searchQuery, setSearchQuery] = useState('');
    const [results, setResults] = useState([]);
    const [recents, setRecents] = useState([]);
    const [favorites, setFavorites] = useState([]);
    const [loading, setLoading] = useState(false);
    const [quickAddVisible, setQuickAddVisible] = useState(false);
    const [quickAddLoading, setQuickAddLoading] = useState(false);

    const addLabel = inferEntityAddLabel(title, placeholder, entityLabel);
    const canCreate = Boolean(service?.quickAdd || createRoute);

    useEffect(() => {
        if (visible) {
            loadRecentsAndFavorites();
            handleSearch('');
        }
    }, [visible]);

    const loadRecentsAndFavorites = async () => {
        if (!service) return;
        try {
            const recs = await service.getRecents();
            const favs = await service.getFavorites();
            setRecents(recs || []);
            setFavorites(favs || []);
        } catch (e) {
            console.error('Error loading library recents:', e);
        }
    };

    const handleSearch = async (text) => {
        setSearchQuery(text);
        if (!service) return;
        setLoading(true);
        try {
            const list = await service.search(text, filterType);
            setResults(list || []);
        } catch (e) {
            console.error('Search error in picker modal:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleSelectItem = async (item) => {
        if (service?.addRecent) {
            try {
                await service.addRecent(item);
            } catch (e) {
                console.log('Error logging recent item:', e);
            }
        }
        onSelect(item);
        onClose();
    };

    const handleToggleFavorite = async (item, event) => {
        event.stopPropagation();
        if (!service?.toggleFavorite) return;
        try {
            const newFavs = await service.toggleFavorite(item);
            setFavorites(newFavs || []);
            loadRecentsAndFavorites();
        } catch (e) {
            console.error('Error toggling favorite:', e);
        }
    };

    const handleCreateNew = () => {
        if (createRoute && service && service.navigation) {
            onClose();
            service.navigation.navigate(createRoute, {
                ...createParams,
                initialSearch: searchQuery,
                returnToScreen: service.route?.name,
            });
        }
    };

    const handleOpenCreate = () => {
        if (createRoute) {
            const callbackToken = registerCadastroCallback((newItem) => {
                if (!newItem) return;
                if (service?.addRecent) {
                    service.addRecent(newItem).catch(() => {});
                }
                onSelect?.(newItem);
            });
            const targetNav = service?.navigation || navigation;
            onClose?.();
            if (targetNav?.navigate) {
                targetNav.navigate(createRoute, {
                    ...createParams,
                    autoOpenCreate: true,
                    initialSearch: searchQuery,
                    returnCallbackId: callbackToken,
                    returnToScreen: service?.route?.name,
                });
            }
            return;
        }
        if (service?.quickAdd) {
            setQuickAddVisible(true);
        } else {
            handleCreateNew();
        }
    };

    const handleQuickAddSave = async (name, category) => {
        if (!service?.quickAdd) {
            handleCreateNew();
            return;
        }
        setQuickAddLoading(true);
        try {
            const newItem = await service.quickAdd(name, category || filterType);
            if (service.addRecent) {
                await service.addRecent(newItem).catch(() => {});
            }
            onSelect(newItem);
            setQuickAddVisible(false);
            onClose();
        } catch (e) {
            console.error('Erro no cadastro rápido:', e);
            Alert.alert('Erro', 'Não foi possível concluir o cadastro rápido.');
        } finally {
            setQuickAddLoading(false);
        }
    };

    const isFavorite = (item) =>
        favorites.some(
            (f) => f.uuid === item.uuid || (f.id && f.id === item.id) || (f.name && f.name === item.name)
        );

    const renderItemRow = ({ item }) => {
        const name = item.nome || item.name || item.produto || item.item || 'NÃO IDENTIFICADO';
        const sub = item.telefone || item.contato || (item.area_ha ? `${item.area_ha} ha` : item.tipo || item.cargo || '');
        const starred = isFavorite(item);

        return (
            <TouchableOpacity
                style={[styles.itemRow, { borderBottomColor: colors.border }]}
                onPress={() => handleSelectItem(item)}
            >
                <View style={[styles.avatarBox, { backgroundColor: colors.mintSoft || colors.primaryContainer }]}>
                    <Ionicons name="bookmark-outline" size={16} color={colors.primary} />
                </View>
                <View style={styles.itemBody}>
                    <Text style={[styles.itemText, { color: colors.textPrimary }]}>{String(name).toUpperCase()}</Text>
                    {!!sub && <Text style={[styles.itemSubText, { color: colors.textMuted }]}>{String(sub).toUpperCase()}</Text>}
                </View>
                <TouchableOpacity onPress={(e) => handleToggleFavorite(item, e)} style={styles.favoriteButton}>
                    <Ionicons
                        name={starred ? 'star' : 'star-outline'}
                        size={20}
                        color={starred ? colors.warning : colors.textMuted}
                    />
                </TouchableOpacity>
            </TouchableOpacity>
        );
    };

    return (
        <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}
            >
                <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose} />

                <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }]}>
                    <View style={[styles.indicator, { backgroundColor: colors.border }]} />

                    <View style={styles.header}>
                        <Text style={[styles.title, { color: colors.textPrimary }]}>{title.toUpperCase()}</Text>
                        <TouchableOpacity
                            style={[styles.closeBtn, { backgroundColor: colors.surfaceContainer }]}
                            onPress={onClose}
                            accessibilityRole="button"
                            accessibilityLabel="Fechar"
                        >
                            <Ionicons name="close" size={20} color={colors.textSecondary} />
                        </TouchableOpacity>
                    </View>

                    <View style={styles.searchWrapper}>
                        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                            <Ionicons name="search" size={20} color={colors.textMuted} style={styles.searchIcon} />
                            <TextInput
                                style={[styles.searchInput, { color: colors.inputText }]}
                                placeholder={placeholder}
                                placeholderTextColor={colors.placeholder}
                                value={searchQuery}
                                onChangeText={handleSearch}
                                autoCapitalize="none"
                            />
                            {searchQuery.length > 0 && (
                                <TouchableOpacity onPress={() => handleSearch('')}>
                                    <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                                </TouchableOpacity>
                            )}
                        </View>

                        {canCreate ? (
                            <AgroAddButton
                                compact
                                onPress={handleOpenCreate}
                                accessibilityLabel={addLabel}
                            />
                        ) : null}
                    </View>

                    {loading ? (
                        <View style={styles.loader}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : searchQuery.length > 0 ? (
                        <FlatList
                            data={results}
                            renderItem={renderItemRow}
                            keyExtractor={(item, idx) => item.uuid || String(idx)}
                            contentContainerStyle={styles.listContainer}
                            ListEmptyComponent={
                                <View style={styles.emptyState}>
                                    <MaterialCommunityIcons name="folder-search-outline" size={48} color={colors.textMuted} />
                                    <Text style={[styles.emptyStateTitle, { color: colors.textPrimary }]}>
                                        Não encontrado localmente
                                    </Text>
                                    <Text style={[styles.emptyStateSub, { color: colors.textSecondary }]}>
                                        Cadastre agora sem sair desta tela e o item já entra selecionado.
                                    </Text>

                                    {canCreate ? (
                                        <AgroAddButton
                                            title={addLabel}
                                            onPress={handleOpenCreate}
                                            style={styles.emptyAddBtn}
                                        />
                                    ) : null}
                                </View>
                            }
                        />
                    ) : (
                        <ScrollView contentContainerStyle={styles.defaultScroll} showsVerticalScrollIndicator={false}>
                            {favorites.length > 0 && (
                                <View style={styles.section}>
                                    <View style={styles.sectionHeader}>
                                        <Ionicons name="star" size={14} color={colors.warning} />
                                        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>MEUS FAVORITOS</Text>
                                    </View>
                                    <View style={styles.favoritesGrid}>
                                        {favorites.map((item) => {
                                            const name = item.nome || item.name || item.produto || item.item || 'NÃO IDENTIFICADO';
                                            return (
                                                <TouchableOpacity
                                                    key={item.uuid || name}
                                                    style={[
                                                        styles.favoriteCard,
                                                        { backgroundColor: colors.surfaceContainerLow, borderColor: colors.border },
                                                    ]}
                                                    onPress={() => handleSelectItem(item)}
                                                >
                                                    <Ionicons name="star" size={16} color={colors.warning} style={styles.starBadge} />
                                                    <Text numberOfLines={1} style={[styles.favCardText, { color: colors.textPrimary }]}>
                                                        {String(name).toUpperCase()}
                                                    </Text>
                                                </TouchableOpacity>
                                            );
                                        })}
                                    </View>
                                </View>
                            )}

                            <View style={styles.section}>
                                <View style={styles.sectionHeader}>
                                    <Ionicons name="time" size={14} color={colors.textMuted} />
                                    <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>SELEÇÕES RECENTES</Text>
                                </View>
                                {recents.length === 0 ? (
                                    <View style={[styles.emptyRecents, { backgroundColor: colors.surfaceContainerLow, borderColor: colors.border }]}>
                                        <Ionicons name="timer-outline" size={22} color={colors.textMuted} />
                                        <Text style={[styles.emptyRecentsText, { color: colors.textMuted }]}>
                                            Nenhum registro selecionado recentemente.
                                        </Text>
                                    </View>
                                ) : (
                                    recents.map((item) => {
                                        const name = item.nome || item.name || item.produto || item.item || 'NÃO IDENTIFICADO';
                                        const sub = item.telefone || item.contato || (item.area_ha ? `${item.area_ha} ha` : item.tipo || item.cargo || '');
                                        const starred = isFavorite(item);
                                        return (
                                            <TouchableOpacity
                                                key={item.uuid || name}
                                                style={[styles.itemRow, { borderBottomColor: colors.border }]}
                                                onPress={() => handleSelectItem(item)}
                                            >
                                                <View style={[styles.avatarBox, { backgroundColor: colors.surfaceContainer }]}>
                                                    <Ionicons name="time-outline" size={16} color={colors.textMuted} />
                                                </View>
                                                <View style={styles.itemBody}>
                                                    <Text style={[styles.itemText, { color: colors.textPrimary }]}>{String(name).toUpperCase()}</Text>
                                                    {!!sub && <Text style={[styles.itemSubText, { color: colors.textMuted }]}>{String(sub).toUpperCase()}</Text>}
                                                </View>
                                                <TouchableOpacity onPress={(e) => handleToggleFavorite(item, e)} style={styles.favoriteButton}>
                                                    <Ionicons
                                                        name={starred ? 'star' : 'star-outline'}
                                                        size={20}
                                                        color={starred ? colors.warning : colors.textMuted}
                                                    />
                                                </TouchableOpacity>
                                            </TouchableOpacity>
                                        );
                                    })
                                )}
                            </View>

                            {results.length > 0 ? (
                                <View style={styles.catalogBlock}>
                                    <View style={styles.sectionHeader}>
                                        <Ionicons name="list" size={14} color={colors.textMuted} />
                                        <Text style={[styles.sectionLabel, { color: colors.textSecondary }]}>RESTANTE DO CADASTRO</Text>
                                    </View>
                                    {results.slice(0, 10).map((item) => {
                                        const name = item.nome || item.name || item.produto || item.item || 'NÃO IDENTIFICADO';
                                        if (recents.some((r) => r.uuid === item.uuid) || favorites.some((f) => f.uuid === item.uuid)) return null;
                                        const sub = item.telefone || item.contato || (item.area_ha ? `${item.area_ha} ha` : item.tipo || item.cargo || '');
                                        const starred = isFavorite(item);
                                        return (
                                            <TouchableOpacity
                                                key={item.uuid || name}
                                                style={[styles.itemRow, { borderBottomColor: colors.border }]}
                                                onPress={() => handleSelectItem(item)}
                                            >
                                                <View style={[styles.avatarBox, { backgroundColor: colors.mintSoft || colors.primaryContainer }]}>
                                                    <Ionicons name="chevron-forward-outline" size={16} color={colors.primary} />
                                                </View>
                                                <View style={styles.itemBody}>
                                                    <Text style={[styles.itemText, { color: colors.textPrimary }]}>{String(name).toUpperCase()}</Text>
                                                    {!!sub && <Text style={[styles.itemSubText, { color: colors.textMuted }]}>{String(sub).toUpperCase()}</Text>}
                                                </View>
                                                <TouchableOpacity onPress={(e) => handleToggleFavorite(item, e)} style={styles.favoriteButton}>
                                                    <Ionicons
                                                        name={starred ? 'star' : 'star-outline'}
                                                        size={20}
                                                        color={starred ? colors.warning : colors.textMuted}
                                                    />
                                                </TouchableOpacity>
                                            </TouchableOpacity>
                                        );
                                    })}
                                </View>
                            ) : null}

                            {canCreate ? (
                                <View style={styles.bottomCreateWrap}>
                                    <AgroAddButton
                                        title={addLabel}
                                        onPress={handleOpenCreate}
                                        style={styles.bottomCreateBtn}
                                    />
                                </View>
                            ) : null}
                        </ScrollView>
                    )}
                </View>

                <QuickAddModal
                    visible={quickAddVisible}
                    onClose={() => setQuickAddVisible(false)}
                    onSave={handleQuickAddSave}
                    loading={quickAddLoading}
                    title={addLabel.toUpperCase()}
                    initialValue={searchQuery}
                    hideCategory={!(title.toUpperCase().includes('PRODUTO') || placeholder.toLowerCase().includes('produto'))}
                />
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'flex-end' },
    sheet: {
        borderTopLeftRadius: 28,
        borderTopRightRadius: 28,
        borderTopWidth: 1,
        paddingHorizontal: 20,
        paddingBottom: Platform.OS === 'ios' ? 40 : 25,
        maxHeight: '85%',
        minHeight: '60%',
        shadowOffset: { width: 0, height: -8 },
        shadowOpacity: 0.14,
        shadowRadius: 14,
        elevation: 10,
    },
    indicator: { width: 44, height: 5, borderRadius: 10, alignSelf: 'center', marginTop: 12, marginBottom: 14 },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
    title: { fontSize: 15, fontWeight: '800', letterSpacing: 0.6 },
    closeBtn: { width: 38, height: 38, borderRadius: 19, justifyContent: 'center', alignItems: 'center' },

    searchWrapper: { flexDirection: 'row', gap: 10, marginBottom: 16, alignItems: 'center' },
    searchBox: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 50,
        borderRadius: 12,
        borderWidth: 1.5,
        paddingHorizontal: 14,
    },
    searchIcon: { marginRight: 10 },
    searchInput: { flex: 1, fontSize: 15, fontWeight: '600' },

    loader: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 50 },
    listContainer: { paddingBottom: 40 },

    itemRow: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 14,
        borderBottomWidth: 1,
    },
    avatarBox: { width: 36, height: 36, borderRadius: 10, justifyContent: 'center', alignItems: 'center', marginRight: 14 },
    itemBody: { flex: 1 },
    itemText: { fontSize: 14, fontWeight: '700' },
    itemSubText: { fontSize: 12, fontWeight: '600', marginTop: 2 },
    favoriteButton: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },

    emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, paddingHorizontal: 16 },
    emptyStateTitle: { fontSize: 16, fontWeight: '800', marginTop: 14, marginBottom: 6, textAlign: 'center' },
    emptyStateSub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
    emptyAddBtn: { marginTop: 18, width: '100%' },

    defaultScroll: { paddingBottom: 32 },
    section: { marginBottom: 20 },
    sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 10 },
    sectionLabel: { fontSize: 11, fontWeight: '800', letterSpacing: 0.7 },

    favoritesGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
    favoriteCard: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingVertical: 10,
        paddingHorizontal: 14,
        borderRadius: 12,
        borderWidth: 1,
    },
    starBadge: { marginRight: 6 },
    favCardText: { fontSize: 12, fontWeight: '800', maxWidth: 140 },

    emptyRecents: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 16, borderRadius: 14, borderWidth: 1, justifyContent: 'center' },
    emptyRecentsText: { fontSize: 13, fontWeight: '600' },
    catalogBlock: { marginTop: 8 },
    bottomCreateWrap: { marginTop: 16 },
    bottomCreateBtn: { width: '100%' },
});
