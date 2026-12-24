import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../theme/ThemeContext';
import FEATURE_FLAGS from '../config/featureFlags';
import HomeAgricultorScreen from './HomeAgricultorScreen';
import HomeAgronomoScreen from './HomeAgronomoScreen';
import HomeAdmScreen from './HomeAdmScreen';

function ModuloEmPreparacao({ titulo, perfil, onLogout, colors, minTouchHeight }) {
    return (
        <View style={[styles.container, { backgroundColor: colors.bg }]}>
            <View
                style={[
                    styles.prepBadge,
                    { backgroundColor: colors.trustBg, borderColor: colors.primary },
                ]}
            >
                <Ionicons name="construct-outline" size={44} color={colors.primary} />
            </View>
            <Text style={[styles.prepTitle, { color: colors.textPrimary }]}>{titulo}</Text>
            <Text style={[styles.prepSub, { color: colors.textSecondary }]}>
                O ambiente exclusivo do perfil {perfil} está em preparação para a próxima fase do lançamento AgroGB e estará disponível em breve.
            </Text>
            <TouchableOpacity
                onPress={onLogout}
                style={[
                    styles.prepBtn,
                    { backgroundColor: colors.primary, minHeight: minTouchHeight },
                ]}
            >
                <Ionicons
                    name="log-out-outline"
                    size={20}
                    color={colors.textOnPrimary}
                    style={styles.btnIcon}
                />
                <Text style={[styles.btnText, { color: colors.textOnPrimary }]}>
                    Sair da Conta
                </Text>
            </TouchableOpacity>
        </View>
    );
}

export default function HomeScreen({ navigation, route, ...props }) {
    const { role, logout } = useAuth();
    const { colors, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;
    const baseRole = String(role || '').trim().toUpperCase();
    const isAdminAccount = baseRole === 'ADMIN' || baseRole === 'ADM' || baseRole === 'ADMINISTRADOR';
    const previewRole = isAdminAccount ? String(route?.params?.previewRole || '').trim().toUpperCase() : '';
    const normalizedRole = previewRole || baseRole;

    useEffect(() => {
        if (normalizedRole === 'PENDENTE' || normalizedRole === 'PENDENTE_AGRONOMO') {
            navigation.replace('OnboardingProfile');
        }
    }, [normalizedRole, navigation]);

    if (normalizedRole === 'ADMIN' || normalizedRole === 'ADM' || normalizedRole === 'ADMINISTRADOR') {
        if (!FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO) {
            return (
                <ModuloEmPreparacao
                    titulo="Portal de Gestão em Preparação"
                    perfil="Administrador"
                    onLogout={logout}
                    colors={colors}
                    minTouchHeight={minTouchHeight}
                />
            );
        }
        return <HomeAdmScreen {...props} navigation={navigation} />;
    }

    if (normalizedRole === 'AGRONOMO' || normalizedRole === 'AGRÔNOMO') {
        if (!FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO) {
            return (
                <ModuloEmPreparacao
                    titulo="Portal do Agrônomo em Preparação"
                    perfil="Agrônomo"
                    onLogout={logout}
                    colors={colors}
                    minTouchHeight={minTouchHeight}
                />
            );
        }
        return <HomeAgronomoScreen {...props} navigation={navigation} />;
    }

    if (
        normalizedRole === 'PRODUTOR' ||
        normalizedRole === 'CLIENTE' ||
        normalizedRole === 'AGRICULTOR' ||
        normalizedRole === 'STAFF' ||
        normalizedRole === 'GERENTE' ||
        normalizedRole === 'CAPATAZ' ||
        normalizedRole === 'OPERADOR'
    ) {
        return <HomeAgricultorScreen {...props} navigation={navigation} />;
    }

    if (normalizedRole === 'PENDENTE' || normalizedRole === 'PENDENTE_AGRONOMO') {
        return <View style={[styles.placeholderScreen, { backgroundColor: colors.bg }]} />;
    }

    return (
        <View style={[styles.container, { backgroundColor: colors.bg }]}>
            <Text style={[styles.errorText, { color: colors.error }]}>Acesso Negado</Text>
            <Text style={[styles.errorSub, { color: colors.textSecondary }]}>
                Perfil {normalizedRole || 'não identificado'} não autorizado a acessar este ambiente.
            </Text>
            <TouchableOpacity
                onPress={logout}
                style={[styles.btn, { backgroundColor: colors.error, minHeight: minTouchHeight }]}
            >
                <Text style={[styles.btnText, { color: colors.textOnPrimary }]}>Sair</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    placeholderScreen: { flex: 1 },
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
    prepBadge: {
        width: 84,
        height: 84,
        borderRadius: 42,
        borderWidth: 1,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 20,
    },
    prepTitle: { fontSize: 22, fontWeight: 'bold', textAlign: 'center', marginBottom: 12 },
    prepSub: { fontSize: 16, textAlign: 'center', lineHeight: 22, marginBottom: 28, maxWidth: 340 },
    prepBtn: {
        flexDirection: 'row',
        paddingVertical: 14,
        paddingHorizontal: 24,
        borderRadius: 12,
        width: '100%',
        maxWidth: 280,
        alignItems: 'center',
        justifyContent: 'center',
    },
    btnIcon: { marginRight: 8 },
    errorText: { fontSize: 22, fontWeight: 'bold' },
    errorSub: { fontSize: 16, textAlign: 'center', marginTop: 10, marginBottom: 20 },
    btn: { padding: 15, borderRadius: 10, width: '100%', maxWidth: 280, alignItems: 'center', justifyContent: 'center' },
    btnText: { fontWeight: 'bold', fontSize: 16 },
});
