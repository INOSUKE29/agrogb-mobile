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
    QUICK_MONITORAMENTO_TAGS,
    saveQuickMonitoramento,
    validateQuickMonitoramentoField,
} from '../services/QuickFieldService';

/**
 * QuickMonitoramentoModal
 * 2º Quick Form de campo em 1 passo (SolarLightTheme).
 * Validação estrita apenas em onBlur ou onSubmit (nunca em onChangeText).
 */
export default function QuickMonitoramentoModal({ visible, field, onClose, onSaved }) {
    const { colors, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;

    const [tag, setTag] = useState('VISTORIA_OK');
    const [observacao, setObservacao] = useState('');
    const [obsError, setObsError] = useState('');
    const [submitError, setSubmitError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (visible) {
            setObsError('');
            setSubmitError('');
        }
    }, [visible]);

    const handleClose = () => {
        if (saving) return;
        setObservacao('');
        setObsError('');
        setSubmitError('');
        onClose?.();
    };

    const handleSubmit = async () => {
        if (saving) return;
        setSubmitError('');

        const err = validateQuickMonitoramentoField('observacao', observacao);
        setObsError(err);
        if (err) return;

        setSaving(true);
        try {
            const result = await saveQuickMonitoramento({
                areaId: field?.uuid,
                tag,
                observacao,
            });
            if (!result.ok) {
                setObsError(result.errors?.observacao || result.errors?.areaId || 'Verifique os dados.');
                return;
            }
            setObservacao('');
            setObsError('');
            onSaved?.(result.record);
            onClose?.();
        } catch (saveErr) {
            console.error('[QuickMonitoramentoModal] Erro ao salvar monitoramento:', saveErr?.message || saveErr);
            setSubmitError('Não foi possível salvar o registro agora. Tente novamente.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <Modal
            visible={Boolean(visible)}
            transparent
            animationType="slide"
            onRequestClose={handleClose}
        >
            <KeyboardAvoidingView
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                style={[styles.overlay, { backgroundColor: colors.modalOverlay }]}
            >
                <View style={[styles.sheet, { backgroundColor: colors.modal, borderColor: colors.border }]}>
                    <View style={[styles.handle, { backgroundColor: colors.inputBorder }]} />

                    <View style={styles.header}>
                        <View style={styles.headerTitleWrap}>
                            <Ionicons name="eye-outline" size={22} color={colors.primary} />
                            <View style={styles.headerTextCol}>
                                <Text style={[styles.title, { color: colors.textPrimary }]} numberOfLines={1}>
                                    Monitoramento Rápido
                                </Text>
                                <Text style={[styles.subtitle, { color: colors.textSecondary }]} numberOfLines={1}>
                                    {field?.nome || 'Talhão'}
                                </Text>
                            </View>
                        </View>
                        <TouchableOpacity
                            testID="quick-monitoramento-close"
                            accessibilityRole="button"
                            accessibilityLabel="Fechar monitoramento rápido"
                            onPress={handleClose}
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
                        <View style={styles.fieldGroup}>
                            <Text style={[styles.label, { color: colors.textPrimary }]}>
                                Tipo de Ocorrência
                            </Text>
                            <View style={styles.chipsWrap}>
                                {QUICK_MONITORAMENTO_TAGS.map((item) => {
                                    const selected = tag === item.id;
                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            accessibilityRole="button"
                                            onPress={() => setTag(item.id)}
                                            style={[
                                                styles.chip,
                                                {
                                                    minHeight: minTouchHeight,
                                                    backgroundColor: selected ? colors.primary : colors.bgSec,
                                                    borderColor: selected ? colors.primary : colors.border,
                                                },
                                            ]}
                                        >
                                            <Text
                                                style={[
                                                    styles.chipText,
                                                    { color: selected ? colors.textOnPrimary : colors.textPrimary },
                                                ]}
                                            >
                                                {item.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.fieldGroup}>
                            <Text style={[styles.label, { color: colors.textPrimary }]}>
                                Observação em Campo *
                            </Text>
                            <TextInput
                                testID="quick-monitoramento-observacao"
                                value={observacao}
                                onChangeText={setObservacao}
                                onBlur={() =>
                                    setObsError(validateQuickMonitoramentoField('observacao', observacao))
                                }
                                placeholder="Ex.: Foco inicial de ácaro na bordadura norte"
                                placeholderTextColor={colors.placeholder}
                                multiline
                                style={[
                                    styles.input,
                                    {
                                        minHeight: 92,
                                        backgroundColor: colors.inputBg,
                                        color: colors.inputText,
                                        borderColor: obsError ? colors.error : colors.inputBorder,
                                    },
                                ]}
                            />
                            {obsError ? (
                                <Text style={[styles.errorText, { color: colors.error }]}>
                                    {obsError}
                                </Text>
                            ) : null}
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
                            testID="quick-monitoramento-submit"
                            accessibilityRole="button"
                            accessibilityLabel="Salvar monitoramento no aparelho"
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
                                    <Ionicons name="checkmark-circle-outline" size={20} color={colors.textOnPrimary} />
                                    <Text style={[styles.submitText, { color: colors.textOnPrimary }]}>
                                        Salvar Ocorrência
                                    </Text>
                                </>
                            )}
                        </TouchableOpacity>
                    </ScrollView>
                </View>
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
        maxHeight: '85%',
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
        gap: 10,
        flex: 1,
    },
    headerTextCol: {
        flex: 1,
    },
    title: {
        fontSize: 18,
        fontWeight: '800',
    },
    subtitle: {
        fontSize: 14,
        fontWeight: '600',
    },
    closeBtn: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    formBody: {
        gap: 14,
        paddingBottom: 12,
    },
    fieldGroup: {
        gap: 8,
    },
    label: {
        fontSize: 16,
        fontWeight: '700',
    },
    chipsWrap: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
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
    input: {
        borderWidth: 1.5,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 12,
        fontSize: 16,
        textAlignVertical: 'top',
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
        marginTop: 4,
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
