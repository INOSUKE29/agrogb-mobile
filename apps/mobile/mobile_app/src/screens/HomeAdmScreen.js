import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useAuth } from '../context/AuthContext';

export default function HomeAdmScreen({ navigation }) {
    const { logout } = useAuth();

    return (
        <View style={styles.container}>
            <View style={styles.header}>
                <Ionicons name="shield-checkmark" size={64} color="#10B981" />
                <Text style={styles.title}>Painel Administrativo AgroGB</Text>
                <Text style={styles.subtitle}>
                    Ambiente corporativo de governança, auditoria e controle do sistema.
                </Text>
            </View>

            <View style={styles.cardContainer}>
                <TouchableOpacity 
                    style={styles.actionCard} 
                    onPress={() => navigation.navigate('AdminDashboard')}
                    activeOpacity={0.7}
                >
                    <View style={[styles.iconWrap, { backgroundColor: 'rgba(16, 185, 129, 0.15)' }]}>
                        <Ionicons name="stats-chart" size={24} color="#10B981" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>Métricas Administrativas</Text>
                        <Text style={styles.cardDesc}>Visualizar indicadores globais de operação</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#64748B" />
                </TouchableOpacity>

                <TouchableOpacity 
                    style={styles.actionCard} 
                    onPress={() => navigation.navigate('Audit')}
                    activeOpacity={0.7}
                >
                    <View style={[styles.iconWrap, { backgroundColor: 'rgba(59, 130, 246, 0.15)' }]}>
                        <Ionicons name="finger-print" size={24} color="#3B82F6" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>Logs de Auditoria</Text>
                        <Text style={styles.cardDesc}>Rastreabilidade de ações locais e eventos</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#64748B" />
                </TouchableOpacity>

                <TouchableOpacity 
                    style={styles.actionCard} 
                    onPress={() => navigation.navigate('Sync')}
                    activeOpacity={0.7}
                >
                    <View style={[styles.iconWrap, { backgroundColor: 'rgba(139, 92, 246, 0.15)' }]}>
                        <Ionicons name="sync" size={24} color="#8B5CF6" />
                    </View>
                    <View style={{ flex: 1 }}>
                        <Text style={styles.cardTitle}>Status de Sincronização</Text>
                        <Text style={styles.cardDesc}>Monitoramento da fila Outbox e dados em trânsito</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={20} color="#64748B" />
                </TouchableOpacity>
            </View>

            <TouchableOpacity style={styles.logoutBtn} onPress={logout}>
                <Ionicons name="log-out-outline" size={20} color="#FFF" />
                <Text style={styles.logoutText}>Encerrar Sessão Segura</Text>
            </TouchableOpacity>
        </View>
    );
}

const styles = StyleSheet.create({
    container: { 
        flex: 1, 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        backgroundColor: '#0F172A', 
        paddingVertical: 50,
        paddingHorizontal: 20
    },
    header: {
        alignItems: 'center',
        marginTop: 10
    },
    title: { 
        fontSize: 22, 
        fontWeight: '900', 
        color: '#FFF', 
        textAlign: 'center', 
        marginTop: 15,
        marginBottom: 8 
    },
    subtitle: { 
        fontSize: 14, 
        color: '#9CA3AF', 
        textAlign: 'center', 
        lineHeight: 20,
        paddingHorizontal: 15
    },
    cardContainer: {
        width: '100%',
        gap: 12,
        marginVertical: 20
    },
    actionCard: {
        flexDirection: 'row',
        alignItems: 'center',
        backgroundColor: '#1E293B',
        padding: 16,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.08)',
        gap: 14
    },
    iconWrap: {
        width: 46,
        height: 46,
        borderRadius: 12,
        justifyContent: 'center',
        alignItems: 'center'
    },
    cardTitle: {
        color: '#F8FAFC',
        fontSize: 15,
        fontWeight: '700'
    },
    cardDesc: {
        color: '#94A3B8',
        fontSize: 12,
        marginTop: 2
    },
    logoutBtn: { 
        flexDirection: 'row', 
        alignItems: 'center', 
        gap: 8,
        backgroundColor: '#EF4444', 
        paddingVertical: 14, 
        paddingHorizontal: 24, 
        borderRadius: 12,
        width: '100%',
        justifyContent: 'center'
    },
    logoutText: { 
        color: '#FFF', 
        fontWeight: 'bold', 
        fontSize: 15 
    }
});
