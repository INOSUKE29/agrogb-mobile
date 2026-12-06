import React, { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    KeyboardAvoidingView,
    Modal,
    Platform,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import {
    getQuickColheitaSuggestions,
    saveQuickColheita,
    validateQuickColheitaField,
} from '../services/QuickFieldService';
import QRScannerModal from './QRScannerModal';

/**
 * QuickColheitaModal
 * Quick Form de 1 passo sob sol forte (SolarLightTheme).
 * Validação estrita apenas em onBlur ou onSubmit (nunca em onChangeText).
 */
export default function QuickColheitaModal({ visible, onClose, onSaved }) {
    const { colors, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;

    const [cultura, setCultura] = useState('');
    const [produto, setProduto] = useState('');
    const [quantidade, setQuantidade] = useState('');
    const [observacao, setObservacao] = useState('');
    const [errors, setErrors] = useState({});
    const [submitError, setSubmitError] = useState('');
    const [saving, setSaving] = useState(false);
    const [suggestions, setSuggestions] = useState([]);
    const [qrVisible, setQrVisible] = useState(false);

    useEffect(() => {
        if (!visible) return;
        let active = true;
        setErrors({});
        setSubmitError('');
        getQuickColheitaSuggestions().then((list) => {
            if (active) setSuggestions(list);
        });
        return () => {
            active = false;
        };
    }, [visible]);

    const handleBlurField = (field, value) => {
        const msg = validateQuickColheitaField(field, value);
        setErrors((prev) => ({ ...prev, [field]: msg }));
    };

    const handleApplySuggestion = (item) => {
        setCultura(item.cultura);
        setProduto(item.produto);
        setErrors((prev) => ({ ...prev, cultura: '', produto: '' }));
    };

    const handleQrScan = ({ parsed }) => {
        if (!parsed) return;
        if (parsed.cultura) setCultura(parsed.cultura);
        if (parsed.produto) setProduto(parsed.produto);
        if (parsed.quantidade) setQuantidade(parsed.quantidade);
        if (parsed.lote) {
            setObservacao((prev) => (prev ? `${prev} • LOTE ${parsed.lote}` : `LOTE ${parsed.lote}`));
        }
        setErrors({});
    };

    const handleResetAndClose = () => {
        if (saving) return;
        setCultura('');
        setProduto('');
        setQuantidade('');
        setObservacao('');
        setErrors({});
        setSubmitError('');
        onClose?.();
    };

    const handleSubmit = async () => {
        if (saving) return;
        setSubmitError('');

        const nextErrors = {
            cultura: validateQuickColheitaField('cultura', cultura),
            produto: validateQuickColheitaField('produto', produto),
            quantidade: validateQuickColheitaField('quantidade', quantidade),
        };
        setErrors(nextErrors);

        if (nextErrors.cultura || nextErrors.produto || nextErrors.quantidade) {
            return;
        }

        setSaving(true);
        try {
            const result = await saveQuickColheita({
                cultura,
                produto,
                quantidade,
                observacao,
            });
            if (!result.ok) {
                setErrors(result.errors || {});
                return;
            }
            setCultura('');
            setProduto('');
            setQuantidade('');
            setObservacao('');
            setErrors({});
            onSaved?.(result.record);
            onClose?.();
        } catch (err) {
            console.error('[QuickColheitaModal] Erro ao salvar colheita rápida:', err?.message || err);
            setSubmitError(
                'Não foi possível salvar a colheita agora. Verifique os campos e tente novamente.'
            );
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            visible={Boolean(visible)}
            transparent
            animationType="slide"
            onRequestClose={handleResetAndClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}
            >
                <View style={[styles.sheet, { backgroundColor: colors.modal, borderColor: colors.border }]}>
                    <View style={[styles.handle, { backgroundColor: colors.inputBorder }]} />

                    <View style={styles.header}>
                        <View style={styles.headerTitleWrap}>
                            <Ionicons name="flash-outline" size={22} color={colors.primary} />
                            <Text style={[styles.title, { color: colors.textPrimary }]}>
                                Colheita Rápida
                            </Text>
                        </View>
                        <TouchableOpacity
                            testID="quick-colheita-close"
                            accessibilityRole="button"
                            accessibilityLabel="Fechar colheita rápida"
                            onPress={handleResetAndClose}
                            style={[styles.closeBtn, { minWidth: minTouchHeight, minHeight: minTouchHeight }]}
                        >
                            <Ionicons name="close" size={24} color={colors.textPrimary} />
                        </TouchableOpacity>
                    </View>

                    <ScrollView
                        keyboardShouldPersistTaps="handled"
                        showsVerticalScrollIndicator={false}
                        contentContainerStyle={styles.formBody}
                    >
                        <TouchableOpacity
                            testID="quick-colheita-qr-button"
                            accessibilityRole="button"
                            accessibilityLabel="Ler QR Code da caixa ou lote"
                            onPress={() => setQrVisible(true)}
                            style={[
                                styles.qrBtn,
                                {
                                    minHeight: minTouchHeight,
                                    backgroundColor: colors.trustBg,
                                    borderColor: colors.trustBorder,
                                },
                            ]}
                        >
                            <Ionicons name="qr-code-outline" size={20} color={colors.primary} />
                            <Text style={[styles.qrBtnText, { color: colors.trustText }]}>
                                Ler QR Code do lote/caixa
                            </Text>
                        </TouchableOpacity>
                        {suggestions.length > 0 ? (
                            <View style={styles.suggestionsBlock}>
                                <Text style={[styles.label, { color: colors.textSecondary }]}>
                                    Toque rápido (últimas colheitas)
                                </Text>
                                <ScrollView
                                    horizontal
                                    showsHorizontalScrollIndicator={false}
                                    contentContainerStyle={styles.chipsRow}
                                >
                                    {suggestions.map((item) => (
                                        <TouchableOpacity
                                            key={`${item.cultura}-${item.produto}`}
                                            accessibilityRole="button"
                                            onPress={() => handleApplySuggestion(item)}
                                            style={[
                                                styles.chip,
                                                {
                                                    minHeight: minTouchHeight,
                                                    backgroundColor: colors.trustBg,
                                                    borderColor: colors.trustBorder,
                                                },
                                            ]}
                                        >
                                            <Text style={[styles.chipText, { color: colors.trustText }]}>
                                                {item.cultura} • {item.produto}
                                            </Text>
                                        </TouchableOpacity>
                                    ))}
                                </ScrollView>
                            </View>
                        ) : null}

                        <View style={styles.fieldGroup}>
                            <Text style={[styles.label, { color: colors.textPrimary }]}>Cultura *</Text>
                            <TextInput
                                testID="quick-colheita-cultura"
                                value={cultura}
                                onChangeText={setCultura}
                                onBlur={() => handleBlurField('cultura', cultura)}
                                placeholder="Ex.: Morango, Milho, Café"
                                placeholderTextColor={colors.placeholder}
                                autoCapitalize="characters"
                                style={[
                                    styles.input,
                                    {
                                        minHeight: minTouchHeight,
                                        backgroundColor: colors.inputBg,
                                        color: colors.inputText,
                                        borderColor: errors.cultura ? colors.error : colors.inputBorder,
                                    },
                                ]}
                            />
                            {errors.cultura ? (
                                <Text style={[styles.errorText, { color: colors.error }]}>
                                    {errors.cultura}
                                </Text>
                            ) : null}
                        </View>

                        <View style={styles.fieldGroup}>
                            <Text style={[styles.label, { color: colors.textPrimary }]}>Produto *</Text>
                            <TextInput
                                testID="quick-colheita-produto"
                                value={produto}
                                onChangeText={setProduto}
                                onBlur={() => handleBlurField('produto', produto)}
                                placeholder="Ex.: Caixa Morango, Saca"
                                placeholderTextColor={colors.placeholder}
                                autoCapitalize="characters"
                                style={[
                                    styles.input,
                                    {
                                        minHeight: minTouchHeight,
                                        backgroundColor: colors.inputBg,
                                        color: colors.inputText,
                                        borderColor: errors.produto ? colors.error : colors.inputBorder,
                                    },
                                ]}
                            />
                            {errors.produto ? (
                                <Text style={[styles.errorText, { color: colors.error }]}>
                                    {errors.produto}
                                </Text>
                            ) : null}
                        </View>

                        <View style={styles.fieldGroup}>
                            <Text style={[styles.label, { color: colors.textPrimary }]}>
                                Quantidade (kg) *
                            </Text>
                            <TextInput
                                testID="quick-colheita-quantidade"
                                value={quantidade}
                                onChangeText={setQuantidade}
                                onBlur={() => handleBlurField('quantidade', quantidade)}
                                placeholder="Ex.: 25,5"
                                placeholderTextColor={colors.placeholder}
                                keyboardType="decimal-pad"
                                style={[
                                    styles.input,
                                    {
                                        minHeight: minTouchHeight,
                                        backgroundColor: colors.inputBg,
                                        color: colors.inputText,
                                        borderColor: errors.quantidade ? colors.error : colors.inputBorder,
                                    },
                                ]}
                            />
                            {errors.quantidade ? (
                                <Text style={[styles.errorText, { color: colors.error }]}>
                                    {errors.quantidade}
                                </Text>
                            ) : null}
                        </View>

                        <View style={styles.fieldGroup}>
                            <Text style={[styles.label, { color: colors.textPrimary }]}>
                                Observação (opcional)
                            </Text>
                            <TextInput
                                testID="quick-colheita-observacao"
                                value={observacao}
                                onChangeText={setObservacao}
                                placeholder="Ex.: Talhão Norte, manhã"
                                placeholderTextColor={colors.placeholder}
                                autoCapitalize="sentences"
                                style={[
                                    styles.input,
                                    {
                                        minHeight: minTouchHeight,
                                        backgroundColor: colors.inputBg,
                                        color: colors.inputText,
                                        borderColor: colors.inputBorder,
                                    },
                                ]}
                            />
                        </View>

                        {submitError ? (
                            <View
                                style={[
                                    styles.submitErrorBox,
                                    {
                                        backgroundColor: colors.dangerSoftBg,
                                        borderColor: colors.error,
                                    },
                                ]}
                            >
                                <Text style={[styles.errorText, { color: colors.error }]}>
                                    {submitError}
                                </Text>
                            </View>
                        ) : null}

                        <TouchableOpacity
                            testID="quick-colheita-submit"
                            accessibilityRole="button"
                            accessibilityLabel="Salvar colheita no aparelho"
                            onPress={handleSubmit}
                            disabled={saving}
                            activeOpacity={0.85}
                            style={[
                                styles.submitBtn,
                                {
                                    minHeight: minTouchHeight,
                                    backgroundColor: saving ? colors.buttonDisabledBg : colors.primary,
                                },
                            ]}
                        >
                            {saving ? (
                                <ActivityIndicator size="small" color={colors.textOnPrimary} />
                            ) : (
                                <>
                                    <Ionicons name="checkmark-circle-outline" size={22} color={colors.textOnPrimary} />
                                    <Text style={[styles.submitText, { color: colors.textOnPrimary }]}>
                                        Salvar Colheita
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </ScrollView>
                </View>

                <QRScannerModal
                    visible={qrVisible}
                    title="Ler QR da Colheita"
                    hint="Aponte para a etiqueta da caixa, sacaria ou lote"
                    onScan={handleQrScan}
                    onClose={() => setQrVisible(false)}
                />
            </KeyboardAvoidingView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlay: {
        flex: 1,
        justifyContent: 'flex-end',
    },
    sheet: {
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        borderTopWidth: 1,
        paddingHorizontal: 18,
        paddingTop: 10,
        paddingBottom: 24,
        maxHeight: '88%',
    },
    handle: {
        width: 44,
        height: 5,
        borderRadius: 999,
        alignSelf: 'center',
        marginBottom: 10,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        marginBottom: 8,
    },
    headerTitleWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    title: {
        fontSize: 18,
        fontWeight: '800',
    },
    closeBtn: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    formBody: {
        gap: 14,
        paddingBottom: 12,
    },
    qrBtn: {
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    qrBtnText: {
        fontSize: 16,
        fontWeight: '700',
    },
    suggestionsBlock: {
        gap: 8,
    },
    chipsRow: {
        gap: 8,
        paddingVertical: 2,
    },
    chip: {
        borderWidth: 1,
        borderRadius: 12,
        paddingHorizontal: 14,
        justifyContent: 'center',
    },
    chipText: {
        fontSize: 14,
        fontWeight: '700',
    },
    fieldGroup: {
        gap: 6,
    },
    label: {
        fontSize: 16,
        fontWeight: '700',
    },
    input: {
        borderWidth: 1.5,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
    },
    errorText: {
        fontSize: 14,
        fontWeight: '600',
    },
    submitErrorBox: {
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
    },
    submitBtn: {
        marginTop: 6,
        borderRadius: 14,
        paddingVertical: 14,
        paddingHorizontal: 18,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    submitText: {
        fontSize: 16,
        fontWeight: '800',
    },
});
