import { executeQuery } from './database';
import { v4 as uuidv4 } from 'uuid';
import * as SQLite from 'expo-sqlite';

/**
 * Helper para executar múltiplas queries em uma transação atômica.
 * Em Expo SQLite, retornar true no callback de erro força o ROLLBACK.
 */
const executeTransaction = async (queries) => {
    const db = SQLite.openDatabase('agrogb_mobile.db');
    return new Promise((resolve, reject) => {
        let hasRejected = false;
        db.transaction(
            (tx) => {
                queries.forEach((q) => {
                    tx.executeSql(
                        q.sql,
                        q.params || [],
                        null,
                        (_, error) => {
                            if (!hasRejected) {
                                hasRejected = true;
                                reject(error);
                            }
                            return true; // Aborta e faz ROLLBACK
                        }
                    );
                });
            },
            (error) => {
                if (!hasRejected) {
                    hasRejected = true;
                    reject(error);
                }
            },
            () => {
                if (!hasRejected) {
                    resolve(true);
                }
            }
        );
    });
};

/**
 * Analisa o status atual do mapping para decidir se processa
 */
const resolveMigrationStatus = (mappingRows) => {
    if (mappingRows.length === 0) return 'NEW';
    const mapping = mappingRows.item(0);
    switch (mapping.status) {
        case 'MIGRATED':
        case 'ALREADY_MIGRATED':
            return 'SKIP';
        case 'MIGRATION_NEEDS_USER_INPUT_FARM':
        case 'CONFLICT_REVIEW_REQUIRED':
            return 'SKIP_PENDING_REVIEW';
        case 'READY_TO_RETRY':
        case 'RESOLVED':
        case 'FAILED':
            return 'RETRY';
        default:
            return 'NEW';
    }
};

/**
 * Normaliza strings para comparação exata (Remove acentos, espaços extras, etc)
 */
const normalizeText = (text) => text ? text.toString().trim().toUpperCase() : '';
const normalizeDoc = (doc) => doc ? doc.replace(/[^a-zA-Z0-9]/g, '') : '';
const normalizePhone = (phone) => phone ? phone.replace(/[^0-9]/g, '') : '';

export const runMigrationV1Bloco2 = async () => {
    const report = {
        talhoes: { origem: 0, migrados: 0, ja_migrados: 0, pendentes: 0, conflitos: 0 },
        clientes: { origem: 0, migrados: 0, ja_migrados: 0, pendentes: 0, conflitos: 0 },
        produtos: { origem: 0, migrados: 0, ja_migrados: 0, pendentes: 0, conflitos: 0 },
        fornecedores: { total: 0, pendentes_sync: 0, contrato_confirmado: false, enfileirados: 0 },
        fks_orfas: { total: 0, auto_reparadas: 0, preservadas: 0, human_review: 0, blockers: 0, list: [] },
        erros_tecnicos: { total: 0, detalhes: [] },
        migration: { status: 'PENDING', started_at: new Date().toISOString(), completed_at: null, is_second_run: false }
    };

    try {
        await setupMigrationInfrastructure();
        const migrationVersion = 'v1_bloco2';
        
        const checkRun = await executeQuery('SELECT * FROM schema_migrations WHERE version = ?', [migrationVersion]);
        if (checkRun.rows.length > 0) {
            const currentStatus = checkRun.rows.item(0).status;
            if (currentStatus === 'COMPLETED') {
                report.migration.is_second_run = true;
                report.migration.status = 'ALREADY_COMPLETED';
                return report; 
            }
        }

        if (checkRun.rows.length === 0) {
            await executeQuery(
                'INSERT INTO schema_migrations (version, name, started_at, status) VALUES (?, ?, ?, ?)',
                [migrationVersion, 'Migration Bloco 2 Aditiva', report.migration.started_at, 'RUNNING']
            );
        } else {
            await executeQuery(
                'UPDATE schema_migrations SET started_at = ?, status = "RUNNING" WHERE version = ?',
                [report.migration.started_at, migrationVersion]
            );
        }

        await executeQuery('CREATE TABLE IF NOT EXISTS backup_v1_talhoes AS SELECT * FROM talhoes');
        await executeQuery('CREATE TABLE IF NOT EXISTS backup_v1_cadastro AS SELECT * FROM cadastro');
        await executeQuery('CREATE TABLE IF NOT EXISTS backup_v1_fornecedores AS SELECT * FROM fornecedores');

        await migrateTalhoes(report, migrationVersion);
        await migrateClientes(report, migrationVersion);
        await migrateProdutos(report, migrationVersion);
        await prepareFornecedores(report);
        await checkOrphanFks(report);

        // Agregação de resultados
        const totalScanned = report.talhoes.origem + report.clientes.origem + report.produtos.origem;
        const totalMigrated = report.talhoes.migrados + report.clientes.migrados + report.produtos.migrados;
        const totalSkipped = report.talhoes.pendentes + report.clientes.pendentes + report.produtos.pendentes + report.talhoes.ja_migrados + report.clientes.ja_migrados + report.produtos.ja_migrados;
        const totalConflicts = report.talhoes.conflitos + report.clientes.conflitos + report.produtos.conflitos;
        
        const finalStatus = report.erros_tecnicos.total > 0 ? 'PARTIAL' : 'COMPLETED';
        report.migration.status = finalStatus;
        report.migration.completed_at = new Date().toISOString();

        await executeQuery(
            \`UPDATE schema_migrations 
             SET completed_at = ?, status = ?, 
                 records_scanned = ?, records_migrated = ?, records_skipped = ?, conflicts = ?, technical_errors = ?, suppliers_scanned = ?, orphan_fks_found = ?
             WHERE version = ?\`,
            [report.migration.completed_at, finalStatus, totalScanned, totalMigrated, totalSkipped, totalConflicts, report.erros_tecnicos.total, report.fornecedores.total, report.fks_orfas.total, migrationVersion]
        );

        return report;
    } catch (e) {
        report.erros_tecnicos.total++;
        report.erros_tecnicos.detalhes.push({ scope: 'GLOBAL', error: e.message });
        report.migration.status = 'FAILED';
        try {
            await executeQuery('UPDATE schema_migrations SET status = "FAILED", error = ?, technical_errors = ? WHERE version = "v1_bloco2"', [e.message, report.erros_tecnicos.total]);
        } catch (ignored) {}
        return report;
    }
};

const setupMigrationInfrastructure = async () => {
    await executeQuery(`
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version TEXT PRIMARY KEY,
            name TEXT,
            started_at TEXT,
            completed_at TEXT,
            status TEXT,
            records_scanned INTEGER DEFAULT 0,
            records_migrated INTEGER DEFAULT 0,
            records_skipped INTEGER DEFAULT 0,
            conflicts INTEGER DEFAULT 0,
            technical_errors INTEGER DEFAULT 0,
            suppliers_scanned INTEGER DEFAULT 0,
            orphan_fks_found INTEGER DEFAULT 0,
            orphan_fks_resolved INTEGER DEFAULT 0,
            orphan_fks_pending INTEGER DEFAULT 0,
            error TEXT
        )
    `);

    await executeQuery(`
        CREATE TABLE IF NOT EXISTS migration_id_map (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            migration_version TEXT,
            entity_type TEXT,
            legacy_id TEXT,
            legacy_uuid TEXT,
            canonical_uuid TEXT,
            status TEXT,
            created_at TEXT DEFAULT (datetime('now')),
            updated_at TEXT,
            resolved_at TEXT,
            resolution_source TEXT,
            conflict_details TEXT,
            last_error TEXT,
            UNIQUE(migration_version, entity_type, legacy_id)
        )
    `);

    await executeQuery(`
        CREATE TABLE IF NOT EXISTS v2_clientes (
            uuid TEXT PRIMARY KEY,
            nome TEXT NOT NULL,
            telefone TEXT,
            cpf_cnpj TEXT,
            email TEXT,
            endereco TEXT,
            observacao TEXT,
            last_updated TEXT NOT NULL,
            sync_status INTEGER DEFAULT 0,
            is_deleted INTEGER DEFAULT 0
        )
    `);

    const outboxCols = [
        'attempt_count INTEGER DEFAULT 0',
        'last_attempt_at TEXT',
        'last_error TEXT',
        'next_retry_at TEXT'
    ];
    for (const col of outboxCols) {
        try { 
            await executeQuery(`ALTER TABLE sync_outbox ADD COLUMN ${col}`); 
        } catch (e) {
            if (!e.message.includes('duplicate column name') && !e.message.includes('already exists')) {
                throw e; 
            }
        }
    }
};

const migrateTalhoes = async (report, version) => {
    const res = await executeQuery('SELECT * FROM talhoes WHERE is_deleted = 0');
    report.talhoes.origem = res.rows.length;

    const farmsRes = await executeQuery('SELECT uuid FROM farms WHERE is_deleted = 0');
    const validFarmsCount = farmsRes.rows.length;
    const defaultFarmUuid = validFarmsCount === 1 ? farmsRes.rows.item(0).uuid : null;

    for (let i = 0; i < res.rows.length; i++) {
        const t = res.rows.item(i);
        
        try {
            const mappingRes = await executeQuery('SELECT * FROM migration_id_map WHERE migration_version = ? AND entity_type = ? AND legacy_id = ?', [version, 'talhoes', t.id.toString()]);
            const action = resolveMigrationStatus(mappingRes);

            if (action === 'SKIP') {
                report.talhoes.ja_migrados++;
                continue;
            } else if (action === 'SKIP_PENDING_REVIEW') {
                if (mappingRes.item(0).status === 'CONFLICT_REVIEW_REQUIRED') report.talhoes.conflitos++;
                else report.talhoes.pendentes++;
                continue;
            }

            // Verifica colisão
            const check = await executeQuery('SELECT * FROM fields WHERE uuid = ?', [t.uuid]);
            if (check.rows.length > 0) {
                const field = check.rows.item(0);
                if (normalizeText(field.nome) === normalizeText(t.nome) && Number(field.area) === Number(t.area_ha || 0)) {
                    await executeQuery(
                        'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        [version, 'talhoes', t.id.toString(), t.uuid, t.uuid, 'ALREADY_MIGRATED', new Date().toISOString()]
                    );
                    report.talhoes.ja_migrados++;
                } else {
                    const conflictData = JSON.stringify({ legacy: { nome: t.nome, area: t.area_ha }, canonical: { nome: field.nome, area: field.area } });
                    await executeQuery(
                        'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, conflict_details, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                        [version, 'talhoes', t.id.toString(), t.uuid, t.uuid, 'CONFLICT_REVIEW_REQUIRED', conflictData, new Date().toISOString()]
                    );
                    report.talhoes.conflitos++;
                }
                continue;
            }

            if (validFarmsCount !== 1) {
                await executeQuery(
                    'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, status, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
                    [version, 'talhoes', t.id.toString(), t.uuid, 'MIGRATION_NEEDS_USER_INPUT_FARM', new Date().toISOString()]
                );
                report.talhoes.pendentes++;
                continue;
            }

            const queries = [
                {
                    sql: \`INSERT INTO fields (uuid, farm_uuid, nome, area, last_updated) VALUES (?, ?, ?, ?, ?)\`,
                    params: [t.uuid, defaultFarmUuid, t.nome, t.area_ha || 0, new Date().toISOString()]
                },
                {
                    sql: 'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    params: [version, 'talhoes', t.id.toString(), t.uuid, t.uuid, 'MIGRATED', new Date().toISOString()]
                }
            ];
            await executeTransaction(queries);
            report.talhoes.migrados++;
        } catch (e) {
            report.erros_tecnicos.total++;
            report.erros_tecnicos.detalhes.push({ scope: 'talhoes', legacy_id: t.id, error: e.message });
            try {
                await executeQuery(
                    'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, status, last_error, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [version, 'talhoes', t.id.toString(), t.uuid, 'FAILED', e.message, new Date().toISOString()]
                );
            } catch (ignored) {}
            // O throw aborta a unidade, mas a migration continua pros outros registros!
            // Se fosse um erro critico pararia tudo, mas um erro isolado de SQL num insert pula o registro.
        }
    }
};

const migrateClientes = async (report, version) => {
    const res = await executeQuery("SELECT * FROM cadastro WHERE tipo = 'CLIENTE'");
    report.clientes.origem = res.rows.length;

    for (let i = 0; i < res.rows.length; i++) {
        const c = res.rows.item(i);
        const legacyUuid = c.uuid || uuidv4();
        
        try {
            const mappingRes = await executeQuery('SELECT * FROM migration_id_map WHERE migration_version = ? AND entity_type = ? AND legacy_id = ?', [version, 'clientes', c.id.toString()]);
            const action = resolveMigrationStatus(mappingRes);

            if (action === 'SKIP') {
                report.clientes.ja_migrados++;
                continue;
            } else if (action === 'SKIP_PENDING_REVIEW') {
                report.clientes.conflitos++;
                continue;
            }

            let existing = null;
            if (c.uuid) {
                const ucheck = await executeQuery('SELECT * FROM v2_clientes WHERE uuid = ?', [c.uuid]);
                if (ucheck.rows.length > 0) existing = ucheck.rows.item(0);
            }
            if (!existing && c.documento) {
                const dcheck = await executeQuery('SELECT * FROM v2_clientes WHERE cpf_cnpj = ?', [c.documento]);
                if (dcheck.rows.length > 0) existing = dcheck.rows.item(0);
            }

            if (existing) {
                const isMatch = normalizeText(existing.nome) === normalizeText(c.razao_social || c.nome) && 
                                (!c.documento || normalizeDoc(existing.cpf_cnpj) === normalizeDoc(c.documento)) &&
                                (!c.telefone || normalizePhone(existing.telefone) === normalizePhone(c.telefone));
                
                if (isMatch) {
                    await executeQuery(
                        'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        [version, 'clientes', c.id.toString(), c.uuid, existing.uuid, 'ALREADY_MIGRATED', new Date().toISOString()]
                    );
                    report.clientes.ja_migrados++;
                } else {
                    const conflictData = JSON.stringify({ legacy: { nome: c.razao_social || c.nome, doc: c.documento, tel: c.telefone }, canonical: { nome: existing.nome, doc: existing.cpf_cnpj, tel: existing.telefone } });
                    await executeQuery(
                        'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, status, conflict_details, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        [version, 'clientes', c.id.toString(), c.uuid, 'CONFLICT_REVIEW_REQUIRED', conflictData, new Date().toISOString()]
                    );
                    report.clientes.conflitos++;
                }
                continue;
            }

            const queries = [
                {
                    sql: \`INSERT INTO v2_clientes (uuid, nome, telefone, cpf_cnpj, last_updated) VALUES (?, ?, ?, ?, ?)\`,
                    params: [legacyUuid, c.razao_social || c.nome, c.telefone, c.documento, new Date().toISOString()]
                },
                {
                    sql: 'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    params: [version, 'clientes', c.id.toString(), c.uuid, legacyUuid, 'MIGRATED', new Date().toISOString()]
                }
            ];
            await executeTransaction(queries);
            report.clientes.migrados++;
        } catch (e) {
            report.erros_tecnicos.total++;
            report.erros_tecnicos.detalhes.push({ scope: 'clientes', legacy_id: c.id, error: e.message });
            try {
                await executeQuery(
                    'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, status, last_error, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [version, 'clientes', c.id.toString(), c.uuid, 'FAILED', e.message, new Date().toISOString()]
                );
            } catch (ignored) {}
        }
    }
};

const migrateProdutos = async (report, version) => {
    const res = await executeQuery("SELECT * FROM cadastro WHERE tipo IN ('PRODUTO', 'INSUMO')");
    report.produtos.origem = res.rows.length;

    for (let i = 0; i < res.rows.length; i++) {
        const p = res.rows.item(i);
        const legacyUuid = p.uuid || uuidv4();

        try {
            const mappingRes = await executeQuery('SELECT * FROM migration_id_map WHERE migration_version = ? AND entity_type = ? AND legacy_id = ?', [version, 'produtos', p.id.toString()]);
            const action = resolveMigrationStatus(mappingRes);

            if (action === 'SKIP') {
                report.produtos.ja_migrados++;
                continue;
            } else if (action === 'SKIP_PENDING_REVIEW') {
                report.produtos.conflitos++;
                continue;
            }

            // v2_produtos.id = UUID
            const check = await executeQuery('SELECT * FROM v2_produtos WHERE id = ?', [legacyUuid]);
            if (check.rows.length > 0) {
                const existing = check.rows.item(0);
                const isMatch = normalizeText(existing.nome) === normalizeText(p.nome) && 
                                normalizeText(existing.categoria) === normalizeText(p.tipo) &&
                                normalizeText(existing.unidade_medida) === normalizeText(p.unidade_medida || 'UN');
                if (isMatch) {
                    await executeQuery(
                        'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                        [version, 'produtos', p.id.toString(), p.uuid, legacyUuid, 'ALREADY_MIGRATED', new Date().toISOString()]
                    );
                    report.produtos.ja_migrados++;
                } else {
                    const conflictData = JSON.stringify({ legacy: { nome: p.nome, categoria: p.tipo, unidade: p.unidade_medida }, canonical: { nome: existing.nome, categoria: existing.categoria, unidade: existing.unidade_medida } });
                    await executeQuery(
                        'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, conflict_details, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
                        [version, 'produtos', p.id.toString(), p.uuid, legacyUuid, 'CONFLICT_REVIEW_REQUIRED', conflictData, new Date().toISOString()]
                    );
                    report.produtos.conflitos++;
                }
                continue;
            }

            const queries = [];
            queries.push({
                sql: \`INSERT INTO v2_produtos (id, nome, categoria, unidade_medida, is_global, created_at, last_updated) VALUES (?, ?, ?, ?, ?, ?, ?)\`,
                params: [legacyUuid, p.nome, p.tipo, p.unidade_medida || 'UN', 0, new Date().toISOString(), new Date().toISOString()]
            });

            if (p.estocavel === 1 && p.quantidade_estoque !== undefined) {
                // Checa se ja existe estoque migrado. estoque.produto é UNIQUE
                const checkEstoque = await executeQuery('SELECT * FROM estoque WHERE produto = ?', [legacyUuid]);
                if (checkEstoque.rows.length === 0) {
                    queries.push({
                        sql: 'INSERT INTO estoque (produto, quantidade, last_updated, observacao) VALUES (?, ?, ?, ?)',
                        params: [legacyUuid, p.quantidade_estoque || 0, new Date().toISOString(), 'MIGRATION_INITIAL_BALANCE|' + version]
                    });
                }
            }

            queries.push({
                sql: 'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, canonical_uuid, status, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                params: [version, 'produtos', p.id.toString(), p.uuid, legacyUuid, 'MIGRATED', new Date().toISOString()]
            });

            await executeTransaction(queries);
            report.produtos.migrados++;
        } catch (e) {
            report.erros_tecnicos.total++;
            report.erros_tecnicos.detalhes.push({ scope: 'produtos', legacy_id: p.id, error: e.message });
            try {
                await executeQuery(
                    'INSERT OR REPLACE INTO migration_id_map (migration_version, entity_type, legacy_id, legacy_uuid, status, last_error, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
                    [version, 'produtos', p.id.toString(), p.uuid, 'FAILED', e.message, new Date().toISOString()]
                );
            } catch (ignored) {}
        }
    }
};

const prepareFornecedores = async (report) => {
    const res = await executeQuery("SELECT * FROM fornecedores");
    report.fornecedores.total = res.rows.length;
    
    const pendentes = await executeQuery("SELECT * FROM fornecedores WHERE sync_status = 0");
    report.fornecedores.pendentes_sync = pendentes.rows.length;
    report.fornecedores.contrato_confirmado = false; // Contrato pendente de documentação
};

const checkOrphanFks = async (report) => {
    try {
        const aplicacoesRes = await executeQuery(\`
            SELECT a.id, a.uuid, a.talhao_uuid, 'aplicacoes' as tabela, 'talhao_uuid' as fk
            FROM aplicacoes a 
            LEFT JOIN fields f ON a.talhao_uuid = f.uuid 
            LEFT JOIN talhoes t ON a.talhao_uuid = t.uuid
            WHERE f.uuid IS NULL AND t.uuid IS NULL AND a.talhao_uuid IS NOT NULL
        \`);
        
        // Plantio aponta cultura para id/uuid textual, que é agronômica, não um produto. 
        // PENDÊNCIA ARQUITETURAL: Não tratar 'cultura' como 'v2_produtos' sem mapping de domínio.
        const plantioRes = await executeQuery(\`
            SELECT p.id, p.uuid, p.cultura as fk_val, 'plantio' as tabela, 'cultura_id' as fk
            FROM plantio p
            LEFT JOIN culturas c ON p.cultura = c.uuid OR p.cultura = c.nome
            WHERE c.id IS NULL AND p.cultura IS NOT NULL
        \`);

        const orphans = [...aplicacoesRes.rows._array || [], ...plantioRes.rows._array || []];
        report.fks_orfas.total = orphans.length;
        report.fks_orfas.human_review = orphans.length; // Default até mapear resoluções
        
        orphans.forEach(o => {
            report.fks_orfas.list.push({
                tabela: o.tabela, uuid: o.uuid, campo: o.fk, valor_ausente: o.fk_val || o.talhao_uuid,
                status: 'HUMAN_REVIEW_REQUIRED'
            });
        });
    } catch (e) {
        report.erros_tecnicos.total++;
        report.erros_tecnicos.detalhes.push({ scope: 'fks_orfas', error: e.message });
    }
};
