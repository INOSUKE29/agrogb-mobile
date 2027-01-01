// SmartAutocomplete.js - Smart Input with Inline AgroAddButton and LibraryPickerModal Binding
import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';
import { AgroAddButton } from '../../design-system/components/AgroAddButton';
import { registerCadastroCallback } from '../../utils/cadastroBridge';
import LibraryPickerModal from './LibraryPickerModal';

export default function SmartAutocomplete({
    label,
    value,
    onSelect,
    service,
    title = 'SELECIONAR',
    placeholder = 'Toque para selecionar...',
    filterType = null,
    createRoute = null,
    createParams = {},
    entityLabel = null,
    style = {},
    icon = 'search-outline',
}) {
    const { colors } = useTheme();
    const navigation = useNavigation();
    const [modalVisible, setModalVisible] = useState(false);

    const getDisplayName = () => {
        if (!value) return '';
        if (typeof value === 'string') return value.toUpperCase();
        const name = value.nome || value.name || value.produto || value.item || '';
        return name.toUpperCase();
    };

    const displayName = getDisplayName();
    const isSelected = !!displayName;
    const canQuickCreate = Boolean(createRoute || service?.quickAdd);

    const handleClear = () => {
        onSelect(null);
    };

    const handleDirectCreate = () => {
        if (createRoute) {
            const callbackToken = registerCadastroCallback((newItem) => {
                if (!newItem) return;
                if (service?.addRecent) {
                    service.addRecent(newItem).catch(() => {});
                }
                onSelect?.(newItem);
            });
            const targetNav = service?.navigation || navigation;
            if (targetNav?.navigate) {
                targetNav.navigate(createRoute, {
                    ...createParams,
                    autoOpenCreate: true,
                    returnCallbackId: callbackToken,
                    returnToScreen: service?.route?.name,
                });
                return;
            }
        }
        setModalVisible(true);
    };

    return (
        <View style={[styles.container, style]}>
            {!!label && <Text style={[styles.label, { color: colors.textSecondary }]}>{label.toUpperCase()}</Text>}

            <View style={styles.fieldRow}>
                <View
                    style={[
                        styles.inputWrapper,
                        {
                            backgroundColor: colors.inputBg,
                            borderColor: isSelected ? colors.borderFocus : colors.inputBorder,
                        },
                    ]}
                >
                    <TouchableOpacity
                        style={styles.tapArea}
                        onPress={() => setModalVisible(true)}
                        activeOpacity={0.75}
                        accessibilityRole="button"
                        accessibilityLabel={label || placeholder}
                    >
                        <Ionicons
                            name={icon}
                            size={18}
                            color={isSelected ? colors.primary : colors.textMuted}
                            style={styles.icon}
                        />
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.displayText,
                                {
                                    color: isSelected ? colors.inputText : colors.placeholder,
                                    fontWeight: isSelected ? '700' : '500',
                                },
                            ]}
                        >
                            {isSelected ? displayName : placeholder}
                        </Text>
                    </TouchableOpacity>

                    {isSelected ? (
                        <TouchableOpacity
                            onPress={handleClear}
                            style={styles.clearBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Limpar seleção"
                        >
                            <Ionicons name="close-circle" size={20} color={colors.danger} />
                        </TouchableOpacity>
                    ) : null}
                </View>

                {!isSelected && canQuickCreate ? (
                    <AgroAddButton
                        compact
                        onPress={handleDirectCreate}
                        accessibilityLabel={entityLabel || `Adicionar em ${title}`}
                    />
                ) : null}
            </View>

            <LibraryPickerModal
                visible={modalVisible}
                onClose={() => setModalVisible(false)}
                onSelect={onSelect}
                service={service}
                title={title}
                placeholder={placeholder}
                filterType={filterType}
                createRoute={createRoute}
                createParams={createParams}
                entityLabel={entityLabel}
            />
        </View>
    );
}

const styles = StyleSheet.create({
    container: { marginBottom: 14 },
    label: { fontSize: 12, fontWeight: '700', marginBottom: 6, letterSpacing: 0.3 },
    fieldRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    inputWrapper: {
        flex: 1,
        minHeight: 52,
        borderRadius: 12,
        borderWidth: 1.5,
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 14,
    },
    tapArea: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 48,
    },
    icon: { marginRight: 10 },
    displayText: { fontSize: 16, flex: 1 },
    clearBtn: { padding: 6, minWidth: 36, minHeight: 36, justifyContent: 'center', alignItems: 'center' },
});
