import React from 'react';
import fs from 'fs';
import path from 'path';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import WelcomeScreen from '../src/screens/WelcomeScreen';
import { ThemeProvider } from '../src/theme/ThemeContext';

jest.mock('../src/database/database', () => ({
    getAppSettings: jest.fn(() => Promise.resolve({})),
    updateAppSetting: jest.fn(() => Promise.resolve()),
}));

const MOBILE_ROOT = path.resolve(__dirname, '..');
const readMobile = (rel) => fs.readFileSync(path.join(MOBILE_ROOT, rel), 'utf8');

describe('Logos Oficiais e Tela Welcome (1ª Tela)', () => {
    it('renderiza WelcomeScreen com logo completa e navega para Login e Register', async () => {
        const navigation = { navigate: jest.fn() };
        const { getByTestId, getByText } = render(
            <ThemeProvider>
                <WelcomeScreen navigation={navigation} />
            </ThemeProvider>
        );

        await waitFor(() => {
            expect(getByTestId('welcome-official-logo')).toBeTruthy();
        });
        expect(getByText('Sua propriedade\nna palma da mão')).toBeTruthy();
        expect(getByText('Acessar minha conta')).toBeTruthy();
        expect(getByText('Criar nova conta')).toBeTruthy();
        expect(getByText('Operação offline segura')).toBeTruthy();

        fireEvent.press(getByTestId('welcome-login-button'));
        expect(navigation.navigate).toHaveBeenCalledWith('Login');

        fireEvent.press(getByTestId('welcome-register-button'));
        expect(navigation.navigate).toHaveBeenCalledWith('Register');
    });

    it('usa a logo correta em cada tela (completa na Welcome, nome no Login, símbolo sem texto na Home)', () => {
        const welcomeSrc = readMobile('src/screens/WelcomeScreen.js');
        expect(welcomeSrc).toContain('logo_agrogb_oficial.png');

        const loginSrc = readMobile('src/screens/LoginScreen.js');
        expect(loginSrc).toContain('logo_agrogb_nome.png');
        expect(loginSrc).not.toContain('logo_agrogb_oficial.png');

        const homeSrc = readMobile('src/screens/HomeAgricultorScreen.js');
        expect(homeSrc).toContain('logo_agrogb_simbolo.png');
        expect(homeSrc).toContain('home-brand-symbol');
        expect(homeSrc).not.toContain('name="leaf"');
    });

    it('registra Welcome antes de Login em App.js e RootNavigator.js', () => {
        const appSrc = readMobile('App.js');
        expect(appSrc.indexOf('name="Welcome"')).toBeGreaterThan(-1);
        expect(appSrc.indexOf('name="Welcome"')).toBeLessThan(appSrc.indexOf('name="Login"'));

        const rootSrc = readMobile('src/navigation/RootNavigator.js');
        expect(rootSrc.indexOf('name="Welcome"')).toBeGreaterThan(-1);
        expect(rootSrc.indexOf('name="Welcome"')).toBeLessThan(rootSrc.indexOf('name="Login"'));
    });

    it('confirma que os 3 arquivos de logo existem em apps/mobile/assets', () => {
        expect(fs.existsSync(path.join(MOBILE_ROOT, 'assets', 'logo_agrogb_oficial.png'))).toBe(true);
        expect(fs.existsSync(path.join(MOBILE_ROOT, 'assets', 'logo_agrogb_nome.png'))).toBe(true);
        expect(fs.existsSync(path.join(MOBILE_ROOT, 'assets', 'logo_agrogb_simbolo.png'))).toBe(true);
    });
});
