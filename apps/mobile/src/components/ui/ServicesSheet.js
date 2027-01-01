import React, { useMemo, useState } from 'react';
import {
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../../theme/ThemeContext';
import { useAuth } from '../../context/AuthContext';
import { MODULE_ICONS } from '../../constants/iconMap';
import { canRenderWithPermission } from '../common/PermissionGuard';
import BottomDock from '../BottomDock';

const SERVICE_ITEMS = [
    { id: 'agenda', label: 'Agenda', icon: MODULE_ICONS.agenda, screen: 'Tasks' },
    { id: 'analises', label: 'Análises de Solo', icon: 'flask-outline', screen: 'AnalisesSolo' },
    { id: 'biblioteca', label: 'Biblioteca Global', icon: 'library-outline', screen: 'BibliotecaGlobal' },
    { id: 'insumos', label: 'Cadastro', icon: MODULE_ICONS.insumos, screen: 'Cadastro' },
    { id: 'caderno', label: 'Caderno de Campo', icon: 'book-outline', screen: 'CadernoCampo' },
    { id: 'clientes', label: 'Clientes', icon: MODULE_ICONS.clientes, screen: 'Clientes' },
    { id: 'clima', label: 'Clima', icon: MODULE_ICONS.clima, screen: 'Clima' },
    { id: 'colheita', label: 'Colheita', icon: MODULE_ICONS.colheita, screen: 'Colheita' },
    { id: 'culturas', label: 'Culturas', icon: MODULE_ICONS.culturas, screen: 'Culturas' },
    { id: 'descarte', label: 'Descarte', icon: MODULE_ICONS.descarte, screen: 'Descarte' },
    { id: 'estoque', label: 'Estoque', icon: MODULE_ICONS.estoque, screen: 'Estoque' },
    {
        id: 'extrato',
        label: 'Extrato',
        icon: MODULE_ICONS.extrato,
        screen: 'FinanceiroLancamentos',
        financial: true,
    },
    {
        id: 'financeiro',
        label: 'Financeiro',
        icon: MODULE_ICONS.financeiro,
        screen: 'FinanceiroDashboard',
        financial: true,
    },
    {
        id: 'fornecedores',
        label: 'Fornecedores',
        icon: 'business-outline',
        screen: 'Fornecedores',
        financial: true,
    },
    {
        id: 'frota',
        label: 'Frota',
        icon: 'car-sport-outline',
        screen: 'Frota',
        financial: true,
    },
    { id: 'historico_aplicacoes', label: 'Histórico Aplicações', icon: 'time-outline', screen: 'HistoricoAplicacoes' },
    { id: 'manejo', label: 'Manejo da Lavoura', icon: 'earth-outline', screen: 'ManejoLavoura' },
    { id: 'monitorar', label: 'Monitorar', icon: MODULE_ICONS.monitorar, screen: 'Monitoramento' },
    { id: 'pedidos', label: 'Pedidos', icon: MODULE_ICONS.pedidos, screen: 'Encomendas' },
    { id: 'plantio', label: 'Plantio', icon: MODULE_ICONS.plantio, screen: 'Plantio' },
    { id: 'pulverizacao', label: 'Pulverização', icon: 'water-outline', screen: 'Aplicacoes' },
    { id: 'recomendacoes', label: 'Recomendações', icon: 'document-text-outline', screen: 'RecommendationsList' },
    {
        id: 'relatorios',
        label: 'Relatórios',
        icon: MODULE_ICONS.relatorios,
        screen: 'Relatorios',
        financial: true,
    },
    { id: 'talhoes', label: 'Talhões', icon: MODULE_ICONS.talhoes, screen: 'Areas' },
    {
        id: 'vendas',
        label: 'Vendas',
        icon: 'cash-outline',
        screen: 'Vendas',
        financial: true,
    },
];

export default function ServicesSheet({ visible, onClose, onSelectScreen, onSelectDockTab }) {
    const { colors, inputs, touchTarget } = useTheme();
    const { role } = useAuth();
    const [searchQuery, setSearchQuery] = useState('');

    const minTouchHeight = touchTarget?.minHeight || 48;
    const minTouchWidth = touchTarget?.minWidth || 48;

    const visibleServices = useMemo(() => {
        const cleanQuery = searchQuery.trim().toLowerCase();
        return SERVICE_ITEMS.filter((item) => {
            if (item.financial && !canRenderWithPermission({ role, permission: 'financial' })) {
                return false;
            }
            if (!cleanQuery) return true;
            return item.label.toLowerCase().includes(cleanQuery);
        });
    }, [role, searchQuery]);

    const handleItemPress = (screen) => {
        setSearchQuery('');
        onClose?.();
        setTimeout(() => {
            onSelectScreen?.(screen);
        }, 120);
    };

    const handleDockPress = (tabId) => {
        if (tabId === 'servicos') return;
        setSearchQuery('');
        onClose?.();
        setTimeout(() => {
            onSelectDockTab?.(tabId);
        }, 120);
    };

    if (!visible) return null;

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.bg }]}>
                <ScrollView
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={styles.scrollContent}
                >
                    <LinearGradient
                        colors={colors.heroGradientDuo}
                        start={{ x: 0, y: 0 }}
                        end={{ x: 0.9, y: 1 }}
                        style={styles.headerWrap}
                    >
                        <View style={styles.headerRow}>
                            <View style={styles.headerLeft}>
                                <TouchableOpacity
                                    testID="services-back-button"
                                    accessibilityRole="button"
                                    accessibilityLabel="Voltar para início"
                                    onPress={onClose}
                                    style={[
                                        styles.backBtn,
                                        { minWidth: minTouchWidth, minHeight: minTouchHeight },
                                    ]}
                                >
                                    <Ionicons
                                        name="chevron-back"
                                        size={22}
                                        color={colors.white}
                                    />
                                </TouchableOpacity>
                                <Text style={[styles.headerTitle, { color: colors.white }]}>
                                    Serviços
                                </Text>
                            </View>

                            <View style={[styles.roleBadge, { backgroundColor: colors.roleBadgeBg }]}>
                                <Text style={[styles.roleBadgeText, { color: colors.roleBadgeText }]}>
                                    {String(role || '').toUpperCase() === 'AGRONOMO'
                                        ? 'Agrônomo'
                                        : 'Produtor'}
                                </Text>
                            </View>
                        </View>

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

                    <View style={styles.body}>
                        <View
                            style={[
                                styles.searchBox,
                                {
                                    backgroundColor: colors.inputBg,
                                    borderColor: colors.inputBorder,
                                    minHeight: inputs?.height || 52,
                                },
                            ]}
                        >
                            <Ionicons name="search-outline" size={20} color={colors.placeholder} />
                            <TextInput
                                testID="services-search-input"
                                value={searchQuery}
                                onChangeText={setSearchQuery}
                                placeholder="Buscar serviço no AgroGB..."
                                placeholderTextColor={colors.placeholder}
                                style={[
                                    styles.searchInput,
                                    {
                                        color: colors.inputText,
                                        fontSize: inputs?.fontSize || 16,
                                    },
                                ]}
                                returnKeyType="search"
                            />
                            {searchQuery.length > 0 ? (
                                <TouchableOpacity
                                    accessibilityRole="button"
                                    accessibilityLabel="Limpar busca"
                                    onPress={() => setSearchQuery('')}
                                    style={[
                                        styles.clearBtn,
                                        { minWidth: minTouchWidth, minHeight: minTouchHeight },
                                    ]}
                                >
                                    <Ionicons name="close-circle" size={20} color={colors.textMuted} />
                                </TouchableOpacity>
                            ) : null}
                        </View>

                        <View style={styles.sectionHead}>
                            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>
                                Todos os serviços
                            </Text>
                            <Text style={[styles.sectionSub, { color: colors.textMuted }]}>
                                {visibleServices.length} módulos
                            </Text>
                        </View>

                        {visibleServices.length === 0 ? (
                            <View
                                style={[
                                    styles.emptyCard,
                                    {
                                        backgroundColor: colors.card,
                                        borderColor: colors.border,
                                    },
                                ]}
                            >
                                <Ionicons name="search-outline" size={30} color={colors.textMuted} />
                                <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
                                    Nenhum serviço encontrado
                                </Text>
                                <Text style={[styles.emptyDesc, { color: colors.textSecondary }]}>
                                    Tente outro termo ou limpe a busca para visualizar todos os módulos disponíveis.
                                </Text>
                                <TouchableOpacity
                                    onPress={() => setSearchQuery('')}
                                    style={[
                                        styles.emptyBtn,
                                        {
                                            backgroundColor: colors.primary,
                                            minHeight: minTouchHeight,
                                        },
                                    ]}
                                >
                                    <Text style={[styles.emptyBtnText, { color: colors.textOnPrimary }]}>
                                        Limpar busca
                                    </Text>
                                </TouchableOpacity>
                            </View>
                        ) : (
                            <View style={styles.grid}>
                                {visibleServices.map((item) => (
                                    <TouchableOpacity
                                        key={item.id}
                                        testID={`service-item-${item.id}`}
                                        accessibilityRole="button"
                                        onPress={() => handleItemPress(item.screen)}
                                        activeOpacity={0.78}
                                        style={styles.gridItem}
                                    >
                                        <View
                                            style={[
                                                styles.gridCard,
                                                {
                                                    backgroundColor: colors.card,
                                                    borderColor: colors.border,
                                                    shadowColor: colors.textPrimary,
                                                },
                                            ]}
                                        >
                                            <Ionicons
                                                name={item.icon}
                                                size={23}
                                                color={colors.primary}
                                            />
                                        </View>
                                        <Text
                                            style={[styles.gridLabel, { color: colors.hideBtnText }]}
                                            numberOfLines={2}
                                        >
                                            {item.label}
                                        </Text>
                                    </TouchableOpacity>
                                ))}
                            </View>
                        )}
                    </View>
                </ScrollView>

                <BottomDock activeTab="servicos" onSelectTab={handleDockPress} />
            </SafeAreaView>
        </Modal>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
    },
    scrollContent: {
        flexGrow: 1,
        paddingBottom: 110,
    },
    headerWrap: {
        paddingTop: 14,
        paddingBottom: 38,
        paddingHorizontal: 14,
        position: 'relative',
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    headerLeft: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4,
    },
    backBtn: {
        alignItems: 'center',
        justifyContent: 'center',
        marginLeft: -8,
    },
    headerTitle: {
        fontSize: 18,
        fontWeight: '800',
    },
    roleBadge: {
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
    },
    roleBadgeText: {
        fontSize: 11,
        fontWeight: '700',
    },
    waveWrap: {
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: -1,
        height: 26,
    },
    body: {
        paddingHorizontal: 18,
        paddingTop: 10,
    },
    searchBox: {
        flexDirection: 'row',
        alignItems: 'center',
        borderWidth: 1.5,
        borderRadius: 14,
        paddingLeft: 14,
        paddingRight: 6,
        marginBottom: 20,
        gap: 10,
    },
    searchInput: {
        flex: 1,
        fontWeight: '500',
        paddingVertical: 10,
    },
    clearBtn: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    sectionHead: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'baseline',
        marginBottom: 16,
    },
    sectionTitle: {
        fontSize: 17,
        fontWeight: '800',
    },
    sectionSub: {
        fontSize: 12,
        fontWeight: '600',
    },
    grid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        justifyContent: 'flex-start',
    },
    gridItem: {
        width: '25%',
        alignItems: 'center',
        marginBottom: 20,
        paddingHorizontal: 4,
    },
    gridCard: {
        width: 64,
        height: 64,
        borderRadius: 18,
        borderWidth: 1,
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 7,
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 2,
    },
    gridLabel: {
        fontSize: 12,
        fontWeight: '700',
        textAlign: 'center',
        lineHeight: 15,
    },
    emptyCard: {
        borderWidth: 1,
        borderRadius: 18,
        padding: 22,
        alignItems: 'center',
        gap: 8,
    },
    emptyTitle: {
        fontSize: 16,
        fontWeight: '800',
        textAlign: 'center',
    },
    emptyDesc: {
        fontSize: 14,
        textAlign: 'center',
        lineHeight: 20,
    },
    emptyBtn: {
        marginTop: 8,
        paddingHorizontal: 20,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    emptyBtnText: {
        fontSize: 15,
        fontWeight: '700',
    },
});
