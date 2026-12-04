import React from 'react';
import { Text } from 'react-native';
import { render } from '@testing-library/react-native';
import PermissionGuard from '../src/components/common/PermissionGuard';

let mockCurrentRole = 'CLIENTE';

jest.mock('../src/context/AuthContext', () => ({
    useAuth: () => ({
        role: mockCurrentRole,
    }),
}));

describe('PermissionGuard (RBAC e Sigilo Financeiro — Regra 12)', () => {
    beforeEach(() => {
        mockCurrentRole = 'CLIENTE';
    });

    it('permite exibir bloco financeiro para perfil CLIENTE/AGRICULTOR e ADMIN', () => {
        mockCurrentRole = 'CLIENTE';
        const { getByText, rerender } = render(
            <PermissionGuard permission="financial">
                <Text>Resultado do mês</Text>
            </PermissionGuard>
        );
        expect(getByText('Resultado do mês')).toBeTruthy();

        mockCurrentRole = 'ADMIN';
        rerender(
            <PermissionGuard permission="financial">
                <Text>Resultado do mês</Text>
            </PermissionGuard>
        );
        expect(getByText('Resultado do mês')).toBeTruthy();
    });

    it('bloqueia estritamente bloco financeiro e exibe fallback para perfil AGRONOMO', () => {
        mockCurrentRole = 'AGRONOMO';
        const { queryByText, getByText } = render(
            <PermissionGuard
                permission="financial"
                fallback={<Text>Atalho Técnico: Talhões</Text>}
            >
                <Text>Resultado do mês</Text>
            </PermissionGuard>
        );

        expect(queryByText('Resultado do mês')).toBeNull();
        expect(getByText('Atalho Técnico: Talhões')).toBeTruthy();
    });

    it('bloqueia acesso financeiro por screen para AGRONOMO e STAFF', () => {
        mockCurrentRole = 'AGRONOMO';
        const { queryByText, rerender } = render(
            <PermissionGuard screen="FinanceiroDashboard">
                <Text>Painel Financeiro</Text>
            </PermissionGuard>
        );
        expect(queryByText('Painel Financeiro')).toBeNull();

        mockCurrentRole = 'STAFF';
        rerender(
            <PermissionGuard screen="Vendas">
                <Text>Vendas</Text>
            </PermissionGuard>
        );
        expect(queryByText('Vendas')).toBeNull();
    });

    it('respeita lista explícita de allowedRoles', () => {
        mockCurrentRole = 'AGRONOMO';
        const { queryByText, getByText } = render(
            <PermissionGuard allowedRoles={['ADMIN', 'CLIENTE']} fallback={<Text>Restrito</Text>}>
                <Text>Apenas Produtor/Admin</Text>
            </PermissionGuard>
        );
        expect(queryByText('Apenas Produtor/Admin')).toBeNull();
        expect(getByText('Restrito')).toBeTruthy();
    });
});
