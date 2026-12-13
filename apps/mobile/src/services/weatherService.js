import * as Location from 'expo-location';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-url-polyfill/auto';

// API Open-Meteo (Sem necessidade de Chave / 100% Gratuita e Confiável)
const BASE_URL = 'https://api.open-meteo.com/v1/forecast';

const mapWmoCode = (code) => {
    let description = 'Céu Limpo';
    let iconCode = '01d';
    if (code === 0) {
        description = 'Céu Limpo';
        iconCode = '01d';
    } else if (code >= 1 && code <= 3) {
        description = 'Parcialmente Nublado';
        iconCode = '02d';
    } else if (code === 45 || code === 48) {
        description = 'Neblina';
        iconCode = '03d';
    } else if (code >= 51 && code <= 67) {
        description = 'Chuva Leve/Moderada';
        iconCode = '09d';
    } else if (code >= 71 && code <= 77) {
        description = 'Geada / Neve';
        iconCode = '13d';
    } else if (code >= 80 && code <= 82) {
        description = 'Pancadas de Chuva';
        iconCode = '10d';
    } else if (code >= 95) {
        description = 'Tempestade Elétrica';
        iconCode = '11d';
    }
    return { description, iconCode };
};

export const WeatherService = {
    getLocation: async (forceRequest = false) => {
        try {
            let { status } = await Location.getForegroundPermissionsAsync();

            if (status !== 'granted' && forceRequest) {
                const req = await Location.requestForegroundPermissionsAsync();
                status = req.status;
            }

            if (status !== 'granted') {
                const cached = await AsyncStorage.getItem('user_location').catch(() => null);
                return cached ? JSON.parse(cached) : null;
            }

            const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
            const coords = { lat: location.coords.latitude, lon: location.coords.longitude };
            await AsyncStorage.setItem('user_location', JSON.stringify(coords)).catch(() => {});
            return coords;
        } catch {
            const cached = await AsyncStorage.getItem('user_location').catch(() => null);
            return cached ? JSON.parse(cached) : null;
        }
    },

    getWeather: async (lat, lon, locationLabel = null) => {
        if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
            return null;
        }
        try {
            const endpoint =
                `${BASE_URL}?latitude=${lat}&longitude=${lon}` +
                `&current_weather=true` +
                `&hourly=relative_humidity_2m,precipitation_probability,uv_index` +
                `&daily=temperature_2m_max,temperature_2m_min,weathercode,precipitation_probability_max,precipitation_sum` +
                `&timezone=auto`;

            const response = await fetch(endpoint);

            if (!response.ok) {
                throw new Error(`Weather API HTTP ${response.status}`);
            }

            const data = await response.json();
            const current = data.current_weather || {};
            const temp = Math.round(Number(current.temperature ?? 0));
            const wind = Math.round(Number(current.windspeed ?? 0));
            const wmoCode = Number(current.weathercode ?? 0);

            const hourIndex = new Date().getHours();
            const humidity = Math.round(Number(data.hourly?.relative_humidity_2m?.[hourIndex] ?? 50));
            const pop = Math.round(
                Number(data.hourly?.precipitation_probability?.[hourIndex] ?? data.daily?.precipitation_probability_max?.[0] ?? 0)
            );
            const uv = Number(Number(data.hourly?.uv_index?.[hourIndex] ?? 0).toFixed(1));

            const tempMax = Math.round(Number(data.daily?.temperature_2m_max?.[0] ?? temp));
            const tempMin = Math.round(Number(data.daily?.temperature_2m_min?.[0] ?? temp));
            const precipitationToday = Number(Number(data.daily?.precipitation_sum?.[0] ?? 0).toFixed(1));

            const currentWmo = mapWmoCode(wmoCode);

            // Boletim meteorológico objetivo (sem receituário agronômico automático)
            const alerts = [];
            if (tempMin <= 4) {
                alerts.push({
                    event: 'Alerta de Geada',
                    description: `Mínima prevista de ${tempMin}°C na propriedade.`,
                    severity: 'info',
                });
            }
            if (tempMax >= 34) {
                alerts.push({
                    event: 'Calor Extremo',
                    description: `Máxima prevista de ${tempMax}°C.`,
                    severity: 'warning',
                });
            }
            if (wind > 25) {
                alerts.push({
                    event: 'Vento Forte',
                    description: `Rajadas de ${wind} km/h detectadas.`,
                    severity: 'warning',
                });
            }
            if (wmoCode >= 80 || precipitationToday >= 25) {
                alerts.push({
                    event: 'Chuva Intensa',
                    description: `Precipitação estimada em ${precipitationToday} mm (${pop}% de chance).`,
                    severity: 'danger',
                });
            }

            const forecast = [];
            if (data.daily && Array.isArray(data.daily.time)) {
                for (let i = 0; i < Math.min(7, data.daily.time.length); i++) {
                    if (data.daily.time[i]) {
                        const dayWmo = mapWmoCode(Number(data.daily.weathercode?.[i] || 0));
                        forecast.push({
                            date: data.daily.time[i],
                            tempMax: Math.round(Number(data.daily.temperature_2m_max?.[i] ?? 0)),
                            tempMin: Math.round(Number(data.daily.temperature_2m_min?.[i] ?? 0)),
                            pop: Math.round(Number(data.daily.precipitation_probability_max?.[i] ?? 0)),
                            precipSum: Number(Number(data.daily.precipitation_sum?.[i] ?? 0).toFixed(1)),
                            icon: dayWmo.iconCode,
                            description: dayWmo.description,
                        });
                    }
                }
            }

            const weatherData = {
                temp,
                tempMax,
                tempMin,
                description: currentWmo.description,
                icon: currentWmo.icone || currentWmo.iconCode,
                humidity,
                wind,
                uv,
                city: locationLabel || null,
                pop,
                precipitationToday,
                lat: Number(lat),
                lon: Number(lon),
                alerts,
                forecast,
                isFromCache: false,
                timestamp: Date.now(),
            };

            await AsyncStorage.setItem('weather_cache', JSON.stringify(weatherData)).catch(() => {});
            return weatherData;
        } catch (error) {
            console.log('❌ Erro no Fetch do Clima:', error.message || error);
            const cached = await AsyncStorage.getItem('weather_cache').catch(() => null);
            if (cached) {
                const parsed = JSON.parse(cached);
                return {
                    ...parsed,
                    city: locationLabel || parsed.city || null,
                    isFromCache: true,
                };
            }
            return null;
        }
    },
};
