import React, { useEffect } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useAuth } from '../context/AuthContext';
import HomeAgricultorScreen from './HomeAgricultorScreen';
import HomeAgronomoScreen from './HomeAgronomoScreen';
import HomeAdmScreen from './HomeAdmScreen';

export default function HomeScreen({ navigation, ...props }) {
    const { role, logout } = useAuth();
    
    useEffect(() => {
        if (role === 'PENDENTE' || role === 'PENDENTE_AGRONOMO') {
            navigation.replace('OnboardingProfile');
        }
    }, [role]);

    if (role === 'ADMIN' || role === 'ADM') {
        return <HomeAdmScreen {...props} navigation={navigation} />;
    }
    
    if (role === 'AGRONOMO') {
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
    container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#0B1F35', padding: 20 },
    errorText: { color: '#EF4444', fontSize: 22, fontWeight: 'bold' },
    errorSub: { color: '#FFF', fontSize: 14, textAlign: 'center', marginTop: 10, marginBottom: 20 },
    btn: { backgroundColor: '#EF4444', padding: 15, borderRadius: 10, width: '100%', alignItems: 'center' },
    btnText: { color: '#FFF', fontWeight: 'bold' }
});
