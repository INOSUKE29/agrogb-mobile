import React, { useState, useEffect } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    Modal,
    FlatList,
    TextInput,
    KeyboardAvoidingView,
    Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { AgroAddButton } from '../../design-system/components/AgroAddButton';

export default function SearchableSelect({
    label,
    value,
    options = [],
    onSelect,
    placeholder = 'Selecione...',
    allowCustom = false,
    onQuickAdd = null,
    quickAddLabel = null,
    icon = 'list-outline',
}) {
    const { colors } = useTheme();
    const [modalVisible, setModalVisible] = useState(false);
    const [search, setSearch] = useState('');
    const [filteredData, setFilteredData] = useState([]);

    useEffect(() => {
        if (search) {
            setFilteredData(options.filter((o) => String(o.name || '').toLowerCase().includes(search.toLowerCase())));
        } else {
            setFilteredData(options);
        }
    }, [search, options]);

    const handleSelect = (item) => {
        onSelect(item.id);
        setModalVisible(false);
        setSearch('');
    };

    const handleCustom = () => {
        if (search.trim() && allowCustom) {
            onSelect(search.trim());
            setModalVisible(false);
            setSearch('');
        }
    };

    const handleQuickCreate = () => {
        if (typeof onQuickAdd === 'function') {
            const term = search.trim();
            setModalVisible(false);
            setSearch('');
            onQuickAdd(term);
        } else {
            handleCustom();
        }
    };

    const selectedOption = options.find((o) => o.id === value);
    const displayValue = selectedOption ? selectedOption.name : (allowCustom && value ? value : '');
    const canAddInEmpty = Boolean(onQuickAdd || (allowCustom && search.trim() !== ''));

    return (
        <View style={styles.container}>
            {label && <Text style={[styles.label, { color: colors.textSecondary }]}>{label}</Text>}
            <TouchableOpacity
                style={[styles.inputBox, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}
                onPress={() => setModalVisible(true)}
            >
                <Ionicons name={icon} size={18} color={colors.textMuted} style={styles.icon} />
                <Text style={[styles.inputText, { color: displayValue ? colors.inputText : colors.placeholder }]}>
                    {displayValue || placeholder}
                </Text>
                <Ionicons name="chevron-down" size={18} color={colors.textMuted} />
            </TouchableOpacity>

            <Modal visible={modalVisible} transparent animationType="slide" onRequestClose={() => setModalVisible(false)}>
                <KeyboardAvoidingView
                    behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                    style={[styles.modalOverlay, { backgroundColor: colors.modalOverlay }]}
                >
                    <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
                        <View style={styles.modalHeader}>
                            <Text style={[styles.modalTitle, { color: colors.textPrimary }]}>{label || 'Selecione'}</Text>
                            <TouchableOpacity onPress={() => setModalVisible(false)}>
                                <Ionicons name="close-circle" size={28} color={colors.textMuted} />
                            </TouchableOpacity>
                        </View>

                        <View style={[styles.searchBox, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                            <Ionicons name="search" size={18} color={colors.textMuted} style={styles.searchIcon} />
                            <TextInput
                                style={[styles.searchInput, { color: colors.inputText }]}
                                placeholder="Buscar..."
                                placeholderTextColor={colors.placeholder}
                                value={search}
                                onChangeText={setSearch}
                                autoFocus
                            />
                        </View>

                        <FlatList
                            data={filteredData}
                            keyExtractor={(item) => String(item.id)}
                            showsVerticalScrollIndicator={false}
                            renderItem={({ item }) => (
                                <TouchableOpacity
                                    style={[styles.optionItem, { borderBottomColor: colors.border }]}
                                    onPress={() => handleSelect(item)}
                                >
                                    <Text style={[styles.optionText, { color: colors.textPrimary }]}>{item.name}</Text>
                                    {value === item.id && <Ionicons name="checkmark-circle" size={20} color={colors.primary} />}
                                </TouchableOpacity>
                            )}
                            ListEmptyComponent={
                                <View style={styles.emptyBox}>
                                    <Text style={[styles.emptyText, { color: colors.textMuted }]}>Nenhum item encontrado.</Text>
                                    {canAddInEmpty && (
                                        <AgroAddButton
                                            title={quickAddLabel || (search.trim() ? `Adicionar "${search.trim()}"` : 'Novo cadastro')}
                                            onPress={handleQuickCreate}
                                            style={styles.emptyAddBtn}
                                        />
                                    )}
                                </View>
                            }
                        />
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { marginBottom: 15 },
    label: { fontSize: 12, fontWeight: '700', marginBottom: 6, letterSpacing: 0.3 },
    inputBox: { flexDirection: 'row', alignItems: 'center', minHeight: 50, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 14 },
    icon: { marginRight: 10 },
    inputText: { flex: 1, fontSize: 15, fontWeight: '500' },
    modalOverlay: { flex: 1, justifyContent: 'flex-end' },
    modalContent: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, height: '70%' },
    modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
    modalTitle: { fontSize: 16, fontWeight: '800' },
    searchBox: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderRadius: 12, borderWidth: 1.5, paddingHorizontal: 12, marginBottom: 15 },
    searchIcon: { marginRight: 8 },
    searchInput: { flex: 1, fontSize: 15 },
    optionItem: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 15, borderBottomWidth: 1 },
    optionText: { fontSize: 15, fontWeight: '500' },
    emptyBox: { alignItems: 'center', marginTop: 32, paddingHorizontal: 16 },
    emptyText: { fontSize: 14, fontWeight: '500' },
    emptyAddBtn: { marginTop: 16, width: '100%' },
});
