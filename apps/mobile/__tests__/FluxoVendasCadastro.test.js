import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { ThemeProvider } from '../src/theme/ThemeContext';
import ServicesSheet from '../src/components/ui/ServicesSheet';
import { ALL_SERVICES } from '../src/constants/iconMap';
import {
    registerCadastroCallback,
    consumeCadastroCallback,
    clearCadastroCallback,
} from '../src/utils/cadastroBridge';
import { deduzirEncomendasDaVenda, initDB } from '../src/database/database';

const mockSqlCalls = [];
let mockOrderRows = [];

jest.mock('expo-sqlite', () => ({
    openDatabase: jest.fn(() => ({
        transaction: jest.fn((callback, _errorCallback, successCallback) => {
            callback({
                executeSql: jest.fn((sql, params, success) => {
                    mockSqlCalls.push({ sql: String(sql), params: params || [] });
                    const upper = String(sql).toUpperCase();
                    if (upper.includes('FROM V2_ENCOMENDAS') && upper.includes('SELECT')) {
                        success?.({}, {
                            rows: {
                                length: mockOrderRows.length,
                                item: (i) => mockOrderRows[i],
                            },
                        });
                        return;
                    }
                    success?.({}, { rows: { length: 0, item: () => ({}) } });
                }),
            });
            if (typeof successCallback === 'function') {
                successCallback();
            }
        }),
    })),
}));

jest.mock('@react-navigation/native', () => ({
    useNavigation: () => ({ navigate: jest.fn(), goBack: jest.fn() }),
}));

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({ role: 'PRODUTOR', user: { id: 'u-1', nome: 'Bruno' } }),
}));

jest.mock('../src/components/BottomDock', () => () => null);

describe('Ordem 1 — Cadastro Geral, Vendas e Baixa Automática em Encomendas', () => {
    beforeEach(() => {
        mockSqlCalls.length = 0;
        mockOrderRows = [];
    });

    it('cadastroBridge entrega item criado apenas uma vez e limpa callback', () => {
        const cb = jest.fn();
        const token = registerCadastroCallback(cb);
        expect(token).toBeTruthy();

        const created = { uuid: 'prod-1', nome: 'MORANGO SAN ANDREAS' };
        expect(consumeCadastroCallback(token, created)).toBe(true);
        expect(cb).toHaveBeenCalledTimes(1);
        expect(cb).toHaveBeenCalledWith(created);

        // Segunda chamada deve ser ignorada
        expect(consumeCadastroCallback(token, created)).toBe(false);
        expect(cb).toHaveBeenCalledTimes(1);

        const token2 = registerCadastroCallback(cb);
        clearCadastroCallback(token2);
        expect(consumeCadastroCallback(token2, created)).toBe(false);
    });

    it('ALL_SERVICES e ServicesSheet exibem "Cadastro" (sem "Insumos") e expõem "Vendas"', async () => {
        const labels = ALL_SERVICES.map((s) => s.label);
        expect(labels).toContain('Cadastro');
        expect(labels).toContain('Vendas');
        expect(labels).not.toContain('Insumos');

        const { getByText, queryByText } = render(
            <ThemeProvider>
                <ServicesSheet
                    visible
                    onClose={jest.fn()}
                    onSelectScreen={jest.fn()}
                    onSelectDockTab={jest.fn()}
                />
            </ThemeProvider>
        );

        await waitFor(() => {
            expect(getByText('Cadastro')).toBeTruthy();
        });
        expect(getByText('Vendas')).toBeTruthy();
        expect(queryByText('Insumos')).toBeNull();
    });

    it('deduzirEncomendasDaVenda conclui encomenda (ex.: Selma / 5 caixas) e enfileira sync_outbox', async () => {
        await initDB();
        mockOrderRows = [
            {
                id: 'enc-selma-1',
                cliente_nome: 'SELMA',
                produto_nome: 'MORANGO',
                quantidade_restante: 5,
                status: 'PENDENTE',
            },
        ];

        const res = await deduzirEncomendasDaVenda({
            cliente: 'Selma',
            produto: 'Morango',
            quantidade: 5,
            nowIso: '2026-12-31T18:00:00.000Z',
        });

        expect(res).toEqual({ totalDescontado: 5, encomendasAtualizadas: 1 });
        expect(mockSqlCalls).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    sql: expect.stringContaining('UPDATE v2_encomendas SET quantidade_restante = ?, status = ?'),
                    params: [0, 'CONCLUIDA', '2026-12-31T18:00:00.000Z', 'enc-selma-1'],
                }),
                expect.objectContaining({
                    sql: expect.stringContaining('INSERT INTO sync_outbox'),
                }),
            ])
        );
    });

    it('deduzirEncomendasDaVenda marca encomenda como PARCIAL quando venda é menor que saldo restante', async () => {
        await initDB();
        mockOrderRows = [
            {
                id: 'enc-selma-2',
                cliente_nome: 'SELMA',
                produto_nome: 'MORANGO',
                quantidade_restante: 5,
                status: 'PENDENTE',
            },
        ];

        const res = await deduzirEncomendasDaVenda({
            orderId: 'enc-selma-2',
            cliente: 'SELMA',
            produto: 'MORANGO',
            quantidade: 2,
            nowIso: '2026-12-31T18:00:00.000Z',
        });

        expect(res).toEqual({ totalDescontado: 2, encomendasAtualizadas: 1 });
        expect(mockSqlCalls).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    sql: expect.stringContaining('UPDATE v2_encomendas SET quantidade_restante = ?, status = ?'),
                    params: [3, 'PARCIAL', '2026-12-31T18:00:00.000Z', 'enc-selma-2'],
                }),
            ])
        );
    });
});
