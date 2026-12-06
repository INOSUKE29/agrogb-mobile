import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import NetInfo from '@react-native-community/netinfo';
import LoginScreen from '../src/screens/LoginScreen';
import { ThemeProvider } from '../src/theme/ThemeContext';
import { AuthService } from '../src/services/authService';
import { executeQuery } from '../src/database/database';

const mockLogin = jest.fn(() => Promise.resolve());
const mockLoadSession = jest.fn(() => Promise.resolve());

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({
        login: mockLogin,
        loadSession: mockLoadSession,
    }),
}));

jest.mock('../src/services/authService', () => ({
    AuthService: {
        loginWithEmail: jest.fn(),
    },
}));

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(() => Promise.resolve({ rows: { length: 0, item: () => ({}) } })),
    getAppSettings: jest.fn(() => Promise.resolve({})),
    updateAppSetting: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-local-authentication', () => ({
    hasHardwareAsync: jest.fn(() => Promise.resolve(false)),
    isEnrolledAsync: jest.fn(() => Promise.resolve(false)),
    authenticateAsync: jest.fn(() => Promise.resolve({ success: false })),
}));

jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(() => Promise.resolve(null)),
    setItemAsync: jest.fn(() => Promise.resolve()),
    deleteItemAsync: jest.fn(() => Promise.resolve()),
    WHEN_UNLOCKED_THIS_DEVICE_ONLY: 1,
}));

function renderLogin(navigationOverrides = {}) {
    const navigation = {
        navigate: jest.fn(),
        replace: jest.fn(),
        ...navigationOverrides,
    };

    const utils = render(
        <ThemeProvider>
            <LoginScreen navigation={navigation} />
        </ThemeProvider>
    );

    return { ...utils, navigation };
}

jest.setTimeout(15000);

describe('LoginScreen (T01 — SolarLightTheme)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.spyOn(NetInfo, 'fetch').mockResolvedValue({
            isConnected: true,
            isInternetReachable: true,
            type: 'wifi',
        });
    });

    it('renders official logo, high-contrast card, offline trust badge, and footer without duplicating AgroGB text', async () => {
        const { getByTestId, getByText, queryByText } = renderLogin();

        await waitFor(() => {
            expect(getByTestId('login-official-logo')).toBeTruthy();
        });

        expect(queryByText('AgroGB')).toBeNull();
        expect(getByText('Bem-vindo de volta!')).toBeTruthy();
        expect(getByText('Faça login para continuar')).toBeTruthy();
        expect(getByText('E-mail')).toBeTruthy();
        expect(getByText('Senha')).toBeTruthy();
        expect(getByText('Lembrar acesso')).toBeTruthy();
        expect(getByText('Esqueci minha senha')).toBeTruthy();
        expect(getByText('Entrar')).toBeTruthy();
        expect(getByText('Criar conta')).toBeTruthy();
        expect(getByText('Seus dados ficam salvos offline e sincronizam com segurança')).toBeTruthy();
        expect(getByText('Gestão inteligente para o campo')).toBeTruthy();
        expect(getByText('v1.0.0 Beta')).toBeTruthy();
    });

    it('validates non-invasively only on blur/submit and toggles password visibility', async () => {
        const { getByTestId, queryByText, getByText } = renderLogin();

        await waitFor(() => {
            expect(getByTestId('login-email-input')).toBeTruthy();
        });

        const emailInput = getByTestId('login-email-input');
        const passwordInput = getByTestId('login-password-input');

        // Digitação não dispara erro invasivo em onChangeText
        fireEvent.changeText(emailInput, '  invalido@  ');
        expect(queryByText(/Formato de e-mail inválido/i)).toBeNull();

        // Blur sanitiza (.trim()) e valida
        fireEvent(emailInput, 'blur');
        expect(getByText(/Formato de e-mail inválido/i)).toBeTruthy();
        expect(emailInput.props.value).toBe('invalido@');

        // Toggle de olho alterna secureTextEntry
        expect(passwordInput.props.secureTextEntry).toBe(true);
        fireEvent.press(getByTestId('login-toggle-password'));
        expect(passwordInput.props.secureTextEntry).toBe(false);
        fireEvent.press(getByTestId('login-toggle-password'));
        expect(passwordInput.props.secureTextEntry).toBe(true);
    });

    it('authenticates with trimmed email, stores NULL local password, and blocks double submit', async () => {
        let resolveAuth;
        AuthService.loginWithEmail.mockImplementation(
            () =>
                new Promise((resolve) => {
                    resolveAuth = resolve;
                })
        );

        const { getByTestId } = renderLogin();

        await waitFor(() => {
            expect(getByTestId('login-email-input')).toBeTruthy();
        });

        fireEvent.changeText(getByTestId('login-email-input'), '  Produtor@AgroGB.com  ');
        fireEvent.changeText(getByTestId('login-password-input'), 'SenhaForte123');

        const submitBtn = getByTestId('login-submit-button');
        fireEvent.press(submitBtn);
        // Segundo clique imediato deve ser ignorado pela trava de loading
        fireEvent.press(submitBtn);

        await waitFor(() => {
            expect(AuthService.loginWithEmail).toHaveBeenCalledTimes(1);
        });
        expect(AuthService.loginWithEmail).toHaveBeenCalledWith('produtor@agrogb.com', 'SenhaForte123');

        resolveAuth({
            success: true,
            session: {
                id: 'uuid-prod-1',
                email: 'produtor@agrogb.com',
                usuario: 'produtor',
                nome_completo: 'Bruno Produtor',
                role: 'CLIENTE',
                token: 'jwt-token-xyz',
            },
        });

        await waitFor(() => {
            expect(mockLogin).toHaveBeenCalledWith(
                expect.objectContaining({
                    id: 'uuid-prod-1',
                    email: 'produtor@agrogb.com',
                    role: 'CLIENTE',
                })
            );
        });
        expect(mockLogin.mock.calls[0][0].token).toBeUndefined();

        await waitFor(() => {
            const insertOrUpdateCall = executeQuery.mock.calls.find(([sql]) =>
                /INSERT INTO usuarios|UPDATE usuarios/i.test(sql)
            );
            expect(insertOrUpdateCall).toBeDefined();
            expect(insertOrUpdateCall[0]).toMatch(/NULL/i);
            expect(JSON.stringify(insertOrUpdateCall[1])).not.toContain('SenhaForte123');
        });
    });

    it('displays actionable offline feedback when device has no internet connection', async () => {
        NetInfo.fetch.mockResolvedValueOnce({
            isConnected: false,
            isInternetReachable: false,
            type: 'none',
        });

        const { getByTestId, getByText } = renderLogin();

        await waitFor(() => {
            expect(getByTestId('login-email-input')).toBeTruthy();
        });

        fireEvent.changeText(getByTestId('login-email-input'), 'produtor@agrogb.com');
        fireEvent.changeText(getByTestId('login-password-input'), 'SenhaForte123');
        fireEvent.press(getByTestId('login-submit-button'));

        await waitFor(() => {
            expect(getByText('Sem conexão com a internet')).toBeTruthy();
        });
        expect(AuthService.loginWithEmail).not.toHaveBeenCalled();
    });

    it('navigates to Register and ForgotPassword routes', async () => {
        const { getByTestId, navigation } = renderLogin();

        await waitFor(() => {
            expect(getByTestId('login-register-button')).toBeTruthy();
        });

        fireEvent.press(getByTestId('login-register-button'));
        expect(navigation.navigate).toHaveBeenCalledWith('Register');

        fireEvent.press(getByTestId('login-forgot-password-link'));
        expect(navigation.navigate).toHaveBeenCalledWith('ForgotPassword');
    });
});
