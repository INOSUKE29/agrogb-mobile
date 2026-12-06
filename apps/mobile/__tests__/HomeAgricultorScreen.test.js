import React from 'react';
import { InteractionManager } from 'react-native';
import { render, waitFor, fireEvent } from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';

import HomeAgricultorScreen, { resolveGeneralWeatherAlert } from '../src/screens/HomeAgricultorScreen';
import { ThemeProvider } from '../src/theme/ThemeContext';
import { executeQuery, getDashboardStats } from '../src/database/database';

jest.setTimeout(15000);

let mockAuthState = {
    user: { id: 'u-1', nome: 'Bruno Pereira', email: 'bruno@agrogb.com.br' },
    role: 'AGRICULTOR',
    logout: jest.fn(),
};

let mockWeatherState = {
    weather: {
        temp: 22,
        description: 'Parcialmente nublado',
        rainChance: 20,
        windSpeed: 12,
        alerts: [],
    },
};

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => mockAuthState,
}));

jest.mock('../src/context/WeatherContext', () => ({
    useWeather: () => mockWeatherState,
}));

jest.mock('@react-navigation/native', () => {
    const ReactLib = require('react');
    return {
        useFocusEffect: (cb) => {
            ReactLib.useEffect(() => cb(), [cb]);
        },
    };
});

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(),
    getDashboardStats: jest.fn(),
    getAppSettings: jest.fn(() => Promise.resolve({})),
    updateAppSetting: jest.fn(() => Promise.resolve()),
}));

jest.mock('../src/services/SyncWorker', () => ({
    SyncWorker: {
        run: jest.fn(() => Promise.resolve()),
    },
}));

jest.mock('../src/components/SidebarDrawer', () => () => null);
jest.mock('../src/components/BottomDock', () => () => null);
jest.mock('../src/components/ui/ServicesSheet', () => () => null);

function renderHome() {
    const navigation = {
        navigate: jest.fn(),
        replace: jest.fn(),
    };
    const utils = render(
        <ThemeProvider>
            <HomeAgricultorScreen navigation={navigation} />
        </ThemeProvider>
    );
    return { ...utils, navigation };
}

describe('HomeAgricultorScreen (Etapa 2 — 5 Estados, SolarLight, Clima e Sigilo/Sync)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockAuthState = {
            user: { id: 'u-1', nome: 'Bruno Pereira', email: 'bruno@agrogb.com.br' },
            role: 'AGRICULTOR',
            logout: jest.fn(),
        };
        mockWeatherState = {
            weather: {
                temp: 22,
                description: 'Parcialmente nublado',
                rainChance: 20,
                windSpeed: 12,
                alerts: [],
            },
        };

        jest.spyOn(InteractionManager, 'runAfterInteractions').mockImplementation((cb) => {
            cb();
            return { cancel: jest.fn() };
        });

        jest.spyOn(NetInfo, 'fetch').mockResolvedValue({
            isConnected: true,
            isInternetReachable: true,
        });
        jest.spyOn(NetInfo, 'addEventListener').mockReturnValue(jest.fn());

        executeQuery.mockImplementation((sql) => {
            if (String(sql).includes('sync_outbox')) {
                return Promise.resolve({ rows: { length: 1, item: () => ({ total: 3 }) } });
            }
            if (String(sql).includes('v2_fazendas')) {
                return Promise.resolve({ rows: { length: 1, item: () => ({ nome: 'Sítio Morango Sul' }) } });
            }
            return Promise.resolve({ rows: { length: 0, item: () => ({}) } });
        });

        getDashboardStats.mockResolvedValue({
            saldo: 12500,
            colheitaHoje: 180,
            vendasHoje: 2400,
            plantioAtivo: 4,
            pendentes: 2,
            alertasPendentes: 0,
        });
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('classifica alertas climáticos gerais (geada, sol muito quente, chuva forte e vento)', () => {
        expect(resolveGeneralWeatherAlert({ temp: 2, rainChance: 10, windSpeed: 8 })).toBe('Alerta de Geada');
        expect(resolveGeneralWeatherAlert({ temp: 36, rainChance: 5, windSpeed: 10 })).toBe('Sol Muito Quente');
        expect(resolveGeneralWeatherAlert({ temp: 24, rainChance: 85, windSpeed: 15 })).toBe('Chuva Forte');
        expect(resolveGeneralWeatherAlert({ temp: 22, rainChance: 10, windSpeed: 42 })).toBe('Vento Forte');
        expect(resolveGeneralWeatherAlert({ temp: 22, rainChance: 10, windSpeed: 10 })).toBe('Clima Estável');
    });

    it('exibe estado Loading inicialmente e transita para Success com avatar de 2 iniciais e fila de sync oculta ao cliente', async () => {
        let resolveStats;
        getDashboardStats.mockImplementationOnce(
            () =>
                new Promise((resolve) => {
                    resolveStats = resolve;
                })
        );

        const { getByTestId, queryByTestId, getByText } = renderHome();

        // Estado 1: Loading
        await waitFor(() => {
            expect(getByTestId('home-loading-state')).toBeTruthy();
        });

        // Avatar redondo com 2 iniciais à esquerda
        expect(getByTestId('home-open-sidebar')).toBeTruthy();
        expect(getByText('BP')).toBeTruthy();

        // Fila de sincronização oculta para o cliente (AGRICULTOR) mesmo com 3 itens na outbox
        expect(queryByTestId('home-sync-pill')).toBeNull();

        resolveStats({
            saldo: 12500,
            colheitaHoje: 180,
            vendasHoje: 2400,
            plantioAtivo: 4,
            pendentes: 2,
            alertasPendentes: 0,
        });

        // Estado 2: Success
        await waitFor(() => {
            expect(getByTestId('home-leaf-card-talhoes')).toBeTruthy();
            expect(getByTestId('home-leaf-card-colheita')).toBeTruthy();
            expect(getByTestId('home-financial-shortcut')).toBeTruthy();
        });
        expect(queryByTestId('home-offline-banner')).toBeNull();
    });

    it('exibe estado Empty com foco inicial em morango e flores e alertas climáticos gerais', async () => {
        getDashboardStats.mockResolvedValueOnce({
            saldo: 0,
            colheitaHoje: 0,
            vendasHoje: 0,
            plantioAtivo: 0,
            pendentes: 0,
            alertasPendentes: 0,
        });
        mockWeatherState = {
            weather: { temp: 3, description: 'Frio intenso', rainChance: 10, windSpeed: 10, alerts: [] },
        };

        const { getByTestId, getByText } = renderHome();

        // Estado 3: Empty
        await waitFor(() => {
            expect(getByTestId('home-empty-state')).toBeTruthy();
        });
        expect(getByText(/morango ou flores/i)).toBeTruthy();
        expect(getByText(/geada, sol muito quente, chuva forte, vento/i)).toBeTruthy();
        expect(getByText('Alerta de Geada')).toBeTruthy();
    });

    it('exibe estado Error acionável com botão Tentar novamente que recupera para Success', async () => {
        getDashboardStats
            .mockRejectedValueOnce(new Error('SQLite ocupado'))
            .mockResolvedValueOnce({
                saldo: 5000,
                colheitaHoje: 50,
                vendasHoje: 900,
                plantioAtivo: 2,
                pendentes: 1,
                alertasPendentes: 0,
            });

        const { getByTestId } = renderHome();

        // Estado 4: Error acionável
        await waitFor(() => {
            expect(getByTestId('home-error-state')).toBeTruthy();
            expect(getByTestId('home-retry-button')).toBeTruthy();
        });

        fireEvent.press(getByTestId('home-retry-button'));

        await waitFor(() => {
            expect(getByTestId('home-leaf-card-talhoes')).toBeTruthy();
        });
    });

    it('exibe estado Offline amigável sem expor fila técnica de sync para o cliente', async () => {
        NetInfo.fetch.mockResolvedValueOnce({
            isConnected: false,
            isInternetReachable: false,
        });

        const { getByTestId, queryByTestId, getByText, queryByText } = renderHome();

        // Estado 5: Offline
        await waitFor(() => {
            expect(getByTestId('home-offline-banner')).toBeTruthy();
        });
        expect(getByText(/Modo Offline/i)).toBeTruthy();
        expect(queryByTestId('home-sync-pill')).toBeNull();
        expect(queryByText(/registros aguardando conexão/i)).toBeNull();
    });

    it('oculta atalho financeiro para perfil STAFF via PermissionGuard', async () => {
        mockAuthState = {
            user: { id: 'u-staff', nome: 'Carlos Campo', email: 'carlos@agrogb.com.br' },
            role: 'STAFF',
            logout: jest.fn(),
        };

        const { getByTestId, queryByTestId } = renderHome();

        await waitFor(() => {
            expect(getByTestId('home-leaf-card-talhoes')).toBeTruthy();
        });
        expect(queryByTestId('home-financial-shortcut')).toBeNull();
    });
});
