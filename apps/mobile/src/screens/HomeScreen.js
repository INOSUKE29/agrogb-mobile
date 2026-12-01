import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';
import FEATURE_FLAGS from '../config/featureFlags';
import HomeAgricultorScreen from './HomeAgricultorScreen';
import HomeAgronomoScreen from './HomeAgronomoScreen';
import HomeAdmScreen from './HomeAdmScreen';

function ModuloEmPreparacao({ titulo, perfil, onLogout }) {
    return (
        <View style={styles.container}>
            <View style={styles.prepBadge}>
                <Ionicons name="construct-outline" size={44} color="#10B981" />
            </View>
            <Text style={styles.prepTitle}>{titulo}</Text>
            <Text style={styles.prepSub}>
                O ambiente exclusivo do perfil {perfil} está em preparação para a próxima fase do lançamento AgroGB e estará disponível em breve.
            </Text>
            <TouchableOpacity onPress={onLogout} style={styles.prepBtn}>
                <Ionicons name="log-out-outline" size={20} color="#FFF" style={{ marginRight: 8 }} />
                <Text style={styles.btnText}>Sair da Conta</Text>
            </TouchableOpacity>
        </View>
    );
}

export default function HomeScreen({ navigation, ...props }) {
    const { role, logout } = useAuth();
    
    useEffect(() => {
        if (role === 'PENDENTE' || role === 'PENDENTE_AGRONOMO') {
            navigation.replace('OnboardingProfile');
        }
    }, [role, navigation]);

    if (role === 'ADMIN' || role === 'ADM') {
        if (!FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO) {
            return (
                <ModuloEmPreparacao
                    titulo="Portal de Gestão em Preparação"
                    perfil="Administrador"
                    onLogout={logout}
                />
            );
        }
        return <HomeAdmScreen {...props} navigation={navigation} />;
    }
    
    if (role === 'AGRONOMO') {
        if (!FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO) {
            return (
                <ModuloEmPreparacao
                    titulo="Portal do Agrônomo em Preparação"
                    perfil="Agrônomo"
                    onLogout={logout}
                />
            );
        }
        return <HomeAgronomoScreen {...props} navigation={navigation} />;
    }
    
    if (role === 'CLIENTE' || role === 'AGRICULTOR') {
        return <HomeAgricultorScreen {...props} navigation={navigation} />;
    }

    if (role === 'PENDENTE' || role === 'PENDENTE_AGRONOMO') {
        return <View style={{ flex: 1, backgroundColor: '#0B1F35' }} />;
    }
    
    return (
        <View style={styles.container}>
            <Text style={styles.errorText}>Acesso Negado</Text>
            <Text style={styles.errorSub}>Perfil {role} não autorizado a acessar este ambiente.</Text>
            <TouchableOpacity onPress={logout} style={styles.btn}>
                <Text style={styles.btnText}>Sair</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0B1F35', padding: 24 },
    prepBadge: { width: 84, height: 84, borderRadius: 42, backgroundColor: 'rgba(16, 185, 129, 0.14)', borderWidth: 1, borderColor: 'rgba(16, 185, 129, 0.4)', justifyContent: 'center', alignItems: 'center', marginBottom: 20 },
    prepTitle: { color: '#FFFFFF', fontSize: 22, fontWeight: 'bold', textAlign: 'center', marginBottom: 12 },
    prepSub: { color: '#CBD5E1', fontSize: 15, textAlign: 'center', lineHeight: 22, marginBottom: 28, maxWidth: 340 },
    prepBtn: { flexDirection: 'row', backgroundColor: '#10B981', paddingVertical: 14, paddingHorizontal: 24, borderRadius: 12, width: '100%', maxWidth: 280, alignItems: 'center', justifyContent: 'center' },
    errorText: { color: '#EF4444', fontSize: 22, fontWeight: 'bold' },
    errorSub: { color: '#FFF', fontSize: 14, textAlign: 'center', marginTop: 10, marginBottom: 20 },
    btn: { backgroundColor: '#EF4444', padding: 15, borderRadius: 10, width: '100%', alignItems: 'center' },
    btnText: { color: '#FFF', fontWeight: 'bold', fontSize: 15 }
});
