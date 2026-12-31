import React, { useState, useCallback } from 'react';
import {
    View,
    Text,
    StyleSheet,
    TouchableOpacity,
    ScrollView,
    RefreshControl,
    Dimensions,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { LinearGradient } from 'expo-linear-gradient';
import { LineChart } from 'react-native-chart-kit';
import { useTheme } from '../theme/ThemeContext';
import { useWeather } from '../context/WeatherContext';
import {
    BaseInternalScreen,
    AgroCard,
    AgroStateView,
    AgroButton,
} from '../design-system';

const TABS = [
    { id: 'HOJE', label: 'Hoje' },
    { id: 'PROXIMOS', label: 'Próximos Dias' },
    { id: 'RADAR', label: 'Radar Agro' },
    { id: 'HISTORICO', label: 'Histórico' },
];

const WEEK_DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const formatForecastDay = (isoDate) => {
    if (!isoDate) return '--';
    const parts = String(isoDate).split('-');
    if (parts.length !== 3) return isoDate;
    const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
    const weekLabel = WEEK_DAYS[d.getDay()] || '--';
    return `${weekLabel} ${parts[2]}/${parts[1]}`;
};

const getIconName = (iconCode) => {
    if (!iconCode) return 'partly-sunny-outline';
    if (iconCode.includes('01')) return 'sunny';
    if (iconCode.includes('02')) return 'partly-sunny';
    if (iconCode.includes('03') || iconCode.includes('04')) return 'cloudy';
    if (iconCode.includes('09') || iconCode.includes('10')) return 'rainy';
    if (iconCode.includes('11')) return 'thunderstorm';
    if (iconCode.includes('13')) return 'snow-outline';
    return 'partly-sunny-outline';
};

export default function ClimaScreen() {
    const navigation = useNavigation();
    const { colors } = useTheme();
    const {
        weather,
        loading,
        error,
        hasLocation,
        locationLabel,
        isOfflineCache,
        lastUpdatedAt,
        refreshWeather,
    } = useWeather();

    const [activeTab, setActiveTab] = useState('HOJE');
    const [refreshing, setRefreshing] = useState(false);

    const onRefresh = useCallback(async () => {
        setRefreshing(true);
        try {
            await refreshWeather(true);
        } finally {
            setRefreshing(false);
        }
    }, [refreshWeather]);

    const resolvedLocation = weather?.city || locationLabel || 'Propriedade (GPS ativo)';
    const updatedText = lastUpdatedAt
        ? new Date(lastUpdatedAt).toLocaleString('pt-BR', {
            day: '2-digit',
            month: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        })
        : null;

    const forecastList = Array.isArray(weather?.forecast) ? weather.forecast : [];

    // Classificações meteorológicas objetivas (sem receituário automático)
    const windSpeed = Number(weather?.wind ?? 0);
    const rainProb = Number(weather?.pop ?? 0);
    const humidity = Number(weather?.humidity ?? 0);
    const tempMax = Number(weather?.tempMax ?? 0);
    const tempMin = Number(weather?.tempMin ?? 0);

    const windConditionLabel = windSpeed > 25 ? 'VENTO FORTE' : windSpeed > 15 ? 'MODERADO' : 'CALMO';
    const rainConditionLabel = rainProb >= 70 ? 'CHUVA PROVÁVEL' : rainProb >= 35 ? 'INSTÁVEL' : 'SECO';

    const objectiveBulletins = [];
    if (tempMin <= 4) {
        objectiveBulletins.push({
            key: 'frost',
            icon: 'snow-outline',
            toneColor: colors.info,
            toneBg: colors.infoContainer,
            text: `Temperatura mínima prevista de ${tempMin}°C — atenção para risco de geada.`,
        });
    }
    if (tempMax >= 34) {
        objectiveBulletins.push({
            key: 'heat',
            icon: 'sunny-outline',
            toneColor: colors.warning,
            toneBg: colors.warningContainer,
            text: `Máxima prevista de ${tempMax}°C — calor intenso no período.`,
        });
    }
    if (windSpeed > 25) {
        objectiveBulletins.push({
            key: 'wind',
            icon: 'flag-outline',
            toneColor: colors.warning,
            toneBg: colors.warningContainer,
            text: `Vento em ${windSpeed} km/h — rajadas elevadas registradas na estação.`,
        });
    }
    if (rainProb >= 70) {
        objectiveBulletins.push({
            key: 'rain',
            icon: 'rainy-outline',
            toneColor: colors.info,
            toneBg: colors.infoContainer,
            text: `Probabilidade de chuva em ${rainProb}% (${weather?.precipitationToday ?? 0} mm previstos).`,
        });
    }

    const screenState = loading && !weather
        ? 'loading'
        : !weather && !hasLocation
            ? 'empty'
            : !weather && error
                ? 'error'
                : 'success';

    return (
        <BaseInternalScreen
            title="Central Climática"
            subtitle={activeTab === 'HOJE' ? 'Previsão agrometeorológica' : (locationLabel || 'Previsão agrometeorológica')}
            roleLabel="Produtor"
            onBack={() => navigation.goBack()}
            scrollable={false}
            state={screenState === 'loading' ? 'loading' : 'success'}
            contentContainerStyle={[styles.container, { backgroundColor: colors.background }]}
        >
            {screenState === 'empty' ? (
                <View style={styles.stateWrap}>
                    <AgroStateView
                        state="empty"
                        title="Localização não configurada"
                        description="Ative o GPS ou cadastre uma propriedade para carregar a previsão meteorológica real."
                        actionLabel="Ativar localização"
                        onAction={() => refreshWeather(true)}
                    />
                    <AgroButton
                        title="Ir para Propriedades"
                        variant="ghost"
                        onPress={() => navigation.navigate('Propriedades')}
                        style={styles.secondaryStateBtn}
                    />
                </View>
            ) : screenState === 'error' ? (
                <AgroStateView
                    state="error"
                    title="Não foi possível carregar o clima"
                    description="Verifique sua conexão com a internet e tente atualizar novamente."
                    actionLabel="Tentar novamente"
                    onAction={() => refreshWeather(true)}
                />
            ) : (
                <View style={[styles.body, { backgroundColor: colors.background }]}>
                    {/* Barra de Tabs Clara */}
                    <View
                        style={[
                            styles.tabsContainer,
                            { backgroundColor: colors.surface, borderBottomColor: colors.border },
                        ]}
                    >
                        <ScrollView
                            horizontal
                            showsHorizontalScrollIndicator={false}
                            contentContainerStyle={styles.tabsContent}
                        >
                            {TABS.map((tab) => {
                                const isActive = activeTab === tab.id;
                                return (
                                    <TouchableOpacity
                                        key={tab.id}
                                        style={[
                                            styles.tab,
                                            isActive && { borderBottomColor: colors.primary },
                                        ]}
                                        onPress={() => setActiveTab(tab.id)}
                                    >
                                        <Text
                                            numberOfLines={1}
                                            style={[
                                                styles.tabText,
                                                { color: isActive ? colors.primary : colors.textMuted },
                                            ]}
                                        >
                                            {tab.label}
                                        </Text>
                                    </TouchableOpacity>
                                );
                            })}
                        </ScrollView>
                    </View>

                    <ScrollView
                        style={[styles.scroll, { backgroundColor: colors.background }]}
                        contentContainerStyle={styles.scrollContent}
                        showsVerticalScrollIndicator={false}
                        refreshControl={
                            <RefreshControl
                                refreshing={refreshing}
                                onRefresh={onRefresh}
                                tintColor={colors.primary}
                            />
                        }
                    >
                        {/* Faixa Offline com timestamp real do cache */}
                        {isOfflineCache ? (
                            <View
                                style={[
                                    styles.offlineBanner,
                                    {
                                        backgroundColor: colors.warningContainer,
                                        borderColor: colors.amberCardBorder,
                                    },
                                ]}
                            >
                                <Ionicons name="cloud-offline-outline" size={18} color={colors.warning} />
                                <Text style={[styles.offlineText, { color: colors.onWarningContainer }]}>
                                    Modo offline: exibindo última leitura em cache
                                    {updatedText ? ` (${updatedText})` : ''}.
                                </Text>
                            </View>
                        ) : null}

                        {activeTab === 'HOJE' && weather ? (
                            <View style={styles.section}>
                                <LinearGradient colors={colors.headerGradient} style={styles.heroCard}>
                                    <View style={styles.heroTop}>
                                        <View style={styles.heroTitleCol}>
                                            <Text style={[styles.cityName, { color: colors.textOnPrimary }]}>
                                                {resolvedLocation}
                                            </Text>
                                            <Text style={[styles.weatherDesc, { color: colors.weatherSub }]}>
                                                {String(weather.description || '').toUpperCase()}
                                            </Text>
                                        </View>
                                        <Ionicons
                                            name={getIconName(weather.icon)}
                                            size={56}
                                            color={colors.weatherSun}
                                        />
                                    </View>

                                    <View style={styles.tempContainer}>
                                        <Text style={[styles.tempMain, { color: colors.textOnPrimary }]}>
                                            {weather.temp}°
                                        </Text>
                                        <View style={styles.tempMinMax}>
                                            <Text style={[styles.tempSub, { color: colors.weatherSub }]}>
                                                Máx: {weather.tempMax}° • Mín: {weather.tempMin}°
                                            </Text>
                                            <Text style={[styles.tempSub, { color: colors.weatherSub }]}>
                                                Umidade: {humidity}% • Vento: {windSpeed} km/h
                                            </Text>
                                        </View>
                                    </View>

                                    {updatedText ? (
                                        <Text style={[styles.timestampLabel, { color: colors.weatherSub }]}>
                                            Atualizado em {updatedText}
                                        </Text>
                                    ) : null}
                                </LinearGradient>

                                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                                    BOLETIM METEOROLÓGICO
                                </Text>

                                {objectiveBulletins.length === 0 ? (
                                    <AgroCard style={[styles.bulletinCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                        <View style={styles.bulletinRow}>
                                            <View style={[styles.bulletinIconBox, { backgroundColor: colors.mintSoft }]}>
                                                <Ionicons name="checkmark-circle-outline" size={22} color={colors.primary} />
                                            </View>
                                            <Text style={[styles.bulletinMessage, { color: colors.textPrimary }]}>
                                                Sem alertas climáticos extremos neste momento (chuva {rainProb}%, vento {windSpeed} km/h).
                                            </Text>
                                        </View>
                                    </AgroCard>
                                ) : (
                                    objectiveBulletins.map((item) => (
                                        <AgroCard key={item.key} style={[styles.bulletinCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                            <View style={styles.bulletinRow}>
                                                <View style={[styles.bulletinIconBox, { backgroundColor: item.toneBg }]}>
                                                    <Ionicons name={item.icon} size={22} color={item.toneColor} />
                                                </View>
                                                <Text style={[styles.bulletinMessage, { color: colors.textPrimary }]}>
                                                    {item.text}
                                                </Text>
                                            </View>
                                        </AgroCard>
                                    ))
                                )}
                            </View>
                        ) : null}

                        {activeTab === 'PROXIMOS' ? (
                            <View style={styles.section}>
                                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                                    PREVISÃO REAL (7 DIAS)
                                </Text>

                                {forecastList.length === 0 ? (
                                    <AgroStateView
                                        state="empty"
                                        title="Previsão estendida indisponível"
                                        description="Atualize com internet para baixar os próximos 7 dias."
                                        actionLabel="Atualizar"
                                        onAction={onRefresh}
                                    />
                                ) : (
                                    <AgroCard style={[styles.forecastCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                        {forecastList.map((day, idx) => (
                                            <View
                                                key={day.date || String(idx)}
                                                style={[
                                                    styles.forecastRow,
                                                    {
                                                        borderBottomColor: colors.border,
                                                        borderBottomWidth: idx === forecastList.length - 1 ? 0 : 1,
                                                    },
                                                ]}
                                            >
                                                <Text style={[styles.forecastDay, { color: colors.textPrimary }]}>
                                                    {formatForecastDay(day.date)}
                                                </Text>
                                                <Ionicons
                                                    name={getIconName(day.icon)}
                                                    size={22}
                                                    color={day.pop >= 50 ? colors.info : colors.warning}
                                                />
                                                <View style={styles.forecastMetrics}>
                                                    <Text style={[styles.forecastRain, { color: colors.textMuted }]}>
                                                        {day.pop}% ({day.precipSum ?? 0}mm)
                                                    </Text>
                                                    <Text style={[styles.forecastMax, { color: colors.textPrimary }]}>
                                                        {day.tempMax}°
                                                    </Text>
                                                    <Text style={[styles.forecastMin, { color: colors.textMuted }]}>
                                                        {day.tempMin}°
                                                    </Text>
                                                </View>
                                            </View>
                                        ))}
                                    </AgroCard>
                                )}
                            </View>
                        ) : null}

                        {activeTab === 'RADAR' && weather ? (
                            <View style={styles.section}>
                                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                                    PARÂMETROS DA ESTAÇÃO
                                </Text>

                                <View style={styles.grid}>
                                    <AgroCard style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                        <Ionicons name="water-outline" size={24} color={colors.info} />
                                        <Text style={[styles.gridValue, { color: colors.textPrimary }]}>
                                            {humidity}%
                                        </Text>
                                        <Text style={[styles.gridLabel, { color: colors.textMuted }]}>
                                            Umidade Relativa
                                        </Text>
                                    </AgroCard>

                                    <AgroCard style={[styles.gridCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                        <Ionicons name="sunny-outline" size={24} color={colors.warning} />
                                        <Text style={[styles.gridValue, { color: colors.textPrimary }]}>
                                            UV {weather.uv ?? 0}
                                        </Text>
                                        <Text style={[styles.gridLabel, { color: colors.textMuted }]}>
                                            Índice Solar
                                        </Text>
                                    </AgroCard>
                                </View>

                                <Text style={[styles.sectionTitle, { color: colors.textSecondary, marginTop: 18 }]}>
                                    CONDIÇÕES ATUAIS
                                </Text>

                                <AgroCard style={[styles.windowCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                    <View style={styles.windowRow}>
                                        <Text style={[styles.windowLabel, { color: colors.textPrimary }]}>
                                            Vento ({windSpeed} km/h)
                                        </Text>
                                        <Text
                                            style={[
                                                styles.windowStatus,
                                                { color: windSpeed > 25 ? colors.danger : colors.primary },
                                            ]}
                                        >
                                            {windConditionLabel}
                                        </Text>
                                    </View>
                                </AgroCard>

                                <AgroCard style={[styles.windowCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                    <View style={styles.windowRow}>
                                        <Text style={[styles.windowLabel, { color: colors.textPrimary }]}>
                                            Precipitação ({rainProb}%)
                                        </Text>
                                        <Text
                                            style={[
                                                styles.windowStatus,
                                                { color: rainProb >= 70 ? colors.info : colors.primary },
                                            ]}
                                        >
                                            {rainConditionLabel}
                                        </Text>
                                    </View>
                                </AgroCard>
                            </View>
                        ) : null}

                        {activeTab === 'HISTORICO' ? (
                            <View style={styles.section}>
                                <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
                                    CHUVA PREVISTA (PRÓXIMOS DIAS)
                                </Text>

                                {forecastList.length === 0 ? (
                                    <AgroStateView
                                        state="empty"
                                        title="Sem séries de chuva registradas"
                                        description="Conecte-se e atualize o clima para visualizar o volume de chuva previsto."
                                        actionLabel="Atualizar"
                                        onAction={onRefresh}
                                    />
                                ) : (
                                    <AgroCard style={[styles.chartCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                                        <LineChart
                                            data={{
                                                labels: forecastList.slice(0, 7).map((d) => formatForecastDay(d.date).split(' ')[0]),
                                                datasets: [
                                                    {
                                                        data: forecastList.slice(0, 7).map((d) => Number(d.precipSum ?? 0)),
                                                    },
                                                ],
                                            }}
                                            width={Dimensions.get('window').width - 72}
                                            height={220}
                                            yAxisSuffix="mm"
                                            chartConfig={{
                                                backgroundColor: colors.surface,
                                                backgroundGradientFrom: colors.surface,
                                                backgroundGradientTo: colors.surface,
                                                decimalPlaces: 0,
                                                color: () => colors.info,
                                                labelColor: () => colors.textMuted,
                                                style: { borderRadius: 16 },
                                                propsForDots: { r: '4', strokeWidth: '2', stroke: colors.info },
                                            }}
                                            bezier
                                            style={styles.chart}
                                        />
                                    </AgroCard>
                                )}
                            </View>
                        ) : null}
                    </ScrollView>
                </View>
            )}
        </BaseInternalScreen>
    );
}

const styles = StyleSheet.create({
    container: { flex: 1, paddingHorizontal: 0, paddingTop: 0 },
    body: { flex: 1 },
    stateWrap: { flex: 1, paddingHorizontal: 16 },
    secondaryStateBtn: { marginTop: 8, marginHorizontal: 24 },
    tabsContainer: { borderBottomWidth: 1 },
    tabsContent: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 12 },
    tab: { paddingVertical: 14, paddingHorizontal: 12, borderBottomWidth: 2.5, borderBottomColor: 'transparent', alignItems: 'center' },
    tabText: { fontSize: 13.5, fontWeight: '700' },
    scroll: { flex: 1 },
    scrollContent: { padding: 18, paddingBottom: 40 },
    section: { gap: 10 },
    offlineBanner: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
        padding: 12,
        borderRadius: 12,
        borderWidth: 1,
        marginBottom: 14,
    },
    offlineText: { flex: 1, fontSize: 13, fontWeight: '600' },

    heroCard: { padding: 22, borderRadius: 22, marginBottom: 14, elevation: 4 },
    heroTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    heroTitleCol: { flex: 1, paddingRight: 12 },
    cityName: { fontSize: 18, fontWeight: '800' },
    weatherDesc: { fontSize: 13, fontWeight: '700', marginTop: 4 },
    tempContainer: { marginTop: 20, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
    tempMain: { fontSize: 52, fontWeight: '900', lineHeight: 56 },
    tempMinMax: { alignItems: 'flex-end', gap: 4 },
    tempSub: { fontSize: 13, fontWeight: '600' },
    timestampLabel: { fontSize: 11.5, fontWeight: '600', marginTop: 12 },

    sectionTitle: { fontSize: 12, fontWeight: '800', letterSpacing: 0.8, marginBottom: 4 },

    bulletinCard: { padding: 14 },
    bulletinRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    bulletinIconBox: { width: 42, height: 42, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
    bulletinMessage: { flex: 1, fontSize: 14, fontWeight: '500', lineHeight: 20 },

    forecastCard: { paddingHorizontal: 14, paddingVertical: 6 },
    forecastRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 12 },
    forecastDay: { fontSize: 14, fontWeight: '700', width: 96 },
    forecastMetrics: { flexDirection: 'row', alignItems: 'center', gap: 12 },
    forecastRain: { fontSize: 12.5, fontWeight: '600' },
    forecastMax: { fontSize: 14.5, fontWeight: '800', minWidth: 32, textAlign: 'right' },
    forecastMin: { fontSize: 14, fontWeight: '600', minWidth: 32, textAlign: 'right' },

    grid: { flexDirection: 'row', gap: 12 },
    gridCard: { flex: 1, padding: 18, alignItems: 'center', justifyContent: 'center', gap: 6 },
    gridValue: { fontSize: 20, fontWeight: '800' },
    gridLabel: { fontSize: 12, textAlign: 'center', fontWeight: '600' },

    windowCard: { padding: 16 },
    windowRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    windowLabel: { fontSize: 14.5, fontWeight: '600' },
    windowStatus: { fontSize: 14, fontWeight: '800' },

    chartCard: { padding: 14, alignItems: 'center' },
    chart: { marginVertical: 8, borderRadius: 16 },
});
