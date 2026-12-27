import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Image,
    StatusBar,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { useTheme } from '../theme/ThemeContext';

const OFFICIAL_LOGO = require('../../assets/logo_agrogb_oficial.png');

const SPLASH_TAGLINES = [
    { prefix: 'Gestão ', highlight: 'inteligente', suffix: ' para o campo' },
    { prefix: 'Seus dados ', highlight: 'seguros', suffix: ', online ou offline' },
    { prefix: 'Preparando ', highlight: 'ambiente local', suffix: ' da propriedade...' },
];

const APP_VERSION = `v${require('../../app.json')?.expo?.version || '1.2.1'}`;
const SPLASH_DURATION_MS = 2800;

export default function SplashScreen({ onFinish }) {
    const { colors } = useTheme();
    const [taglineIndex, setTaglineIndex] = useState(0);
    const progressAnim = useRef(new Animated.Value(0)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 600,
            useNativeDriver: true,
        }).start();

        Animated.timing(progressAnim, {
            toValue: 1,
            duration: SPLASH_DURATION_MS - 300,
            useNativeDriver: false,
        }).start();

        const taglineInterval = setInterval(() => {
            setTaglineIndex((prev) => (prev + 1) % SPLASH_TAGLINES.length);
        }, 950);

        const finishTimer = setTimeout(() => {
            if (typeof onFinish === 'function') {
                onFinish();
            }
        }, SPLASH_DURATION_MS);

        return () => {
            clearInterval(taglineInterval);
            clearTimeout(finishTimer);
        };
    }, [fadeAnim, onFinish, progressAnim]);

    const barWidth = progressAnim.interpolate({
        inputRange: [0, 1],
        outputRange: ['8%', '100%'],
    });

    const currentTagline = SPLASH_TAGLINES[taglineIndex];

    return (
        <SafeAreaView style={[styles.container, { backgroundColor: colors.loginBg }]}>
            <StatusBar barStyle="light-content" backgroundColor={colors.loginBg} />

            <View pointerEvents="none" style={styles.bgArtTop}>
                <Svg width="100%" height="280" viewBox="0 0 412 280" fill="none">
                    <Path
                        d="M0 190 Q 110 145 215 180 T 412 166"
                        stroke={colors.accent}
                        strokeWidth="2"
                        opacity={0.14}
                    />
                    <Path
                        d="M0 218 Q 130 172 245 204 T 412 192"
                        stroke={colors.accent}
                        strokeWidth="1.5"
                        opacity={0.12}
                    />
                    <Path
                        d="M0 244 Q 150 200 265 228 T 412 218"
                        stroke={colors.accent}
                        strokeWidth="1.5"
                        opacity={0.1}
                    />
                </Svg>
            </View>

            <View pointerEvents="none" style={styles.bgArtBottom}>
                <Svg width="100%" height="200" viewBox="0 0 412 200" fill="none">
                    <Path
                        d="M0 120 Q 120 75 230 108 T 412 96"
                        stroke={colors.accent}
                        strokeWidth="1.6"
                        opacity={0.1}
                    />
                    <Path
                        d="M0 154 Q 145 110 260 140 T 412 128"
                        stroke={colors.accent}
                        strokeWidth="1.4"
                        opacity={0.08}
                    />
                </Svg>
            </View>

            <Animated.View style={[styles.centerContent, { opacity: fadeAnim }]}>
                <View pointerEvents="none" style={[styles.logoGlowOuter, { backgroundColor: colors.logoGlow }]} />
                <View pointerEvents="none" style={[styles.logoGlowInner, { backgroundColor: colors.loginGlowInner }]} />
                <Image
                    testID="splash-official-logo"
                    source={OFFICIAL_LOGO}
                    style={styles.logoImage}
                    resizeMode="contain"
                    accessibilityLabel="Logotipo oficial AgroGB"
                />

                <Text
                    testID="splash-tagline"
                    style={[styles.tagline, { color: colors.footerTagline }]}
                >
                    {currentTagline.prefix}
                    <Text style={{ color: colors.accent, fontWeight: '800' }}>
                        {currentTagline.highlight}
                    </Text>
                    {currentTagline.suffix}
                </Text>

                <View style={[styles.loaderTrack, { backgroundColor: colors.splashTrackBg }]}>
                    <Animated.View
                        testID="splash-progress-bar"
                        style={[
                            styles.loaderFill,
                            {
                                width: barWidth,
                                backgroundColor: colors.accent,
                            },
                        ]}
                    />
                </View>
            </Animated.View>

            <View style={styles.footer}>
                <Text testID="splash-version" style={[styles.versionText, { color: colors.textMuted }]}>
                    AgroGB • {APP_VERSION}
                </Text>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 28,
        paddingVertical: 28,
    },
    bgArtTop: {
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
    },
    bgArtBottom: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
    },
    centerContent: {
        flex: 1,
        width: '100%',
        justifyContent: 'center',
        alignItems: 'center',
    },
    logoGlowOuter: {
        position: 'absolute',
        width: 260,
        height: 260,
        borderRadius: 130,
    },
    logoGlowInner: {
        position: 'absolute',
        width: 186,
        height: 186,
        borderRadius: 93,
    },
    logoImage: {
        width: 210,
        height: 210,
        marginBottom: 14,
    },
    tagline: {
        fontSize: 16,
        fontWeight: '600',
        textAlign: 'center',
        lineHeight: 23,
        paddingHorizontal: 14,
        marginBottom: 26,
    },
    loaderTrack: {
        width: 196,
        height: 5,
        borderRadius: 999,
        overflow: 'hidden',
    },
    loaderFill: {
        height: '100%',
        borderRadius: 999,
    },
    footer: {
        width: '100%',
        alignItems: 'center',
        paddingBottom: 6,
    },
    versionText: {
        fontSize: 12,
        fontWeight: '700',
        letterSpacing: 0.4,
    },
});
