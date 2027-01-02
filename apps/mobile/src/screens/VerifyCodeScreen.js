import React, { useState, useMemo } from 'react';
import { Text, StyleSheet, Alert } from 'react-native';
import InputField from '../components/ui/InputField';
import { AuthService } from '../services/authService';
import {
    BaseInternalScreen,
    AgroCard,
    AgroButton,
    useAgroColors,
} from '../design-system';

export default function VerifyCodeScreen({ route, navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { identifier = '' } = route?.params || {};
    const [code, setCode] = useState('');
    const [loading, setLoading] = useState(false);

    const handleVerify = async () => {
        if (code.length < 6) {
            Alert.alert('Erro', 'O código deve ter 6 dígitos.');
            return;
        }

        setLoading(true);
        const result = await AuthService.verifyResetToken(identifier, code);
        setLoading(false);

        if (result.success) {
            navigation.navigate('ResetPassword', { tokenId: result.tokenId });
        } else {
            Alert.alert('Inválido', result.message);
        }
    };

    return (
        <BaseInternalScreen
            title="Verificar Código"
            subtitle="Confirmação em 6 dígitos"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard variant="accent" style={styles.card}>
                <Text style={styles.title}>Digite o código enviado</Text>
                <Text style={styles.subtitle}>
                    Informe o código de 6 dígitos enviado para{' '}
                    <Text style={styles.bold}>{identifier || 'seu contato'}</Text>
                </Text>

                <InputField
                    label="Código de Verificação"
                    icon="key-outline"
                    value={code}
                    onChangeText={setCode}
                    keyboardType="number-pad"
                    placeholder="000000"
                    maxLength={6}
                    style={styles.codeInput}
                />

                <AgroButton
                    title="Confirmar Código"
                    icon="checkmark-circle-outline"
                    onPress={handleVerify}
                    loading={loading}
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
            lineHeight: 20,
            color: colors.textSecondary,
        },
        bold: {
            fontWeight: '800',
            color: colors.textPrimary,
        },
        codeInput: {
            letterSpacing: 8,
            fontSize: 22,
            textAlign: 'center',
        },
        button: {
            marginTop: 6,
        },
    });
