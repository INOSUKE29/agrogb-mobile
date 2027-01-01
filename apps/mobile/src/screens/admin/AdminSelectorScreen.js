import React, { useMemo } from 'react';
import { View, Text, StyleSheet, SafeAreaView, TouchableOpacity, ScrollView, Platform, StatusBar } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';

export default function AdminSelectorScreen({ navigation }) {
    const { colors, isDark } = useTheme();
    const { logout } = useAuth();

    const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

    const handleBackOrLogout = () => {
        if (navigation?.canGoBack?.()) {
            navigation.goBack();
        } else if (logout) {
            logout();
        }
    };

    return (
        <SafeAreaView style={styles.container}>
            <StatusBar barStyle={isDark ? 'light-content' : 'dark-content'} backgroundColor={colors.surface} />
            <View style={styles.header}>
                <TouchableOpacity
                    onPress={handleBackOrLogout}
                    style={styles.backBtn}
                    accessibilityRole="button"
                    accessibilityLabel={navigation?.canGoBack?.() ? 'Voltar' : 'Sair da conta'}
                >
                    <Ionicons
                        name={navigation?.canGoBack?.() ? 'arrow-back' : 'log-out-outline'}
                        size={22}
                        color={colors.textPrimary}
                    />
                </TouchableOpacity>
                <Text style={styles.headerTitle}>Painel do Administrador</Text>
                <View style={{ width: 44 }} />
            </View>

            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
                <Text style={styles.title}>Escolha o modo de acesso</Text>
                <Text style={styles.subtitle}>
                    No celular você acessa as áreas de Produtor e Agrônomo. As configurações e aprovações administrativas ficam no portal Desktop.
                </Text>

                {/* Visão Produtor / Agricultor */}
                <TouchableOpacity
                    activeOpacity={0.9}
                    style={styles.cardWrapper}
                    onPress={() => navigation.navigate('Dashboard', { previewRole: 'AGRICULTOR' })}
                >
                    <LinearGradient colors={['#1B5E20', '#166534']} style={styles.card}>
                        <View style={styles.cardHeader}>
                            <MaterialCommunityIcons name="tractor" size={30} color="#FFFFFF" />
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>PRODUTOR</Text>
                            </View>
                        </View>
                        <Text style={styles.cardTitle}>Entrar como Agricultor</Text>
                        <Text style={styles.cardSub}>
                            Acesse plantio, colheita, estoque, financeiro, cadastro geral e clima da propriedade.
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>

                {/* Visão Agrônomo */}
                <TouchableOpacity
                    activeOpacity={0.9}
                    style={styles.cardWrapper}
                    onPress={() => navigation.navigate('Dashboard', { previewRole: 'AGRONOMO' })}
                >
                    <LinearGradient colors={['#1565C0', '#0D47A1']} style={styles.card}>
                        <View style={styles.cardHeader}>
                            <Ionicons name="leaf" size={30} color="#FFFFFF" />
                            <View style={styles.badge}>
                                <Text style={styles.badgeText}>AGRÔNOMO</Text>
                            </View>
                        </View>
                        <Text style={styles.cardTitle}>Entrar como Agrônomo</Text>
                        <Text style={styles.cardSub}>
                            Acompanhe clientes, caderno técnico, aplicações dentro e fora do plano e crie recomendações.
                        </Text>
                    </LinearGradient>
                </TouchableOpacity>
            </ScrollView>
        </SafeAreaView>
    );
}

const createStyles = (colors, isDark) =>
    StyleSheet.create({
        container: {
            flex: 1,
            backgroundColor: colors.background,
        },
        header: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            paddingHorizontal: 18,
            paddingTop: Platform.OS === 'android' ? 40 : 18,
            paddingBottom: 14,
            backgroundColor: colors.surface,
            borderBottomWidth: 1,
            borderColor: colors.border,
        },
        backBtn: {
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: isDark ? '#334155' : '#F1F5F9',
            justifyContent: 'center',
            alignItems: 'center',
        },
        headerTitle: {
            fontSize: 18,
            fontWeight: '800',
            color: colors.textPrimary,
        },
        content: {
            padding: 20,
        },
        title: {
            fontSize: 24,
            fontWeight: '900',
            color: colors.textPrimary,
            marginBottom: 8,
        },
        subtitle: {
            fontSize: 14,
            color: colors.textSecondary,
            marginBottom: 26,
            lineHeight: 20,
        },
        cardWrapper: {
            borderRadius: 20,
            elevation: 5,
            shadowColor: '#000',
            shadowOpacity: 0.15,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 5 },
            marginBottom: 18,
        },
        card: {
            borderRadius: 20,
            padding: 24,
        },
        cardHeader: {
            flexDirection: 'row',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 14,
        },
        badge: {
            backgroundColor: 'rgba(255,255,255,0.22)',
            paddingHorizontal: 12,
            paddingVertical: 6,
            borderRadius: 20,
        },
        badgeText: {
            color: '#FFFFFF',
            fontSize: 11,
            fontWeight: '800',
            letterSpacing: 1,
        },
        cardTitle: {
            fontSize: 20,
            fontWeight: '800',
            color: '#FFFFFF',
            marginBottom: 8,
        },
        cardSub: {
            fontSize: 13.5,
            color: 'rgba(255,255,255,0.9)',
            fontWeight: '500',
            lineHeight: 19,
        },
    });
