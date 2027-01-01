import React from 'react';
import { AppState, Text } from 'react-native';
import { render, waitFor, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as LocalAuthentication from 'expo-local-authentication';

import {
    AuthProvider,
    useAuth,
    normalizeAuthRole,
    resolveSupabaseStorageKey,
} from '../src/context/AuthContext';
import { AuthService } from '../src/services/authService';
import { getSupabase } from '../src/services/supabase';
import { SecureStoreAdapter } from '../src/services/supabaseClient';
import { BIOMETRIC_LOCK_ENABLED_KEY } from '../src/services/BiometricService';

jest.setTimeout(15000);

// Mock enxuto do ThemeContext para BiometricLockScreen
jest.mock('../src/theme/ThemeContext', () => ({
    useTheme: () => ({
        colors: {
            background: '#F8FAFC',
            surface: '#FFFFFF',
            border: '#E2E8F0',
            primary: '#15803D',
            textPrimary: '#0F172A',
            textSecondary: '#475569',
            danger: '#DC2626',
            dangerBg: '#FEF2F2',
            dangerBorder: '#FECACA',
        },
    }),
}));

// Mock do createStackNavigator para renderizar a primeira tela ativa de cada stack sem depender de gestos nativos
jest.mock('@react-navigation/stack', () => {
    const ReactLib = require('react');
    return {
        createStackNavigator: () => ({
            Navigator: ({ children, initialRouteName }) => {
                const screens = ReactLib.Children.toArray(children).filter(Boolean);
                const selected =
                    (initialRouteName &&
                        screens.find((child) => child?.props?.name === initialRouteName)) ||
                    screens[0];
                if (!selected) return null;
                const ScreenComponent = selected.props.component;
                return ReactLib.createElement(ScreenComponent, {
                    route: { name: selected.props.name },
                    navigation: { navigate: jest.fn(), replace: jest.fn(), goBack: jest.fn() },
                });
            },
            Screen: () => null,
        }),
    };
});

// Mock das telas folha do RootNavigator (preservando BiometricLockScreen real)
jest.mock('../src/screens/SplashScreen', () => {
    const ReactLib = require('react');
    const { Text: RNText } = require('react-native');
    return function MockSplashScreen({ onFinish }) {
        ReactLib.useEffect(() => {
            onFinish?.();
        }, [onFinish]);
        return ReactLib.createElement(RNText, { testID: 'screen-splash' }, 'SPLASH');
    };
});

const createScreenMock = (testID, label) => {
    const ReactLib = require('react');
    const { Text: RNText } = require('react-native');
    return function MockScreen() {
        return ReactLib.createElement(RNText, { testID }, label);
    };
};

jest.mock('../src/screens/WelcomeScreen', () => createScreenMock('screen-welcome', 'WELCOME_SCREEN'));
jest.mock('../src/screens/LoginScreen', () => createScreenMock('screen-login', 'LOGIN_SCREEN'));
jest.mock('../src/screens/RegisterScreen', () => createScreenMock('screen-register', 'REGISTER'));
jest.mock('../src/screens/ForgotPasswordScreen', () => createScreenMock('screen-forgot', 'FORGOT'));
jest.mock('../src/screens/RecoverScreen', () => createScreenMock('screen-recover', 'RECOVER'));
jest.mock('../src/screens/ResetPasswordScreen', () => createScreenMock('screen-reset', 'RESET'));
jest.mock('../src/screens/VerifyCodeScreen', () => createScreenMock('screen-verify', 'VERIFY'));
jest.mock('../src/screens/OnboardingProfileScreen', () =>
    createScreenMock('screen-onboarding', 'ONBOARDING_SCREEN')
);
jest.mock('../src/screens/HomeScreen', () => {
    const ReactLib = require('react');
    const { View: RNView, Text: RNText, TouchableOpacity: RNTouchable } = require('react-native');
    const { useAuth: useAuthHook } = require('../src/context/AuthContext');
    return function MockHomeScreen() {
        const { role, logout } = useAuthHook();
        return ReactLib.createElement(
            RNView,
            { testID: 'screen-home' },
            ReactLib.createElement(RNText, { testID: 'home-role' }, String(role)),
            ReactLib.createElement(
                RNTouchable,
                { testID: 'home-logout-btn', onPress: logout },
                ReactLib.createElement(RNText, null, 'Sair')
            )
        );
    };
});

// Telas secundárias importadas por RootNavigator
const secondaryScreens = [
    '../src/screens/ProfileScreen',
    '../src/screens/SettingsScreen',
    '../src/screens/SyncScreen',
    '../src/screens/FinanceiroDashboardScreen',
    '../src/screens/FinanceiroLancamentosScreen',
    '../src/screens/CentroCustosScreen',
    '../src/screens/ColheitaScreen',
    '../src/screens/VendasScreen',
    '../src/screens/EstoqueScreen',
    '../src/screens/ComprasScreen',
    '../src/screens/PlantioScreen',
    '../src/screens/CustosScreen',
    '../src/screens/DescarteScreen',
    '../src/screens/CadastroScreen',
    '../src/screens/ClientesScreen',
    '../src/screens/CulturasScreen',
    '../src/screens/RelatoriosScreen',
    '../src/screens/UsuariosScreen',
    '../src/screens/MonitoramentoScreen',
    '../src/screens/OcrScreen',
    '../src/screens/ScannerScreen',
    '../src/screens/CadernoCampoScreen',
    '../src/screens/FrotaScreen',
    '../src/screens/AdubacaoListScreen',
    '../src/screens/AdubacaoFormScreen',
    '../src/screens/AdubacaoDetailScreen',
    '../src/screens/TalhoesScreen',
    '../src/screens/FornecedoresScreen',
    '../src/screens/IrrigacaoScreen',
    '../src/screens/FertirrigacaoScreen',
    '../src/screens/AplicacoesScreen',
    '../src/screens/EquipesScreen',
    '../src/screens/BIRelatoriosAvancadosScreen',
    '../src/screens/PlanoAdubacaoScreen',
    '../src/screens/RecipeFormScreen',
    '../src/screens/EncomendasScreen',
    '../src/screens/NovaEncomendaScreen',
    '../src/screens/IntelligenceScreen',
    '../src/screens/AuditScreen',
    '../src/screens/AgronomistLinkScreen',
    '../src/screens/CreateRecommendationScreen',
    '../src/screens/RecommendationsListScreen',
];
secondaryScreens.forEach((modPath) => {
    jest.doMock(modPath, () => createScreenMock(`mock-${modPath}`, 'MOCK'));
});

const RootNavigator = require('../src/navigation/RootNavigator').default;

jest.mock('@react-native-async-storage/async-storage', () => ({
    getItem: jest.fn(() => Promise.resolve(null)),
    setItem: jest.fn(() => Promise.resolve()),
    removeItem: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(() => Promise.resolve(null)),
    setItemAsync: jest.fn(() => Promise.resolve()),
    deleteItemAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-local-authentication', () => ({
    hasHardwareAsync: jest.fn(() => Promise.resolve(true)),
    isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
    supportedAuthenticationTypesAsync: jest.fn(() => Promise.resolve([1])),
    authenticateAsync: jest.fn(() => Promise.resolve({ success: true })),
}));

jest.mock('../src/services/authService', () => ({
    AuthService: {
        logout: jest.fn(() => Promise.resolve(true)),
    },
}));

const mockGetSession = jest.fn();
const mockSupabaseClient = {
    supabaseUrl: 'https://projteste123.supabase.co',
    auth: {
        storageKey: 'sb-projteste123-auth-token',
        getSession: mockGetSession,
        signOut: jest.fn(() => Promise.resolve()),
    },
};

jest.mock('../src/services/supabase', () => ({
    getSupabase: jest.fn(() => mockSupabaseClient),
}));

jest.mock('../src/services/supabaseClient', () => ({
    SecureStoreAdapter: {
        getItem: jest.fn(() => Promise.resolve(null)),
        setItem: jest.fn(() => Promise.resolve()),
        removeItem: jest.fn(() => Promise.resolve()),
    },
}));

function buildSession(role, extra = {}) {
    return {
        expires_at: Math.floor(Date.now() / 1000) + 3600,
        user: {
            id: extra.id || 'user-123',
            email: extra.email || 'produtor@agrogb.com.br',
            app_metadata: { role },
            user_metadata: {
                nome_completo: extra.nome || 'PRODUTOR TESTE',
                role,
            },
        },
        ...extra,
    };
}

describe('Fluxo de Entrada Completo (AuthContext + RootNavigator + Biometria)', () => {
    let appStateListener = null;

    beforeEach(() => {
        jest.clearAllMocks();
        appStateListener = null;
        mockGetSession.mockResolvedValue({ data: { session: null } });
        SecureStoreAdapter.getItem.mockResolvedValue(null);
        SecureStore.getItemAsync.mockResolvedValue(null);
        LocalAuthentication.hasHardwareAsync.mockResolvedValue(true);
        LocalAuthentication.isEnrolledAsync.mockResolvedValue(true);
        LocalAuthentication.authenticateAsync.mockResolvedValue({ success: true });
        getSupabase.mockReturnValue(mockSupabaseClient);

        jest.spyOn(AppState, 'addEventListener').mockImplementation((event, cb) => {
            if (event === 'change') {
                appStateListener = cb;
            }
            return { remove: jest.fn() };
        });
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('normaliza roles canônicas e deriva storageKey dinamicamente sem hardcode', () => {
        expect(normalizeAuthRole('CLIENTE')).toBe('AGRICULTOR');
        expect(normalizeAuthRole('produtor')).toBe('AGRICULTOR');
        expect(normalizeAuthRole('adm')).toBe('ADMIN');
        expect(normalizeAuthRole('AGRÔNOMO')).toBe('AGRONOMO');
        expect(normalizeAuthRole('PENDENTE_AGRONOMO')).toBe('PENDENTE_AGRONOMO');
        expect(normalizeAuthRole('')).toBe('PENDENTE');
        expect(normalizeAuthRole(null)).toBe('PENDENTE');

        expect(resolveSupabaseStorageKey(mockSupabaseClient)).toBe('sb-projteste123-auth-token');
        expect(
            resolveSupabaseStorageKey({ supabaseUrl: 'https://outroproj.supabase.co', auth: {} })
        ).toBe('sb-outroproj-auth-token');
    });

    it('redireciona usuário não autenticado para Welcome', async () => {
        const { getByTestId } = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(getByTestId('screen-welcome')).toBeTruthy();
        });
    });

    it('bloqueia PENDENTE e PENDENTE_AGRONOMO da Home, direcionando ambos para OnboardingProfile', async () => {
        mockGetSession.mockResolvedValueOnce({
            data: { session: buildSession('PENDENTE') },
        });

        const firstRender = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(firstRender.getByTestId('screen-onboarding')).toBeTruthy();
        });
        firstRender.unmount();

        mockGetSession.mockResolvedValueOnce({
            data: { session: buildSession('PENDENTE_AGRONOMO') },
        });

        const secondRender = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(secondRender.getByTestId('screen-onboarding')).toBeTruthy();
        });
    });

    it('normaliza role legada CLIENTE para AGRICULTOR e libera Home', async () => {
        mockGetSession.mockResolvedValueOnce({
            data: { session: buildSession('CLIENTE') },
        });

        const { getByTestId } = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(getByTestId('screen-home')).toBeTruthy();
            expect(getByTestId('home-role').props.children).toBe('AGRICULTOR');
        });
    });

    it('deduplica chamadas concorrentes de loadSession via mutex', async () => {
        let resolveSession;
        mockGetSession.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolveSession = resolve;
                })
        );

        let authRef;
        function Probe() {
            authRef = useAuth();
            return <Text testID="probe-ready">OK</Text>;
        }

        render(
            <AuthProvider>
                <Probe />
            </AuthProvider>
        );

        // Dispara duas chamadas extras enquanto o boot ainda está pendente
        const p1 = authRef.loadSession();
        const p2 = authRef.loadSession();

        await act(async () => {
            resolveSession({ data: { session: buildSession('AGRONOMO') } });
            await Promise.all([p1, p2]);
        });

        expect(mockGetSession).toHaveBeenCalledTimes(1);
    });

    it('garante limpeza de AsyncStorage e biometria no logout e retorna para Welcome', async () => {
        mockGetSession.mockResolvedValueOnce({
            data: { session: buildSession('AGRICULTOR') },
        });

        const { getByTestId } = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(getByTestId('screen-home')).toBeTruthy();
        });

        await act(async () => {
            fireEvent.press(getByTestId('home-logout-btn'));
        });

        await waitFor(() => {
            expect(getByTestId('screen-welcome')).toBeTruthy();
        });

        expect(AsyncStorage.removeItem).toHaveBeenCalledWith('user_session');
        expect(AuthService.logout).toHaveBeenCalled();
    });

    it('bloqueia sessão offline expirada (TTL fail-closed) e aceita sessão offline dentro do TTL', async () => {
        // 1. Offline expirada há 10 dias (> 7 dias para AGRICULTOR)
        const expiredOffline = buildSession('AGRICULTOR', {
            expires_at: Math.floor(Date.now() / 1000) - 10 * 24 * 60 * 60,
        });
        SecureStoreAdapter.getItem.mockResolvedValueOnce(JSON.stringify(expiredOffline));

        const expiredRender = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(expiredRender.getByTestId('screen-welcome')).toBeTruthy();
        });
        expect(SecureStoreAdapter.getItem).toHaveBeenCalledWith('sb-projteste123-auth-token');
        expiredRender.unmount();

        // 2. Offline válida há 2 dias (<= 7 dias para AGRICULTOR)
        const validOffline = buildSession('AGRICULTOR', {
            expires_at: Math.floor(Date.now() / 1000) - 2 * 24 * 60 * 60,
        });
        SecureStoreAdapter.getItem.mockResolvedValueOnce(JSON.stringify(validOffline));

        const validRender = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(validRender.getByTestId('screen-home')).toBeTruthy();
        });
    });

    it('revalida sessão ao retornar do background via AppState', async () => {
        mockGetSession.mockResolvedValue({
            data: { session: buildSession('AGRICULTOR') },
        });

        const { getByTestId } = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(getByTestId('screen-home')).toBeTruthy();
        });

        expect(mockGetSession).toHaveBeenCalledTimes(1);

        await act(async () => {
            appStateListener?.('background');
            appStateListener?.('active');
        });

        await waitFor(() => {
            expect(mockGetSession).toHaveBeenCalledTimes(2);
        });
    });

    it('exibe BiometricLockScreen quando biometria está ativa e libera Home após autenticação', async () => {
        mockGetSession.mockResolvedValueOnce({
            data: { session: buildSession('AGRICULTOR', { nome: 'JOAO PRODUTOR' }) },
        });
        SecureStore.getItemAsync.mockImplementation((key) =>
            Promise.resolve(key === BIOMETRIC_LOCK_ENABLED_KEY ? 'true' : null)
        );
        // Primeira tentativa (auto-prompt) cancelada; segunda tentativa (clique) aprovada
        LocalAuthentication.authenticateAsync
            .mockResolvedValueOnce({ success: false, error: 'user_cancel' })
            .mockResolvedValueOnce({ success: true });

        const { getByTestId } = render(
            <AuthProvider>
                <RootNavigator />
            </AuthProvider>
        );

        await waitFor(() => {
            expect(getByTestId('biometric-lock-screen')).toBeTruthy();
            expect(getByTestId('biometric-error-box')).toBeTruthy();
        });

        await act(async () => {
            fireEvent.press(getByTestId('biometric-unlock-button'));
        });

        await waitFor(() => {
            expect(getByTestId('screen-home')).toBeTruthy();
        });
    });
});
