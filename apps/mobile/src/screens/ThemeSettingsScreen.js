import React from 'react';
import {
    View,
    Text,
    StyleSheet,
    ScrollView,
    TouchableOpacity,
    Switch,
    StatusBar,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';

import {
    useTheme,
    AVAILABLE_ACCENTS,
    FONT_SCALE_LABELS,
} from '../theme/ThemeContext';
import AgroButton from '../components/common/AgroButton';
import { showToast } from '../components/ui/Toast';

const MODE_OPTIONS = [
    { id: 'light', label: 'Claro', icon: 'sunny-outline' },
    { id: 'solar', label: 'Claro Solar', icon: 'partly-sunny-outline' },
    { id: 'dark', label: 'Escuro Campo', icon: 'moon-outline' },
    { id: 'system', label: 'Automático', icon: 'time-outline' },
];

const MODE_BADGE_LABELS = {
    light: 'Claro',
    solar: 'Claro Solar',
    dark: 'Escuro Campo',
    system: 'Automático',
};

const FONT_SCALE_KEYS = ['compact', 'normal', 'large', 'xlarge'];

export default function ThemeSettingsScreen({ navigation }) {
    const insets = useSafeAreaInsets();
    const {
        themeMode,
        isDark,
        colors,
        accentColor,
        setAccentColor,
        inputHighlight,
        setInputHighlight,
        fontScale,
        setFontScale,
        setTheme,
    } = useTheme();

    const activeAccentObj =
        AVAILABLE_ACCENTS.find((a) => a.id === accentColor) || AVAILABLE_ACCENTS[0];
    const activeAccentSwatch = isDark
        ? activeAccentObj.dark.primary
        : activeAccentObj.light.primary;

    const handleToggleSolarContrast = async (enabled) => {
        await setTheme(enabled ? 'solar' : 'light');
    };

    const handleApply = () => {
        showToast('Preferências de tema aplicadas!');
        if (navigation?.canGoBack?.()) {
            navigation.goBack();
        }
    };

    return (
        <View style={[styles.screen, { backgroundColor: colors.background }]}>
            <StatusBar barStyle="light-content" backgroundColor={colors.heroStart} />

            {/* Hero Header Verde-Floresta com onda */}
            <LinearGradient
                colors={colors.heroGradient}
                style={[styles.hero, { paddingTop: Math.max(insets.top, 16) + 8 }]}
            >
                <View style={styles.heroRow}>
                    <TouchableOpacity
                        testID="theme-back-button"
                        onPress={() => navigation.goBack()}
                        accessibilityRole="button"
                        accessibilityLabel="Voltar"
                        style={styles.backBtn}
                    >
                        <Ionicons name="chevron-back" size={22} color="#14532D" />
                    </TouchableOpacity>
                    <View style={styles.heroTitleWrap}>
                        <Text style={styles.heroTitle}>Aparência e Tema</Text>
                        <Text style={styles.heroSubtitle}>Cores, contraste e leitura no sol</Text>
                    </View>
                    <View style={styles.badgePill}>
                        <Text style={styles.badgePillText}>
                            {MODE_BADGE_LABELS[themeMode] || 'Claro'}
                        </Text>
                    </View>
                </View>

                <View style={styles.waveWrap} pointerEvents="none">
                    <Svg viewBox="0 0 412 24" style={styles.waveSvg} preserveAspectRatio="none">
                        <Path
                            d="M0,12 C110,26 290,0 412,14 L412,24 L0,24 Z"
                            fill={colors.background}
                            fillOpacity={0.45}
                        />
                        <Path
                            d="M0,16 C130,28 280,4 412,18 L412,24 L0,24 Z"
                            fill={colors.background}
                        />
                    </Svg>
                </View>
            </LinearGradient>

            <ScrollView
                style={styles.flex}
                contentContainerStyle={[
                    styles.scrollContent,
                    { paddingBottom: Math.max(insets.bottom, 24) + 28 },
                ]}
                showsVerticalScrollIndicator={false}
            >
                {/* 1. Pré-visualização ao vivo */}
                <View style={styles.section}>
                    <View style={styles.sectionHeaderRow}>
                        <Text style={[styles.sectionEyebrow, { color: colors.primary }]}>
                            PRÉ-VISUALIZAÇÃO AO VIVO
                        </Text>
                        <Text style={[styles.sectionMeta, { color: colors.onSurfaceVariant }]}>
                            {MODE_BADGE_LABELS[themeMode] || 'Claro'}
                        </Text>
                    </View>

                    <View
                        style={[
                            styles.previewCard,
                            {
                                backgroundColor: colors.surface,
                                borderColor: colors.outline,
                            },
                        ]}
                    >
                        <View style={styles.previewTopRow}>
                            <View style={styles.previewTitleGroup}>
                                <Text style={[styles.previewAa, { color: colors.onSurface }]}>
                                    Aa
                                </Text>
                                <View style={styles.flex}>
                                    <Text
                                        style={[styles.previewTitle, { color: colors.onSurface }]}
                                        numberOfLines={1}
                                    >
                                        Talhão 02 • Morango
                                    </Text>
                                    <Text
                                        style={[
                                            styles.previewSub,
                                            { color: colors.onSurfaceVariant },
                                        ]}
                                    >
                                        36,00 kg colhidos hoje
                                    </Text>
                                </View>
                            </View>
                            <View
                                style={[
                                    styles.previewStatusPill,
                                    {
                                        backgroundColor: colors.primaryContainer,
                                        borderColor: colors.primary,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.previewStatusText,
                                        { color: colors.onPrimaryContainer },
                                    ]}
                                >
                                    Ativo
                                </Text>
                            </View>
                        </View>

                        <View style={styles.previewBottomRow}>
                            <View
                                style={[
                                    styles.previewInput,
                                    {
                                        backgroundColor: colors.inputBg,
                                        borderColor: colors.inputBorder,
                                        borderWidth: inputHighlight ? 1.5 : 1,
                                    },
                                ]}
                            >
                                <Text
                                    style={[styles.previewInputText, { color: colors.placeholder }]}
                                    numberOfLines={1}
                                >
                                    Campo de texto de exemplo
                                </Text>
                            </View>
                            <View
                                style={[
                                    styles.previewSaveBtn,
                                    { backgroundColor: activeAccentSwatch },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.previewSaveText,
                                        { color: colors.onPrimary },
                                    ]}
                                >
                                    Salvar
                                </Text>
                            </View>
                        </View>
                    </View>
                </View>

                {/* 2. Modo de exibição */}
                <View style={styles.section}>
                    <Text style={[styles.sectionEyebrow, { color: colors.onSurfaceVariant }]}>
                        MODO DE EXIBIÇÃO
                    </Text>
                    <View style={styles.modeGrid}>
                        {MODE_OPTIONS.map((opt) => {
                            const selected = themeMode === opt.id;
                            return (
                                <TouchableOpacity
                                    key={opt.id}
                                    testID={`theme-mode-${opt.id}`}
                                    onPress={() => setTheme(opt.id)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    style={[
                                        styles.modeCard,
                                        {
                                            backgroundColor: selected
                                                ? colors.primaryContainer
                                                : colors.surface,
                                            borderColor: selected ? colors.primary : colors.outline,
                                            borderWidth: selected ? 2 : 1,
                                        },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.modeIconBox,
                                            { backgroundColor: isDark ? '#1E293B' : '#E2F3EA' },
                                        ]}
                                    >
                                        <Ionicons
                                            name={opt.icon}
                                            size={20}
                                            color={selected ? colors.primary : colors.onSurface}
                                        />
                                    </View>
                                    <Text
                                        style={[
                                            styles.modeLabel,
                                            {
                                                color: selected
                                                    ? colors.onPrimaryContainer
                                                    : colors.onSurface,
                                            },
                                        ]}
                                    >
                                        {opt.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {/* 3. Cor de destaque */}
                <View
                    style={[
                        styles.groupedCard,
                        {
                            backgroundColor: colors.surface,
                            borderColor: colors.outline,
                        },
                    ]}
                >
                    <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
                        Cor de destaque
                    </Text>
                    <View style={styles.accentGrid}>
                        {AVAILABLE_ACCENTS.map((item) => {
                            const selected = accentColor === item.id;
                            const swatch = isDark ? item.dark.primary : item.light.primary;
                            return (
                                <TouchableOpacity
                                    key={item.id}
                                    testID={`theme-accent-${item.id}`}
                                    onPress={() => setAccentColor(item.id)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    style={[
                                        styles.accentBtn,
                                        {
                                            backgroundColor: colors.background,
                                            borderColor: selected ? swatch : colors.outline,
                                            borderWidth: selected ? 2 : 1,
                                        },
                                    ]}
                                >
                                    <View
                                        style={[
                                            styles.accentDot,
                                            { backgroundColor: swatch },
                                        ]}
                                    />
                                    <Text
                                        style={[styles.accentLabel, { color: colors.onSurface }]}
                                        numberOfLines={1}
                                    >
                                        {item.label}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                {/* 4. Contraste e Legibilidade */}
                <View
                    style={[
                        styles.groupedCard,
                        styles.switchList,
                        {
                            backgroundColor: colors.surface,
                            borderColor: colors.outline,
                        },
                    ]}
                >
                    <View style={[styles.switchRow, { borderBottomColor: colors.outlineVariant }]}>
                        <View style={styles.switchIconBox}>
                            <Ionicons name="contrast-outline" size={20} color="#166534" />
                        </View>
                        <View style={styles.flex}>
                            <Text style={[styles.switchTitle, { color: colors.onSurface }]}>
                                Alto contraste sob sol
                            </Text>
                            <Text
                                style={[styles.switchDesc, { color: colors.onSurfaceVariant }]}
                            >
                                Ativa o modo Claro Solar reforçado
                            </Text>
                        </View>
                        <Switch
                            value={themeMode === 'solar'}
                            onValueChange={handleToggleSolarContrast}
                            trackColor={{ false: colors.outline, true: colors.primary }}
                            thumbColor="#FFFFFF"
                        />
                    </View>

                    <View style={styles.switchRowNoBorder}>
                        <View style={styles.switchIconBox}>
                            <Ionicons name="create-outline" size={20} color="#166534" />
                        </View>
                        <View style={styles.flex}>
                            <Text style={[styles.switchTitle, { color: colors.onSurface }]}>
                                Destaque nas caixas de texto
                            </Text>
                            <Text
                                style={[styles.switchDesc, { color: colors.onSurfaceVariant }]}
                            >
                                Separa campos do fundo do cartão
                            </Text>
                        </View>
                        <Switch
                            value={inputHighlight}
                            onValueChange={setInputHighlight}
                            trackColor={{ false: colors.outline, true: colors.primary }}
                            thumbColor="#FFFFFF"
                        />
                    </View>
                </View>

                {/* 5. Tamanho da Fonte */}
                <View
                    style={[
                        styles.groupedCard,
                        {
                            backgroundColor: colors.surface,
                            borderColor: colors.outline,
                        },
                    ]}
                >
                    <Text style={[styles.cardTitle, { color: colors.onSurface }]}>
                        Tamanho da fonte
                    </Text>
                    <View style={styles.fontGrid}>
                        {FONT_SCALE_KEYS.map((key) => {
                            const selected = fontScale === key;
                            return (
                                <TouchableOpacity
                                    key={key}
                                    onPress={() => setFontScale(key)}
                                    accessibilityRole="button"
                                    accessibilityState={{ selected }}
                                    style={[
                                        styles.fontChip,
                                        {
                                            backgroundColor: selected
                                                ? colors.primaryContainer
                                                : colors.background,
                                            borderColor: selected ? colors.primary : colors.outline,
                                            borderWidth: selected ? 2 : 1,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.fontChipText,
                                            {
                                                color: selected
                                                    ? colors.onPrimaryContainer
                                                    : colors.onSurface,
                                            },
                                        ]}
                                    >
                                        {FONT_SCALE_LABELS[key]}
                                    </Text>
                                </TouchableOpacity>
                            );
                        })}
                    </View>
                </View>

                <AgroButton
                    testID="theme-apply-button"
                    title="Aplicar tema selecionado"
                    uppercase={false}
                    iconName="checkmark-circle-outline"
                    onPress={handleApply}
                />
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    screen: { flex: 1 },
    flex: { flex: 1 },
    hero: { paddingHorizontal: 16, paddingBottom: 30, position: 'relative' },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    backBtn: {
        width: 48,
        height: 48,
        borderRadius: 14,
        backgroundColor: '#FFFFFF',
        alignItems: 'center',
        justifyContent: 'center',
    },
    heroTitleWrap: { flex: 1, minWidth: 0 },
    heroTitle: { fontSize: 20, fontWeight: '800', color: '#FFFFFF' },
    heroSubtitle: { fontSize: 13, color: '#D1FAE5', marginTop: 2 },
    badgePill: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        borderRadius: 999,
        backgroundColor: 'rgba(255,255,255,0.16)',
        borderWidth: 1,
        borderColor: 'rgba(255,255,255,0.28)',
    },
    badgePillText: { fontSize: 11, fontWeight: '700', color: '#FFFFFF' },
    waveWrap: { position: 'absolute', bottom: 0, left: 0, right: 0 },
    waveSvg: { width: '100%', height: 22 },
    scrollContent: { paddingHorizontal: 16, paddingTop: 14, gap: 16 },
    section: { gap: 8 },
    sectionHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    sectionEyebrow: { fontSize: 12, fontWeight: '800', letterSpacing: 0.6 },
    sectionMeta: { fontSize: 12, fontWeight: '600' },
    previewCard: {
        borderRadius: 18,
        borderWidth: 1,
        padding: 16,
        gap: 12,
    },
    previewTopRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    previewTitleGroup: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    previewAa: { fontSize: 28, fontWeight: '800' },
    previewTitle: { fontSize: 15, fontWeight: '700' },
    previewSub: { fontSize: 13, marginTop: 1 },
    previewStatusPill: {
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
        borderWidth: 1,
    },
    previewStatusText: { fontSize: 11, fontWeight: '700' },
    previewBottomRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    previewInput: {
        flex: 1,
        minHeight: 48,
        borderRadius: 12,
        paddingHorizontal: 12,
        justifyContent: 'center',
    },
    previewInputText: { fontSize: 14 },
    previewSaveBtn: {
        minHeight: 48,
        paddingHorizontal: 16,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    previewSaveText: { fontSize: 13, fontWeight: '700' },
    modeGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    modeCard: {
        width: '48.5%',
        minHeight: 84,
        borderRadius: 16,
        padding: 12,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 8,
    },
    modeIconBox: {
        width: 38,
        height: 38,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    modeLabel: { fontSize: 13, fontWeight: '700' },
    groupedCard: {
        borderRadius: 18,
        borderWidth: 1,
        padding: 16,
        gap: 12,
    },
    switchList: { paddingVertical: 4, gap: 0 },
    cardTitle: { fontSize: 15, fontWeight: '700' },
    accentGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    accentBtn: {
        width: '48.5%',
        minHeight: 48,
        borderRadius: 12,
        paddingHorizontal: 12,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    accentDot: { width: 18, height: 18, borderRadius: 9 },
    accentLabel: { flex: 1, fontSize: 13, fontWeight: '700' },
    switchRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
        borderBottomWidth: 1,
    },
    switchRowNoBorder: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        paddingVertical: 12,
    },
    switchIconBox: {
        width: 40,
        height: 40,
        borderRadius: 12,
        backgroundColor: '#E2F3EA',
        alignItems: 'center',
        justifyContent: 'center',
    },
    switchTitle: { fontSize: 15, fontWeight: '700' },
    switchDesc: { fontSize: 12.5, marginTop: 1 },
    fontGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    fontChip: {
        width: '48.5%',
        minHeight: 48,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 10,
    },
    fontChipText: { fontSize: 13, fontWeight: '700' },
});
