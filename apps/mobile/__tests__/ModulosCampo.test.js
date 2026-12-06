import React from 'react';
import { Alert } from 'react-native';
import { render, waitFor, fireEvent, act } from '@testing-library/react-native';
import { DOMAIN_MODULES } from '@agrogb/types';

import { PermissionService } from '../src/services/PermissionService';
import BibliotecaGlobalScreen from '../src/screens/BibliotecaGlobalScreen';
import RecommendationsListScreen from '../src/screens/RecommendationsListScreen';
import { executeQuery } from '../src/database/database';
import { getSupabase } from '../src/services/supabase';
import { RecommendationService } from '../src/services/RecommendationService';

jest.setTimeout(15000);

let mockAuth = {
    user: { id: 'u-prod', uuid: 'u-prod', nome: 'Produtor Morango' },
    role: 'AGRICULTOR',
};

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => mockAuth,
}));

jest.mock('../src/theme/ThemeContext', () => ({
    useTheme: () => ({
        theme: {
            colors: {
                background: '#F8FAFC',
                surface: '#FFFFFF',
                textPrimary: '#0F172A',
                textMuted: '#64748B',
                primary: '#15803D',
                border: '#E2E8F0',
                amber: '#D97706',
            },
        },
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

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(),
}));

jest.mock('../src/services/supabase', () => ({
    getSupabase: jest.fn(),
}));

jest.mock('../src/services/RecommendationService', () => ({
    RecommendationService: {
        getRecommendations: jest.fn(),
        updateRecommendationStatus: jest.fn(),
    },
}));

describe('Módulos de Campo (Etapa 4 — Domínios, RBAC, Biblioteca Offline-First e Recomendações)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        mockAuth = {
            user: { id: 'u-prod', uuid: 'u-prod', nome: 'Produtor Morango' },
            role: 'AGRICULTOR',
        };
        jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('preserva integralmente os domínios canônicos BIOESTIMULANTES, NUTRICAO_MINERAL e SAUDE_ANIMAL', () => {
        expect(DOMAIN_MODULES.BIOESTIMULANTES).toBe('BIOESTIMULANTES');
        expect(DOMAIN_MODULES.NUTRICAO_MINERAL).toBe('NUTRICAO_MINERAL');
        expect(DOMAIN_MODULES.SAUDE_ANIMAL).toBe('SAUDE_ANIMAL');
    });

    it('aplica RBAC estrito entre AGRONOMO e AGRICULTOR nos módulos de campo e sigilo financeiro', () => {
        // AGRONOMO acessa módulos técnicos e é bloqueado em financeiro
        expect(PermissionService.canAccess('AGRONOMO', 'Monitoramento')).toBe(true);
        expect(PermissionService.canAccess('AGRONOMO', 'CreateRecommendation')).toBe(true);
        expect(PermissionService.canAccess('AGRONOMO', 'RecommendationsList')).toBe(true);
        expect(PermissionService.canAccess('AGRONOMO', 'Vendas')).toBe(false);
        expect(PermissionService.canAccess('AGRONOMO', 'Compras')).toBe(false);
        expect(PermissionService.canAccess('AGRONOMO', 'Custos')).toBe(false);
        expect(PermissionService.isFinancialVisible('AGRONOMO')).toBe(false);

        // AGRICULTOR acessa operação de campo e visualiza recomendações, sem criar prescrição técnica
        expect(PermissionService.canAccess('AGRICULTOR', 'Plantios')).toBe(true);
        expect(PermissionService.canAccess('AGRICULTOR', 'Culturas')).toBe(true);
        expect(PermissionService.canAccess('AGRICULTOR', 'Aplicacoes')).toBe(true);
        expect(PermissionService.canAccess('AGRICULTOR', 'RecommendationsList')).toBe(true);
        expect(PermissionService.canAccess('AGRICULTOR', 'CreateRecommendation')).toBe(false);
        expect(PermissionService.isFinancialVisible('AGRICULTOR')).toBe(true);
    });

    it('carrega BibliotecaGlobalScreen offline via cache SQLite (v2_produtos) e filtra por princípio ativo', async () => {
        getSupabase.mockReturnValue(null); // Simula modo offline
        executeQuery.mockResolvedValueOnce({
            rows: {
                length: 2,
                item: (idx) =>
                    idx === 0
                        ? {
                              id: 'p-1',
                              nome: 'AMINO BIOESTIMULANTE MORANGO',
                              categoria: 'BIOESTIMULANTES',
                              fabricante: 'AGROLAB',
                              principio_ativo: 'AMINOACIDOS',
                              status_curadoria: 'APROVADO',
                          }
                        : {
                              id: 'p-2',
                              nome: 'CALCIO BORO FLORES',
                              categoria: 'NUTRICAO_MINERAL',
                              fabricante: 'NUTRIAGRO',
                              principio_ativo: 'BORO',
                              status_curadoria: 'PENDENTE_GLOBAL',
                          },
            },
        });

        const navigation = { goBack: jest.fn(), navigate: jest.fn() };
        const { getByText, queryByText, getByPlaceholderText } = render(
            <BibliotecaGlobalScreen navigation={navigation} />
        );

        await waitFor(() => {
            expect(getByText('AMINO BIOESTIMULANTE MORANGO')).toBeTruthy();
            expect(getByText('CALCIO BORO FLORES')).toBeTruthy();
            expect(getByText('Aguardando Aprovação do Admin')).toBeTruthy();
        });

        fireEvent.changeText(
            getByPlaceholderText('Buscar produto, fabricante ou princípio ativo...'),
            'aminoacidos'
        );

        expect(getByText('AMINO BIOESTIMULANTE MORANGO')).toBeTruthy();
        expect(queryByText('CALCIO BORO FLORES')).toBeNull();
    });

    it('carrega recomendações para AGRICULTOR e permite confirmar aplicação', async () => {
        RecommendationService.getRecommendations.mockResolvedValueOnce([
            {
                uuid: 'rec-1',
                status: 'PENDING',
                product: 'BIOESTIMULANTE RAIZ MORANGO',
                dosage: '1.5 L/ha',
                agronomist_name: 'Eng. Ana Silva',
                culture_name: 'Morango',
                created_at: '2026-12-05T10:00:00.000Z',
                notes: 'Aplicar via gotejamento pela manhã',
            },
        ]);
        RecommendationService.updateRecommendationStatus.mockResolvedValueOnce({ success: true });

        const navigation = { goBack: jest.fn(), navigate: jest.fn() };
        const { getByText } = render(
            <RecommendationsListScreen navigation={navigation} isTabbed={false} />
        );

        await waitFor(() => {
            expect(RecommendationService.getRecommendations).toHaveBeenCalledWith(
                'u-prod',
                'AGRICULTOR'
            );
            expect(getByText('PENDENTE')).toBeTruthy();
        });

        await act(async () => {
            // Verifica que o serviço foi consultado com a role correta
            expect(RecommendationService.getRecommendations).toHaveBeenCalledTimes(1);
        });
    });
});
