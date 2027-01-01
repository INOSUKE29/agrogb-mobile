import React, { useState, useEffect } from 'react';
import { StyleSheet, View, Text, Modal, TouchableOpacity, TextInput, ActivityIndicator, KeyboardAvoidingView, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { AgroButton } from '../../design-system/components/AgroButton';
import { formatUpperInput } from '../../utils/formStandard';

export default function QuickAddModal({
    visible,
    onClose,
    onSave,
    loading,
    title = 'NOVO CADASTRO',
    placeholder = 'Nome do item...',
    hideCategory = true,
    initialValue = '',
}) {
    const { colors } = useTheme();
    const [name, setName] = useState(initialValue || '');
    const [category, setCategory] = useState('');

    useEffect(() => {
        if (visible) {
            setName(initialValue || '');
            setCategory('');
        } else {
            setName('');
            setCategory('');
        }
    }, [visible, initialValue]);

    const handleSave = () => {
        if (!name.trim()) return;
        onSave(name.trim(), category.trim());
    };

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
                style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}
            >
                <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border, shadowColor: colors.shadow }]}>
                    <View style={styles.header}>
                        <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
                        <TouchableOpacity onPress={onClose} disabled={loading} style={styles.closeBtn}>
                            <Ionicons name="close" size={22} color={colors.textMuted} />
                        </TouchableOpacity>
                    </View>

                    <Text style={[styles.label, { color: colors.textSecondary }]}>NOME *</Text>
                    <View style={[styles.inputBox, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                        <TextInput
                            style={[styles.input, { color: colors.inputText }]}
                            placeholder={placeholder}
                            placeholderTextColor={colors.placeholder}
                            value={name}
                            onChangeText={(t) => setName(formatUpperInput(t))}
                            autoFocus
                            editable={!loading}
                            autoCapitalize="characters"
                        />
                    </View>

                    {!hideCategory && (
                        <>
                            <Text style={[styles.label, { color: colors.textSecondary }]}>CATEGORIA (OPCIONAL)</Text>
                            <View style={[styles.inputBox, { backgroundColor: colors.inputBg, borderColor: colors.inputBorder }]}>
                                <TextInput
                                    style={[styles.input, { color: colors.inputText }]}
                                    placeholder="Ex: FERTILIZANTE, INSUMO..."
                                    placeholderTextColor={colors.placeholder}
                                    value={category}
                                    onChangeText={(t) => setCategory(formatUpperInput(t))}
                                    editable={!loading}
                                    autoCapitalize="characters"
                                />
                            </View>
                        </>
                    )}

                    <AgroButton
                        title={loading ? 'Salvando...' : 'Salvar e selecionar'}
                        icon={loading ? undefined : 'checkmark-circle-outline'}
                        onPress={handleSave}
                        disabled={loading || !name.trim()}
                        loading={loading}
                        style={styles.saveBtn}
                    />
                    {loading ? <ActivityIndicator size="small" color={colors.primary} style={styles.loaderHint} /> : null}
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: { flex: 1, justifyContent: 'center', padding: 20 },
    card: {
        borderRadius: 20,
        borderWidth: 1,
        padding: 22,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.15,
        shadowRadius: 12,
        elevation: 10,
    },
    header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
    title: { fontSize: 15, fontWeight: '800', letterSpacing: 0.5 },
    closeBtn: { minWidth: 40, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
    label: { fontSize: 12, fontWeight: '700', marginBottom: 6, marginTop: 12 },
    inputBox: {
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 50,
        borderRadius: 12,
        borderWidth: 1.5,
        paddingHorizontal: 14,
    },
    input: { flex: 1, fontSize: 16, fontWeight: '600' },
    saveBtn: { marginTop: 22, width: '100%' },
    loaderHint: { marginTop: 8 },
});
