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
    REMINDER_CATEGORIES,
    REMINDER_DELAY_PRESETS,
    scheduleOfflineReminder,
} from '../services/LocalReminderService';

/**
 * LocalReminderModal
 * BottomSheet de agendamento de lembrete local offline (SolarLightTheme).
 * Validação estrita apenas em onBlur ou onSubmit (nunca em onChangeText).
 */
export default function LocalReminderModal({ visible, onClose, onSaved }) {
    const { colors, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;

    const [category, setCategory] = useState('MANEJO');
    const [delayId, setDelayId] = useState('24h');
    const [message, setMessage] = useState('');
    const [messageError, setMessageError] = useState('');
    const [submitError, setSubmitError] = useState('');
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        if (visible) {
            setMessageError('');
            setSubmitError('');
        }
    }, [visible]);

    const validateMessage = (value) => {
        if (!String(value || '').trim()) {
            return 'Descreva o que deseja lembrar no campo.';
        }
        return '';
    };

    const handleClose = () => {
        if (saving) return;
        setMessage('');
        setMessageError('');
        setSubmitError('');
        onClose?.();
    };

    const handleSubmit = async () => {
        if (saving) return;
        setSubmitError('');

        const err = validateMessage(message);
        setMessageError(err);
        if (err) return;

        const preset =
            REMINDER_DELAY_PRESETS.find((item) => item.id === delayId) ||
            REMINDER_DELAY_PRESETS[1];

        setSaving(true);
        try {
            const result = await scheduleOfflineReminder({
                category,
                message,
                delaySeconds: preset.seconds,
                delayLabel: preset.label,
            });
            if (!result.ok) {
                setMessageError(result.error || 'Verifique a descrição do lembrete.');
                return;
            }
            setMessage('');
            setMessageError('');
            onSaved?.(result);
            onClose?.();
        } catch (saveErr) {
            console.error('[LocalReminderModal] Erro ao agendar lembrete:', saveErr?.message || saveErr);
            setSubmitError('Não foi possível agendar o lembrete agora. Tente novamente.');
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
                            <Ionicons name="alarm-outline" size={22} color={colors.primary} />
                            <Text style={[styles.title, { color: colors.textPrimary }]}>
                                Novo Lembrete Offline
                            </Text>
                        </View>
                        <TouchableOpacity
                            testID="local-reminder-close"
                            accessibilityRole="button"
                            accessibilityLabel="Fechar lembrete offline"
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
                            <Text style={[styles.label, { color: colors.textPrimary }]}>Categoria</Text>
                            <View style={styles.chipsWrap}>
                                {REMINDER_CATEGORIES.map((item) => {
                                    const selected = category === item.id;
                                    return (
                                        <TouchableOpacity
                                            key={item.id}
                                            accessibilityRole="button"
                                            onPress={() => setCategory(item.id)}
                                            style={[
                                                styles.chip,
                                                {
                                                    minHeight: minTouchHeight,
                                                    backgroundColor: selected ? colors.primary : colors.bgSec,
                                                    borderColor: selected ? colors.primary : colors.border,
                                                },
                                            ]}
                                        >
                                            <Ionicons
                                                name={item.icon}
                                                size={18}
                                                color={selected ? colors.textOnPrimary : colors.primary}
                                            />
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
                                O que lembrar? *
                            </Text>
                            <TextInput
                                testID="local-reminder-message"
                                value={message}
                                onChangeText={setMessage}
                                onBlur={() => setMessageError(validateMessage(message))}
                                placeholder="Ex.: Fim da carência Talhão Sul ou boleto adubo"
                                placeholderTextColor={colors.placeholder}
                                multiline
                                style={[
                                    styles.input,
                                    {
                                        minHeight: 84,
                                        backgroundColor: colors.inputBg,
                                        color: colors.inputText,
                                        borderColor: messageError ? colors.error : colors.inputBorder,
                                    },
                                ]}
                            />
                            {messageError ? (
                                <Text style={[styles.errorText, { color: colors.error }]}>
                                    {messageError}
                                </Text>
                            ) : null}
                        </View>

                        <View style={styles.fieldGroup}>
                            <Text style={[styles.label, { color: colors.textPrimary }]}>
                                Quando avisar no aparelho
                            </Text>
                            <View style={styles.chipsWrap}>
                                {REMINDER_DELAY_PRESETS.map((preset) => {
                                    const selected = delayId === preset.id;
                                    return (
                                        <TouchableOpacity
                                            key={preset.id}
                                            accessibilityRole="button"
                                            onPress={() => setDelayId(preset.id)}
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
                                                {preset.label}
                                            </Text>
                                        </TouchableOpacity>
                                    );
                                })}
                            </View>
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
                            testID="local-reminder-submit"
                            accessibilityRole="button"
                            accessibilityLabel="Agendar lembrete offline"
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
                                    <Ionicons name="notifications-outline" size={20} color={colors.textOnPrimary} />
                                    <Text style={[styles.submitText, { color: colors.textOnPrimary }]}>
                                        Agendar Lembrete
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
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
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
