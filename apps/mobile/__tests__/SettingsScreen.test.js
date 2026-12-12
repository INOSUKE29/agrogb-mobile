import React from 'react';
import { Alert } from 'react-native';
import { render, waitFor, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import * as FileSystem from 'expo-file-system';

import SettingsScreen from '../src/screens/SettingsScreen';
import { ThemeProvider } from '../src/theme/ThemeContext';
import { ErrorService } from '../src/services/ErrorService';
import { pushLocalChanges, pullServerChanges } from '../src/services/SyncService';

jest.setTimeout(15000);

const mockLogout = jest.fn(() => Promise.resolve());

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({
        logout: mockLogout,
    }),
}));

jest.mock('@react-navigation/native', () => {
    const ReactLib = require('react');
    return {
        useFocusEffect: (cb) => {
            ReactLib.useEffect(() => cb(), [cb]);
        },
    };
});

jest.mock('../src/services/authService', () => ({
    AuthService: {
        checkSession: jest.fn(() =>
            Promise.resolve({
                userId: 'u-1',
                email: 'produtor@agrogb.com.br',
                usuario: 'produtor',
                nivel: 'USUARIO',
            })
        ),
    },
}));

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn((sql) => {
        if (String(sql).includes('FROM usuarios')) {
            return Promise.resolve({
                rows: {
                    length: 1,
                    item: () => ({
                        nome_completo: 'Bruno Produtor',
                        email: 'produtor@agrogb.com.br',
                        avatar: null,
                    }),
                },
            });
        }
        if (String(sql).includes('FROM v2_fazendas')) {
            return Promise.resolve({
                rows: { length: 1, item: () => ({ nome: 'Sítio Morango Verde' }) },
            });
        }
        if (String(sql).includes('COUNT(*)')) {
            return Promise.resolve({ rows: { length: 1, item: () => ({ c: 0 }) } });
        }
        return Promise.resolve({ rows: { length: 0, item: () => ({}) } });
    }),
    getAppSettings: jest.fn(() =>
        Promise.resolve({
            theme_mode: 'light',
            unidade_padrao: 'kg',
            safra_ativa: '2025/26',
        })
    ),
    updateAppSetting: jest.fn(() => Promise.resolve()),
}));

jest.mock('../src/services/SyncService', () => ({
    pushLocalChanges: jest.fn(() => Promise.resolve({ pushed: 2 })),
    pullServerChanges: jest.fn(() => Promise.resolve({ pulled: 5 })),
}));

jest.mock('../src/services/storageHelper', () => ({
    StorageHelper: {
        get: jest.fn(() => Promise.resolve(null)),
        remove: jest.fn(() => Promise.resolve()),
    },
}));

jest.mock('../src/components/ui/Toast', () => ({
    showToast: jest.fn(),
}));

jest.mock('../src/services/ExportService', () => ({
    ExportService: {
        exportToPDF: jest.fn(() => Promise.resolve()),
        exportToExcel: jest.fn(() => Promise.resolve()),
    },
}));

jest.mock('expo-local-authentication', () => ({
    hasHardwareAsync: jest.fn(() => Promise.resolve(true)),
    isEnrolledAsync: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('expo-secure-store', () => ({
    getItemAsync: jest.fn(() => Promise.resolve(null)),
    deleteItemAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-print', () => ({
    printToFileAsync: jest.fn(() => Promise.resolve({ uri: 'file:///cache/raw-error.pdf' })),
}));

jest.mock('expo-sharing', () => ({
    isAvailableAsync: jest.fn(() => Promise.resolve(true)),
    shareAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-file-system', () => ({
    cacheDirectory: 'file:///cache/',
    copyAsync: jest.fn(() => Promise.resolve()),
}));

jest.mock('expo-constants', () => ({
    expoConfig: { version: '1.2.1' },
}));

function renderSettings() {
    const navigation = {
        goBack: jest.fn(),
        navigate: jest.fn(),
    };
    const utils = render(
        <ThemeProvider>
            <SettingsScreen navigation={navigation} />
        </ThemeProvider>
    );
    return { ...utils, navigation };
}

describe('SettingsScreen & ErrorService PDF (Etapa 3 — Configurações, Sync e Logout Seguro)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        global.fetch = jest.fn(() => Promise.resolve({ ok: true, status: 200 }));
        jest.spyOn(AsyncStorage, 'getItem').mockResolvedValue(null);
        jest.spyOn(AsyncStorage, 'setItem').mockResolvedValue();
        jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('carrega perfil/preferências e alterna a escala de fonte com persistência no AsyncStorage', async () => {
        const { getByText } = renderSettings();

        await waitFor(() => {
            expect(getByText('Bruno Produtor')).toBeTruthy();
            expect(getByText('Tamanho da Fonte')).toBeTruthy();
            expect(getByText('Normal')).toBeTruthy();
        });

        await act(async () => {
            fireEvent.press(getByText('Tamanho da Fonte'));
        });

        await waitFor(() => {
            expect(getByText('Grande')).toBeTruthy();
        });
        expect(AsyncStorage.setItem).toHaveBeenCalledWith('@agrogb_font_scale', 'large');
    });

    it('aciona sincronização manual offline -> online (push + pull)', async () => {
        const { getByText } = renderSettings();

        await waitFor(() => {
            expect(getByText('Sincronizar Agora')).toBeTruthy();
        });

        await act(async () => {
            fireEvent.press(getByText('Sincronizar Agora'));
        });

        await waitFor(() => {
            expect(pushLocalChanges).toHaveBeenCalledTimes(1);
            expect(pullServerChanges).toHaveBeenCalledTimes(1);
        });
    });

    it('exige confirmação antes do logout seguro e chama AuthContext.logout ao confirmar', async () => {
        const { getByText } = renderSettings();

        await waitFor(() => {
            expect(getByText('Sair da Conta')).toBeTruthy();
        });

        await act(async () => {
            fireEvent.press(getByText('Sair da Conta'));
        });

        await waitFor(() => {
            expect(Alert.alert).toHaveBeenCalledWith(
                'Sair',
                'Deseja encerrar a sessão?',
                expect.any(Array)
            );
        });
        expect(mockLogout).not.toHaveBeenCalled();

        // Simula confirmação em "SAIR AGORA"
        const buttons = Alert.alert.mock.calls[0][2];
        const confirmBtn = buttons.find((b) => b.text === 'SAIR AGORA');
        await act(async () => {
            await confirmBtn.onPress();
        });

        expect(mockLogout).toHaveBeenCalledTimes(1);
    });

    it('alerta quando há registros pendentes na sync_outbox antes do logout (Fatia 1)', async () => {
        const { executeQuery } = require('../src/database/database');
        executeQuery.mockImplementation((sql) => {
            if (String(sql).includes('FROM sync_outbox')) {
                return Promise.resolve({ rows: { length: 1, item: () => ({ c: 3 }) } });
            }
            if (String(sql).includes('FROM usuarios')) {
                return Promise.resolve({
                    rows: {
                        length: 1,
                        item: () => ({
                            nome_completo: 'Bruno Produtor',
                            email: 'produtor@agrogb.com.br',
                            avatar: null,
                        }),
                    },
                });
            }
            if (String(sql).includes('COUNT(*)')) {
                return Promise.resolve({ rows: { length: 1, item: () => ({ c: 0 }) } });
            }
            return Promise.resolve({ rows: { length: 0, item: () => ({}) } });
        });

        const { getByText } = renderSettings();

        await waitFor(() => {
            expect(getByText('Sair da Conta')).toBeTruthy();
        });

        await act(async () => {
            fireEvent.press(getByText('Sair da Conta'));
        });

        await waitFor(() => {
            expect(Alert.alert).toHaveBeenCalledWith(
                'Dados pendentes offline',
                expect.stringContaining('3 registro(s)'),
                expect.any(Array)
            );
        });
        expect(mockLogout).not.toHaveBeenCalled();

        const buttons = Alert.alert.mock.calls[0][2];
        const discardBtn = buttons.find((b) => b.text === 'SAIR E DESCARTAR');
        await act(async () => {
            await discardBtn.onPress();
        });

        expect(mockLogout).toHaveBeenCalledTimes(1);
    });

    it('gera e compartilha relatório de erro em PDF via ErrorService.generateErrorPdfReport', async () => {
        const sampleError = new Error('Falha simulada na sincronização');
        sampleError.stack = 'Error: Falha simulada\n  at SyncWorker.js:120:10';

        await ErrorService.generateErrorPdfReport(sampleError, '\n    in SettingsScreen');

        expect(Print.printToFileAsync).toHaveBeenCalledWith(
            expect.objectContaining({
                html: expect.stringContaining('Falha simulada na sincronização'),
            })
        );
        expect(FileSystem.copyAsync).toHaveBeenCalled();
        expect(Sharing.shareAsync).toHaveBeenCalledWith(
            expect.stringMatching(/Relatorio_Erro_AgroGB_.*\.pdf$/),
            expect.objectContaining({ mimeType: 'application/pdf' })
        );
    });
});
