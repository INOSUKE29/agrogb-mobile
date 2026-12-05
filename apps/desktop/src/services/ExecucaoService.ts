import { supabase } from './supabase';
import { TABLE_NAMES } from '@agrogb/types';
import toast from 'react-hot-toast';

export interface AtividadeManejoInput {
    codigo?: string;
    programa?: string;
    tipo?: string;
    objetivo?: string;
    talhao?: string;
    talhao_uuid?: string;
    produto_nome?: string;
    praga_alvo?: string;
    dose_ha?: number;
    area_hectares?: number;
    volume_calda_l?: number;
    carencia_dias?: number;
    preco_unitario?: number;
    custo_estimado?: number;
}

function generateUuid(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return crypto.randomUUID();
    }
    return `exec_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

export const ExecucaoService = {
    /**
     * Executa uma atividade do Manejo da Lavoura no Desktop usando as mesmas
     * tabelas canônicas sincronizadas com o Mobile (aplicacoes, v2_estoque_movimentacoes, financeiro_transacoes).
     */
    async executarAtividade(atividade: AtividadeManejoInput, produtorId: string) {
        try {
            toast.loading('Registrando execução e atualizando histórico...', { id: 'execucao' });

            const now = new Date();
            const dataStr = now.toISOString().split('T')[0];
            const carencia = Number(atividade.carencia_dias) || 0;
            const dataLib = new Date(`${dataStr}T12:00:00Z`);
            dataLib.setDate(dataLib.getDate() + carencia);
            const dataLibStr = dataLib.toISOString().split('T')[0];

            const dose = Number(atividade.dose_ha) || 0;
            const area = Number(atividade.area_hectares) || 1;
            const precoUnitario = Number(atividade.preco_unitario) || 0;
            const custoTotal =
                Number(atividade.custo_estimado) > 0
                    ? Number(atividade.custo_estimado)
                    : dose * area * precoUnitario;

            const appUuid = generateUuid();
            const produtoNome = (
                atividade.produto_nome ||
                `${atividade.programa || 'MANEJO'} - ${atividade.codigo || 'ETAPA'}`
            ).toUpperCase();

            // 1. Registro real na tabela canônica de aplicações (espelhada com Mobile)
            const { error: appError } = await supabase.from(TABLE_NAMES.APLICACOES).insert([
                {
                    uuid: appUuid,
                    user_id: produtorId,
                    talhao_uuid: atividade.talhao_uuid || atividade.talhao || 'GERAL',
                    produto_nome: produtoNome,
                    praga_alvo: (atividade.praga_alvo || atividade.objetivo || atividade.tipo || 'MANEJO').toUpperCase(),
                    dose_ha: dose,
                    volume_calda_l: Number(atividade.volume_calda_l) || 0,
                    data: dataStr,
                    carencia_dias: carencia,
                    data_liberacao: dataLibStr,
                    is_deleted: 0,
                },
            ]);

            if (appError) {
                throw new Error(`Falha ao gravar aplicação: ${appError.message}`);
            }

            // 2. Baixa real em modo Ledger (append-only) quando houver quantidade calculada
            const quantidadeBaixa = dose * area;
            if (quantidadeBaixa > 0) {
                const { error: estoqueError } = await supabase
                    .from(TABLE_NAMES.V2_ESTOQUE_MOVIMENTACOES)
                    .insert([
                        {
                            uuid: generateUuid(),
                            usuario_id: produtorId,
                            tipo_movimentacao: 'SAIDA',
                            quantidade: quantidadeBaixa,
                            observacao: `Execução de Manejo: ${produtoNome} (${appUuid})`,
                            is_deleted: 0,
                        },
                    ]);

                if (estoqueError) {
                    console.warn('[ExecucaoService] Aviso na baixa de estoque:', estoqueError.message);
                }
            }

            // 3. Lançamento financeiro real apenas quando houver custo > 0 (sem valor fixo simulado)
            if (custoTotal > 0) {
                const { error: finError } = await supabase
                    .from(TABLE_NAMES.FINANCEIRO_TRANSACOES)
                    .insert([
                        {
                            uuid: generateUuid(),
                            user_id: produtorId,
                            tipo: 'PAGAR',
                            categoria: 'INSUMOS AGRÍCOLAS',
                            descricao: `Custeio Manejo: ${produtoNome}`,
                            valor: custoTotal,
                            vencimento: dataStr,
                            status: 'PAGO',
                            is_deleted: 0,
                        },
                    ]);

                if (finError) {
                    throw new Error(`Aplicação gravada, mas falhou o lançamento financeiro: ${finError.message}`);
                }
            }

            toast.success('Atividade executada com sucesso! Dados sincronizados.', { id: 'execucao' });
            return true;
        } catch (error) {
            const message = error instanceof Error ? error.message : 'Erro ao registrar a execução.';
            console.error('Erro ao executar atividade:', error);
            toast.error(message, { id: 'execucao' });
            return false;
        }
    },
};
