// database.js - Gestão Rápida com Enforcamento de MAIÚSCULAS e Suporte a Usuários
import * as SQLite from 'expo-sqlite';
import { v4 as uuidv4 } from 'uuid';
import { runMigrationV1Bloco2 } from './migration_v1_bloco2';

let db;
let initDbPromise = null;
let isDbInitialized = false;
let currentUserUuid = 'SISTEMA';

export const setCurrentUserUuid = (uuid) => {
    currentUserUuid = uuid;
};

const AUDIT_EXCLUDED_TABLES = new Set(['AUDIT_LOGS', 'SYNC_OUTBOX', 'SYNC_METADATA', 'SCHEMA_MIGRATIONS']);
const tableColumnsCache = new Map();
const QUERY_TIMEOUT_MS = 6000;
const AUDIT_TIMEOUT_MS = 2500;

// Fila serializada em JS para evitar acessos concorrentes simultâneos ao handle sqlite3* no Android
// (previne SQLITE_BUSY / SQLITE_LOCKED / SQLITE_MISUSE e deadlocks entre telas e AutoSync).
let sqlOpQueue = Promise.resolve();
const enqueueSqlOp = (fn) => {
    const run = sqlOpQueue.then(fn, fn);
    sqlOpQueue = run.then(() => undefined, () => undefined);
    return run;
};

const sanitizeSqlParams = (params) => {
    if (!Array.isArray(params)) return [];
    return params.map((p) => (p === undefined ? null : p));
};

const toWebSqlResult = (resultSet) => {
    const rowsArray = Array.isArray(resultSet?.rows) ? resultSet.rows : [];
    return {
        insertId: resultSet?.insertId,
        rowsAffected: resultSet?.rowsAffected || 0,
        rows: {
            length: rowsArray.length,
            item: (index) => rowsArray[index],
            _array: rowsArray,
        },
    };
};

const withSqlTimeout = (promise, sql, timeoutMs = QUERY_TIMEOUT_MS) => {
    let timer;
    return Promise.race([
        promise.finally(() => clearTimeout(timer)),
        new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(new Error(`Timeout SQL (${timeoutMs}ms): ${String(sql || '').slice(0, 80)}`));
            }, timeoutMs);
        }),
    ]);
};

// Função auxiliar para executar SQL com suporte nativo a execAsync (evita deadlocks do WebSQL no Android)
// e fallback seguro para db.transaction (compatibilidade com mocks Jest).
export const executeQuery = async (sql, params = [], options = {}) => {
    if (!db) {
        console.error('❌ Banco de dados não inicializado');
        throw new Error('Banco não inicializado');
    }

    const safeParams = sanitizeSqlParams(params);
    const skipAudit = Boolean(options && options.skipAudit);
    const upperSql = String(sql || '').toUpperCase().trim();
    const isReadOnly = upperSql.startsWith('SELECT') || upperSql.startsWith('PRAGMA');
    const shouldAudit =
        !skipAudit &&
        (upperSql.startsWith('INSERT') || upperSql.startsWith('UPDATE') || upperSql.startsWith('DELETE'));

    return enqueueSqlOp(async () => {
        if (typeof db.execAsync === 'function') {
            const results = await withSqlTimeout(
                db.execAsync([{ sql, args: safeParams }], isReadOnly),
                sql
            );
            const first = Array.isArray(results) ? results[0] : null;
            if (first && first.error) {
                if (__DEV__) {
                    console.log('⚠️ Aviso SQL Interno:', sql, first.error.message || first.error);
                }
                throw first.error instanceof Error ? first.error : new Error(String(first.error));
            }

            if (shouldAudit) {
                const tableMatch = upperSql.match(/(?:INSERT(?:\s+OR\s+\w+)?\s+INTO|UPDATE|FROM)\s+([a-zA-Z0-9_]+)/);
                const table = tableMatch ? tableMatch[1] : 'UNKNOWN';
                if (!AUDIT_EXCLUDED_TABLES.has(table)) {
                    const action = upperSql.startsWith('INSERT') ? 'INSERT' : upperSql.startsWith('UPDATE') ? 'UPDATE' : 'DELETE';
                    try {
                        await withSqlTimeout(
                            db.execAsync(
                                [
                                    {
                                        sql: 'INSERT INTO audit_logs (usuario_uuid, acao, tabela, detalhes, data) VALUES (?, ?, ?, ?, ?)',
                                        args: [currentUserUuid, action, table, `SQL: ${sql.substring(0, 100)}...`, new Date().toISOString()],
                                    },
                                ],
                                false
                            ),
                            'AUDIT_LOGS',
                            AUDIT_TIMEOUT_MS
                        );
                    } catch (_) {
                        // Falha de auditoria nunca deve bloquear ou travar a operação principal
                    }
                }
            }

            return toWebSqlResult(first);
        }

        return withSqlTimeout(
            new Promise((resolve, reject) => {
                let queryResult = null;
                let statementError = null;
                const txMethod = isReadOnly && typeof db.readTransaction === 'function'
                    ? db.readTransaction.bind(db)
                    : db.transaction.bind(db);

                txMethod(
                    tx => {
                        try {
                            tx.executeSql(
                                sql,
                                safeParams,
                                (_, result) => {
                                    queryResult = result;
                                    if (shouldAudit) {
                                        const tableMatch = upperSql.match(/(?:INSERT(?:\s+OR\s+\w+)?\s+INTO|UPDATE|FROM)\s+([a-zA-Z0-9_]+)/);
                                        const table = tableMatch ? tableMatch[1] : 'UNKNOWN';
                                        if (!AUDIT_EXCLUDED_TABLES.has(table)) {
                                            const action = upperSql.startsWith('INSERT') ? 'INSERT' : upperSql.startsWith('UPDATE') ? 'UPDATE' : 'DELETE';
                                            tx.executeSql(
                                                'INSERT INTO audit_logs (usuario_uuid, acao, tabela, detalhes, data) VALUES (?, ?, ?, ?, ?)',
                                                [currentUserUuid, action, table, `SQL: ${sql.substring(0, 100)}...`, new Date().toISOString()],
                                                null,
                                                () => false
                                            );
                                        }
                                    }
                                },
                                (_, error) => {
                                    statementError = error;
                                    if (__DEV__) {
                                        console.log('⚠️ Aviso SQL Interno:', sql, error.message);
                                    }
                                    return true; // Aborta a transação em caso de erro
                                }
                            );
                        } catch (syncErr) {
                            statementError = syncErr;
                        }
                    },
                    txError => {
                        reject(statementError || txError);
                    },
                    () => {
                        if (statementError) {
                            reject(statementError);
                        } else {
                            resolve(queryResult);
                        }
                    }
                );
            }),
            sql
        );
    });
};

// Executa múltiplas operações SQL na mesma transação atômica, resolvendo apenas após o commit real
export const executeTransaction = (callback) => {
    return enqueueSqlOp(() =>
        withSqlTimeout(
            new Promise((resolve, reject) => {
                if (!db) {
                    reject(new Error('Banco não inicializado'));
                    return;
                }
                let callbackResult;
                let callbackError = null;
                db.transaction(
                    tx => {
                        try {
                            callbackResult = callback(tx);
                        } catch (err) {
                            callbackError = err;
                        }
                    },
                    txError => reject(callbackError || txError),
                    () => {
                        if (callbackError) {
                            reject(callbackError);
                        } else {
                            resolve(callbackResult);
                        }
                    }
                );
            }),
            'TRANSACTION'
        )
    );
};

// Enfileira item na sync_outbox dentro da mesma transação atômica:
// - Remove apenas stubs mínimos gerados pelo trigger para evitar duplicidade
// - Se já existir um INSERT/UPDATE pendente e a nova ação for UPDATE, mescla o payload
//   preservando campos NOT NULL do registro criado offline
export const enqueueOutboxInTx = (tx, tabela, registroUuid, acao, payload, nowIso) => {
    const cleanId = String(registroUuid || '').replace(/"/g, '');
    const stubUuidJson = `{"uuid":"${cleanId}"}`;
    const stubIdJson = `{"id":"${cleanId}"}`;
    const normalizedPayload = typeof payload === 'string' ? (() => {
        try { return JSON.parse(payload); } catch (_) { return {}; }
    })() : (payload || {});

    tx.executeSql(
        "DELETE FROM sync_outbox WHERE tabela = ? AND registro_uuid = ? AND status = 'PENDENTE' AND (payload_json IS NULL OR payload_json = ? OR payload_json = ?)",
        [tabela, registroUuid, stubUuidJson, stubIdJson]
    );

    if (acao === 'UPDATE') {
        tx.executeSql(
            "SELECT uuid, acao, payload_json FROM sync_outbox WHERE tabela = ? AND registro_uuid = ? AND status = 'PENDENTE' ORDER BY criado_em DESC LIMIT 1",
            [tabela, registroUuid],
            (_, res) => {
                if (res?.rows?.length > 0) {
                    const existing = res.rows.item(0);
                    let existingObj = {};
                    try {
                        existingObj = existing.payload_json ? JSON.parse(existing.payload_json) : {};
                    } catch (_) {
                        existingObj = {};
                    }
                    const mergedJson = JSON.stringify({ ...existingObj, ...normalizedPayload });
                    tx.executeSql(
                        'UPDATE sync_outbox SET payload_json = ?, criado_em = ? WHERE uuid = ?',
                        [mergedJson, nowIso, existing.uuid]
                    );
                } else {
                    tx.executeSql(
                        "INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, ?)",
                        [uuidv4(), tabela, registroUuid, acao, JSON.stringify(normalizedPayload), nowIso]
                    );
                }
            }
        );
        return;
    }

    tx.executeSql(
        "INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, ?)",
        [uuidv4(), tabela, registroUuid, acao, JSON.stringify(normalizedPayload), nowIso]
    );
};

// Metadados de watermark do Pull Incremental (armazena o maior last_updated retornado pelo servidor)
export const getSyncWatermark = async (tableName) => {
    try {
        const res = await executeQuery(
            'SELECT last_pull_watermark FROM sync_metadata WHERE table_name = ?',
            [tableName],
            { skipAudit: true }
        );
        if (res?.rows?.length > 0 && res.rows.item(0).last_pull_watermark) {
            return res.rows.item(0).last_pull_watermark;
        }
    } catch (_) {
        // Tabela ainda não inicializada
    }
    return '1970-01-01T00:00:00.000Z';
};

export const setSyncWatermark = async (tableName, watermark) => {
    if (!tableName || !watermark) return;
    await executeQuery(
        `INSERT INTO sync_metadata (table_name, last_pull_watermark, updated_at)
         VALUES (?, ?, ?)
         ON CONFLICT(table_name) DO UPDATE SET
            last_pull_watermark = excluded.last_pull_watermark,
            updated_at = excluded.updated_at`,
        [tableName, watermark, new Date().toISOString()],
        { skipAudit: true }
    );
};

export const initDB = async () => {
    if (isDbInitialized && db) {
        return db;
    }
    if (initDbPromise) {
        return initDbPromise;
    }
    initDbPromise = (async () => {
        try {
            db = SQLite.openDatabase('agrogb_mobile.db');
            console.log('✅ Banco de dados aberto (SDK 50)');
            try {
                await executeQuery('PRAGMA busy_timeout = 3000', [], { skipAudit: true });
            } catch (_) {
                // Opcional conforme suporte da plataforma/mock
            }
            await createTables();
            try {
                await runMigrationV1Bloco2();
            } catch (migErr) {
                console.error('⚠️ [Migration V1 Bloco 2] Erro na migração controlada:', migErr);
            }
            // P0-1: Migração idempotente de talhoes (legado) para fields (canônica), sem perder nenhum registro
            try {
                const farmsRes = await executeQuery('SELECT uuid FROM farms WHERE is_deleted = 0 ORDER BY rowid ASC LIMIT 1', [], { skipAudit: true });
                const defaultFarmUuid = farmsRes?.rows?.length > 0 ? farmsRes.rows.item(0).uuid : 'DEFAULT_FARM';
                const legacyRes = await executeQuery('SELECT uuid, nome, area_ha, last_updated FROM talhoes WHERE is_deleted = 0', [], { skipAudit: true });
                const existingRes = await executeQuery('SELECT uuid, nome FROM fields WHERE is_deleted = 0', [], { skipAudit: true });
                const existingUuids = new Set();
                const existingNames = new Set();
                for (let i = 0; i < (existingRes?.rows?.length || 0); i++) {
                    const row = existingRes.rows.item(i);
                    if (row.uuid) existingUuids.add(row.uuid);
                    if (row.nome) existingNames.add(String(row.nome).trim().toUpperCase());
                }
                const nowIso = new Date().toISOString();
                for (let i = 0; i < (legacyRes?.rows?.length || 0); i++) {
                    const t = legacyRes.rows.item(i);
                    const cleanName = String(t.nome || '').trim().toUpperCase();
                    if (!cleanName || existingUuids.has(t.uuid) || existingNames.has(cleanName)) continue;
                    const newUuid = t.uuid || uuidv4();
                    await executeQuery(
                        `INSERT OR IGNORE INTO fields (uuid, farm_uuid, nome, area, plant_count, source_platform, created_by, updated_by, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, 0, 'mobile', '', '', ?, 0, 0)`,
                        [newUuid, defaultFarmUuid, cleanName, Number(t.area_ha) || 0, t.last_updated || nowIso],
                        { skipAudit: true }
                    );
                    existingUuids.add(newUuid);
                    existingNames.add(cleanName);
                }
            } catch (talhaoMigErr) {
                console.warn('⚠️ [P0-1] Aviso na migração talhoes -> fields:', talhaoMigErr?.message || talhaoMigErr);
            }
            // P0-3b: Colunas de vínculo com recomendação, flag fora-do-plano e notificação ao agrônomo
            const aplicacoesColsP03b = [
                'recommendation_uuid TEXT',
                'fora_do_plano INTEGER DEFAULT 0',
                'notificado_agronomo INTEGER DEFAULT 0',
                'agronomist_id TEXT',
                'cultura TEXT',
                'talhao_nome TEXT',
            ];
            for (const colDef of aplicacoesColsP03b) {
                try {
                    await executeQuery(`ALTER TABLE aplicacoes ADD COLUMN ${colDef}`, [], { skipAudit: true });
                } catch (_) {
                    // Coluna já existe
                }
            }
            // Fase 1: vínculo bidirecional recommendations <-> receitas_adubacao
            try {
                await executeQuery('ALTER TABLE recommendations ADD COLUMN receita_adubacao_id TEXT', [], { skipAudit: true });
            } catch (_) {
                // Coluna já existe
            }
            // Fase 1: contrato local v2_notifications (permite pull/push offline no SyncWorker)
            try {
                await executeQuery(
                    `CREATE TABLE IF NOT EXISTS v2_notifications (
                        id TEXT PRIMARY KEY,
                        uuid TEXT UNIQUE,
                        user_id TEXT,
                        sender_id TEXT,
                        title TEXT NOT NULL,
                        message TEXT NOT NULL,
                        type TEXT DEFAULT 'info',
                        category TEXT DEFAULT 'SYSTEM',
                        reference_id TEXT,
                        is_read INTEGER DEFAULT 0,
                        read_at TEXT,
                        link TEXT,
                        created_at TEXT,
                        last_updated TEXT,
                        sync_status INTEGER DEFAULT 1,
                        is_deleted INTEGER DEFAULT 0
                    )`,
                    [],
                    { skipAudit: true }
                );
            } catch (notifMigErr) {
                console.warn('⚠️ [Fase 1] Aviso ao criar v2_notifications local:', notifMigErr?.message || notifMigErr);
            }
            isDbInitialized = true;
            return db;
        } catch (error) {
            initDbPromise = null;
            console.error('❌ Erro ao abrir banco:', error);
            throw error;
        }
    })();
    return initDbPromise;
};

const createTables = async () => {
    try {
        const queries = [
            `CREATE TABLE IF NOT EXISTS sync_outbox (
                uuid TEXT PRIMARY KEY,
                tabela TEXT NOT NULL,
                registro_uuid TEXT,
                acao TEXT NOT NULL,
                payload_json TEXT,
                status TEXT DEFAULT 'PENDENTE',
                tentativas INTEGER DEFAULT 0,
                last_error TEXT,
                criado_em TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS sync_metadata (
                table_name TEXT PRIMARY KEY,
                last_pull_watermark TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS usuarios (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE,
                usuario TEXT UNIQUE NOT NULL,
                senha TEXT NOT NULL,
                nivel TEXT DEFAULT 'USUARIO',
                nome_completo TEXT,
                email TEXT,
                telefone TEXT,
                endereco TEXT,
                role TEXT DEFAULT 'CLIENTE',
                avatar TEXT,
                provider TEXT DEFAULT 'local',
                avatar_url TEXT,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                last_updated TEXT
            );`,
            `CREATE TABLE IF NOT EXISTS colheitas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                cultura TEXT NOT NULL,
                produto TEXT NOT NULL,
                quantidade REAL NOT NULL,
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS monitoramento (
                uuid TEXT PRIMARY KEY,
                cultura TEXT,
                data TEXT,
                imagem_base64 TEXT,
                observacao TEXT,
                sync_status INTEGER DEFAULT 0,
                last_updated TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS vendas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                cliente TEXT NOT NULL,
                produto TEXT NOT NULL,
                quantidade REAL NOT NULL,
                valor REAL NOT NULL,
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS config (
                chave TEXT PRIMARY KEY,
                valor TEXT
            );`,
            `CREATE TABLE IF NOT EXISTS estoque (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                produto TEXT UNIQUE NOT NULL,
                quantidade REAL NOT NULL,
                last_updated TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS compras (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                item TEXT NOT NULL,
                quantidade REAL NOT NULL,
                valor REAL NOT NULL,
                cultura TEXT,
                data TEXT NOT NULL,
                observacao TEXT,
                fornecedor_uuid TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS plantio (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                cultura TEXT NOT NULL,
                quantidade_pes INTEGER NOT NULL,
                tipo_plantio TEXT,
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS custos (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                produto TEXT NOT NULL,
                tipo TEXT,
                quantidade REAL NOT NULL,
                valor_total REAL NOT NULL,
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS descarte (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                produto TEXT NOT NULL,
                quantidade_kg REAL NOT NULL,
                motivo TEXT,
                data TEXT NOT NULL,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS v2_produtos (
                id TEXT PRIMARY KEY,
                nome TEXT NOT NULL,
                categoria TEXT NOT NULL,
                unidade_medida TEXT NOT NULL,
                fabricante TEXT,
                modo_aplicacao TEXT,
                composicao_npk TEXT,
                principio_ativo TEXT,
                dose_recomendada TEXT,
                observacao TEXT,
                user_id TEXT,
                kb_product_id TEXT,
                is_global INTEGER DEFAULT 0,
                fator_conversao REAL DEFAULT 1,
                status_aprovacao TEXT DEFAULT 'LOCAL',
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                created_at TEXT NOT NULL,
                last_updated TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS clientes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                telefone TEXT,
                endereco TEXT,
                cpf_cnpj TEXT,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS culturas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS maquinas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                tipo TEXT NOT NULL,
                placa TEXT,
                horimetro_atual REAL DEFAULT 0,
                intervalo_revisao REAL DEFAULT 10000,
                status TEXT DEFAULT 'OK',
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS manutencao_frota (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                maquina_uuid TEXT NOT NULL,
                data TEXT NOT NULL,
                descricao TEXT NOT NULL,
                valor REAL NOT NULL,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS receitas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                produto_pai_uuid TEXT NOT NULL,
                item_filho_uuid TEXT NOT NULL,
                quantidade REAL NOT NULL,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                FOREIGN KEY(produto_pai_uuid) REFERENCES v2_produtos(id) ON DELETE CASCADE,
                FOREIGN KEY(item_filho_uuid) REFERENCES v2_produtos(id) ON DELETE CASCADE
            );`,
            `CREATE TABLE IF NOT EXISTS talhoes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                area_ha REAL,
                cultura_id TEXT,
                status TEXT DEFAULT 'ATIVO',
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS fornecedores (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                contato TEXT,
                telefone TEXT,
                email TEXT,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS irrigacao (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                talhao_uuid TEXT,
                turno TEXT,
                duracao_min INTEGER,
                volumetria_m3 REAL,
                status TEXT DEFAULT 'CONCLUIDO',
                data TEXT NOT NULL,
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS financeiro_transacoes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                tipo TEXT NOT NULL, -- 'PAGAR' ou 'RECEBER'
                descricao TEXT NOT NULL,
                valor REAL NOT NULL,
                vencimento TEXT NOT NULL,
                data_pagamento TEXT,
                status TEXT DEFAULT 'PENDENTE', -- 'PENDENTE', 'PAGO', 'ATRASADO', 'CANCELADO'
                categoria TEXT,
                origem_uuid TEXT, -- Link para uuid de Compra ou Venda
                entidade_nome TEXT, -- Nome do Fornecedor ou Cliente
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS fertirrigacao (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                talhao_uuid TEXT NOT NULL,
                formula TEXT, -- Mistura/Receita
                volume_agua_l REAL,
                dosagem_insumo_kg REAL,
                data TEXT NOT NULL,
                status TEXT DEFAULT 'CONCLUIDO',
                observacao TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS aplicacoes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                talhao_uuid TEXT NOT NULL,
                produto_nome TEXT NOT NULL,
                praga_alvo TEXT,
                dose_ha REAL,
                volume_calda_l REAL,
                data TEXT NOT NULL,
                carencia_dias INTEGER, -- Dias de carência
                data_liberacao TEXT, -- Data calculada para colheita segura
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS equipes (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                cargo TEXT NOT NULL, -- 'GERENTE', 'CAPATAZ', 'OPERADOR'
                documento TEXT,
                status TEXT DEFAULT 'ATIVO',
                last_updated TEXT NOT NULL,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS audit_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                usuario_uuid TEXT,
                acao TEXT NOT NULL, -- 'INSERT', 'UPDATE', 'DELETE'
                tabela TEXT NOT NULL,
                detalhes TEXT,
                data TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS etapas_adubacao (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                plano_uuid TEXT NOT NULL,
                ordem INTEGER NOT NULL,
                descricao TEXT,
                status TEXT DEFAULT 'PENDENTE',
                data_prevista TEXT,
                data_realizada TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                FOREIGN KEY(plano_uuid) REFERENCES planos_adubacao(uuid) ON DELETE CASCADE
            );`,
            `CREATE TABLE IF NOT EXISTS profiles (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                bio_enabled INTEGER DEFAULT 0,
                last_login TEXT,
                last_updated TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS areas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                hectares REAL,
                cultura_principal TEXT,
                last_updated TEXT NOT NULL,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS categorias_despesa (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                tipo TEXT, -- 'VARIAVEL' ou 'FIXA'
                last_updated TEXT NOT NULL,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS activity_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                usuario_uuid TEXT,
                acao TEXT,
                data TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS error_logs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                usuario_id TEXT,
                tela TEXT,
                erro TEXT,
                stack TEXT,
                created_at TEXT NOT NULL,
                data TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS unidades_medida (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome TEXT NOT NULL,
                sigla TEXT NOT NULL,
                last_updated TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS movimentacao_estoque (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                produto_uuid TEXT NOT NULL,
                tipo TEXT NOT NULL, -- 'ENTRADA' ou 'SAIDA'
                quantidade REAL NOT NULL,
                motivo TEXT,
                data TEXT NOT NULL,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS production_fertilization_items (
                id TEXT PRIMARY KEY,
                plano_uuid TEXT NOT NULL,
                produto_id TEXT NOT NULL,
                quantidade REAL NOT NULL,
                unidade TEXT,
                criado_em TEXT DEFAULT (datetime('now')),
                sync_status INTEGER DEFAULT 0,
                FOREIGN KEY(plano_uuid) REFERENCES planos_adubacao(uuid)
            );`,
            `CREATE TABLE IF NOT EXISTS farms (
                uuid TEXT PRIMARY KEY,
                owner_id TEXT NOT NULL,
                nome TEXT NOT NULL,
                cidade TEXT,
                estado TEXT,
                area_total REAL DEFAULT 0,
                source_platform TEXT DEFAULT 'mobile',
                created_by TEXT,
                updated_by TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS fields (
                uuid TEXT PRIMARY KEY,
                farm_uuid TEXT NOT NULL,
                nome TEXT NOT NULL,
                area REAL DEFAULT 0,
                plant_count INTEGER DEFAULT 0,
                source_platform TEXT DEFAULT 'mobile',
                created_by TEXT,
                updated_by TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                FOREIGN KEY(farm_uuid) REFERENCES farms(uuid) ON DELETE CASCADE
            );`,
            `CREATE TABLE IF NOT EXISTS plantings (
                uuid TEXT PRIMARY KEY,
                field_uuid TEXT NOT NULL,
                crop_name TEXT NOT NULL,
                variety_name TEXT NOT NULL,
                planting_date TEXT NOT NULL,
                expected_yield REAL DEFAULT 0,
                status TEXT DEFAULT 'ATIVO',
                source_platform TEXT DEFAULT 'mobile',
                created_by TEXT,
                updated_by TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                FOREIGN KEY(field_uuid) REFERENCES fields(uuid) ON DELETE CASCADE
            );`,
            `CREATE TABLE IF NOT EXISTS agronomist_codes (
                uuid TEXT PRIMARY KEY,
                agronomist_id TEXT UNIQUE NOT NULL,
                invite_code TEXT UNIQUE NOT NULL,
                created_at TEXT NOT NULL
            );`,
            `CREATE TABLE IF NOT EXISTS agronomist_client_links (
                uuid TEXT PRIMARY KEY,
                agronomist_id TEXT NOT NULL,
                client_id TEXT NOT NULL,
                status TEXT DEFAULT 'PENDING',
                permissions TEXT DEFAULT '{}',
                created_at TEXT NOT NULL,
                approved_at TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS products (
                uuid TEXT PRIMARY KEY,
                nome TEXT NOT NULL,
                fabricante TEXT NOT NULL,
                categoria TEXT NOT NULL,
                tags TEXT,
                owner_id TEXT,
                curation_status TEXT DEFAULT 'approved',
                source_platform TEXT DEFAULT 'mobile',
                created_by TEXT,
                updated_by TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            );`,
            `CREATE TABLE IF NOT EXISTS recommendations (
                uuid TEXT PRIMARY KEY,
                agronomist_id TEXT,
                client_id TEXT NOT NULL,
                farm_uuid TEXT NOT NULL,
                field_uuid TEXT NOT NULL,
                planting_uuid TEXT,
                title TEXT NOT NULL,
                description TEXT,
                application_type TEXT NOT NULL,
                recipe_data TEXT NOT NULL,
                scheduled_date TEXT NOT NULL,
                status TEXT DEFAULT 'PENDING',
                receita_adubacao_id TEXT,
                source_platform TEXT DEFAULT 'mobile',
                created_by TEXT,
                updated_by TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                FOREIGN KEY(farm_uuid) REFERENCES farms(uuid) ON DELETE CASCADE,
                FOREIGN KEY(field_uuid) REFERENCES fields(uuid) ON DELETE CASCADE,
                FOREIGN KEY(planting_uuid) REFERENCES plantings(uuid) ON DELETE SET NULL
            );`,
            // Fatia 3: Visitas técnicas offline-first do Agrônomo
            `CREATE TABLE IF NOT EXISTS technical_visits (
                uuid TEXT PRIMARY KEY,
                agronomist_id TEXT,
                client_id TEXT,
                client_name TEXT,
                farm_name TEXT,
                visit_date TEXT NOT NULL,
                visit_time TEXT,
                notes TEXT,
                status TEXT DEFAULT 'PENDENTE',
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                last_updated TEXT NOT NULL
            );`,
            // Fatia 3: Cache local da carteira de clientes do Agrônomo para uso em campo offline
            `CREATE TABLE IF NOT EXISTS agronomist_clients_cache (
                client_id TEXT PRIMARY KEY,
                link_id TEXT,
                agronomist_id TEXT,
                name TEXT,
                phone TEXT,
                farm_name TEXT,
                hectares REAL DEFAULT 0,
                status TEXT DEFAULT 'ACTIVE',
                link_type TEXT DEFAULT 'CLIENT',
                last_updated TEXT NOT NULL
            );`
        ];

        for (const query of queries) {
            await executeQuery(query);
        }

        // Segurança (Fatia 1): remover qualquer backdoor local legado ADMIN com senha em texto puro
        try {
            await executeQuery("DELETE FROM usuarios WHERE usuario = 'ADMIN' AND senha = '1234'", [], { skipAudit: true });
        } catch (adminCleanupErr) {
            console.warn('⚠️ Aviso ao limpar seed legado ADMIN:', adminCleanupErr?.message || adminCleanupErr);
        }

        // MIGRATION: Migrações Individuais Seguras para 'usuarios' via PRAGMA
        try {
            const tableInfo = await executeQuery('PRAGMA table_info(usuarios)');
            const columns = [];
            for (let i = 0; i < tableInfo.rows.length; i++) {
                columns.push(tableInfo.rows.item(i).name);
            }
            if (!columns.includes('email')) await executeQuery('ALTER TABLE usuarios ADD COLUMN email TEXT');
            if (!columns.includes('uuid')) await executeQuery('ALTER TABLE usuarios ADD COLUMN uuid TEXT');
            if (!columns.includes('nome_completo')) {
                await executeQuery('ALTER TABLE usuarios ADD COLUMN nome_completo TEXT');
                console.log('✅ Migração: Coluna nome_completo adicionada com sucesso.');
            }
            if (!columns.includes('telefone')) await executeQuery('ALTER TABLE usuarios ADD COLUMN telefone TEXT');
            if (!columns.includes('endereco')) await executeQuery('ALTER TABLE usuarios ADD COLUMN endereco TEXT');
            if (!columns.includes('avatar')) await executeQuery('ALTER TABLE usuarios ADD COLUMN avatar TEXT');
            if (!columns.includes('provider')) await executeQuery('ALTER TABLE usuarios ADD COLUMN provider TEXT DEFAULT "local"');
            if (!columns.includes('avatar_url')) await executeQuery('ALTER TABLE usuarios ADD COLUMN avatar_url TEXT');
            if (!columns.includes('role')) await executeQuery('ALTER TABLE usuarios ADD COLUMN role TEXT DEFAULT "CLIENTE"');
            // Fatia 1: preparação local para conta única com perfis duplos
            if (!columns.includes('is_producer')) await executeQuery('ALTER TABLE usuarios ADD COLUMN is_producer INTEGER DEFAULT 0');
            if (!columns.includes('is_agronomist')) await executeQuery('ALTER TABLE usuarios ADD COLUMN is_agronomist INTEGER DEFAULT 0');
            if (!columns.includes('active_mode')) await executeQuery('ALTER TABLE usuarios ADD COLUMN active_mode TEXT DEFAULT "PRODUTOR"');
            if (!columns.includes('crea_numero')) await executeQuery('ALTER TABLE usuarios ADD COLUMN crea_numero TEXT');
            if (!columns.includes('crea_uf')) await executeQuery('ALTER TABLE usuarios ADD COLUMN crea_uf TEXT');
            if (!columns.includes('especialidade')) await executeQuery('ALTER TABLE usuarios ADD COLUMN especialidade TEXT');
            if (!columns.includes('crea_status')) await executeQuery('ALTER TABLE usuarios ADD COLUMN crea_status TEXT DEFAULT "PENDING"');
        } catch (e) {
            console.error('⚠️ Erro crítico na migração da tabela usuarios:', e);
        }
        try { await executeQuery('CREATE UNIQUE INDEX IF NOT EXISTS idx_usuarios_uuid ON usuarios(uuid)'); } catch(e) {}

        // MIGRATION: Cadastro (v4.0 e v8.1)
        try { await executeQuery('ALTER TABLE cadastro ADD COLUMN estocavel INTEGER DEFAULT 1'); } catch(e) {}
        try { await executeQuery('ALTER TABLE cadastro ADD COLUMN vendavel INTEGER DEFAULT 1'); } catch(e) {}
        try { await executeQuery('ALTER TABLE cadastro ADD COLUMN fator_conversao REAL DEFAULT 1'); } catch(e) {}
        try { await executeQuery('ALTER TABLE cadastro ADD COLUMN status_curadoria TEXT DEFAULT "APROVADO"'); } catch(e) {}
        // MIGRATION: v2_produtos -> kb_products (Fatia 7 Decisão #1)
        try { await executeQuery('ALTER TABLE v2_produtos ADD COLUMN kb_product_id TEXT'); } catch(e) {}

        // MIGRATION: Compras (v4.0 e v7.1)
        try { await executeQuery('ALTER TABLE compras ADD COLUMN fornecedor_uuid TEXT'); } catch(e) {}
        try { await executeQuery('ALTER TABLE compras ADD COLUMN detalhes TEXT'); } catch(e) {}

        // MIGRATION: Colheita (v4.1)
        try { await executeQuery('ALTER TABLE colheitas ADD COLUMN congelado REAL DEFAULT 0'); } catch(e) {}

        // MIGRATION: App Settings (FASE 10)
        try {
            await executeQuery(`
                CREATE TABLE IF NOT EXISTS app_settings (
                    id INTEGER PRIMARY KEY CHECK (id = 1),
                    primary_color TEXT DEFAULT '#059669',
                    theme_mode TEXT DEFAULT 'system',
                    fazenda_nome TEXT,
                    fazenda_produtor TEXT,
                    fazenda_documento TEXT,
                    fazenda_telefone TEXT,
                    fazenda_email TEXT,
                    fazenda_logo TEXT,
                    fin_moeda TEXT DEFAULT 'R$',
                    fin_mes_fiscal INTEGER DEFAULT 1,
                    fin_calc_margem INTEGER DEFAULT 0,
                    fin_vinc_custo INTEGER DEFAULT 0,
                    fin_meta_lucro REAL,
                    clima_api_key TEXT,
                    clima_cidade TEXT,
                    clima_gps INTEGER DEFAULT 1,
                    clima_ativo INTEGER DEFAULT 1,
                    rel_incluir_logo INTEGER DEFAULT 1,
                    rel_modelo TEXT DEFAULT 'resumido',
                    img_qualidade REAL DEFAULT 0.8,
                    img_limite INTEGER DEFAULT 3,
                    updated_at TEXT
                )
            `);
            await executeQuery(`INSERT OR IGNORE INTO app_settings (id, updated_at) VALUES (1, ?)`, [new Date().toISOString()]);
            console.log('✅ Tabela app_settings verificada/criada com sucesso');
        } catch (e) { console.error('❌ Erro app_settings', e); }

        // MIGRATION: Adubação (v5.4)
        try {
            await executeQuery(`CREATE TABLE IF NOT EXISTS planos_adubacao (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                nome_plano TEXT NOT NULL,
                cultura TEXT,
                tipo_aplicacao TEXT,
                area_local TEXT,
                descricao_tecnica TEXT,
                status TEXT DEFAULT 'PLANEJADO',
                data_criacao TEXT NOT NULL,
                data_aplicacao TEXT,
                anexos_uri TEXT,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            )`);
            console.log('✅ Tabela planos_adubacao criada/verificada');
        } catch (e) { console.error('Erro table planos_adubacao:', e); }


        // --- ARQUITETURA PROFISSIONAL MONITORAMENTO v6.0 ---

        // 1. MONITORAMENTO (Núcleo)
        try {
            // Se já existir a tabela antiga, podemos renomear ou apenas criar a nova se não existir.
            // Para garantir a estrutura nova, vamos criar 'monitoramento_v6' ou alterar a estrutura.
            // Dada a mudança radical, vou criar tabelas novas limpas para esta arquitetura e
            // o app usará elas.

            await executeQuery(`CREATE TABLE IF NOT EXISTS v2_monitoramentos (
                uuid TEXT PRIMARY KEY,
                usuario_id TEXT,
                area_id TEXT,
                cultura_id TEXT,
                data TEXT NOT NULL,
                observacao_usuario TEXT,
                status TEXT DEFAULT 'RASCUNHO', -- RASCUNHO / CONFIRMADO
                nivel_confianca TEXT DEFAULT 'TÉCNICO', -- INFORMATIVO / TÉCNICO / VALIDADO
                severidade TEXT,
                categoria TEXT,
                geoloc TEXT, -- Latitude,Longitude
                criado_em TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                last_updated TEXT NOT NULL
            )`);
            try { await executeQuery('ALTER TABLE v2_monitoramentos ADD COLUMN severidade TEXT'); } catch (_) {}
            try { await executeQuery('ALTER TABLE v2_monitoramentos ADD COLUMN categoria TEXT'); } catch (_) {}
            try { await executeQuery('ALTER TABLE v2_monitoramentos ADD COLUMN is_deleted INTEGER DEFAULT 0'); } catch (_) {}
        } catch (e) { console.error('Erro table v2_monitoramentos', e); }

        // 2. MONITORAMENTO MÍDIA
        try {
            await executeQuery(`CREATE TABLE IF NOT EXISTS v2_monitoramentos_midia (
                uuid TEXT PRIMARY KEY,
                monitoramento_uuid TEXT NOT NULL,
                tipo TEXT NOT NULL, -- IMAGEM / PDF / TEXTO
                caminho_arquivo TEXT NOT NULL,
                criado_em TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                last_updated TEXT NOT NULL,
                FOREIGN KEY(monitoramento_uuid) REFERENCES v2_monitoramentos(uuid)
            )`);
        } catch (e) { console.error('Erro table v2_monitoramentos_midia', e); }

        // 3. ANÁLISE IA (Resultados)
        try {
            await executeQuery(`CREATE TABLE IF NOT EXISTS analise_ia (
                uuid TEXT PRIMARY KEY,
                monitoramento_uuid TEXT NOT NULL,
                classificacao_principal TEXT,
                classificacoes_secundarias TEXT,
                sintomas TEXT,
                causa_provavel TEXT,
                tipo_problema TEXT, -- DOENCA / PRAGA / DEFICIENCIA / MANEJO
                nutriente TEXT,
                sugestao_controle TEXT,
                produtos_citados TEXT,
                dosagem TEXT,
                forma_aplicacao TEXT,
                observacoes_tecnicas TEXT,
                fonte_informacao TEXT,
                criado_em TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                last_updated TEXT NOT NULL,
                FOREIGN KEY(monitoramento_uuid) REFERENCES v2_monitoramentos(uuid)
            )`);
        } catch (e) { console.error('Erro table analise_ia', e); }

        // 4. BASE DE CONHECIMENTO (Refinada)
        try {
            await executeQuery(`CREATE TABLE IF NOT EXISTS base_conhecimento_pro (
                uuid TEXT PRIMARY KEY,
                tipo TEXT NOT NULL,
                cultura_id TEXT,
                titulo TEXT NOT NULL,
                descricao TEXT,
                sintomas TEXT,
                causas TEXT,
                controle TEXT,
                fonte TEXT,
                nivel_confianca TEXT,
                ativo INTEGER DEFAULT 1,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0
            )`);

            // Seed Inicial Pro
            const count = await executeQuery('SELECT COUNT(*) as c FROM base_conhecimento_pro');
            if (count.rows.item(0).c === 0) {
                await seedKnowledgeBasePro();
            }

        } catch (e) { console.error('Erro table base_conhecimento_pro', e); }

        // MIGRATION: Cadastro V7.0 (Campos Agrícolas Avançados)
        try {
            const newCols = [
                'principio_ativo TEXT',
                'classe_toxicologica TEXT',
                'composicao TEXT',
                'preco_venda REAL DEFAULT 0',
                'descricao_ia TEXT',         // V7.0: IA Cache
                'validado_por TEXT',         // V7.0: Validação
                'data_validacao TEXT'        // V7.0: Data Val
            ];
            for (const col of newCols) {
                try { await executeQuery(`ALTER TABLE cadastro ADD COLUMN ${col}`); } catch (e) { }
            }
            console.log('✅ Colunas V7.0 (Cadastro Agrícola & IA) verificadas.');
        } catch (e) { }

        // MIGRATION: Cadastro V8.0 (Catálogo Rico - Master Plan)
        try {
            const newColsV8 = [
                'fabricante TEXT',
                'nutrientes TEXT',
                'dose_padrao TEXT',
                'bula_texto TEXT',
                'bula_url TEXT'
            ];
            for (const col of newColsV8) {
                try { await executeQuery(`ALTER TABLE cadastro ADD COLUMN ${col}`); } catch (e) { }
            }
        } catch (e) { }

        // MIGRATION: Financeiro e Custeio V9.0 (Master Plan Fase 4)
        try {
            const newColsCadastroV9 = [
                'preco_unitario REAL DEFAULT 0'
            ];
            for (const col of newColsCadastroV9) {
                try { await executeQuery(`ALTER TABLE cadastro ADD COLUMN ${col}`); } catch (e) { }
            }

            const newColsFinanceiroV9 = [
                'talhao_uuid TEXT',
                'operacao_uuid TEXT'
            ];
            for (const col of newColsFinanceiroV9) {
                try { await executeQuery(`ALTER TABLE financeiro_transacoes ADD COLUMN ${col}`); } catch (e) { }
            }
            console.log('✅ Colunas V9.0 (Módulo Financeiro & Custeio) verificadas.');
        } catch (e) { }

        // MIGRATION: V7.0 - Tabelas de Mídia e Auditoria
        try {
            await executeQuery(`CREATE TABLE IF NOT EXISTS cadastro_midia (
                uuid TEXT PRIMARY KEY,
                produto_uuid TEXT NOT NULL,
                tipo TEXT NOT NULL,        -- 'FOTO_PRODUTO' ou 'ROTULO_BULA'
                caminho_local TEXT,        -- Path no dispositivo
                url_remota TEXT,           -- URL no Cloud/Storage
                ocr_texto_bruto TEXT,      -- Texto extraído via OCR desta imagem
                criado_em TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                FOREIGN KEY(produto_uuid) REFERENCES v2_produtos(id)
            )`);

            await executeQuery(`CREATE TABLE IF NOT EXISTS auditoria_cadastro (
                alterado_por TEXT NOT NULL,
                data_alteracao TEXT NOT NULL
            )`);
            console.log('✅ Tabelas V7.0 (Mídia e Auditoria) criadas/verificadas');
        } catch (e) { console.error('Erro migração V7.0', e); }


        const tablesToCheck = ['usuarios', 'colheitas', 'monitoramento', 'vendas', 'estoque', 'compras', 'plantio', 'custos', 'descarte', 'v2_produtos', 'clientes', 'culturas', 'maquinas', 'manutencao_frota', 'receitas', 'planos_adubacao'];
        for (const table of tablesToCheck) {
            try { 
                await executeQuery(`ALTER TABLE ${table} ADD COLUMN is_deleted INTEGER DEFAULT 0`); 
            } catch (e) { }
            try {
                await executeQuery(`UPDATE ${table} SET is_deleted = 0 WHERE is_deleted IS NULL`);
            } catch (e) { }
        }

        // MIGRATION: Coluna Anexo para Notas Fiscais e Recibos
        const tablesWithAttachments = ['compras', 'vendas', 'colheitas', 'custos'];
        for (const table of tablesWithAttachments) {
            try { await executeQuery(`ALTER TABLE ${table} ADD COLUMN anexo TEXT`); } catch (e) { }
        }
        console.log('✅ Colunas de Anexo migradas');

        // MIGRATION: Outbox Pattern (Fila de Postagem) + Watermark Metadata
        try {
            await executeQuery(`
                CREATE TABLE IF NOT EXISTS sync_outbox (
                    uuid TEXT PRIMARY KEY,
                    tabela TEXT NOT NULL,
                    registro_uuid TEXT,
                    acao TEXT NOT NULL,
                    payload_json TEXT,
                    status TEXT DEFAULT 'PENDENTE',
                    tentativas INTEGER DEFAULT 0,
                    last_error TEXT,
                    criado_em TEXT NOT NULL
                )
            `, [], { skipAudit: true });
            try { await executeQuery('ALTER TABLE sync_outbox ADD COLUMN last_error TEXT', [], { skipAudit: true }); } catch (_) { }
            await executeQuery(`
                CREATE TABLE IF NOT EXISTS sync_metadata (
                    table_name TEXT PRIMARY KEY,
                    last_pull_watermark TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
            `, [], { skipAudit: true });
            console.log('✅ Tabelas sync_outbox e sync_metadata verificadas/criadas com sucesso');
        } catch (e) { console.error('Erro na migração do sync_outbox', e); }

        console.log('✅ Soft delete migrado');

        await generateOutboxTriggers();

        console.log('✅ Arquitetura Monitoramento v6.0 Implementada');

        // MIGRATION: V8.0 - Módulo de Centro de Custos Profissional
        try {
            await executeQuery(`CREATE TABLE IF NOT EXISTS cost_categories (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                type TEXT,
                is_default INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0,
                created_at TEXT
            )`);

            await executeQuery(`CREATE TABLE IF NOT EXISTS costs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                category_id INTEGER NOT NULL,
                culture_id INTEGER,
                fleet_id INTEGER,
                quantity REAL,
                unit_value REAL,
                total_value REAL,
                notes TEXT,
                created_at TEXT,
                is_deleted INTEGER DEFAULT 0,
                FOREIGN KEY(category_id) REFERENCES cost_categories(id)
            )`);
            console.log('✅ Tabelas de Custos V8.0 verificadas');
        } catch (e) { }

        // MIGRATION: Monitoramento Geoloc (v7.2)
        try {
            await executeQuery('ALTER TABLE v2_monitoramentos ADD COLUMN geoloc TEXT');
            console.log('✅ Coluna geoloc adicionada em v2_monitoramentos');
        } catch (e) { }

        try {
            // Seed das categorias padrão
            const countCat = await executeQuery('SELECT COUNT(*) as c FROM cost_categories');
            if (countCat.rows.item(0).c === 0) {
                const defaultCategories = [
                    { name: 'Mão de Obra', type: 'variavel' },
                    { name: 'Combustível', type: 'variavel' },
                    { name: 'Manutenção', type: 'variavel' },
                    { name: 'Insumos', type: 'variavel' },
                    { name: 'Energia', type: 'fixa' },
                    { name: 'Frete', type: 'variavel' },
                    { name: 'Outros', type: 'variavel' }
                ];
                for (const cat of defaultCategories) {
                    await executeQuery(
                        `INSERT INTO cost_categories (name, type, is_default, created_at) VALUES (?, ?, ?, ?)`,
                        [cat.name, cat.type, 1, new Date().toISOString()]
                    );
                }
                console.log('✅ Categorias de Custos base criadas via Seed');
            }
            console.log('✅ Módulo de Custos Profissional (V8.0) criado/verificado');
        } catch (e) {
            console.log('❌ Erro migração V8.0 (Custos):', e.message || e);
        }

        // MIGRATION: V8.1 - Notas Manuais Caderno Agrícola
        try {
            await executeQuery(`CREATE TABLE IF NOT EXISTS caderno_notas (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                uuid TEXT UNIQUE NOT NULL,
                observacao TEXT NOT NULL,
                data TEXT NOT NULL,
                last_updated TEXT NOT NULL,
                sync_status INTEGER DEFAULT 0,
                is_deleted INTEGER DEFAULT 0
            )`);
            console.log('✅ Tabela caderno_notas verificada/criada');
            // Fase 2: colunas do caderno técnico com foto, talhão, tag de praga/doença e GPS
            const cadernoColsFase2 = [
                'client_id TEXT',
                'agronomist_id TEXT',
                'field_uuid TEXT',
                'talhao_nome TEXT',
                'foto_uri TEXT',
                'praga_doenca_tag TEXT',
                'latitude REAL',
                'longitude REAL',
            ];
            for (const colDef of cadernoColsFase2) {
                try {
                    await executeQuery(`ALTER TABLE caderno_notas ADD COLUMN ${colDef}`, [], { skipAudit: true });
                } catch (_) {
                    // Coluna já existe
                }
            }
        } catch (e) { }

        // MIGRATION: Sync Support for Legacy Tables (v8.2)
        try { await executeQuery('ALTER TABLE usuarios ADD COLUMN uuid TEXT'); } catch (e) { }
        try { await executeQuery('ALTER TABLE usuarios ADD COLUMN sync_status INTEGER DEFAULT 0'); } catch (e) { }

        try { await executeQuery('ALTER TABLE estoque ADD COLUMN uuid TEXT'); } catch (e) { }
        try { await executeQuery('ALTER TABLE estoque ADD COLUMN sync_status INTEGER DEFAULT 0'); } catch (e) { }

        try {
            await executeQuery('ALTER TABLE app_settings ADD COLUMN usd_rate REAL DEFAULT 5.0');
            console.log('✅ Coluna usd_rate adicionada');
        } catch (e) { }

        // MIGRATION: User Roles Support (v9.0)
        try { await executeQuery("ALTER TABLE usuarios ADD COLUMN role TEXT DEFAULT 'CLIENTE'"); } catch (e) { }

        // MIGRATION: Sync Support for equipes and agronomist_codes (v9.1)
        try {
            await executeQuery('ALTER TABLE equipes ADD COLUMN sync_status INTEGER DEFAULT 0');
            console.log('✅ Coluna sync_status adicionada em equipes');
        } catch (e) { }

        try { await executeQuery('ALTER TABLE agronomist_codes ADD COLUMN last_updated TEXT'); } catch (e) { }
        try { await executeQuery('ALTER TABLE agronomist_codes ADD COLUMN sync_status INTEGER DEFAULT 0'); } catch (e) { }


    } catch (error) {
        console.error('❌ Erro ao criar tabelas:', error);
    }
};

const TABLES_TO_SYNC = [
    'usuarios', 'colheitas', 'vendas', 'compras', 'plantio', 'custos', 
    'descarte', 'v2_produtos', 'clientes', 'culturas', 'maquinas', 
    'manutencao_frota', 'planos_adubacao', 'etapas_adubacao',
    'equipes', 'financeiro_transacoes', 'farms', 'fields', 'plantings',
    'agronomist_codes', 'agronomist_client_links', 'products', 'recommendations'
];

const generateOutboxTriggers = async () => {
    try {
        for (const table of TABLES_TO_SYNC) {
            const pkKey = table === 'v2_produtos' ? 'id' : 'uuid';
            const pkExpr = `NEW.${pkKey}`;
            const payloadExpr = `'{"${pkKey}":"' || REPLACE(COALESCE(${pkExpr}, ''), '"', '') || '"}'`;
            const isoNowExpr = `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')`;

            // Recria triggers para aplicar correções em bancos já existentes
            await executeQuery(`DROP TRIGGER IF EXISTS outbox_insert_${table}`, [], { skipAudit: true });
            await executeQuery(`DROP TRIGGER IF EXISTS outbox_update_${table}`, [], { skipAudit: true });

            // INSERT Trigger (ISO-8601 + payload_json válido)
            await executeQuery(`
                CREATE TRIGGER IF NOT EXISTS outbox_insert_${table}
                AFTER INSERT ON ${table}
                FOR EACH ROW
                WHEN NEW.sync_status = 0
                BEGIN
                    INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em)
                    VALUES (lower(hex(randomblob(16))), '${table}', ${pkExpr}, 'INSERT', ${payloadExpr}, 'PENDENTE', 0, ${isoNowExpr});
                END;
            `, [], { skipAudit: true });

            // UPDATE Trigger: dispara também quando OLD.sync_status = 1 AND NEW.sync_status = 0
            await executeQuery(`
                CREATE TRIGGER IF NOT EXISTS outbox_update_${table}
                AFTER UPDATE ON ${table}
                FOR EACH ROW
                WHEN NEW.sync_status = 0 AND (OLD.sync_status = 1 OR OLD.sync_status = 0 OR OLD.sync_status IS NULL)
                BEGIN
                    INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em)
                    VALUES (lower(hex(randomblob(16))), '${table}', ${pkExpr}, 'UPDATE', ${payloadExpr}, 'PENDENTE', 0, ${isoNowExpr});
                END;
            `, [], { skipAudit: true });
        }
        console.log('✅ Triggers do Outbox gerados com sucesso!');
    } catch (e) {
        console.error('❌ Erro ao gerar Triggers do Outbox', e);
    }
};

// --- SEED PRO ---
const seedKnowledgeBasePro = async () => {
    try {
        const seeds = [
            // SOJA
            { tipo: 'DOENCA', titulo: 'Ferrugem Asiática da Soja', sintomas: 'Pontos esverdeados na face inferior da folha que evoluem para castanho-claro (urédias). Desfolha prematura.', causas: 'Fungo Phakopsora pachyrhizi', controle: 'Monitoramento constante e aplicação de fungicidas sistêmicos (triaróis/estrobilurinas).', fonte: 'Embrapa Soja', conf: 'VALIDADO' },
            { tipo: 'PRAGA', titulo: 'Percevejo-marrom', sintomas: 'Danos nas vagens e grãos, causando "chochamento" e retenção foliar.', causas: 'Euschistus heros', controle: 'Inseticidas químicos (neonicotinoides) e controle biológico (Telenomus podisi).', fonte: 'Embrapa', conf: 'VALIDADO' },
            { tipo: 'DOENCA', titulo: 'Antracnose (Soja)', sintomas: 'Manchas negras nas nervuras das folhas, hastes e vagens. Vagens contorcidas.', causas: 'Colletotrichum truncatum', controle: 'Uso de sementes sadias, tratamento de sementes e rotação de culturas.', fonte: 'Manual Fitossanitário', conf: 'VALIDADO' },
            { tipo: 'PRAGA', titulo: 'Lagarta-da-soja', sintomas: 'Desfolha intensa, deixando apenas as nervuras. Ocorre no estágio vegetativo e reprodutivo.', causas: 'Anticarsia gemmatalis', controle: 'Baculovírus e inseticidas seletivos.', fonte: 'Embrapa', conf: 'VALIDADO' },

            // MILHO
            { tipo: 'PRAGA', titulo: 'Lagarta-do-cartucho', sintomas: 'Folhas raspadas e perfuradas, cartucho destruído com presença de excrementos.', causas: 'Spodoptera frugiperda', controle: 'Milho Bt, Tratamento de sementes e inseticidas específicos.', fonte: 'Embrapa Milho', conf: 'VALIDADO' },
            { tipo: 'PRAGA', titulo: 'Cigarrinha-do-milho', sintomas: 'Vetor de molicutes (enfezamentos). Plantas com internódios curtos e espigas improdutivas.', causas: 'Dalbulus maidis', controle: 'Tratamento de sementes (Neonicotinoides), monitoramento e eliminação do milho tiguera.', fonte: 'Embrapa', conf: 'VALIDADO' },
            { tipo: 'DOENCA', titulo: 'Helmintosporiose', sintomas: 'Manchas necróticas elípticas (formato de charuto) nas folhas.', causas: 'Exserohilum turcicum', controle: 'Híbridos resistentes e fungicidas.', fonte: 'Rehagro', conf: 'VALIDADO' },

            // CAFÉ
            { tipo: 'PRAGA', titulo: 'Broca-do-café', sintomas: 'Frutos perfurados na região da coroa. Queda de frutos e perda de peso/qualidade.', causas: 'Hypothenemus hampei', controle: 'Colheita bem feita (repasse), iscas alcoólicas e Beauveria bassiana.', fonte: 'EPAMIG', conf: 'VALIDADO' },
            { tipo: 'DOENCA', titulo: 'Ferrugem do Cafeeiro', sintomas: 'Manchas alaranjadas pulverulentas na face inferior das folhas.', causas: 'Hemileia vastatrix', controle: 'Fungicidas cúpricos ou sistêmicos via solo/foliar.', fonte: 'Embrapa Café', conf: 'VALIDADO' },
            { tipo: 'PRAGA', titulo: 'Bicho-mineiro', sintomas: 'Larvas minam as folhas causando áreas necrosadas e desfolha.', causas: 'Leucoptera coffeella', controle: 'Inseticidas sistêmicos e preservação de inimigos naturais (vespas).', fonte: 'Manual Café', conf: 'VALIDADO' },

            // GERAL
            { tipo: 'DOENCA', titulo: 'Mofo Branco', sintomas: 'Micélio branco cotonoso em hastes e vagens. Formação de escleródios pretos.', causas: 'Sclerotinia sclerotiorum', controle: 'Rotação de culturas, cobertura do solo (palhada) e fungicidas específicos.', fonte: 'Embrapa', conf: 'VALIDADO' },
            { tipo: 'PRAGA', titulo: 'Mosca-branca', sintomas: 'Sucção de seiva, fumagina e transmissão de viroses (Mosaico Dourado).', causas: 'Bemisia tabaci', controle: 'Manejo integrado, rotação de inseticidas e eliminação de hospedeiros.', fonte: 'Embrapa', conf: 'VALIDADO' },
            { tipo: 'PRAGA', titulo: 'Ácaro-rajado', sintomas: 'Pontos cloróticos nas folhas, presença de teias na face inferior.', causas: 'Tetranychus urticae', controle: 'Acaricidas específicos.', fonte: 'Manual', conf: 'VALIDADO' },
            { tipo: 'DEFICIENCIA', titulo: 'Deficiência de Nitrogênio', sintomas: 'Amarelecimento generalizado das folhas velhas (clorose) em forma de V invertido (no milho).', causas: 'Baixa disponibilidade no solo', controle: 'Adubação nitrogenada de cobertura (Ureia).', fonte: 'Manual de Adubação', conf: 'VALIDADO' },
            { tipo: 'DEFICIENCIA', titulo: 'Deficiência de Potássio', sintomas: 'Clorose e necrose nas bordas das folhas velhas ("queima das pontas").', causas: 'Solo pobre em K', controle: 'Adubação potássica (Cloreto de Potássio).', fonte: 'Manual de Adubação', conf: 'VALIDADO' }
        ];

        // Limpar tabela antes de seedar (para garantir dados novos no dev)
        // await executeQuery('DELETE FROM base_conhecimento_pro'); 
        // Comentado para não zerar produção sem querer, mas para MVP dev é útil.
        // Vamos usar INSERT OR IGNORE baseado no titulo se possível, mas uuid é unico.
        // Melhor estratégia para seed dev: verificar count.

        const count = await executeQuery('SELECT COUNT(*) as c FROM base_conhecimento_pro');
        if (count.rows.item(0).c < 5) { // Se tiver pouco, reinicia/completa
            for (const s of seeds) {
                await executeQuery(
                    `INSERT INTO base_conhecimento_pro (uuid, tipo, titulo, sintomas, causas, controle, fonte, nivel_confianca, last_updated) 
                     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [uuidv4(), s.tipo, s.titulo, s.sintomas, s.causas, s.controle, s.fonte, s.conf, new Date().toISOString()]
                );
            }
            console.log('✅ Base de Conhecimento Seedada com sucesso!');
        }
    } catch (e) { console.error('Seed Error:', e); }
};

// ... (helpers)

// --- PLANOS DE ADUBAÇÃO (v5.4) ---

export const insertPlanoAdubacao = async (d) => {
    await executeQuery(
        `INSERT INTO planos_adubacao (uuid, nome_plano, cultura, tipo_aplicacao, area_local, descricao_tecnica, status, data_criacao, data_aplicacao, anexos_uri, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.uuid, up(d.nome_plano), up(d.cultura), up(d.tipo_aplicacao), up(d.area_local), d.descricao_tecnica, up(d.status), d.data_criacao, d.data_aplicacao, d.anexos_uri, new Date().toISOString(), 0]
    );
};

export const updatePlanoAdubacao = async (uuid, d) => {
    await executeQuery(
        `UPDATE planos_adubacao SET nome_plano = ?, cultura = ?, tipo_aplicacao = ?, area_local = ?, descricao_tecnica = ?, status = ?, data_aplicacao = ?, anexos_uri = ?, last_updated = ?, sync_status = 0 WHERE uuid = ?`,
        [up(d.nome_plano), up(d.cultura), up(d.tipo_aplicacao), up(d.area_local), d.descricao_tecnica, up(d.status), d.data_aplicacao, d.anexos_uri, new Date().toISOString(), uuid]
    );
};

export const getPlanosAdubacao = async () => {
    const res = await executeQuery('SELECT * FROM planos_adubacao ORDER BY data_criacao DESC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const deletePlanoAdubacao = async (uuid) => {
    await executeQuery('DELETE FROM planos_adubacao WHERE uuid = ?', [uuid]);
};

// --- CADERNO DE NOTAS (v8.1) ---

export const insertCadernoNota = async (d) => {
    const uuid = d.uuid || uuidv4();
    const nowIso = new Date().toISOString();
    const obsUpper = up(d.observacao);
    const dataStr = d.data || nowIso;

    try {
        await executeQuery(
            `INSERT INTO caderno_notas (
                uuid, observacao, data, last_updated, sync_status,
                client_id, agronomist_id, field_uuid, talhao_nome, foto_uri, praga_doenca_tag, latitude, longitude
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                uuid,
                obsUpper,
                dataStr,
                nowIso,
                0,
                d.client_id || null,
                d.agronomist_id || null,
                d.field_uuid || null,
                d.talhao_nome || null,
                d.foto_uri || null,
                d.praga_doenca_tag || null,
                d.latitude ?? null,
                d.longitude ?? null,
            ]
        );
    } catch {
        // Fallback compatível com schema mínimo pré-migração
        await executeQuery(
            `INSERT INTO caderno_notas (uuid, observacao, data, last_updated, sync_status) VALUES (?, ?, ?, ?, ?)`,
            [uuid, obsUpper, dataStr, nowIso, 0]
        );
    }

    try {
        const SyncWorkerMod = require('../services/SyncWorker');
        const worker = SyncWorkerMod?.SyncWorker || SyncWorkerMod?.default;
        if (typeof worker?.enqueue === 'function') {
            await worker.enqueue('caderno_notas', 'INSERT', uuid, {
                uuid,
                observacao: obsUpper,
                data: dataStr,
                last_updated: nowIso,
                client_id: d.client_id || null,
                agronomist_id: d.agronomist_id || null,
                field_id: d.field_uuid || null,
                talhao_nome: d.talhao_nome || null,
                foto_uri: d.foto_uri || null,
                praga_doenca_tag: d.praga_doenca_tag || null,
                latitude: d.latitude ?? null,
                longitude: d.longitude ?? null,
            });
        }
    } catch {
        // Sync outbox opcional em testes unitários
    }

    return uuid;
};

export const getCadernoNotas = async () => {
    const res = await executeQuery('SELECT * FROM caderno_notas WHERE is_deleted = 0 ORDER BY data DESC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const deleteCadernoNota = async (uuid) => {
    await executeQuery('UPDATE caderno_notas SET is_deleted = 1, sync_status = 0 WHERE uuid = ?', [uuid]);
};

// --- HELPER PARA MAIÚSCULAS ---
const up = (text) => text ? text.toString().toUpperCase().trim() : '';

// --- CONFIG ---
export const setConfig = async (chave, valor) => {
    try { await executeQuery('INSERT OR REPLACE INTO config (chave, valor) VALUES (?, ?)', [chave, valor]); } catch (e) { }
};

export const getConfig = async (chave) => {
    try {
        const result = await executeQuery('SELECT valor FROM config WHERE chave = ?', [chave]);
        return result.rows.length > 0 ? result.rows.item(0).valor : null;
    } catch (e) { return null; }
};

// --- USUÁRIOS ---
export const insertUsuario = async (u) => {
    const uuid = u.uuid || uuidv4();
    await executeQuery(`INSERT INTO usuarios (uuid, usuario, senha, nivel, role, email, nome_completo, telefone, endereco, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [uuid, up(u.usuario), u.senha, up(u.nivel), u.role || 'CLIENTE', u.email ? u.email.trim() : null, up(u.nome_completo), u.telefone, up(u.endereco), new Date().toISOString()]);
};

export const updateUsuario = async (u) => {
    await executeQuery(`UPDATE usuarios SET senha = ?, nivel = ?, role = ?, email = ?, nome_completo = ?, telefone = ?, endereco = ?, last_updated = ? WHERE uuid = ?`,
        [u.senha, up(u.nivel), u.role || 'CLIENTE', u.email ? u.email.trim() : null, up(u.nome_completo), u.telefone, up(u.endereco), new Date().toISOString(), u.uuid]);
};

export const getUsuarios = async () => {
    const res = await executeQuery('SELECT * FROM usuarios WHERE is_deleted = 0 ORDER BY usuario ASC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const deleteUsuario = async (identifier) => {
    if (typeof identifier === 'string' && identifier.length > 10) {
        await executeQuery('UPDATE usuarios SET is_deleted = 1 WHERE uuid = ?', [identifier]);
    } else {
        await executeQuery('UPDATE usuarios SET is_deleted = 1 WHERE id = ?', [identifier]);
    }
};

// --- UTILS PARA TRANSACTION OUTBOX ---
export const addToOutbox = async (tabela, acao, registro_uuid, payload) => {
    try {
        const payload_json = payload ? JSON.stringify(payload) : null;
        await executeQuery(
            `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
            [uuidv4(), tabela, registro_uuid, acao, payload_json, new Date().toISOString()]
        );
    } catch (e) {
        console.error('Erro ao adicionar na fila Outbox:', e);
    }
};

export const getPendingOutbox = async () => {
    const res = await executeQuery("SELECT * FROM sync_outbox WHERE status = 'PENDENTE' ORDER BY criado_em ASC LIMIT 50");
    const outbox = [];
    for (let i = 0; i < res.rows.length; i++) {
        outbox.push(res.rows.item(i));
    }
    return outbox;
};

export const markOutboxSuccess = async (uuid) => {
    await executeQuery("UPDATE sync_outbox SET status = 'CONCLUIDO' WHERE uuid = ?", [uuid]);
    // Optionally delete it to save space: await executeQuery("DELETE FROM sync_outbox WHERE uuid = ?", [uuid]);
};

export const incrementOutboxRetry = async (uuid) => {
    await executeQuery("UPDATE sync_outbox SET tentativas = tentativas + 1 WHERE uuid = ?", [uuid]);
};

// ----------------------------------------------------
// OPERAÇÕES DE MÓDULOS AGRÍCOLAS
// ----------------------------------------------------

export const insertColheita = async (c) => {
    await executeQuery(
        `INSERT INTO colheitas (uuid, cultura, produto, quantidade, congelado, data, observacao, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [c.uuid, up(c.cultura), up(c.produto), c.quantidade, c.congelado || 0, c.data, up(c.observacao), new Date().toISOString(), 0]
    );
    await atualizarEstoque(c.produto, c.quantidade, c.data);
};

export const updateColheita = async (uuid, dados) => {
    // Primeiro desfazer o estoque da quantidade antiga é complexo sem ler antes, 
    // mas para simplificar vamos assumir que a UI lida ou o usuário ajusta estoque se errar muito.
    // O ideal seria ler, subtrair, adicionar novo.
    const ant = await executeQuery('SELECT * FROM colheitas WHERE uuid = ?', [uuid]);
    if (ant.rows.length > 0) {
        const old = ant.rows.item(0);
        await atualizarEstoque(old.produto, -old.quantidade, old.data); // Reverte com data original
    }

    await executeQuery(
        `UPDATE colheitas SET cultura = ?, produto = ?, quantidade = ?, congelado = ?, data = ?, observacao = ?, last_updated = ?, sync_status = 0 WHERE uuid = ?`,
        [up(dados.cultura), up(dados.produto), dados.quantidade, dados.congelado || 0, dados.data, up(dados.observacao), new Date().toISOString(), uuid]
    );
    await atualizarEstoque(dados.produto, dados.quantidade, dados.data); // Aplica novo com data nova
};

export const deleteColheita = async (uuid) => {
    const ant = await executeQuery('SELECT * FROM colheitas WHERE uuid = ?', [uuid]);
    if (ant.rows.length > 0) {
        const old = ant.rows.item(0);
        await atualizarEstoque(old.produto, -old.quantidade); // Reverte estoque
    }
    await executeQuery('UPDATE colheitas SET is_deleted = 1, sync_status = 0 WHERE uuid = ?', [uuid]);
};

export const getColheitasRecentes = async () => {
    const res = await executeQuery('SELECT * FROM colheitas WHERE is_deleted = 0 ORDER BY data DESC, id DESC LIMIT 50');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const insertVenda = async (v) => {
    const now = new Date().toISOString();
    await executeQuery(
        `INSERT INTO vendas (uuid, cliente, produto, quantidade, valor, data, observacao, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [v.uuid, up(v.cliente), up(v.produto), v.quantidade, v.valor, v.data, up(v.observacao), now, 0]
    );

    // LÓGICA V4.1: BAIXA DE ESTOQUE POR RECEITA (unificada em v2_produtos)
    let resEstoque = null;
    try {
        // 1. Descobrir ID do produto vendido pelo Nome em v2_produtos
        const prodRes = await executeQuery('SELECT id AS uuid FROM v2_produtos WHERE nome = ? AND is_deleted = 0', [up(v.produto)]);
        if (prodRes.rows.length > 0) {
            const paiUuid = prodRes.rows.item(0).uuid;

            // 2. Verificar se tem Receita
            const receitaRes = await executeQuery('SELECT * FROM receitas WHERE produto_pai_uuid = ?', [paiUuid]);

            if (receitaRes.rows.length > 0) {
                // TEM RECEITA: Baixar componentes
                console.log(`📦 Produto ${v.produto} tem receita. Baixando ingredientes...`);
                for (let i = 0; i < receitaRes.rows.length; i++) {
                    const ingrediente = receitaRes.rows.item(i);
                    const qtdIngrediente = ingrediente.quantidade * v.quantidade; // Qtd Receita * Qtd Venda

                    // Descobrir nome do filho para baixar estoque
                    const filhoRes = await executeQuery('SELECT nome FROM v2_produtos WHERE id = ?', [ingrediente.item_filho_uuid]);
                    if (filhoRes.rows.length > 0) {
                        const nomeFilho = filhoRes.rows.item(0).nome;
                        await atualizarEstoque(nomeFilho, -qtdIngrediente, v.data);
                        console.log(`   - Baixado: ${qtdIngrediente} de ${nomeFilho}`);
                    }
                }
            } else {
                // SEM RECEITA: Baixa o produto direto (Comportamento Clássico)
                resEstoque = await atualizarEstoque(v.produto, -v.quantidade, v.data);
            }
        } else {
            // Produto não cadastrado (Avulso): Baixa direto pelo nome
            resEstoque = await atualizarEstoque(v.produto, -v.quantidade, v.data);
        }
    } catch (e) {
        console.error("Erro na baixa de estoque receita:", e);
        // Fallback: tenta baixar o principal se der erro
        resEstoque = await atualizarEstoque(v.produto, -v.quantidade, v.data);
    }
    return resEstoque;
};

/**
 * Baixa automática de encomendas (v2_encomendas) vinculadas à venda (FIFO por data prevista).
 * Funciona tanto quando vindo de "Dar Baixa" (orderId) quanto por correspondência Cliente + Produto.
 */
export const deduzirEncomendasDaVenda = async ({
    orderId = null,
    cliente,
    produto,
    quantidade,
    nowIso = new Date().toISOString(),
}) => {
    const qtyToDeduct = Number(quantidade) || 0;
    if (qtyToDeduct <= 0) {
        return { totalDescontado: 0, encomendasAtualizadas: 0 };
    }

    const cleanCliente = up(cliente);
    const cleanProduto = up(produto);
    let candidateOrders = [];

    if (orderId) {
        const resById = await executeQuery(
            `SELECT * FROM v2_encomendas WHERE id = ? AND is_deleted = 0 AND status IN ('PENDENTE', 'PARCIAL') AND quantidade_restante > 0`,
            [orderId]
        );
        for (let i = 0; i < resById.rows.length; i++) candidateOrders.push(resById.rows.item(i));
    }

    if (candidateOrders.length === 0 && cleanCliente && cleanProduto) {
        const resMatch = await executeQuery(
            `SELECT * FROM v2_encomendas
             WHERE is_deleted = 0
               AND status IN ('PENDENTE', 'PARCIAL')
               AND quantidade_restante > 0
               AND UPPER(TRIM(cliente_nome)) = ?
               AND UPPER(TRIM(produto_nome)) = ?
             ORDER BY data_prevista ASC, created_at ASC`,
            [cleanCliente, cleanProduto]
        );
        for (let i = 0; i < resMatch.rows.length; i++) candidateOrders.push(resMatch.rows.item(i));
    }

    let restante = qtyToDeduct;
    let totalDescontado = 0;
    let encomendasAtualizadas = 0;

    for (const enc of candidateOrders) {
        if (restante <= 0) break;
        const saldoAtual = Number(enc.quantidade_restante) || 0;
        if (saldoAtual <= 0) continue;

        const abate = Math.min(restante, saldoAtual);
        const novaRestante = Math.max(0, saldoAtual - abate);
        const novoStatus = novaRestante <= 0 ? 'CONCLUIDA' : 'PARCIAL';

        await executeQuery(
            `UPDATE v2_encomendas SET quantidade_restante = ?, status = ?, last_updated = ?, sync_status = 0 WHERE id = ?`,
            [novaRestante, novoStatus, nowIso, enc.id]
        );

        const payload = JSON.stringify({
            id: enc.id,
            quantidade_restante: novaRestante,
            status: novoStatus,
            last_updated: nowIso,
        });
        await executeQuery(
            `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em) VALUES (?, 'v2_encomendas', ?, 'UPDATE', ?, 'PENDENTE', 0, ?)`,
            [uuidv4(), enc.id, payload, nowIso],
            { skipAudit: true }
        );

        restante -= abate;
        totalDescontado += abate;
        encomendasAtualizadas += 1;
    }

    return { totalDescontado, encomendasAtualizadas };
};

export const updateVenda = async (uuid, v) => {
    const ant = await executeQuery('SELECT * FROM vendas WHERE uuid = ?', [uuid]);
    if (ant.rows.length > 0) {
        const old = ant.rows.item(0);
        await atualizarEstoque(old.produto, old.quantidade); // Devolve ao estoque (reverte saída)
    }

    await executeQuery(
        `UPDATE vendas SET cliente = ?, produto = ?, quantidade = ?, valor = ?, data = ?, observacao = ?, last_updated = ?, sync_status = 0 WHERE uuid = ?`,
        [up(v.cliente), up(v.produto), v.quantidade, v.valor, v.data, up(v.observacao), new Date().toISOString(), uuid]
    );
    await atualizarEstoque(v.produto, -v.quantidade); // Tira do estoque novamente com nova qtd
};

export const deleteVenda = async (uuid) => {
    const ant = await executeQuery('SELECT * FROM vendas WHERE uuid = ?', [uuid]);
    if (ant.rows.length > 0) {
        const old = ant.rows.item(0);
        await atualizarEstoque(old.produto, old.quantidade); // Devolve ao estoque
    }
    await executeQuery('UPDATE vendas SET is_deleted = 1, sync_status = 0 WHERE uuid = ?', [uuid]);
};

export const getVendasRecentes = async () => {
    const res = await executeQuery('SELECT * FROM vendas WHERE is_deleted = 0 ORDER BY data DESC, id DESC LIMIT 50');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const insertCompra = async (d) => {
    await executeQuery(`INSERT INTO compras (uuid, item, quantidade, valor, cultura, data, observacao, detalhes, last_updated, sync_status, anexo) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.uuid, up(d.item), d.quantidade, d.valor, up(d.cultura), d.data, up(d.observacao), up(d.detalhes), new Date().toISOString(), 0, d.anexo || null]);
    await atualizarEstoque(d.item, d.quantidade);
};

export const updateCompra = async (uuid, d) => {
    const ant = await executeQuery('SELECT * FROM compras WHERE uuid = ?', [uuid]);
    if (ant.rows.length > 0) {
        const old = ant.rows.item(0);
        await atualizarEstoque(old.item, -old.quantidade); // Reverte entrada (tira do estoque)
    }

    await executeQuery(`UPDATE compras SET item = ?, quantidade = ?, valor = ?, cultura = ?, data = ?, observacao = ?, detalhes = ?, last_updated = ?, sync_status = 0, anexo = ? WHERE uuid = ?`,
        [up(d.item), d.quantidade, d.valor, up(d.cultura), d.data, up(d.observacao), up(d.detalhes), new Date().toISOString(), d.anexo || null, uuid]);
    await atualizarEstoque(d.item, d.quantidade); // Adiciona nova qtd
};

export const deleteCompra = async (uuid) => {
    const ant = await executeQuery('SELECT * FROM compras WHERE uuid = ?', [uuid]);
    if (ant.rows.length > 0) {
        const old = ant.rows.item(0);
        await atualizarEstoque(old.item, -old.quantidade); // Reverte entrada
    }
    await executeQuery('UPDATE compras SET is_deleted = 1, sync_status = 0 WHERE uuid = ?', [uuid]);
};

export const getComprasRecentes = async () => {
    const res = await executeQuery('SELECT * FROM compras WHERE is_deleted = 0 ORDER BY data DESC, id DESC LIMIT 50');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const insertPlantio = async (d) => {
    await executeQuery(`INSERT INTO plantio (uuid, cultura, quantidade_pes, tipo_plantio, data, observacao, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.uuid, up(d.cultura), d.quantidade_pes, up(d.tipo_plantio), d.data, up(d.observacao), new Date().toISOString(), 0]);
};

export const insertCusto = async (d) => {
    await executeQuery(`INSERT INTO custos (uuid, produto, tipo, quantidade, valor_total, data, observacao, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [d.uuid, up(d.produto), up(d.tipo), d.quantidade, d.valor_total, d.data, up(d.observacao), new Date().toISOString(), 0]);
};

export const insertDescarte = async (d) => {
    await executeQuery(`INSERT INTO descarte (uuid, produto, quantidade_kg, motivo, data, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [d.uuid, up(d.produto), d.quantidade_kg, up(d.motivo), d.data, new Date().toISOString(), 0]);
    await atualizarEstoque(d.produto, -d.quantidade_kg);
};

// --- CADASTROS ---

export const insertCultura = async (d) => {
    const now = new Date().toISOString();
    await executeQuery(`INSERT INTO v2_culturas (id, nome, variedade, ciclo_dias, quantidade, unidade_medida, data_plantio, status, is_deleted, created_at, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 'pending')`,
        [d.uuid, up(d.nome), d.variedade || null, d.ciclo_dias || null, d.quantidade || null, d.unidade_medida || null, d.data_plantio || null, d.status || null, now]);
        
    const payload = JSON.stringify({
        id: d.uuid, nome: up(d.nome), variedade: d.variedade || null, ciclo_dias: d.ciclo_dias || null, quantidade: d.quantidade || null, unidade_medida: d.unidade_medida || null, data_plantio: d.data_plantio || null, status: d.status || null
    });
    await executeQuery(`INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
        [d.uuid, 'v2_culturas', d.uuid, 'INSERT', payload, now]);
};

export const updateCultura = async (d) => {
    const now = new Date().toISOString();
    await executeQuery(`UPDATE v2_culturas SET nome = ?, variedade = ?, ciclo_dias = ?, quantidade = ?, unidade_medida = ?, data_plantio = ?, status = ?, updated_at = ?, sync_status = 'pending' WHERE id = ?`,
        [up(d.nome), d.variedade || null, d.ciclo_dias || null, d.quantidade || null, d.unidade_medida || null, d.data_plantio || null, d.status || null, now, d.uuid]);
        
    const payload = JSON.stringify({
        id: d.uuid, nome: up(d.nome), variedade: d.variedade || null, ciclo_dias: d.ciclo_dias || null, quantidade: d.quantidade || null, unidade_medida: d.unidade_medida || null, data_plantio: d.data_plantio || null, status: d.status || null
    });
    await executeQuery(`INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
        [d.uuid, 'v2_culturas', d.uuid, 'UPDATE', payload, now]);
};

export const getCulturas = async () => {
    const res = await executeQuery('SELECT * FROM v2_culturas WHERE is_deleted = 0 ORDER BY nome ASC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const deleteCultura = async (id) => { 
    const now = new Date().toISOString();
    await executeQuery('UPDATE v2_culturas SET is_deleted = 1, sync_status = "pending", updated_at = ? WHERE id = ?', [now, id]); 
    const payload = JSON.stringify({ id, is_deleted: true });
    await executeQuery(`INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)`,
        [id, 'v2_culturas', id, 'UPDATE', payload, now]);
};

export const insertCliente = async (d) => {
    const now = new Date().toISOString();
    const recordUuid = d.uuid || d.id || uuidv4();
    const nome = up(d.nome);
    const telefone = d.telefone || '';
    const endereco = up(d.endereco);
    const cpfCnpj = d.cpf_cnpj || '';
    const email = d.email || '';
    const observacao = up(d.observacao);

    await executeQuery(
        `INSERT INTO v2_clientes (uuid, nome, telefone, cpf_cnpj, email, endereco, observacao, last_updated, sync_status, is_deleted)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
        [recordUuid, nome, telefone, cpfCnpj, email, endereco, observacao, now]
    );

    const payload = JSON.stringify({
        uuid: recordUuid,
        nome,
        telefone,
        cpf_cnpj: cpfCnpj,
        email,
        endereco,
        observacao,
        tipo_cliente: 'CLIENTE',
        ativo: 1,
        is_deleted: 0,
        last_updated: now,
    });
    await executeQuery(
        `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em)
         VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, ?)`,
        [uuidv4(), 'v2_clientes', recordUuid, 'INSERT', payload, now],
        { skipAudit: true }
    );
};

export const updateCliente = async (d) => {
    const now = new Date().toISOString();
    const recordUuid = d.uuid || d.id;
    const nome = up(d.nome);
    const telefone = d.telefone || '';
    const endereco = up(d.endereco);
    const cpfCnpj = d.cpf_cnpj || '';
    const email = d.email || '';
    const observacao = up(d.observacao);

    await executeQuery(
        `UPDATE v2_clientes
         SET nome = ?, telefone = ?, cpf_cnpj = ?, email = ?, endereco = ?, observacao = ?, last_updated = ?, sync_status = 0
         WHERE uuid = ?`,
        [nome, telefone, cpfCnpj, email, endereco, observacao, now, recordUuid]
    );

    const payload = JSON.stringify({
        uuid: recordUuid,
        nome,
        telefone,
        cpf_cnpj: cpfCnpj,
        email,
        endereco,
        observacao,
        last_updated: now,
    });
    await executeQuery(
        `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em)
         VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, ?)`,
        [uuidv4(), 'v2_clientes', recordUuid, 'UPDATE', payload, now],
        { skipAudit: true }
    );
};

export const getClientes = async () => {
    const res = await executeQuery('SELECT * FROM v2_clientes WHERE is_deleted = 0 ORDER BY nome ASC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const deleteCliente = async (id) => {
    const now = new Date().toISOString();
    await executeQuery(
        'UPDATE v2_clientes SET is_deleted = 1, sync_status = 0, last_updated = ? WHERE uuid = ?',
        [now, id]
    );
    const payload = JSON.stringify({ uuid: id, is_deleted: 1, last_updated: now });
    await executeQuery(
        `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, tentativas, criado_em)
         VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, ?)`,
        [uuidv4(), 'v2_clientes', id, 'SOFT_DELETE', payload, now],
        { skipAudit: true }
    );
};

export const insertCadastro = async (d) => {
    const id = d.uuid || uuidv4();
    await executeQuery(`INSERT INTO v2_produtos (
        id, nome, categoria, unidade_medida, fabricante, modo_aplicacao, 
        composicao_npk, principio_ativo, dose_recomendada, observacao,
        user_id, is_global, fator_conversao, status_aprovacao,
        created_at, last_updated, sync_status, is_deleted
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            id, up(d.nome), up(d.categoria || d.tipo), up(d.unidade_medida || d.unidade), up(d.fabricante), up(d.modo_aplicacao),
            up(d.composicao_npk || d.composicao), up(d.principio_ativo), up(d.dose_recomendada || d.dose_padrao), up(d.observacao),
            d.user_id || currentUserUuid, d.is_global ? 1 : 0, parseFloat(d.fator_conversao) || 1, d.status_aprovacao || 'LOCAL',
            d.created_at || new Date().toISOString(), new Date().toISOString(), 0, 0
        ]);
};

export const updateCadastro = async (d) => {
    await executeQuery(`UPDATE v2_produtos SET 
        nome = ?, categoria = ?, unidade_medida = ?, fabricante = ?, modo_aplicacao = ?, 
        composicao_npk = ?, principio_ativo = ?, dose_recomendada = ?, observacao = ?,
        is_global = ?, fator_conversao = ?, status_aprovacao = ?, last_updated = ?, sync_status = 0 
        WHERE id = ?`,
        [
            up(d.nome), up(d.categoria || d.tipo), up(d.unidade_medida || d.unidade), up(d.fabricante), up(d.modo_aplicacao),
            up(d.composicao_npk || d.composicao), up(d.principio_ativo), up(d.dose_recomendada || d.dose_padrao), up(d.observacao),
            d.is_global ? 1 : 0, parseFloat(d.fator_conversao) || 1, d.status_aprovacao || 'LOCAL', new Date().toISOString(), d.uuid || d.id
        ]);
};

export const getCadastro = async () => {
    const res = await executeQuery('SELECT * FROM v2_produtos WHERE is_deleted = 0 ORDER BY nome ASC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const deleteCadastro = async (id) => { await executeQuery('UPDATE v2_produtos SET is_deleted = 1, sync_status = 0 WHERE id = ?', [id]); };

// --- RECEITAS (v4.1) ---

export const insertReceita = async (paiUuid, filhoUuid, qtd) => {
    await executeQuery(
        `INSERT INTO receitas (produto_pai_uuid, item_filho_uuid, quantidade, last_updated, sync_status) VALUES (?, ?, ?, ?, ?)`,
        [paiUuid, filhoUuid, qtd, new Date().toISOString(), 0]
    );
};

export const getReceita = async (paiUuid) => {
    const res = await executeQuery(
        `SELECT r.*, c.nome as nome_filho, c.unidade_medida as unidade_filho 
         FROM receitas r 
         JOIN v2_produtos c ON r.item_filho_uuid = c.id 
         WHERE r.produto_pai_uuid = ?`,
        [paiUuid]
    );
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const deleteItemReceita = async (id) => {
    await executeQuery('DELETE FROM receitas WHERE id = ?', [id]);
};

// --- ESTOQUE & SYNC ---

// --- ESTOQUE & SYNC ---

// V5.0: Logica de Estoque Seguro e Histórico
// Regra 1: Estoque (snapshot atual) nunca negativo.
// Regra 2: Movimentações históricas (antes de 2026) não afetam estoque atual.
const APP_START_DATE = '2026-01-01'; // Data de Corte

export const atualizarEstoque = async (produto, quantidadeDelta, dataReferencia = null) => {
    try {
        // REGRA DE HISTÓRICO: Se a data for antiga, não mexe no estoque atual
        if (dataReferencia) {
            if (new Date(dataReferencia) < new Date(APP_START_DATE)) {
                console.log(`📜 Registro histórico (${dataReferencia}): Estoque inalterado.`);
                return;
            }
        }

        const prodUp = up(produto);
        const result = await executeQuery('SELECT * FROM estoque WHERE produto = ?', [prodUp]);
        const timestamp = new Date().toISOString();

        if (result.rows.length > 0) {
            const current = result.rows.item(0);
            let novaQuantidade = current.quantidade + quantidadeDelta;
            let ficouNegativo = false;

            // REGRA DE NEGATIVO: Se for ficar negativo, zera.
            if (novaQuantidade < 0) {
                console.warn(`⚠️ Estoque insuficiente de ${produto}. Ajustando de ${current.quantidade} para 0.`);
                novaQuantidade = 0;
                ficouNegativo = true;
            }

            await executeQuery('UPDATE estoque SET quantidade = ?, last_updated = ? WHERE produto = ?', [novaQuantidade, timestamp, prodUp]);
            return { novaQuantidade, ficouNegativo };
        } else {
            // Se não existe e delta é negativo, começa com 0 (não cria negativo)
            const inicial = quantidadeDelta < 0 ? 0 : quantidadeDelta;
            await executeQuery('INSERT INTO estoque (produto, quantidade, last_updated) VALUES (?, ?, ?)', [prodUp, inicial, timestamp]);
            return { novaQuantidade: inicial, ficouNegativo: quantidadeDelta < 0 };
        }
    } catch (e) { 
        console.error('Erro Estoque:', e); 
        return { novaQuantidade: 0, ficouNegativo: false };
    }
};

export const getEstoque = async () => {
    // JOIN com v2_produtos para pegar unidade e tipo
    const res = await executeQuery(`
        SELECT e.*, c.unidade_medida as unidade, c.categoria as tipo, c.fator_conversao 
        FROM estoque e
        LEFT JOIN v2_produtos c ON UPPER(e.produto) = UPPER(c.nome)
        WHERE e.is_deleted = 0
        ORDER BY e.quantidade ASC
    `);
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

// --- CUSTOS PROFISSIONAIS (MÓDULO V8.0) ---

export const getCostCategories = async () => {
    const res = await executeQuery('SELECT * FROM cost_categories WHERE is_deleted = 0 ORDER BY name ASC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const insertCostCategory = async (name, type) => {
    await executeQuery(
        `INSERT INTO cost_categories (name, type, created_at) VALUES (?, ?, ?)`,
        [up(name), type, new Date().toISOString()]
    );
};

export const getCosts = async () => {
    const res = await executeQuery(`
        SELECT * FROM v2_custos
        WHERE is_deleted = 0
        ORDER BY created_at DESC
    `);
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const insertCost = async (c) => {
    const qty = parseFloat(c.quantity) || 0;
    const unitVal = parseFloat(c.unit_value) || 0;
    const total = qty * unitVal;
    const now = c.created_at || new Date().toISOString();
    const id = c.id || uuidv4();
    const categoryName = up(c.category_name || '');
    const notes = up(c.notes);

    const payload = {
        id,
        categoria_id: c.category_id,
        categoria_nome: categoryName,
        quantidade: qty,
        valor_unitario: unitVal,
        valor_total: total,
        observacao: notes,
        is_deleted: 0,
        created_at: now,
        last_updated: now,
    };

    await executeTransaction(tx => {
        tx.executeSql(
            `INSERT INTO v2_custos (id, categoria_id, categoria_nome, quantidade, valor_unitario, valor_total, observacao, is_deleted, created_at, sync_status)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, 0)`,
            [id, c.category_id, categoryName, qty, unitVal, total, notes, now]
        );
        enqueueOutboxInTx(tx, 'v2_custos', id, 'INSERT', payload, now);
    });
    return id;
};

export const deleteCost = async (id) => {
    const now = new Date().toISOString();
    const payload = { id, is_deleted: 1, last_updated: now };

    await executeTransaction(tx => {
        tx.executeSql(
            'UPDATE v2_custos SET is_deleted = 1, sync_status = 0 WHERE id = ?',
            [id]
        );
        enqueueOutboxInTx(tx, 'v2_custos', id, 'SOFT_DELETE', payload, now);
    });
};

export const getDadosPendentes = async () => {
    try {
        const t = [
            'colheitas', 'vendas', 'compras', 'plantio', 'custos', 'descarte', 
            'clientes', 'culturas', 'cadastro', 'caderno_notas',
            'farms', 'fields', 'plantings', 'agronomist_client_links', 'products', 'recommendations'
        ];
        let total = 0;
        const res = {};
        for (const tab of t) {
            const data = await executeQuery(`SELECT * FROM ${tab} WHERE sync_status = 0 AND is_deleted = 0`);
            const rows = [];
            for (let i = 0; i < data.rows.length; i++) rows.push(data.rows.item(i));
            res[tab] = rows;
            total += rows.length;
        }
        res.total = total;
        return res;
    } catch (e) { return { total: 0 }; }
};

// --- FROTA (NOVO MÓDULO) ---

export const insertMaquina = async (m) => {
    await executeQuery(
        `INSERT INTO maquinas (uuid, nome, tipo, placa, horimetro_atual, intervalo_revisao, status, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [m.uuid, up(m.nome), up(m.tipo), up(m.placa), m.horimetro_atual, m.intervalo_revisao, 'OK', new Date().toISOString(), 0]
    );
};

export const getMaquinas = async () => {
    const res = await executeQuery('SELECT * FROM maquinas WHERE is_deleted = 0 ORDER BY nome ASC');
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

export const updateMaquina = async (uuid, horimetro, placa) => {
    // Recalcula status
    // Simples: se horimetro > revisao -> Alerta (logica simplificada aqui, melhor na UI ou recalculo total)
    // Por enquanto apenas atualiza dados
    await executeQuery('UPDATE maquinas SET horimetro_atual = ?, placa = ?, last_updated = ? WHERE uuid = ?',
        [horimetro, up(placa), new Date().toISOString(), uuid]);
};

export const updateMaquinaRevisao = async (uuid, horimetro, intervalo) => {
    await executeQuery('UPDATE maquinas SET horimetro_atual = ?, intervalo_revisao = ?, last_updated = ? WHERE uuid = ?',
        [horimetro, intervalo, new Date().toISOString(), uuid]);
};

export const deleteMaquina = async (uuid) => {
    await executeQuery('UPDATE maquinas SET is_deleted = 1, sync_status = 0 WHERE uuid = ?', [uuid]);
};

export const insertManutencaoFrota = async (d) => {
    await executeQuery(
        `INSERT INTO manutencao_frota (uuid, maquina_uuid, data, descricao, valor, last_updated, sync_status) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [d.uuid, d.maquina_uuid, d.data, up(d.descricao), d.valor, new Date().toISOString(), 0]
    );
};

export const getHistoricoManutencoes = async (maquinaUuid) => {
    const res = await executeQuery('SELECT * FROM manutencao_frota WHERE maquina_uuid = ? ORDER BY data DESC', [maquinaUuid]);
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

// --- BASE DE CONHECIMENTO (v5.5) ---
export const getConhecimento = async (termo = '') => {
    let sql = 'SELECT * FROM base_conhecimento';
    const params = [];
    if (termo) {
        sql += ' WHERE nome LIKE ? OR sintomas LIKE ?';
        params.push(`%${termo.toUpperCase()}%`, `%${termo.toUpperCase()}%`);
    }
    sql += ' ORDER BY nome ASC';
    const res = await executeQuery(sql, params);
    const rows = [];
    for (let i = 0; i < res.rows.length; i++) rows.push(res.rows.item(i));
    return rows;
};

// --- MONITORAMENTO AVANÇADO (v5.5) ---
export const insertMonitoramentoCompleto = async (d) => {
    await executeQuery(
        `INSERT INTO monitoramento (
            uuid, cultura, area_uuid, plantio_uuid, data, imagem_base64, 
            observacao, diagnostico_tipo, diagnostico_nome, 
            severidade, acao_recomendada, sync_status, last_updated
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
            d.uuid, up(d.cultura), d.area_uuid, d.plantio_uuid, d.data, d.imagem_base64,
            up(d.observacao), up(d.diagnostico_tipo), up(d.diagnostico_nome),
            up(d.severidade), up(d.acao_recomendada), 0, new Date().toISOString()
        ]
    );
};

// --- DASHBOARD HELPERS (v3.9.2) ---
export const getDashboardStats = async () => {
    try {
        const today = new Date().toISOString().split('T')[0];

        const safeQuery = async (query, params = []) => {
            try {
                return await executeQuery(query, params);
            } catch (err) {
                return { rows: { item: () => ({ total: 0 }), length: 0 } };
            }
        };

        // 1. Colheita Hoje (KG) - usa fallback genérico se v2_colheitas não tiver migrado
        const resColheita = await safeQuery(`SELECT SUM(quantidade) as total FROM v2_colheitas WHERE data_colheita LIKE ? AND (is_deleted = 0 OR is_deleted IS NULL)`, [`${today}%`]);
        const colheitaHoje = resColheita.rows.item(0)?.total || 0;

        // 2. Vendas Hoje (R$)
        const resVendas = await safeQuery(`SELECT SUM(valor_total) as total FROM v2_vendas WHERE data_venda LIKE ? AND (is_deleted = 0 OR is_deleted IS NULL)`, [`${today}%`]);
        const vendasHoje = resVendas.rows.item(0)?.total || 0;

        // 3. Plantio Ativo
        const resPlantio = await safeQuery(`SELECT COUNT(*) as total FROM v2_plantios WHERE status = 'ATIVO' AND (is_deleted = 0 OR is_deleted IS NULL)`);
        const plantioAtivo = resPlantio.rows.item(0)?.total || 0;

        // 4. Máquinas Revisão (Alerta)
        const resMaquinas = await safeQuery(`SELECT COUNT(*) as total FROM v2_maquinas WHERE horimetro_atual >= intervalo_revisao AND (is_deleted = 0 OR is_deleted IS NULL)`);
        const maquinasAlert = resMaquinas.rows.item(0)?.total || 0;

        // 5. Saldo Geral (AGORA: Resultado da V2)
        const resRec = await safeQuery('SELECT SUM(valor_total) as total FROM v2_vendas WHERE (is_deleted = 0 OR is_deleted IS NULL)');
        const resCust = await safeQuery('SELECT SUM(valor_total) as total FROM v2_custos WHERE (is_deleted = 0 OR is_deleted IS NULL)');
        const saldo = (resRec.rows.item(0)?.total || 0) - (resCust.rows.item(0)?.total || 0);

        // 6. Pendentes Sync
        let pendentes = 0;
        try { pendentes = (await getDadosPendentes()).total; } catch (e) {}

        // 7. Alertas/Pendências do Sistema
        const resAlertas = await safeQuery(`SELECT COUNT(*) as total FROM alertas_pendencias WHERE status = 'PENDENTE' AND (is_deleted = 0 OR is_deleted IS NULL)`);
        const alertasPendentes = resAlertas.rows.item(0)?.total || 0;

        return { colheitaHoje, vendasHoje, plantioAtivo, maquinasAlert, saldo, pendentes, alertasPendentes };
    } catch (e) {
        console.error('Dashboard Stats Error:', e);
        return { colheitaHoje: 0, vendasHoje: 0, plantioAtivo: 0, maquinasAlert: 0, saldo: 0, pendentes: 0, alertasPendentes: 0 };
    }
};

export const getDashboardAgronomoStats = async (agronomistId = null) => {
    const today = new Date().toISOString().split('T')[0];

    const safeCount = async (query, params = []) => {
        try {
            const res = await executeQuery(query, params);
            return Number(res?.rows?.item?.(0)?.total || 0);
        } catch {
            return 0;
        }
    };

    try {
        // 1. Clientes Ativos (normaliza status em maiúsculo para alinhar mobile + desktop)
        const clientesCount = agronomistId
            ? await safeCount(
                `SELECT COUNT(DISTINCT client_id) as total FROM agronomist_client_links WHERE UPPER(COALESCE(status, '')) = 'ACTIVE' AND agronomist_id = ?`,
                [agronomistId]
            )
            : await safeCount(
                `SELECT COUNT(DISTINCT client_id) as total FROM agronomist_client_links WHERE UPPER(COALESCE(status, '')) = 'ACTIVE'`
            );

        // 2. Recomendações Pendentes
        const recomendacoesPendentes = agronomistId
            ? await safeCount(
                `SELECT COUNT(*) as total FROM recommendations WHERE status = 'PENDING' AND (is_deleted = 0 OR is_deleted IS NULL) AND agronomist_id = ?`,
                [agronomistId]
            )
            : await safeCount(
                `SELECT COUNT(*) as total FROM recommendations WHERE status = 'PENDING' AND (is_deleted = 0 OR is_deleted IS NULL)`
            );

        // 3. Atendimentos Hoje (Monitoramentos)
        const atendimentosHoje = await safeCount(
            `SELECT COUNT(*) as total FROM v2_monitoramentos WHERE date(data) = ? AND (is_deleted = 0 OR is_deleted IS NULL)`,
            [today]
        );

        // 4. Pendentes Sync
        let pendentes = 0;
        try { pendentes = (await getDadosPendentes()).total; } catch { pendentes = 0; }

        // 5. Alertas reais via v2_notifications (não lidas — mesma fonte do Desktop)
        const alertasPendentes = agronomistId
            ? await safeCount(
                `SELECT COUNT(*) as total FROM v2_notifications WHERE (is_read = 0 OR is_read IS NULL) AND (is_deleted = 0 OR is_deleted IS NULL) AND user_id = ?`,
                [agronomistId]
            )
            : await safeCount(
                `SELECT COUNT(*) as total FROM v2_notifications WHERE (is_read = 0 OR is_read IS NULL) AND (is_deleted = 0 OR is_deleted IS NULL)`
            );

        return {
            clientesCount,
            recomendacoesPendentes,
            atendimentosHoje,
            pendentes,
            alertasPendentes,
        };
    } catch (e) {
        console.error('Dashboard Agronomo Stats Error:', e);
        return { clientesCount: 0, recomendacoesPendentes: 0, atendimentosHoje: 0, pendentes: 0, alertasPendentes: 0 };
    }
};

// Fase 1: Atualiza a quantidade canônica de plantas no talhão (fields.plant_count)
export const syncFieldPlantCount = async (fieldUuid, plantCount) => {
    const cleanUuid = String(fieldUuid || '').trim();
    const count = parseInt(String(plantCount || 0), 10);
    if (!cleanUuid || !Number.isFinite(count) || count <= 0) return false;
    try {
        const now = new Date().toISOString();
        await executeQuery(
            `UPDATE fields SET plant_count = ?, last_updated = ?, sync_status = 0 WHERE uuid = ?`,
            [count, now, cleanUuid]
        );
        return true;
    } catch (e) {
        console.warn('[syncFieldPlantCount] Aviso ao atualizar fields.plant_count:', e?.message || e);
        return false;
    }
};

// ==========================================
// FUNÇÕES AUXILIARES - APP SETTINGS (FASE 10)
// ==========================================
export const getAppSettings = async () => {
    try {
        if (!db || !isDbInitialized) {
            await initDB();
        }
        const res = await executeQuery('SELECT * FROM app_settings WHERE id = 1');
        if (res.rows.length > 0) {
            return res.rows.item(0);
        }
        return null;
    } catch (error) {
        console.error('Erro ao buscar app_settings:', error);
        throw error;
    }
};

export const updateAppSetting = async (column, value) => {
    try {
        if (!db || !isDbInitialized) {
            await initDB();
        }
        const validColumns = [
            'primary_color', 'theme_mode', 'fazenda_nome', 'fazenda_produtor', 'fazenda_documento',
            'fazenda_telefone', 'fazenda_email', 'fazenda_logo', 'fin_moeda', 'fin_mes_fiscal',
            'fin_calc_margem', 'fin_vinc_custo', 'fin_meta_lucro', 'clima_api_key', 'clima_cidade',
            'clima_gps', 'clima_ativo', 'rel_incluir_logo', 'rel_modelo', 'img_qualidade', 'img_limite'
        ];

        if (!validColumns.includes(column)) throw new Error('Coluna de configuração inválida');

        await executeQuery(`UPDATE app_settings SET ${column} = ?, updated_at = ? WHERE id = 1`, [value, new Date().toISOString()]);
        return true;
    } catch (error) {
        console.error(`Erro ao atualizar app_setting [${column}]:`, error);
        throw error;
    }
};

// ==========================================
// MÓDULO 1: GESTÃO DE CULTURAS E TALHÕES
// ==========================================

export const getFields = async () => {
    const res = await executeQuery('SELECT * FROM fields WHERE is_deleted = 0 ORDER BY nome ASC');
    return res.rows._array;
};

export const insertField = async (data) => {
    const now = new Date().toISOString();
    const uuid = data.uuid || uuidv4();
    const farmUuid = data.farm_uuid || 'DEFAULT_FARM';
    const cleanNome = String(data.nome || '').trim().toUpperCase();
    const area = Number(data.area ?? data.area_ha) || 0;
    const observacao = String(data.observacao || '').trim().toUpperCase();
    const plantCount = data.plant_count || 0;
    const createdBy = data.created_by || '';
    const updatedBy = data.updated_by || '';

    const payload = {
        uuid,
        farm_uuid: farmUuid,
        nome: cleanNome,
        area,
        plant_count: plantCount,
        source_platform: 'mobile',
        created_by: createdBy,
        updated_by: updatedBy,
        last_updated: now,
        is_deleted: 0,
    };

    await executeTransaction(tx => {
        tx.executeSql(
            `INSERT INTO fields (uuid, farm_uuid, nome, area, plant_count, source_platform, created_by, updated_by, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [uuid, farmUuid, cleanNome, area, plantCount, 'mobile', createdBy, updatedBy, now]
        );
        // Espelha em talhoes para compatibilidade com módulos ainda em migração (P0-1)
        tx.executeSql(
            `INSERT OR IGNORE INTO talhoes (uuid, nome, area_ha, observacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, 0, 0)`,
            [uuid, cleanNome, area, observacao, now]
        );
        enqueueOutboxInTx(tx, 'fields', uuid, 'INSERT', payload, now);
    });
    return uuid;
};

export const updateField = async (data) => {
    const now = new Date().toISOString();
    const cleanNome = String(data.nome || '').trim().toUpperCase();
    const area = Number(data.area ?? data.area_ha) || 0;
    const updatedBy = data.updated_by || '';
    const payload = {
        uuid: data.uuid,
        nome: cleanNome,
        area,
        plant_count: data.plant_count,
        updated_by: updatedBy,
        last_updated: now,
    };

    await executeTransaction(tx => {
        tx.executeSql(
            `UPDATE fields SET nome = ?, area = ?, plant_count = ?, updated_by = ?, last_updated = ?, sync_status = 0 WHERE uuid = ?`,
            [cleanNome, area, data.plant_count || 0, updatedBy, now, data.uuid]
        );
        tx.executeSql(
            `UPDATE talhoes SET nome = ?, area_ha = ?, last_updated = ? WHERE uuid = ?`,
            [cleanNome, area, now, data.uuid]
        );
        enqueueOutboxInTx(tx, 'fields', data.uuid, 'UPDATE', payload, now);
    });
};

export const deleteField = async (uuid) => {
    const now = new Date().toISOString();
    const payload = { uuid, is_deleted: 1, last_updated: now };

    await executeTransaction(tx => {
        tx.executeSql(
            `UPDATE fields SET is_deleted = 1, sync_status = 0, last_updated = ? WHERE uuid = ?`,
            [now, uuid]
        );
        tx.executeSql(
            `UPDATE talhoes SET is_deleted = 1, last_updated = ? WHERE uuid = ?`,
            [now, uuid]
        );
        enqueueOutboxInTx(tx, 'fields', uuid, 'SOFT_DELETE', payload, now);
    });
};

export const getAllPlantings = async () => {
    const res = await executeQuery('SELECT p.*, f.nome as field_nome, f.area as field_area FROM plantings p JOIN fields f ON p.field_uuid = f.uuid WHERE p.is_deleted = 0 AND f.is_deleted = 0 ORDER BY p.planting_date DESC');
    return res.rows._array;
};

export const getPlantingsByField = async (fieldUuid) => {
    const res = await executeQuery('SELECT * FROM plantings WHERE field_uuid = ? AND is_deleted = 0 ORDER BY planting_date DESC', [fieldUuid]);
    return res.rows._array;
};

export const insertPlanting = async (data) => {
    const now = new Date().toISOString();
    const uuid = data.uuid || uuidv4();
    const expectedYield = data.expected_yield || 0;
    const status = data.status || 'ATIVO';
    const createdBy = data.created_by || '';
    const updatedBy = data.updated_by || '';

    const payload = {
        uuid,
        field_uuid: data.field_uuid,
        crop_name: data.crop_name,
        variety_name: data.variety_name,
        planting_date: data.planting_date,
        expected_yield: expectedYield,
        status,
        source_platform: 'mobile',
        created_by: createdBy,
        updated_by: updatedBy,
        last_updated: now,
        is_deleted: 0,
    };

    await executeTransaction(tx => {
        tx.executeSql(
            `INSERT INTO plantings (uuid, field_uuid, crop_name, variety_name, planting_date, expected_yield, status, source_platform, created_by, updated_by, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [uuid, data.field_uuid, data.crop_name, data.variety_name, data.planting_date, expectedYield, status, 'mobile', createdBy, updatedBy, now]
        );
        enqueueOutboxInTx(tx, 'plantings', uuid, 'INSERT', payload, now);
    });
};

export const updatePlanting = async (data) => {
    const now = new Date().toISOString();
    const updatedBy = data.updated_by || '';
    const payload = {
        uuid: data.uuid,
        crop_name: data.crop_name,
        variety_name: data.variety_name,
        planting_date: data.planting_date,
        expected_yield: data.expected_yield,
        status: data.status,
        updated_by: updatedBy,
        last_updated: now,
    };

    await executeTransaction(tx => {
        tx.executeSql(
            `UPDATE plantings SET crop_name = ?, variety_name = ?, planting_date = ?, expected_yield = ?, status = ?, updated_by = ?, last_updated = ?, sync_status = 0 WHERE uuid = ?`,
            [data.crop_name, data.variety_name, data.planting_date, data.expected_yield, data.status, updatedBy, now, data.uuid]
        );
        enqueueOutboxInTx(tx, 'plantings', data.uuid, 'UPDATE', payload, now);
    });
};

export const deletePlanting = async (uuid) => {
    const now = new Date().toISOString();
    const payload = { uuid, is_deleted: 1, last_updated: now };

    await executeTransaction(tx => {
        tx.executeSql(
            `UPDATE plantings SET is_deleted = 1, sync_status = 0, last_updated = ? WHERE uuid = ?`,
            [now, uuid]
        );
        enqueueOutboxInTx(tx, 'plantings', uuid, 'SOFT_DELETE', payload, now);
    });
};

export const getDashboardCropStats = async () => {
    const resPlantings = await executeQuery("SELECT COUNT(*) as total FROM plantings WHERE is_deleted = 0 AND status != 'FINALIZADO'");
    const totalCulturas = resPlantings.rows.item(0).total || 0;

    const resArea = await executeQuery("SELECT SUM(area) as total_area FROM fields WHERE is_deleted = 0");
    const areaTotal = resArea.rows.item(0).total_area || 0;

    const resEmProducao = await executeQuery("SELECT COUNT(*) as total FROM plantings WHERE is_deleted = 0 AND status = 'PRODUÇÃO'");
    const emProducao = resEmProducao.rows.item(0).total || 0;

    return { totalCulturas, areaTotal, emProducao };
};

// ==========================================
// MÓDULO 2: GESTÃO FINANCEIRA (CONTAS)
// ==========================================

export const getFinanceiroTransacoes = async () => {
    const res = await executeQuery(`
        SELECT f.*, t.nome as talhao_nome 
        FROM financeiro_transacoes f
        LEFT JOIN talhoes t ON f.talhao_uuid = t.uuid
        WHERE f.is_deleted = 0 
        ORDER BY f.vencimento ASC
    `);
    return res.rows._array;
};

export const insertFinanceiroTransacao = async (data) => {
    const now = new Date().toISOString();
    const uuid = data.uuid || uuidv4();
    const status = data.status || 'PENDENTE';
    const categoria = data.categoria || '';
    const entidadeNome = data.entidade_nome || '';

    const payload = {
        uuid,
        tipo: data.tipo,
        descricao: data.descricao,
        valor: data.valor,
        vencimento: data.vencimento,
        status,
        categoria,
        entidade_nome: entidadeNome,
        last_updated: now,
        is_deleted: 0,
    };

    await executeTransaction(tx => {
        tx.executeSql(
            `INSERT INTO financeiro_transacoes (uuid, tipo, descricao, valor, vencimento, status, categoria, entidade_nome, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)`,
            [uuid, data.tipo, data.descricao, data.valor, data.vencimento, status, categoria, entidadeNome, now]
        );
        enqueueOutboxInTx(tx, 'financeiro_transacoes', uuid, 'INSERT', payload, now);
    });
};

export const updateFinanceiroTransacaoStatus = async (uuid, status, dataPagamento = null) => {
    const now = new Date().toISOString();
    const payload = {
        uuid,
        status,
        data_pagamento: dataPagamento,
        last_updated: now,
    };

    await executeTransaction(tx => {
        tx.executeSql(
            `UPDATE financeiro_transacoes SET status = ?, data_pagamento = ?, last_updated = ?, sync_status = 0 WHERE uuid = ?`,
            [status, dataPagamento, now, uuid]
        );
        enqueueOutboxInTx(tx, 'financeiro_transacoes', uuid, 'UPDATE', payload, now);
    });
};

export const deleteFinanceiroTransacao = async (uuid) => {
    const now = new Date().toISOString();
    const payload = { uuid, is_deleted: 1, last_updated: now };

    await executeTransaction(tx => {
        tx.executeSql(
            `UPDATE financeiro_transacoes SET is_deleted = 1, sync_status = 0, last_updated = ? WHERE uuid = ?`,
            [now, uuid]
        );
        enqueueOutboxInTx(tx, 'financeiro_transacoes', uuid, 'SOFT_DELETE', payload, now);
    });
};

export const getFinanceiroDashboardStats = async () => {
    const resReceber = await executeQuery("SELECT SUM(valor) as total FROM financeiro_transacoes WHERE is_deleted = 0 AND tipo = 'RECEBER' AND status IN ('PENDENTE', 'ATRASADO')");
    const aReceber = resReceber.rows.item(0).total || 0;

    const resPagar = await executeQuery("SELECT SUM(valor) as total FROM financeiro_transacoes WHERE is_deleted = 0 AND tipo = 'PAGAR' AND status IN ('PENDENTE', 'ATRASADO')");
    const aPagar = resPagar.rows.item(0).total || 0;

    const resReceitasPagas = await executeQuery("SELECT SUM(valor) as total FROM financeiro_transacoes WHERE is_deleted = 0 AND tipo = 'RECEBER' AND status = 'PAGO'");
    const receitasPagas = resReceitasPagas.rows.item(0).total || 0;

    const resDespesasPagas = await executeQuery("SELECT SUM(valor) as total FROM financeiro_transacoes WHERE is_deleted = 0 AND tipo = 'PAGAR' AND status = 'PAGO'");
    const despesasPagas = resDespesasPagas.rows.item(0).total || 0;

    const saldoReal = receitasPagas - despesasPagas;

    return { saldoReal, aPagar, aReceber };
};

// --- GENERIC UPSERT FOR SYNC (ON CONFLICT DO UPDATE + filtro de colunas locais) ---
const getLocalTableColumns = async (tableName) => {
    if (tableColumnsCache.has(tableName)) {
        return tableColumnsCache.get(tableName);
    }
    const res = await executeQuery(`PRAGMA table_info(${tableName})`, [], { skipAudit: true });
    const cols = new Set();
    if (res?.rows) {
        for (let i = 0; i < res.rows.length; i++) {
            const name = res.rows.item(i)?.name;
            if (name) cols.add(name);
        }
    }
    if (cols.size > 0) {
        tableColumnsCache.set(tableName, cols);
    }
    return cols;
};

export const genericUpsert = async (tableName, item) => {
    try {
        if (!tableName || !/^[a-zA-Z0-9_]+$/.test(tableName) || !item || typeof item !== 'object') {
            return false;
        }

        const existingCols = await getLocalTableColumns(tableName);
        if (existingCols.size === 0) {
            return false;
        }

        const columns = Object.keys(item).filter(col => existingCols.has(col) && item[col] !== undefined);
        if (columns.length === 0) {
            return false;
        }

        const values = columns.map(col => {
            const val = item[col];
            if (typeof val === 'boolean') return val ? 1 : 0;
            if (val !== null && typeof val === 'object') return JSON.stringify(val);
            return val;
        });

        const placeholders = columns.map(() => '?').join(', ');
        const conflictCol =
            columns.includes('uuid') && item.uuid !== null
                ? 'uuid'
                : (columns.includes('id') && item.id !== null ? 'id' : null);

        if (conflictCol) {
            const updateCols = columns.filter(col => col !== conflictCol);
            const sql =
                updateCols.length > 0
                    ? `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders}) ON CONFLICT(${conflictCol}) DO UPDATE SET ${updateCols.map(col => `${col} = excluded.${col}`).join(', ')}`
                    : `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders}) ON CONFLICT(${conflictCol}) DO NOTHING`;
            await executeQuery(sql, values, { skipAudit: true });
        } else {
            const sql = `INSERT INTO ${tableName} (${columns.join(', ')}) VALUES (${placeholders})`;
            await executeQuery(sql, values, { skipAudit: true });
        }
        return true;
    } catch (e) {
        console.error(`Upsert Error [${tableName}]:`, e.message);
        return false;
    }
};

// --- GESTÃO DE ALERTAS E PENDÊNCIAS ---

export const inserirAlerta = async (tipo, mensagem) => {
    try {
        const uuid = uuidv4();
        const data = new Date().toISOString();
        const payload = {
            uuid,
            tipo,
            mensagem,
            status: 'PENDENTE',
            data_criacao: data,
            last_updated: data,
            is_deleted: 0,
        };

        await executeTransaction(tx => {
            tx.executeSql(
                `INSERT INTO alertas_pendencias (uuid, tipo, mensagem, status, data_criacao, last_updated, sync_status, is_deleted) VALUES (?, ?, ?, 'PENDENTE', ?, ?, 0, 0)`,
                [uuid, tipo, mensagem, data, data]
            );
            enqueueOutboxInTx(tx, 'alertas_pendencias', uuid, 'INSERT', payload, data);
        });
        return uuid;
    } catch (e) {
        console.error('Erro ao inserir alerta:', e);
    }
};

export const getAlertasAtivos = async () => {
    try {
        const res = await executeQuery(
            `SELECT * FROM alertas_pendencias WHERE status = 'PENDENTE' AND is_deleted = 0 ORDER BY data_criacao DESC`
        );
        const alertas = [];
        for (let i = 0; i < res.rows.length; i++) {
            alertas.push(res.rows.item(i));
        }
        return alertas;
    } catch (e) {
        console.error('Erro ao buscar alertas:', e);
        return [];
    }
};

export const resolverAlerta = async (uuid) => {
    try {
        const now = new Date().toISOString();
        const payload = { uuid, status: 'RESOLVIDO', last_updated: now };

        await executeTransaction(tx => {
            tx.executeSql(
                `UPDATE alertas_pendencias SET status = 'RESOLVIDO', last_updated = ?, sync_status = 0 WHERE uuid = ?`,
                [now, uuid]
            );
            enqueueOutboxInTx(tx, 'alertas_pendencias', uuid, 'UPDATE', payload, now);
        });
    } catch (e) {
        console.error('Erro ao resolver alerta:', e);
    }
};

export const getPendingOutboxCount = async () => {
    try {
        const res = await executeQuery(
            "SELECT COUNT(*) as c FROM sync_outbox WHERE status IN ('PENDENTE', 'FAILED')",
            [],
            { skipAudit: true }
        );
        return res?.rows?.length > 0 ? Number(res.rows.item(0)?.c) || 0 : 0;
    } catch {
        return 0;
    }
};

// Fatia 1 (DEC-06): limpa integralmente dados operacionais, fila e watermarks locais
// no logout ou troca de conta para impedir vazamento entre contas no mesmo aparelho.
export const clearLocalDatabaseForLogout = async () => {
    try {
        const res = await executeQuery(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name <> 'app_settings'",
            [],
            { skipAudit: true }
        );
        const tables = [];
        for (let i = 0; i < (res?.rows?.length || 0); i++) {
            const name = res.rows.item(i)?.name;
            if (name && /^[a-zA-Z0-9_]+$/.test(name)) {
                tables.push(name);
            }
        }

        for (const tableName of tables) {
            try {
                await executeQuery(`DELETE FROM ${tableName}`, [], { skipAudit: true });
            } catch {
                // Ignora tabelas somente-leitura ou inexistentes durante a limpeza
            }
        }
    } catch (e) {
        console.warn('[Database] Aviso ao limpar banco local no logout:', e?.message || e);
    }
};
