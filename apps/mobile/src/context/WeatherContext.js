import React, { createContext, useState, useEffect, useContext, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WeatherService } from '../services/weatherService.js';
import { executeQuery } from '../database/database';

const WeatherContext = createContext();
const WEATHER_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6h TTL (LGPD Art. 15-16)

const readValidWeatherCache = async () => {
    const cached = await AsyncStorage.getItem('@weather_cache').catch(() => null);
    if (!cached) return null;
    try {
        const parsed = JSON.parse(cached);
        const savedAt = Number(parsed?.__cachedAt || 0);
        if (savedAt > 0 && Date.now() - savedAt > WEATHER_CACHE_TTL_MS) {
            await AsyncStorage.removeItem('@weather_cache').catch(() => {});
            return null;
        }
        return parsed;
    } catch {
        await AsyncStorage.removeItem('@weather_cache').catch(() => {});
        return null;
    }
};

const resolveActivePropertyLabel = async () => {
    try {
        const res = await executeQuery(
            'SELECT nome, cidade, estado FROM farms WHERE is_deleted = 0 OR is_deleted IS NULL ORDER BY rowid ASC LIMIT 1'
        );
        if (res?.rows?.length > 0) {
            const farm = res.rows.item(0);
            const parts = [farm?.nome, farm?.cidade && farm?.estado ? `${farm.cidade}/${farm.estado}` : farm?.cidade]
                .filter(Boolean);
            if (parts.length > 0) {
                return parts.join(' • ');
            }
        }
    } catch {
        // SQLite pode ainda estar inicializando ou sem fazenda cadastrada
    }
    return null;
};

export const WeatherProvider = ({ children }) => {
    const [weather, setWeather] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [permissionDenied, setPermissionDenied] = useState(false);
    const [hasLocation, setHasLocation] = useState(false);
    const [locationLabel, setLocationLabel] = useState(null);

    const refreshWeather = useCallback(async (forceRequest = false) => {
        setLoading(true);
        setError(false);
        try {
            const [gpsCoords, propLabel] = await Promise.all([
                WeatherService.getLocation(forceRequest),
                resolveActivePropertyLabel(),
            ]);

            if (propLabel) {
                setLocationLabel(propLabel);
            }

            if (!gpsCoords) {
                setPermissionDenied(true);
                setHasLocation(false);
                // Se já existir leitura em cache offline válida (TTL 6h), exibe claramente como cache
                const parsed = await readValidWeatherCache();
                if (parsed) {
                    setWeather({ ...parsed, isFromCache: true });
                } else {
                    setWeather(null);
                }
                return;
            }

            setPermissionDenied(false);
            setHasLocation(true);

            const data = await WeatherService.getWeather(gpsCoords.lat, gpsCoords.lon, propLabel);
            if (data) {
                setWeather(data);
                if (!data.isFromCache) {
                    await AsyncStorage.setItem('@weather_cache', JSON.stringify({ ...data, __cachedAt: Date.now() })).catch(() => {});
                }
            } else {
                setError(true);
            }
        } catch {
            setError(true);
            const parsed = await readValidWeatherCache();
            if (parsed) {
                setWeather({ ...parsed, isFromCache: true });
            }
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        refreshWeather(false);
    }, [refreshWeather]);

    return (
        <WeatherContext.Provider
            value={{
                weather,
                loading,
                error,
                permissionDenied,
                hasLocation,
                locationLabel,
                isOfflineCache: Boolean(weather?.isFromCache),
                lastUpdatedAt: weather?.timestamp || null,
                refreshWeather,
            }}
        >
            {children}
        </WeatherContext.Provider>
    );
};

export const useWeather = () => {
    const context = useContext(WeatherContext);
    if (!context) {
        return {
            weather: null,
            loading: false,
            error: null,
            permissionDenied: true,
            hasLocation: false,
            locationLabel: null,
            isOfflineCache: false,
            lastUpdatedAt: null,
            refreshWeather: () => {},
        };
    }
    return context;
};
