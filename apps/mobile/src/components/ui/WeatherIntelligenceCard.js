import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useWeather } from '../../context/WeatherContext';
import { useTheme } from '../../theme/ThemeContext';

export default function WeatherIntelligenceCard() {
    const { weather } = useWeather();
    const { colors, metrics } = useTheme();

    const hasAlerts = Boolean(weather && Array.isArray(weather.alerts) && weather.alerts.length > 0);
    const temp = weather?.temp !== undefined && weather?.temp !== null ? `${Math.round(weather.temp)}°C` : null;

    if (!hasAlerts) {
        return (
            <View
                testID="weather-intelligence-card"
                style={[
                    styles.card,
                    {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                        borderLeftColor: colors.primary,
                        borderRadius: metrics?.cardRadius || 18,
                    },
                ]}
            >
                <View style={styles.header}>
                    <View style={[styles.iconWrap, { backgroundColor: colors.trustBg }]}>
                        <Ionicons name="sunny-outline" size={20} color={colors.primary} />
                    </View>
                    <View style={styles.headerTextWrap}>
                        <Text style={[styles.title, { color: colors.textPrimary }]}>
                            Inteligência Climática{temp ? ` • ${temp}` : ''}
                        </Text>
                        <Text style={[styles.subtitle, { color: colors.primary }]}>
                            Condição estável para manejo
                        </Text>
                    </View>
                </View>
                <Text style={[styles.description, { color: colors.textSecondary }]}>
                    Clima favorável hoje. Condições ideais para aplicações foliares e vistorias em campo.
                </Text>
            </View>
        );
    }

    return (
        <View
            testID="weather-intelligence-alert-card"
            style={[
                styles.card,
                {
                    backgroundColor: colors.amberBg,
                    borderColor: colors.warning,
                    borderLeftColor: colors.warning,
                    borderRadius: metrics?.cardRadius || 18,
                },
            ]}
        >
            <View style={styles.header}>
                <View style={[styles.iconWrap, { backgroundColor: colors.card }]}>
                    <Ionicons name="warning-outline" size={20} color={colors.warningDeep} />
                </View>
                <View style={styles.headerTextWrap}>
                    <Text style={[styles.title, { color: colors.warningDeep }]}>
                        Alerta Climático{temp ? ` • ${temp}` : ''}
                    </Text>
                    <Text style={[styles.subtitle, { color: colors.textPrimary }]}>
                        Atenção recomendada no campo
                    </Text>
                </View>
            </View>

            {weather.alerts.map((alert, index) => (
                <View key={index} style={styles.alertBox}>
                    <Text style={[styles.alertEvent, { color: colors.warningDeep }]}>
                        {alert.event}
                    </Text>
                    <Text style={[styles.description, { color: colors.textPrimary }]}>
                        {alert.description}
                    </Text>
                </View>
            ))}
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        borderWidth: 1,
        borderLeftWidth: 4,
        padding: 16,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
        marginBottom: 8,
    },
    iconWrap: {
        width: 40,
        height: 40,
        borderRadius: 12,
        alignItems: 'center',
        justifyContent: 'center',
    },
    headerTextWrap: {
        flex: 1,
    },
    title: {
        fontSize: 15,
        fontWeight: '800',
    },
    subtitle: {
        fontSize: 12,
        fontWeight: '700',
        marginTop: 2,
    },
    description: {
        fontSize: 14,
        lineHeight: 20,
        fontWeight: '500',
    },
    alertBox: {
        marginTop: 6,
    },
    alertEvent: {
        fontSize: 14,
        fontWeight: '800',
        marginBottom: 2,
    },
});
