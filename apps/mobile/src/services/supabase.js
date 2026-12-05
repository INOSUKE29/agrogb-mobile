
import { executeQuery } from '../database/database';
import { supabase, getSupabase, testConnection } from './supabaseClient';
import { SyncWorker, isFinancialTable } from './SyncWorker';

export { supabase, getSupabase, testConnection };

// Sincronização Bidirecional via Outbox — delegada ao motor único SyncWorker
// (garante sigilo financeiro para AGRONOMO, upload de mídias e soft-delete padronizado)
export const processOutbox = async () => {
    return SyncWorker.processSyncQueue();
};

export const syncTable = async (tableName) => {
    const client = getSupabase();

    // 2. PULL: Baixa dados novos da nuvem com respeito ao sigilo financeiro e proteção offline
    try {
        const authContext = await SyncWorker.getAuthenticatedContext();
        if (!authContext) {
            return;
        }

        if (authContext.role === 'AGRONOMO' && isFinancialTable(tableName)) {
            return;
        }

        const resLast = await executeQuery(`SELECT MAX(last_updated) as max_date FROM ${tableName}`);
        const lastDate = resLast.rows.item(0).max_date || '1970-01-01T00:00:00.000Z';

        const { data, error } = await client
            .from(tableName)
            .select('*')
            .gt('last_updated', lastDate);

        if (error) {
            console.log(`⚠️ Erro no Pull de ${tableName}:`, error.message);
            return;
        }

        if (data && data.length > 0) {
            const { genericUpsert } = require('../database/database');
            let appliedCount = 0;

            for (const item of data) {
                // Proteção Offline-First: não sobrescrever alteração local ainda pendente de envio (sync_status = 0)
                if (item.uuid) {
                    try {
                        const localRes = await executeQuery(
                            `SELECT sync_status, last_updated FROM ${tableName} WHERE uuid = ?`,
                            [item.uuid]
                        );
                        if (localRes?.rows?.length > 0) {
                            const localRow = localRes.rows.item(0);
                            if (localRow.sync_status === 0) {
                                console.log(
                                    `🛡️ Pull ignorado para ${tableName}/${item.uuid}: existe alteração local pendente (sync_status=0).`
                                );
                                continue;
                            }
                        }
                    } catch {
                        // Tabela sem coluna sync_status/uuid: segue upsert padrão
                    }
                }

                await genericUpsert(tableName, { ...item, sync_status: 1 });
                appliedCount++;
            }
            if (appliedCount > 0) {
                console.log(`📥 Sincronizados ${appliedCount} registros de ${tableName}`);
            }
        }
    } catch (e) {
        console.log(`❌ Erro no Pull de ${tableName}:`, e.message);
    }
};
