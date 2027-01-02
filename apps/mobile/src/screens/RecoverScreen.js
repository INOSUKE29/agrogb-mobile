import React, { useState, useMemo } from 'react';
import { View, Text, TextInput, Alert, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
    AGRO_RADIUS,
} from '../design-system';

export default function RecoverScreen({ navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const [code, setCode] = useState('');

    const handleRecover = () => {
        Alert.alert(
            'Funcionalidade em desenvolvimento',
            'Em breve você poderá recuperar sua senha usando o código gerado no cadastro.'
        );
    };

    return (
        <BaseInternalScreen
            title="Recuperar Acesso"
            subtitle="Informe o código de recuperação"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard variant="accent" style={styles.card}>
                <Text style={styles.title}>Digite o código de recuperação</Text>
                <Text style={styles.subtitle}>
                    Use o código gerado no cadastro da sua conta para restaurar o acesso com segurança.
                </Text>

                <Text style={styles.label}>CÓDIGO DE RECUPERAÇÃO</Text>
                <View style={styles.inputContainer}>
                    <Ionicons name="key-outline" size={20} color={AGRO_COLORS.inputPlaceholder} />
                    <View style={styles.verticalDivider} />
                    <TextInput
                        style={styles.textInput}
                        value={code}
                        onChangeText={setCode}
                        placeholder="Ex: 123456"
                        placeholderTextColor={AGRO_COLORS.inputPlaceholder}
                        keyboardType="numeric"
                    />
                </View>

                <AgroButton
                    title="Validar Código"
                    icon="checkmark-circle-outline"
                    onPress={handleRecover}
                    style={styles.button}
                />
            </AgroCard>
        </BaseInternalScreen>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        card: { gap: 12 },
        title: {
            fontSize: 18,
            fontWeight: '800',
            color: colors.textPrimary,
        },
        subtitle: {
            fontSize: 13,
            lineHeight: 19,
            color: colors.textSecondary,
        },
        label: {
            fontSize: 11,
            fontWeight: '800',
            color: colors.textMuted,
            letterSpacing: 0.7,
            marginTop: 6,
        },
        inputContainer: {
            flexDirection: 'row',
            alignItems: 'center',
            backgroundColor: colors.inputBg || '#FFFFFF',
            borderWidth: 1,
            borderColor: colors.borderInput || colors.border,
            borderRadius: AGRO_RADIUS.input,
            minHeight: 52,
            paddingHorizontal: 14,
            gap: 10,
        },
        verticalDivider: {
            width: 1,
            height: 22,
            backgroundColor: colors.border,
        },
        textInput: {
            flex: 1,
            fontSize: 16,
            color: colors.inputText || '#0F172A',
        },
        button: {
            marginTop: 6,
        },
    });
