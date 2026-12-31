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

export default function EntitySelectorModal({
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
    const [globalResults, setGlobalResults] = useState([]);
    const [loading, setLoading] = useState(false);
    const [searchMode, setSearchMode] = useState('local'); // 'local' | 'global'
    const [importing, setImporting] = useState(null);
    const [quickAddVisible, setQuickAddVisible] = useState(false);
    const [quickAddLoading, setQuickAddLoading] = useState(false);

    const addLabel = inferEntityAddLabel(title, placeholder, entityLabel);

    useEffect(() => {
        if (visible) {
            handleSearch('');
            setSearchMode('local');
        }
    }, [visible]);

    const handleSearch = async (text) => {
        setSearchQuery(text);
        if (!service) return;
        setLoading(true);
        try {
            const searchFn = service.searchLocal || service.search;
            const list = await searchFn(text, filterType);
            setResults(list || []);
            setSearchMode('local');
            setGlobalResults([]);
        } catch (e) {
            console.error('Search error:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleGlobalSearch = async () => {
        if (!service || !service.searchGlobal) return;
        setLoading(true);
        try {
            const list = await service.searchGlobal(searchQuery, filterType);
            setGlobalResults(list || []);
            setSearchMode('global');
        } catch (e) {
            console.error('Global search error:', e);
        } finally {
            setLoading(false);
        }
    };

    const handleImport = async (item) => {
        if (!service || !service.importEntity) return;
        setImporting(item.uuid || item.id);
        try {
            const importedItem = await service.importEntity(item);
            onSelect(importedItem || item);
            onClose();
        } catch (e) {
            console.error('Error importing:', e);
        } finally {
            setImporting(null);
        }
    };

    const handleSelectItem = (item) => {
        onSelect(item);
        onClose();
    };

    const handleOpenQuickAdd = () => {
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
        if (!service || !service.quickAdd) {
            handleCreateNew();
            return;
        }
        setQuickAddLoading(true);
        try {
            const newItem = await service.quickAdd(name, category || filterType);
            onSelect(newItem);
            setQuickAddVisible(false);
            onClose();
        } catch (e) {
            console.error('Erro no quick add:', e);
            Alert.alert('Erro', 'Não foi possível realizar o cadastro rápido.');
        } finally {
            setQuickAddLoading(false);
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

    const renderItemRow = ({ item }) => {
        const name = item.nome || item.name || item.produto || item.item || 'NÃO IDENTIFICADO';
        const sub = item.telefone || item.contato || (item.area_ha ? `${item.area_ha} ha` : item.tipo || item.cargo || '');

        return (
            <TouchableOpacity
                style={[styles.itemRow, { borderBottomColor: colors.border }]}
                onPress={() => (searchMode === 'global' ? handleImport(item) : handleSelectItem(item))}
            >
                <View style={[styles.avatarBox, { backgroundColor: colors.mintSoft || colors.primaryContainer }]}>
                    <Ionicons
                        name={searchMode === 'global' ? 'cloud-download-outline' : 'bookmark-outline'}
                        size={18}
                        color={colors.primary}
                    />
                </View>
                <View style={styles.itemTextCol}>
                    <Text style={[styles.itemText, { color: colors.textPrimary }]}>{String(name).toUpperCase()}</Text>
                    {!!sub && <Text style={[styles.itemSubText, { color: colors.textMuted }]}>{String(sub).toUpperCase()}</Text>}
                </View>
                {searchMode === 'global' && (
                    <View style={[styles.importBtn, { backgroundColor: colors.mintSoft, borderColor: colors.mintBorder }]}>
                        {importing === (item.uuid || item.id) ? (
                            <ActivityIndicator size="small" color={colors.primary} />
                        ) : (
                            <Text style={[styles.importText, { color: colors.primary }]}>IMPORTAR</Text>
                        )}
                    </View>
                )}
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

                <View style={[styles.sheet, { backgroundColor: colors.surface, borderColor: colors.border }]}>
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

                        <AgroAddButton
                            compact
                            onPress={handleOpenQuickAdd}
                            accessibilityLabel={addLabel}
                        />
                    </View>

                    {loading && !importing ? (
                        <View style={styles.loader}>
                            <ActivityIndicator size="large" color={colors.primary} />
                        </View>
                    ) : (
                        <FlatList
                            data={searchMode === 'global' ? globalResults : results}
                            renderItem={renderItemRow}
                            keyExtractor={(item, idx) => item.uuid || item.id || String(idx)}
                            contentContainerStyle={styles.listContainer}
                            ListEmptyComponent={
                                <View style={styles.emptyState}>
                                    <MaterialCommunityIcons
                                        name={searchMode === 'global' ? 'cloud-off-outline' : 'folder-search-outline'}
                                        size={48}
                                        color={colors.textMuted}
                                    />
                                    <Text style={[styles.emptyStateTitle, { color: colors.textPrimary }]}>
                                        {searchMode === 'global' ? 'Não encontrado na Nuvem' : 'Não encontrado localmente'}
                                    </Text>
                                    <Text style={[styles.emptyStateSub, { color: colors.textSecondary }]}>
                                        {searchMode === 'global'
                                            ? 'Este item não existe na biblioteca global. Cadastre um novo para continuar.'
                                            : 'Se o item não apareceu na biblioteca local da sua fazenda, cadastre agora ou busque na Biblioteca Global.'}
                                    </Text>

                                    <AgroAddButton
                                        title={addLabel}
                                        onPress={handleOpenQuickAdd}
                                        style={styles.emptyPrimaryAction}
                                    />

                                    {searchMode === 'local' && service?.searchGlobal ? (
                                        <TouchableOpacity
                                            style={[
                                                styles.globalSearchBtn,
                                                {
                                                    backgroundColor: colors.surfaceContainer,
                                                    borderColor: colors.border,
                                                },
                                            ]}
                                            onPress={handleGlobalSearch}
                                            activeOpacity={0.8}
                                        >
                                            <Ionicons name="cloud-download-outline" size={18} color={colors.primary} />
                                            <Text style={[styles.globalSearchText, { color: colors.textPrimary }]}>
                                                Buscar na Biblioteca Global
                                            </Text>
                                        </TouchableOpacity>
                                    ) : null}
                                </View>
                            }
                        />
                    )}
                </View>

                <QuickAddModal
                    visible={quickAddVisible}
                    onClose={() => setQuickAddVisible(false)}
                    onSave={handleQuickAddSave}
                    loading={quickAddLoading}
                    title={addLabel.toUpperCase()}
                    initialValue={searchQuery}
                    hideCategory={!(service && service.name === 'ProductLibraryService')}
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
    itemTextCol: { flex: 1 },
    itemText: { fontSize: 14, fontWeight: '700' },
    itemSubText: { fontSize: 12, fontWeight: '600', marginTop: 2 },

    importBtn: {
        paddingHorizontal: 12,
        paddingVertical: 6,
        borderRadius: 8,
        borderWidth: 1,
    },
    importText: { fontSize: 11, fontWeight: '800' },

    emptyState: { alignItems: 'center', justifyContent: 'center', paddingVertical: 36, paddingHorizontal: 16 },
    emptyStateTitle: { fontSize: 16, fontWeight: '800', marginTop: 14, marginBottom: 6, textAlign: 'center' },
    emptyStateSub: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
    emptyPrimaryAction: { marginTop: 18, width: '100%' },
    globalSearchBtn: {
        marginTop: 12,
        width: '100%',
        minHeight: 48,
        borderRadius: 12,
        borderWidth: 1,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 16,
    },
    globalSearchText: { fontSize: 14, fontWeight: '700' },
});
