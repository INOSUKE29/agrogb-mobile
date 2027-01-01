import {
    executeQuery,
    genericUpsert,
    getSyncWatermark,
    setSyncWatermark,
} from '../database/database';
import { supabase, getSupabase, testConnection } from './supabaseClient';
import {
    SyncWorker,
    FINANCIAL_BLOCKED_ROLES,
    getPrimaryKeyColumn,
    isAllowedSyncTable,
    isFinancialTable,
} from './SyncWorker';

export { supabase, getSupabase, testConnection };

const PULL_PAGE_SIZE = 200;

// Sincronização Bidirecional via Outbox — delegada ao motor único SyncWorker
// (garante sigilo financeiro para AGRONOMO/STAFF, upload de mídias e soft-delete padronizado)
export const processOutbox = async () => {
    return SyncWorker.processSyncQueue();
};

export const syncTable = async (tableName) => {
    const client = getSupabase();

    // 2. PULL INCREMENTAL SEGURO: paginado, ordenado por last_updated e com watermark do servidor
    try {
        if (!isAllowedSyncTable(tableName)) {
            console.warn(`⚠️ Pull ignorado: tabela não permitida (${tableName}).`);
            return { ok: true, table: String(tableName || ''), applied: 0, skipped: true };
        }

        const safeTable = tableName.trim().toLowerCase();
        const authContext = await SyncWorker.getAuthenticatedContext();
        if (!authContext) {
            return { ok: true, table: safeTable, applied: 0, skipped: true };
        }

        if (FINANCIAL_BLOCKED_ROLES.has(authContext.role) && isFinancialTable(safeTable)) {
            return { ok: true, table: safeTable, applied: 0, skipped: true };
        }

        const pkCol = getPrimaryKeyColumn(safeTable);
        const watermarkCol = safeTable === 'v2_notifications' ? 'created_at' : 'last_updated';
        const lastWatermark = await getSyncWatermark(safeTable);

        let from = 0;
        let totalApplied = 0;
        let maxServerWatermark = lastWatermark;
        let hadPersistenceError = false;
        let hadSkippedDirtyRow = false;

        while (true) {
            const to = from + PULL_PAGE_SIZE - 1;
            const { data, error } = await client
                .from(safeTable)
                .select('*')
                .gt(watermarkCol, lastWatermark)
                .order(watermarkCol, { ascending: true })
                .order(pkCol, { ascending: true })
                .range(from, to);

            if (error) {
                console.log(`⚠️ Erro no Pull de ${safeTable}:`, error.message);
                return { ok: false, table: safeTable, applied: totalApplied, skipped: false, error: error.message };
            }

            if (!data || data.length === 0) {
                break;
            }

            for (const item of data) {
                const recordKey = item[pkCol] ?? item.uuid ?? item.id;

                // Proteção Offline-First: não sobrescrever alteração local ainda pendente de envio (sync_status = 0)
                if (recordKey !== undefined && recordKey !== null) {
                    try {
                        const localRes = await executeQuery(
                            `SELECT sync_status, last_updated FROM ${safeTable} WHERE ${pkCol} = ?`,
                            [recordKey],
                            { skipAudit: true }
                        );
                        if (localRes?.rows?.length > 0) {
                            const localRow = localRes.rows.item(0);
                            if (localRow.sync_status === 0) {
                                console.log(
                                    `🛡️ Pull ignorado para ${safeTable}/${recordKey}: existe alteração local pendente (sync_status=0).`
                                );
                                // Fatia 2: não avançar watermark além de um registro pulado por conflito local,
                                // garantindo que updates remotos sejam reavaliados após o push local concluir.
                                hadSkippedDirtyRow = true;
                                continue;
                            }
                        }
                    } catch {
                        // Tabela sem coluna sync_status/pk: segue upsert padrão
                    }
                }

                const upsertPayload = safeTable === 'v2_notifications'
                    ? {
                        ...item,
                        uuid: item.id,
                        is_read: item.is_read ? 1 : 0,
                        is_deleted: item.is_deleted ? 1 : 0,
                        last_updated: item.last_updated || item.read_at || item.created_at,
                        sync_status: 1,
                    }
                    : { ...item, sync_status: 1 };

                const persisted = await genericUpsert(safeTable, upsertPayload);
                if (persisted) {
                    totalApplied++;
                    const rowWatermark = item[watermarkCol];
                    if (!hadSkippedDirtyRow && rowWatermark && rowWatermark > maxServerWatermark) {
                        maxServerWatermark = rowWatermark;
                    }
                } else {
                    hadPersistenceError = true;
                }
            }

            if (data.length < PULL_PAGE_SIZE) {
                break;
            }

            from += PULL_PAGE_SIZE;
        }

        if (!hadPersistenceError && maxServerWatermark && maxServerWatermark !== lastWatermark) {
            await setSyncWatermark(safeTable, maxServerWatermark);
        }

        if (totalApplied > 0) {
            console.log(`📥 Sincronizados ${totalApplied} registros de ${safeTable}`);
        }

        return {
            ok: !hadPersistenceError,
            table: safeTable,
            applied: totalApplied,
            skipped: false,
            error: hadPersistenceError ? `Falha ao persistir um ou mais registros de ${safeTable}` : null,
        };
    } catch (e) {
        console.log(`❌ Erro no Pull de ${tableName}:`, e.message);
        return {
            ok: false,
            table: String(tableName || ''),
            applied: 0,
            skipped: false,
            error: e?.message || String(e),
        };
    }
};
