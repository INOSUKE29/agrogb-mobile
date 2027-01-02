import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    Modal,
    Animated,
    Dimensions,
    Alert,
    Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { LinearGradient } from 'expo-linear-gradient';
import { executeQuery } from '../database/database';
import { useAuth } from '../context/AuthContext';
import { useAgroColors, AGRO_GRADIENTS, AGRO_RADIUS } from '../design-system';
import FEATURE_FLAGS from '../config/featureFlags';

const { width } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(width * 0.82, 330);
const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;

export default function SidebarAgronomo({ visible, onClose }) {
    const AGRO_COLORS = useAgroColors();
    const styles = useMemo(() => createStyles(AGRO_COLORS), [AGRO_COLORS]);
    const { logout } = useAuth();
    const navigation = useNavigation();

    const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
    const [profile, setProfile] = useState({ nome: 'Consultor', email: 'agrogb@sistema.com', avatar: null });

    useEffect(() => {
        if (visible) {
            Animated.timing(slideAnim, { toValue: 0, duration: 240, useNativeDriver: true }).start();
            loadProfile();
        } else {
            Animated.timing(slideAnim, { toValue: -DRAWER_WIDTH, duration: 200, useNativeDriver: true }).start();
        }
    }, [visible, slideAnim]);

    const loadProfile = async () => {
        try {
            const json = await AsyncStorage.getItem('user_session');
            if (json) {
                const session = JSON.parse(json);
                const res = await executeQuery('SELECT * FROM usuarios WHERE id = ?', [session.id]);
                if (res.rows.length > 0) {
                    const u = res.rows.item(0);
                    setProfile({
                        nome: u.nome_completo || u.usuario || 'Consultor',
                        email: u.email || 'agrogb@sistema.com',
                        avatar: u.avatar || null,
                    });
                } else {
                    setProfile({
                        nome: session.nome || 'Consultor',
                        email: session.email || 'agrogb@sistema.com',
                        avatar: null,
                    });
                }
            }
        } catch (e) {
            console.error('Sidebar Profile Error:', e);
        }
    };

    const getInitials = (name) => {
        const parts = String(name || 'AG').trim().split(/\s+/);
        if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
        return String(name || 'AG').substring(0, 2).toUpperCase();
    };

    const handleNavigation = (screen, params = {}) => {
        onClose();
        setTimeout(() => {
            navigation.navigate(screen, params);
        }, 220);
    };

    const handleLogout = async () => {
        Alert.alert('Sair do App', 'Deseja realmente sair?', [
            { text: 'Cancelar', style: 'cancel' },
            {
                text: 'SAIR',
                style: 'destructive',
                onPress: async () => {
                    onClose();
                    await logout();
                },
            },
        ]);
    };

    const MenuItem = ({ icon, label, screen, badge, active = false }) => (
        <TouchableOpacity
            style={[styles.menuItem, active && styles.menuItemActive]}
            onPress={() => handleNavigation(screen)}
            activeOpacity={0.75}
        >
            <View style={styles.menuIconWrap}>
                <Ionicons
                    name={icon}
                    size={20}
                    color={active ? AGRO_COLORS.primary : AGRO_COLORS.textSecondary}
                />
            </View>
            <Text style={[styles.menuText, active && styles.menuTextActive]} numberOfLines={1}>
                {label}
            </Text>
            {badge ? (
                <View style={styles.syncBadge}>
                    <Text style={styles.syncBadgeText}>{badge}</Text>
                </View>
            ) : null}
        </TouchableOpacity>
    );

    if (!visible) return null;

    return (
        <Modal transparent visible={visible} onRequestClose={onClose} animationType="fade">
            <View style={styles.overlay}>
                <TouchableOpacity style={styles.backdrop} onPress={onClose} activeOpacity={1} />
                <Animated.View style={[styles.drawer, { transform: [{ translateX: slideAnim }] }]}>
                    {/* CABEÇALHO VERDE-FLORESTA STITCH */}
                    <LinearGradient
                        colors={AGRO_GRADIENTS.hero}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={styles.header}
                    >
                        <View style={styles.avatar}>
                            {profile.avatar ? (
                                <Image source={{ uri: profile.avatar }} style={styles.avatarImg} />
                            ) : (
                                <Text style={styles.avatarInitials}>{getInitials(profile.nome)}</Text>
                            )}
                        </View>
                        <View style={styles.userInfo}>
                            <Text style={styles.userName} numberOfLines={1}>
                                {profile.nome || 'Consultor AgroGB'}
                            </Text>
                            <Text style={styles.userRole} numberOfLines={1}>
                                Agrônomo • {profile.email}
                            </Text>
                        </View>
                        <TouchableOpacity
                            onPress={onClose}
                            style={styles.closeBtn}
                            accessibilityRole="button"
                            accessibilityLabel="Fechar menu"
                        >
                            <Ionicons name="close" size={20} color="#FFFFFF" />
                        </TouchableOpacity>
                    </LinearGradient>

                    <ScrollView style={styles.body} contentContainerStyle={styles.bodyContent} showsVerticalScrollIndicator={false}>
                        {FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO ? (
                            <>
                                <MenuItem icon="stats-chart-outline" label="Meus Indicadores" screen="ConsultorDashboard" active />
                                <MenuItem icon="people-outline" label="Clientes" screen="AgronomistClients" />
                                <MenuItem icon="business-outline" label="Propriedades" screen="Propriedades" />
                                <MenuItem icon="map-outline" label="Áreas / Talhões" screen="TalhoesAgronomo" />
                                <MenuItem icon="camera-outline" label="Monitoramento" screen="Monitoramento" />
                                <MenuItem icon="bug-outline" label="Diagnósticos" screen="Diagnosticos" />
                                <MenuItem icon="receipt-outline" label="Receitas" screen="AgronomistRecommendations" />
                                <MenuItem icon="library-outline" label="Biblioteca Global" screen="BibliotecaGlobal" />
                                <MenuItem icon="book-outline" label="Caderno da Visita" screen="AgronomistCaderno" />
                                <MenuItem icon="calendar-outline" label="Visitas" screen="Visitas" />
                            </>
                        ) : (
                            <View style={styles.prepBox}>
                                <Text style={styles.prepTitle}>MÓDULO EM PREPARAÇÃO</Text>
                                <Text style={styles.prepText}>
                                    Os recursos exclusivos do Portal do Agrônomo serão liberados em breve.
                                </Text>
                            </View>
                        )}

                        <View style={styles.divider} />

                        <MenuItem icon="person-outline" label="Meu Perfil" screen="Profile" />
                        <MenuItem icon="options-outline" label="Ajustes do App" screen="Settings" />
                        <MenuItem icon="sync-outline" label="Sincronização" screen="Sync" badge="Em dia" />
                    </ScrollView>

                    <View style={styles.footer}>
                        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
                            <Ionicons name="log-out-outline" size={20} color={AGRO_COLORS.danger} />
                            <Text style={styles.logoutText}>Sair da conta</Text>
                        </TouchableOpacity>
                        <Text style={styles.version}>AgroGB Mobile {APP_VERSION} • Agrônomo</Text>
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
}

const createStyles = (colors) =>
    StyleSheet.create({
        overlay: { flex: 1, backgroundColor: 'rgba(2, 6, 23, 0.55)' },
        backdrop: { ...StyleSheet.absoluteFillObject },
        drawer: {
            width: DRAWER_WIDTH,
            height: '100%',
            position: 'absolute',
            left: 0,
            backgroundColor: colors.surface,
            borderRightWidth: 1,
            borderRightColor: colors.border,
            shadowColor: '#000',
            shadowOffset: { width: 4, height: 0 },
            shadowOpacity: 0.25,
            shadowRadius: 12,
            elevation: 12,
        },
        header: {
            paddingTop: 50,
            paddingBottom: 20,
            paddingHorizontal: 18,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
        },
        avatar: {
            width: 48,
            height: 48,
            borderRadius: 24,
            backgroundColor: '#DCFCE7',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
        },
        avatarImg: { width: 48, height: 48, borderRadius: 24 },
        avatarInitials: { fontSize: 16, fontWeight: '900', color: '#14532D' },
        userInfo: { flex: 1 },
        userName: { color: '#FFFFFF', fontSize: 15, fontWeight: '800' },
        userRole: { color: '#DCFCE7', fontSize: 11, fontWeight: '600', marginTop: 2 },
        closeBtn: {
            width: 36,
            height: 36,
            borderRadius: 18,
            backgroundColor: 'rgba(255,255,255,0.16)',
            alignItems: 'center',
            justifyContent: 'center',
        },
        body: { flex: 1 },
        bodyContent: { paddingHorizontal: 12, paddingVertical: 14, gap: 2 },
        menuItem: {
            flexDirection: 'row',
            alignItems: 'center',
            paddingVertical: 11,
            paddingHorizontal: 12,
            borderRadius: 12,
            gap: 10,
        },
        menuItemActive: {
            backgroundColor: colors.primarySoftBg,
            borderWidth: 1,
            borderColor: colors.primarySoftBorder,
        },
        menuIconWrap: { width: 24, alignItems: 'center' },
        menuText: {
            flex: 1,
            fontSize: 14,
            fontWeight: '600',
            color: colors.textPrimary,
        },
        menuTextActive: {
            color: colors.primary,
            fontWeight: '800',
        },
        syncBadge: {
            paddingHorizontal: 9,
            paddingVertical: 3,
            borderRadius: AGRO_RADIUS.pill,
            backgroundColor: colors.primarySoftBg,
        },
        syncBadgeText: { fontSize: 10, fontWeight: '800', color: colors.primary },
        divider: {
            height: 1,
            backgroundColor: colors.border,
            marginVertical: 12,
            marginHorizontal: 8,
        },
        prepBox: { paddingHorizontal: 14, paddingVertical: 16 },
        prepTitle: { color: colors.primary, fontWeight: '800', fontSize: 12, marginBottom: 6 },
        prepText: { color: colors.textSecondary, fontSize: 13, lineHeight: 19 },
        footer: {
            paddingHorizontal: 16,
            paddingTop: 12,
            paddingBottom: 22,
            borderTopWidth: 1,
            borderTopColor: colors.border,
            gap: 10,
        },
        logoutBtn: {
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
            paddingVertical: 10,
            borderRadius: 12,
            backgroundColor: colors.dangerBg,
            borderWidth: 1,
            borderColor: colors.dangerBorder,
        },
        logoutText: { color: colors.danger, fontSize: 13, fontWeight: '800' },
        version: {
            color: colors.textMuted,
            fontSize: 11,
            fontWeight: '600',
            textAlign: 'center',
        },
    });
