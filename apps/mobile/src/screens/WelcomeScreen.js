import React from 'react';
import {
    Image,
    ImageBackground,
    StatusBar,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';

const FARM_BG = require('../../assets/farm_bg.png');
const FULL_LOGO = require('../../assets/logo_agrogb_oficial.png');
const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;

export default function WelcomeScreen({ navigation }) {
    const { colors } = useTheme();

    return (
        <ImageBackground
            source={FARM_BG}
            resizeMode="cover"
            style={[styles.background, { backgroundColor: colors?.loginBg || '#091910' }]}
        >
            <LinearGradient
                colors={[
                    'rgba(9, 25, 16, 0.76)',
                    'rgba(11, 31, 20, 0.80)',
                    'rgba(8, 22, 14, 0.94)',
                ]}
                style={styles.overlay}
            >
                <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />

                <View pointerEvents="none" style={styles.bgArcs}>
                    <Svg width="100%" height="260" viewBox="0 0 412 260" fill="none">
                        <Path
                            d="M0 175 Q 110 120 220 155 T 412 140"
                            stroke="#4ADE80"
                            strokeWidth="1.6"
                            opacity={0.18}
                        />
                        <Path
                            d="M0 205 Q 125 150 245 182 T 412 168"
                            stroke="#4ADE80"
                            strokeWidth="1.2"
                            opacity={0.14}
                        />
                        <Path
                            d="M0 232 Q 140 182 265 210 T 412 198"
                            stroke="#4ADE80"
                            strokeWidth="1.2"
                            opacity={0.1}
                        />
                    </Svg>
                </View>

                <SafeAreaView style={styles.safeArea}>
                    {/* Topo: pílula discreta com versão */}
                    <View style={styles.topRow}>
                        <View style={styles.versionPill}>
                            <Text style={styles.versionText}>{APP_VERSION}</Text>
                        </View>
                    </View>

                    {/* Centro: logo completa + headline */}
                    <View style={styles.centerBlock}>
                        <View pointerEvents="none" style={styles.logoGlow} />
                        <Image
                            testID="welcome-official-logo"
                            source={FULL_LOGO}
                            style={styles.logoImage}
                            resizeMode="contain"
                            accessibilityLabel="Logotipo oficial AgroGB Do Campo Para Você"
                        />

                        <Text style={styles.headline}>
                            {'Sua propriedade\nna palma da mão'}
                        </Text>
                        <Text style={styles.subtitle}>
                            Controle de talhões, colheita, estoque e receituário agronômico mesmo sem sinal de internet.
                        </Text>
                    </View>

                    {/* Rodapé: ações principais */}
                    <View style={styles.actionsBlock}>
                        <TouchableOpacity
                            testID="welcome-login-button"
                            accessibilityRole="button"
                            accessibilityLabel="Acessar minha conta"
                            activeOpacity={0.86}
                            onPress={() => navigation.navigate('Login')}
                            style={[
                                styles.primaryBtn,
                                { backgroundColor: colors?.primary || '#1B6B3A' },
                            ]}
                        >
                            <Text style={styles.primaryBtnText}>Acessar minha conta</Text>
                            <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                        </TouchableOpacity>

                        <TouchableOpacity
                            testID="welcome-register-button"
                            accessibilityRole="button"
                            accessibilityLabel="Criar nova conta"
                            activeOpacity={0.82}
                            onPress={() => navigation.navigate('Register')}
                            style={styles.secondaryBtn}
                        >
                            <Text style={styles.secondaryBtnText}>Criar nova conta</Text>
                        </TouchableOpacity>

                        <View style={styles.trustRow}>
                            <Ionicons name="shield-checkmark-outline" size={16} color="#D1FAE5" />
                            <Text style={styles.trustText}>Operação offline segura</Text>
                        </View>
                    </View>
                </SafeAreaView>
            </LinearGradient>
        </ImageBackground>
    );
}

const styles = StyleSheet.create({
    background: {
        flex: 1,
    },
    overlay: {
        flex: 1,
    },
    bgArcs: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
    },
    safeArea: {
        flex: 1,
        justifyContent: 'space-between',
        paddingHorizontal: 24,
        paddingVertical: 16,
    },
    topRow: {
        flexDirection: 'row',
        justifyContent: 'flex-end',
        alignItems: 'center',
        paddingTop: 4,
    },
    versionPill: {
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(255, 255, 255, 0.12)',
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.22)',
    },
    versionText: {
        color: '#E5E7EB',
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.3,
    },
    centerBlock: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        paddingHorizontal: 8,
    },
    logoGlow: {
        position: 'absolute',
        width: 240,
        height: 240,
        borderRadius: 120,
        backgroundColor: 'rgba(74, 222, 128, 0.12)',
        transform: [{ translateY: -56 }],
    },
    logoImage: {
        width: 215,
        height: 215,
        marginBottom: 24,
    },
    headline: {
        color: '#FFFFFF',
        fontSize: 30,
        lineHeight: 36,
        fontWeight: '800',
        textAlign: 'center',
        marginBottom: 14,
    },
    subtitle: {
        color: '#D1D5DB',
        fontSize: 15,
        lineHeight: 22,
        textAlign: 'center',
        maxWidth: 320,
    },
    actionsBlock: {
        gap: 12,
        paddingBottom: 10,
    },
    primaryBtn: {
        minHeight: 54,
        borderRadius: 16,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
        paddingHorizontal: 20,
    },
    primaryBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '800',
    },
    secondaryBtn: {
        minHeight: 54,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: 'rgba(255, 255, 255, 0.28)',
        backgroundColor: 'rgba(255, 255, 255, 0.08)',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 20,
    },
    secondaryBtnText: {
        color: '#FFFFFF',
        fontSize: 16,
        fontWeight: '700',
    },
    trustRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        marginTop: 6,
    },
    trustText: {
        color: '#D1FAE5',
        fontSize: 13,
        fontWeight: '600',
    },
});
