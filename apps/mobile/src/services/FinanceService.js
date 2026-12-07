import { executeQuery } from '../database/database';

const safeSumQuery = async (sql, params = []) => {
    try {
        const res = await executeQuery(sql, params);
        if (res?.rows?.length > 0) {
            return Number(res.rows.item(0)?.total || 0);
        }
        return 0;
    } catch (_) {
        return 0;
    }
};

export const FinanceService = {
    /**
     * Calcula o DRE (Demonstrativo de Resultado do Exercício)
     * Resumo: Receitas - Custos Diretos = Margem Bruta - Despesas Fixas = Lucro Líquido
     */
    getDRE: async (month, year) => {
        try {
            const startDate = `${year}-${String(month).padStart(2, '0')}-01`;
            const endDate = `${year}-${String(month).padStart(2, '0')}-31`;

            // 1. Receitas (Vendas + Transações de Receber Liquidadas)
            const totalVendas = await safeSumQuery(
                `SELECT SUM(valor * quantidade) as total FROM vendas WHERE data BETWEEN ? AND ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
                [startDate, endDate]
            );
            const totalTransReceber = await safeSumQuery(
                `SELECT SUM(valor) as total FROM financeiro_transacoes WHERE tipo = 'RECEBER' AND status = 'PAGO' AND data_pagamento BETWEEN ? AND ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
                [startDate, endDate]
            );
            const receitas = totalVendas + totalTransReceber;

            // 2. Custos Variáveis (Compras + Transações de Pagar Liquidadas)
            const totalCompras = await safeSumQuery(
                `SELECT SUM(valor) as total FROM compras WHERE data BETWEEN ? AND ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
                [startDate, endDate]
            );
            const totalTransPagar = await safeSumQuery(
                `SELECT SUM(valor) as total FROM financeiro_transacoes WHERE tipo = 'PAGAR' AND status = 'PAGO' AND data_pagamento BETWEEN ? AND ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
                [startDate, endDate]
            );
            const custosVariaveis = totalCompras + totalTransPagar;

            // 3. Despesas Operacionais (Custos fixos/gerais)
            const despesasOp = await safeSumQuery(
                `SELECT SUM(valor_total) as total FROM custos WHERE data BETWEEN ? AND ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
                [startDate, endDate]
            );

            const margemBruta = receitas - custosVariaveis;
            const lucroLiquido = margemBruta - despesasOp;

            return {
                receitas,
                custosVariaveis,
                margemBruta,
                despesasOp,
                lucroLiquido,
                percentualMargem: receitas > 0 ? (margemBruta / receitas) * 100 : 0
            };
        } catch (error) {
            console.error('Erro ao calcular DRE:', error);
            return {
                receitas: 0,
                custosVariaveis: 0,
                margemBruta: 0,
                despesasOp: 0,
                lucroLiquido: 0,
                percentualMargem: 0,
            };
        }
    },

    /**
     * Busca dados para o gráfico de Fluxo de Caixa (Entradas vs Saídas) reais
     */
    getCashFlow: async (period = '6months') => {
        try {
            // Simplificado para os últimos 6 meses
            const labels = [];
            const entradas = [];
            const saidas = [];
            
            const now = new Date();
            for (let i = 5; i >= 0; i--) {
                const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
                const m = String(d.getMonth() + 1).padStart(2, '0');
                const y = d.getFullYear();
                const label = d.toLocaleString('pt-BR', { month: 'short' });
                labels.push(label);

                const start = `${y}-${m}-01`;
                const end = `${y}-${m}-31`;

                const totalE = await safeSumQuery(
                    `SELECT SUM(valor) as total FROM financeiro_transacoes WHERE tipo = 'RECEBER' AND status = 'PAGO' AND data_pagamento BETWEEN ? AND ?`,
                    [start, end]
                );
                const totalS = await safeSumQuery(
                    `SELECT SUM(valor) as total FROM financeiro_transacoes WHERE tipo = 'PAGAR' AND status = 'PAGO' AND data_pagamento BETWEEN ? AND ?`,
                    [start, end]
                );

                entradas.push(totalE / 1000); // Em milhares para o gráfico
                saidas.push(totalS / 1000);
            }

            return {
                labels,
                datasets: [
                    {
                        data: entradas,
                        color: (opacity = 1) => `rgba(16, 185, 129, ${opacity})`,
                        strokeWidth: 2
                    },
                    {
                        data: saidas,
                        color: (opacity = 1) => `rgba(239, 68, 68, ${opacity})`,
                        strokeWidth: 2
                    }
                ],
                legend: ["Entradas (k)", "Saídas (k)"]
            };
        } catch (e) {
            console.error(e);
            return { labels: [], datasets: [], legend: [] };
        }
    },

    getUSDRate: async () => {
        try {
            const res = await executeQuery("SELECT usd_rate FROM app_settings WHERE id = 1 LIMIT 1");
            const row = res?.rows?.length > 0 ? res.rows.item(0) : null;
            const rate = parseFloat(row?.usd_rate ?? row?.value);
            return Number.isFinite(rate) && rate > 0 ? rate : 5.0;
        } catch (e) {
            return 5.0;
        }
    }
};
