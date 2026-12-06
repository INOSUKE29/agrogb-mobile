import React from 'react';
import { render, waitFor } from '@testing-library/react-native';
import { isFinancialTable, TABLE_NAMES } from '@agrogb/types';

import { FinanceService } from '../src/services/FinanceService';
import { PermissionService } from '../src/services/PermissionService';
import FinanceiroDashboardScreen from '../src/screens/FinanceiroDashboardScreen';
import { executeQuery } from '../src/database/database';

jest.setTimeout(15000);

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(),
}));

jest.mock('../src/theme/ThemeContext', () => ({
    useTheme: () => ({
        theme: {
            theme_mode: 'light',
            colors: {
                bg: '#F8FAFC',
                card: '#FFFFFF',
                primary: '#15803D',
                text: '#0F172A',
                textMuted: '#64748B',
            },
        },
    }),
}));

jest.mock('../src/services/ExportService', () => ({
    ExportService: {
        exportToExcel: jest.fn(() => Promise.resolve()),
    },
}));

jest.mock('react-native-chart-kit', () => ({
    LineChart: () => null,
}));

describe('Operacional e Financeiro (Etapa 5 — DRE Determinístico, Fluxo de Caixa, RBAC e SQLite)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('calcula DRE de forma determinística (receitas, margem bruta, lucro líquido e % margem)', async () => {
        executeQuery
            .mockResolvedValueOnce({ rows: { length: 1, item: () => ({ total: 8000 }) } }) // vendas
            .mockResolvedValueOnce({ rows: { length: 1, item: () => ({ total: 2000 }) } }) // receber pago
            .mockResolvedValueOnce({ rows: { length: 1, item: () => ({ total: 3000 }) } }) // compras
            .mockResolvedValueOnce({ rows: { length: 1, item: () => ({ total: 1000 }) } }) // pagar pago
            .mockResolvedValueOnce({ rows: { length: 1, item: () => ({ total: 1500 }) } }); // custos fixos

        const dre = await FinanceService.getDRE(12, 2026);

        expect(dre.receitas).toBe(10000);
        expect(dre.custosVariaveis).toBe(4000);
        expect(dre.margemBruta).toBe(6000);
        expect(dre.despesasOp).toBe(1500);
        expect(dre.lucroLiquido).toBe(4500);
        expect(dre.percentualMargem).toBeCloseTo(60, 2);
    });

    it('evita divisão por zero no DRE quando não há receitas (estado vazio)', async () => {
        executeQuery.mockResolvedValue({ rows: { length: 1, item: () => ({ total: null }) } });

        const dre = await FinanceService.getDRE(12, 2026);

        expect(dre.receitas).toBe(0);
        expect(dre.custosVariaveis).toBe(0);
        expect(dre.margemBruta).toBe(0);
        expect(dre.despesasOp).toBe(0);
        expect(dre.lucroLiquido).toBe(0);
        expect(dre.percentualMargem).toBe(0);
    });

    it('retorna fluxo de caixa de 6 meses em milhares e taxa USD com fallback seguro', async () => {
        executeQuery.mockResolvedValue({ rows: { length: 1, item: () => ({ total: 5000 }) } });

        const flow = await FinanceService.getCashFlow();
        expect(flow.labels).toHaveLength(6);
        expect(flow.datasets).toHaveLength(2);
        expect(flow.datasets[0].data[0]).toBe(5);
        expect(flow.datasets[1].data[0]).toBe(5);

        executeQuery.mockResolvedValueOnce({ rows: { length: 1, item: () => ({ value: '5.45' }) } });
        expect(await FinanceService.getUSDRate()).toBeCloseTo(5.45, 2);

        executeQuery.mockRejectedValueOnce(new Error('SQLite erro'));
        expect(await FinanceService.getUSDRate()).toBe(5.0);
    });

    it('garante rastreabilidade das tabelas financeiras e bloqueio RBAC para AGRONOMO/STAFF/PENDENTE', () => {
        const financialTables = [
            TABLE_NAMES.VENDAS,
            TABLE_NAMES.V2_VENDAS,
            TABLE_NAMES.COMPRAS,
            TABLE_NAMES.CUSTOS,
            TABLE_NAMES.V2_CUSTOS,
            TABLE_NAMES.FINANCEIRO_TRANSACOES,
            TABLE_NAMES.FINANCIAL_ACCOUNTS,
            TABLE_NAMES.FINANCIAL_INSTALLMENTS,
        ];
        financialTables.forEach((tbl) => {
            expect(isFinancialTable(tbl)).toBe(true);
        });

        expect(PermissionService.isFinancialVisible('AGRICULTOR')).toBe(true);
        expect(PermissionService.isFinancialVisible('ADMIN')).toBe(true);
        expect(PermissionService.isFinancialVisible('AGRONOMO')).toBe(false);
        expect(PermissionService.isFinancialVisible('STAFF')).toBe(false);
        expect(PermissionService.isFinancialVisible('PENDENTE')).toBe(false);
    });

    it('renderiza FinanceiroDashboardScreen integrando FinanceService sem quebrar', async () => {
        jest.spyOn(FinanceService, 'getDRE').mockResolvedValueOnce({
            receitas: 12000,
            custosVariaveis: 4000,
            margemBruta: 8000,
            despesasOp: 2000,
            lucroLiquido: 6000,
            percentualMargem: 66.67,
        });
        jest.spyOn(FinanceService, 'getCashFlow').mockResolvedValueOnce({
            labels: ['Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'],
            datasets: [
                { data: [1, 2, 3, 4, 5, 6] },
                { data: [1, 1, 2, 2, 3, 3] },
            ],
            legend: ['Entradas (k)', 'Saídas (k)'],
        });
        jest.spyOn(FinanceService, 'getUSDRate').mockResolvedValueOnce(5.2);

        const navigation = { goBack: jest.fn(), navigate: jest.fn() };
        const { getAllByText } = render(<FinanceiroDashboardScreen navigation={navigation} />);

        await waitFor(() => {
            expect(getAllByText(/66\.7%|66\.67%|Margem/i).length).toBeGreaterThan(0);
        });
    });
});
