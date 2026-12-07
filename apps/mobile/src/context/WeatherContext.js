import React, { createContext, useState, useEffect, useContext } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { WeatherService } from '../services/weatherService.js';

const WeatherContext = createContext();
const DEFAULT_COORDS = { lat: -23.5505, lon: -46.6333 };

export const WeatherProvider = ({ children }) => {
    const [weather, setWeather] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [permissionDenied, setPermissionDenied] = useState(false);

    const refreshWeather = async (forceRequest = false) => {
        setLoading(true);
        setError(false);
        try {
            const gpsCoords = await WeatherService.getLocation(forceRequest);
            setPermissionDenied(!gpsCoords);
            const coords = gpsCoords || DEFAULT_COORDS;

            const data = await WeatherService.getWeather(coords.lat, coords.lon);
            if (data) {
                setWeather(data);
                await AsyncStorage.setItem('@weather_cache', JSON.stringify(data)).catch(() => {});
            } else {
                setError(true);
            }
        } catch (e) {
            setError(true);
            // Tentar carregar do cache se houver erro (provavelmente offline)
            const cached = await AsyncStorage.getItem('@weather_cache').catch(() => null);
            if (cached) {
                setWeather(JSON.parse(cached));
            }
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { 
        refreshWeather(false); 
    }, []);

    return (
        <WeatherContext.Provider value={{ weather, loading, error, permissionDenied, refreshWeather }}>
            {children}
        </WeatherContext.Provider>
    );
};

export const useWeather = () => {
    const context = useContext(WeatherContext);
    if (!context) return { weather: null, loading: false, error: null, permissionDenied: true, refreshWeather: () => { } };
    return context;
};
