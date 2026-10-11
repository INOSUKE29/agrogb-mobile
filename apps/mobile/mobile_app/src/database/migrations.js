import { executeQuery } from './core';
import { SCHEMA_V10 } from './schema_v10';



export const runMigrations = async () => {
    try {
        if (__DEV__) console.log('🔄 [Migrations] Verificando esquema...');

        // 1. Tabela de Versão
        await executeQuery(`CREATE TABLE IF NOT EXISTS schema_version (version INTEGER)`);

        // --- EVOLUÇÃO V2 (41 TABELAS) ---
        if (__DEV__) console.log('🚀 [Migrations] Preparando Terreno para AgroGB V2...');
        for (const query of SCHEMA_V10) {
            try {
                await executeQuery(query);
            } catch (error) {
                if (__DEV__) console.log("⚠️ Erro ao criar tabela V2: ", error.message);
            }
        }
        if (__DEV__) console.log('✅ [Migrations] Schema ERP V2 Instalado (Silent Backup Mode)');

        // 2. Tabelas Core (Auth)
        await executeQuery(`CREATE TABLE IF NOT EXISTS usuarios (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            usuario TEXT UNIQUE NOT NULL,
            senha TEXT NOT NULL,
            nivel TEXT DEFAULT 'USUARIO',
            email TEXT,
            nome_completo TEXT,
            telefone TEXT,
            endereco TEXT,
            provider TEXT DEFAULT 'local',
            avatar_url TEXT,
            last_updated TEXT
        )`);

        // 3. Tabelas de Negócio (Com USER_ID para Isolamento)
        const businessTables = [
            `CREATE TABLE IF NOT EXISTS colheitas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                user_id INTEGER, 
                cultura TEXT NOT NULL,
                produto TEXT NOT NULL,
                quantidade REAL NOT NULL,
                congelado REAL DEFAULT 0,
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            )`,
            `CREATE TABLE IF NOT EXISTS vendas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                user_id INTEGER,
                cliente TEXT NOT NULL,
                produto TEXT NOT NULL,
                quantidade REAL NOT NULL,
                valor REAL NOT NULL,
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            )`,
            `CREATE TABLE IF NOT EXISTS custos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                user_id INTEGER,
                produto TEXT NOT NULL,
                tipo TEXT,
                quantidade REAL NOT NULL,
                valor_total REAL NOT NULL,
                cultura TEXT,
                frota_id TEXT,
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            )`,
            `CREATE TABLE IF NOT EXISTS compras (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                user_id INTEGER,
                item TEXT NOT NULL,
                quantidade REAL NOT NULL,
                valor REAL NOT NULL,
                cultura TEXT,
                data TEXT NOT NULL,
                observacao TEXT,
                detalhes TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            )`,
            `CREATE TABLE IF NOT EXISTS estoque (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                user_id INTEGER,
                produto TEXT,
                quantidade REAL NOT NULL,
                last_updated TEXT NOT NULL,
                is_deleted INTEGER DEFAULT 0,
                UNIQUE(user_id, produto)
            )`,
            `CREATE TABLE IF NOT EXISTS clientes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                user_id INTEGER, -- Dono do cliente
                nome TEXT NOT NULL,
                telefone TEXT,
                endereco TEXT,
                cpf_cnpj TEXT,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            )`,
            `CREATE TABLE IF NOT EXISTS v2_sync_conflicts (
                id TEXT PRIMARY KEY,
                table_name TEXT NOT NULL,
                record_uuid TEXT NOT NULL,
                local_data TEXT,
                remote_data TEXT,
                status TEXT DEFAULT 'Pendente',
                created_at TEXT DEFAULT CURRENT_TIMESTAMP
            )`
        ];

        for (const sql of businessTables) {
            await executeQuery(sql);
        }

        // 4. Migrations Dinâmicas (Adicionar user_id se faltar)
        // Isso garante que apps instalados sejam atualizados sem perder dados
        const tablesToCheck = ['colheitas', 'vendas', 'custos', 'compras', 'estoque', 'clientes', 'plantio', 'descarte', 'cadastro', 'culturas', 'maquinas', 'manutencao_frota', 'planos_adubacao'];

        for (const table of tablesToCheck) {
            try {
                await executeQuery(`ALTER TABLE ${table} ADD COLUMN user_id INTEGER`);
                if (__DEV__) console.log(`✅ [Migration] Coluna user_id adicionada em ${table}`);
            } catch {
                // Erro esperado se a coluna já existe
            }
            try {
                await executeQuery(`ALTER TABLE ${table} ADD COLUMN is_deleted INTEGER DEFAULT 0`);
                if (__DEV__) console.log(`✅ [Migration] Soft Delete suportado em ${table}`);
            } catch { }
        }

        // MIGRATION NOVO CHUNK: CUSTOS (Centro de Custos)
        try {
            await executeQuery(`ALTER TABLE custos ADD COLUMN cultura TEXT`);
            await executeQuery(`ALTER TABLE custos ADD COLUMN frota_id TEXT`);
            if (__DEV__) console.log(`✅ [Migration] Colunas de centro de custos adicionadas`);
        } catch { }

        // MIGRATION NOVO CHUNK: COLHEITAS (Descarte Integrado)
        try {
            await executeQuery(`ALTER TABLE colheitas ADD COLUMN quantidade_descartada REAL DEFAULT 0`);
            if (__DEV__) console.log(`✅ [Migration] Coluna quantidade_descartada adicionada em colheitas`);
        } catch { }

        // 5. Índices para Performance (Audit Request)
        const indices = [
            'CREATE INDEX IF NOT EXISTS idx_colheitas_user ON colheitas(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_vendas_user ON vendas(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_custos_user ON custos(user_id)',
            'CREATE INDEX IF NOT EXISTS idx_estoque_user ON estoque(user_id, produto)',
            'CREATE INDEX IF NOT EXISTS idx_sync_colheitas ON colheitas(sync_status)',
            'CREATE INDEX IF NOT EXISTS idx_sync_vendas ON vendas(sync_status)'
        ];

        for (const idx of indices) {
            await executeQuery(idx);
        }

        // 6. Faxina de Segurança (Sprint Zero)
        try {
            // Remove as contas fantasmas de backdoor
            await executeQuery("DELETE FROM usuarios WHERE (usuario = 'admin' AND senha = '1234') OR usuario = 'SUPREMO' OR usuario = 'admin'");
            
            // Anula TODAS as senhas locais, não utilizamos mais verificação offline
            await executeQuery("UPDATE usuarios SET senha = NULL");
            
            if (__DEV__) console.log('✅ [Migration] Faxina de Segurança Concluída');
        } catch (err) {
            console.log('Erro na faxina:', err);
        }


        if (__DEV__) console.log('✅ [Migrations] Banco atualizado com sucesso.');

    } catch (error) {
        console.error('❌ [Migrations] Falha crítica:', error);
        throw error;
    }
};
