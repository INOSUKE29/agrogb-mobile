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

export default function ResetPasswordScreen({ route, navigation }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { tokenId } = route?.params || {};
    const [password, setPassword] = useState('');
    const [confirm, setConfirm] = useState('');
    const [loading, setLoading] = useState(false);

    const handleReset = async () => {
        if (password.length < 6) {
            Alert.alert('Erro', 'A senha deve ter no mínimo 6 caracteres.');
            return;
        }
        if (password !== confirm) {
            Alert.alert('Erro', 'As senhas não coincidem.');
            return;
        }

        setLoading(true);
        const result = await AuthService.resetPassword(tokenId, password);
        setLoading(false);

        if (result.success) {
            Alert.alert('Sucesso', 'Sua senha foi redefinida com sucesso!', [
                { text: 'Ir para Login', onPress: () => navigation.popToTop() },
            ]);
        } else {
            Alert.alert('Erro', result.message);
        }
    };

    return (
        <BaseInternalScreen
            title="Nova Senha"
            subtitle="Crie uma senha segura"
            onBack={() => navigation.goBack()}
            scrollable
        >
            <AgroCard variant="accent" style={styles.card}>
                <Text style={styles.title}>Redefinir senha de acesso</Text>
                <Text style={styles.subtitle}>
                    Escolha uma senha com no mínimo 6 caracteres para proteger os dados da sua propriedade.
                </Text>

                <InputField
                    label="Nova Senha"
                    icon="lock-closed-outline"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Mínimo 6 caracteres"
                    secureTextEntry
                />

                <InputField
                    label="Confirmar Senha"
                    icon="lock-closed-outline"
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="Repita a senha"
                    secureTextEntry
                />

                <AgroButton
                    title="Redefinir Senha"
                    icon="shield-checkmark-outline"
                    onPress={handleReset}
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
        button: {
            marginTop: 6,
        },
    });
