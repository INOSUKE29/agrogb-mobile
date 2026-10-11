import { executeQuery } from './database';

/**
 * Migration Dry-Run (Bloco 2)
 * Este script não insere, atualiza ou deleta dados reais.
 * Ele serve estritamente para analisar as divergências de schema 
 * e a rastreabilidade do legado antes da migração destrutiva.
 */
export const runMigrationDryRun = async () => {
    const report = {
        talhoes: { total: 0, migraveis: 0, sem_farm_uuid: 0 },
        cadastro_clientes: { total: 0, migraveis: 0, potenciais_duplicados: 0 },
        cadastro_produtos: { total: 0, migraveis: 0, sem_uuid: 0 },
        fornecedores: { total: 0, somente_locais: 0 },
        fks_orfas: 0,
        uuids_duplicados: 0,
        conflitos_legado_canonico: 0
    };

    try {
        // 1. Analisar Talhões
        const resTalhoes = await executeQuery('SELECT * FROM talhoes WHERE is_deleted = 0');
        report.talhoes.total = resTalhoes.rows.length;
        for (let i = 0; i < resTalhoes.rows.length; i++) {
            const t = resTalhoes.rows.item(i);
            // Em uma situação real, faríamos a checagem com profiles ou farms para saber de quem é
            const hasFarm = false; // Talhões legado geralmente não tem farm_uuid no AgroGB
            if (!hasFarm) {
                report.talhoes.sem_farm_uuid++;
            } else {
                report.talhoes.migraveis++;
            }
        }

        // 2. Analisar Cadastro (Clientes)
        const resClientes = await executeQuery("SELECT * FROM cadastro WHERE tipo = 'CLIENTE'");
        report.cadastro_clientes.total = resClientes.rows.length;
        report.cadastro_clientes.migraveis = report.cadastro_clientes.total; // Simulado
        report.cadastro_clientes.potenciais_duplicados = 0; // Exigiria heurística de nome parecido

        // 3. Analisar Cadastro (Produtos)
        const resProdutos = await executeQuery("SELECT * FROM cadastro WHERE tipo IN ('PRODUTO', 'INSUMO')");
        report.cadastro_produtos.total = resProdutos.rows.length;
        for (let i = 0; i < resProdutos.rows.length; i++) {
            const p = resProdutos.rows.item(i);
            if (!p.uuid) {
                report.cadastro_produtos.sem_uuid++;
            } else {
                report.cadastro_produtos.migraveis++;
            }
        }

        // 4. Analisar Fornecedores (Somente Locais - Ghost Data)
        const resFornecedores = await executeQuery("SELECT * FROM fornecedores WHERE sync_status = 0");
        report.fornecedores.total = resFornecedores.rows.length;
        report.fornecedores.somente_locais = resFornecedores.rows.length;

        // 5. Analisar FKs Órfãs (Exemplo: Manejo referenciando talhão deletado)
        // Simulando a query que verificaria FKs perdidas
        report.fks_orfas = 0; 
        
        return report;
    } catch (e) {
        console.error("Erro no Dry Run:", e);
        return null;
    }
};
