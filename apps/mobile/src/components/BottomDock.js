import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { MODULE_ICONS } from '../constants/iconMap';
import PermissionGuard from './common/PermissionGuard';

const DOCK_FILL_PATH =
    'M0 104 L0 46 Q0 30 18 30 L154 30 C172 30 174 6 206 6 C238 6 240 30 258 30 L394 30 Q412 30 412 46 L412 104 Z';
const DOCK_STROKE_PATH =
    'M0 46 Q0 30 18 30 L154 30 C172 30 174 6 206 6 C238 6 240 30 258 30 L394 30 Q412 30 412 46';

export default function BottomDock({ activeTab = 'inicio', onSelectTab }) {
    const { colors, touchTarget } = useTheme();
    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;

    const renderTab = (id, label, iconName) => {
        const isActive = activeTab === id || (id === 'financeiro' && activeTab === 'extrato');
        const tint = isActive ? colors.primary : colors.textMuted;

        return (
            <TouchableOpacity
                key={id}
                testID={`dock-tab-${id}`}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                style={[styles.tabItem, { minWidth: minTouchWidth, minHeight: minTouchHeight }]}
                onPress={() => onSelectTab?.(id)}
                activeOpacity={0.75}
            >
                <Ionicons name={iconName} size={21} color={tint} />
                <Text
                    style={[
                        styles.tabLabel,
                        { color: tint, fontWeight: isActive ? '800' : '700' },
                    ]}
                    numberOfLines={1}
                >
                    {label}
                </Text>
            </TouchableOpacity>
        );
    };

    const isMonitorActive = activeTab === 'monitorar';

    return (
        <View
            testID="agro-bottom-dock"
            pointerEvents="box-none"
            style={[styles.dockWrap, { shadowColor: colors.textPrimary }]}
        >
            <View pointerEvents="none" style={styles.dockSvgWrap}>
                <Svg width="100%" height="100%" viewBox="0 0 412 104" preserveAspectRatio="none">
                    <Path d={DOCK_FILL_PATH} fill={colors.card} />
                    <Path d={DOCK_STROKE_PATH} stroke={colors.border} strokeWidth="1.3" fill="none" />
                </Svg>
            </View>

            <View style={styles.dockItems}>
                {renderTab('inicio', 'Início', MODULE_ICONS.inicio)}
                {renderTab('campo', 'Campo', MODULE_ICONS.campo)}

                <TouchableOpacity
                    testID="dock-tab-monitorar"
                    accessibilityRole="button"
                    accessibilityLabel="Monitorar campo"
                    style={[styles.centerWrap, { minWidth: minTouchWidth, minHeight: minTouchHeight }]}
                    onPress={() => onSelectTab?.('monitorar')}
                    activeOpacity={0.85}
                >
                    <LinearGradient
                        colors={colors.buttonGradient || [colors.accent, colors.primary]}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 1, y: 1 }}
                        style={[styles.centerFab, { shadowColor: colors.primary }]}
                    >
                        <Ionicons
                            name={MODULE_ICONS.monitorar}
                            size={25}
                            color={colors.onPrimary || colors.textOnPrimary}
                        />
                    </LinearGradient>
                    <Text
                        style={[
                            styles.centerLabel,
                            { color: colors.primary, fontWeight: isMonitorActive ? '900' : '800' },
                        ]}
                        numberOfLines={1}
                    >
                        Monitorar
                    </Text>
                </TouchableOpacity>

                <PermissionGuard
                    permission="financial"
                    fallback={renderTab('talhoes', 'Talhões', MODULE_ICONS.talhoes)}
                >
                    {renderTab('financeiro', 'Financeiro', MODULE_ICONS.financeiro)}
                </PermissionGuard>

                {renderTab('servicos', 'Serviços', MODULE_ICONS.servicos)}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    dockWrap: {
        position: 'absolute',
        bottom: 0,
        left: 0,
        right: 0,
        height: Platform.OS === 'ios' ? 110 : 104,
        zIndex: 5,
        shadowOffset: { width: 0, height: -5 },
        shadowOpacity: 0.09,
        shadowRadius: 14,
        elevation: 12,
    },
    dockSvgWrap: {
        ...StyleSheet.absoluteFillObject,
    },
    dockItems: {
        flex: 1,
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        paddingHorizontal: 6,
        paddingBottom: Platform.OS === 'ios' ? 18 : 13,
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 4,
        paddingBottom: 2,
    },
    tabLabel: {
        fontSize: 11,
    },
    centerWrap: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'flex-end',
        gap: 5,
    },
    centerFab: {
        width: 56,
        height: 56,
        borderRadius: 28,
        alignItems: 'center',
        justifyContent: 'center',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.35,
        shadowRadius: 10,
        elevation: 8,
    },
    centerLabel: {
        fontSize: 11,
        fontWeight: '800',
    },
});
