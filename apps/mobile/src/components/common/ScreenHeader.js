import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useTheme } from '../../theme/ThemeContext';

export default function ScreenHeader({
    title,
    subtitle,
    onBack,
    rightActions,
    roleBadge,
    showBack = true,
    variant = 'default', // 'default' | 'hero'
    forceDarkTheme = false,
    style,
}) {
    const { colors, touchTarget } = useTheme();
    const navigation = useNavigation();
    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;

    const handleBack = () => {
        if (onBack) {
            onBack();
        } else if (navigation?.canGoBack?.()) {
            navigation.goBack();
        }
    };

    const isHero = variant === 'hero';
    const useLightForeground = isHero || forceDarkTheme;
    const titleColor = useLightForeground ? colors.textOnPrimary : colors.textPrimary;
    const subtitleColor = useLightForeground ? colors.greenMint : colors.textSecondary;
    const iconColor = useLightForeground ? colors.textOnPrimary : colors.textPrimary;

    const headerRow = (
        <View style={[styles.headerRow, isHero ? styles.heroRow : styles.defaultRow, style]}>
            <View style={styles.leftContainer}>
                {showBack ? (
                    <TouchableOpacity
                        testID="screen-header-back"
                        accessibilityRole="button"
                        accessibilityLabel="Voltar"
                        onPress={handleBack}
                        activeOpacity={0.75}
                        style={[
                            styles.backButton,
                            { minWidth: minTouchWidth, minHeight: minTouchHeight },
                        ]}
                    >
                        <Ionicons name="chevron-back" size={26} color={iconColor} />
                    </TouchableOpacity>
                ) : null}

                <View style={styles.titleContainer}>
                    <Text style={[styles.title, { color: titleColor }]} numberOfLines={1}>
                        {title}
                    </Text>
                    {subtitle ? (
                        <Text style={[styles.subtitle, { color: subtitleColor }]} numberOfLines={1}>
                            {subtitle}
                        </Text>
                    ) : null}
                </View>
            </View>

            <View style={styles.rightContainer}>
                {roleBadge ? (
                    <View
                        style={[
                            styles.roleBadge,
                            {
                                backgroundColor: isHero ? colors.roleBadgeBg : colors.bgSec,
                                borderColor: isHero ? 'transparent' : colors.border,
                                borderWidth: isHero ? 0 : 1,
                            },
                        ]}
                    >
                        <Text
                            style={[
                                styles.roleBadgeText,
                                { color: isHero ? colors.roleBadgeText : colors.primary },
                            ]}
                        >
                            {roleBadge}
                        </Text>
                    </View>
                ) : null}
                {rightActions}
            </View>
        </View>
    );

    if (!isHero) {
        return headerRow;
    }

    return (
        <LinearGradient
            colors={colors.heroGradientDuo}
            start={{ x: 0, y: 0 }}
            end={{ x: 0.9, y: 1 }}
            style={styles.heroWrap}
        >
            {headerRow}
            <View pointerEvents="none" style={styles.waveWrap}>
                <Svg width="100%" height="26" viewBox="0 0 412 26" preserveAspectRatio="none">
                    <Path
                        d="M0,12 C120,28 280,-4 412,14 L412,26 L0,26 Z"
                        fill={colors.bg}
                        opacity={0.25}
                    />
                    <Path
                        d="M0,17 C140,2 300,28 412,12 L412,26 L0,26 Z"
                        fill={colors.bg}
                    />
                </Svg>
            </View>
        </LinearGradient>
    );
}

const styles = StyleSheet.create({
    heroWrap: {
        paddingTop: 12,
        paddingBottom: 34,
        position: 'relative',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 14,
        minHeight: 56,
    },
    defaultRow: {
        paddingBottom: 12,
    },
    heroRow: {
        paddingBottom: 4,
    },
    leftContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
    },
    backButton: {
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 4,
        marginLeft: -8,
    },
    titleContainer: {
        flex: 1,
        justifyContent: 'center',
    },
    title: {
        fontSize: 20,
        fontWeight: '800',
    },
    subtitle: {
        fontSize: 13,
        fontWeight: '500',
        marginTop: 2,
    },
    rightContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    roleBadge: {
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 11,
        paddingVertical: 4,
    },
    roleBadgeText: {
        fontSize: 11,
        fontWeight: '800',
    },
    waveWrap: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: -1,
        height: 26,
    },
});
