import { syncTable, testConnection, processOutbox } from './supabase';
import { SyncWorker } from './SyncWorker';
import { SYNC_PULL_TABLES } from '@agrogb/types';

/**
 * SyncService
 * Executa o ciclo unificado de sincronização (Push Outbox -> Pull Incremental).
 * A orquestração periódica (timers/rede) é centralizada exclusivamente no AutoSyncService.
 */

const TABLES_TO_SYNC = SYNC_PULL_TABLES;

let isSyncing = false;
let listeners = [];
let stateListeners = [];
let syncState = {
    status: 'idle', // 'idle' | 'syncing' | 'succeeded' | 'failed'
    isSyncing: false,
    lastSyncedAt: null,
    lastError: null,
    pendingCount: 0,
    failedCount: 0,
};

const emitState = (partial) => {
    syncState = { ...syncState, ...partial };
    const snapshot = { ...syncState };
    stateListeners.forEach((listener) => {
        try {
            listener(snapshot);
        } catch (err) {
            console.warn('[SyncService] Erro em listener de estado:', err?.message || err);
        }
    });
    return snapshot;
};

const SyncService = {
    getState: () => ({ ...syncState }),

    subscribe: (callback) => {
        listeners.push(callback);
        return () => {
            listeners = listeners.filter(l => l !== callback);
        };
    },

    subscribeState: (callback) => {
        stateListeners.push(callback);
        try {
            callback({ ...syncState });
        } catch (_) {
            // Ignora falha na entrega inicial
        }
        return () => {
            stateListeners = stateListeners.filter(l => l !== callback);
        };
    },

    notify: (status) => {
        listeners.forEach(l => l(status));
    },

    refreshOutboxCount: async () => {
        const outbox = await SyncWorker.getOutboxSummary();
        return emitState({
            pendingCount: outbox.pending,
            failedCount: outbox.failed,
            lastError: outbox.failed > 0 ? (outbox.lastError || syncState.lastError) : syncState.lastError,
        });
    },

    // Mantido por compatibilidade de API: timer duplicado de 5 min desativado
    // em favor do orquestrador único AutoSyncService.
    startAutoSync: () => {
        console.log('ℹ️ SyncService.startAutoSync: orquestração delegada ao AutoSyncService.');
        return () => {};
    },

    performSync: async () => {
        if (isSyncing) return { ...syncState };

        // Evita tráfego de rede e leituras repetidas do SecureStore antes do usuário autenticar
        try {
            const authContext = await SyncWorker.getAuthenticatedContext();
            if (!authContext) {
                return { ...syncState };
            }
        } catch (_) {
            return { ...syncState };
        }

        const isOnline = await testConnection();
        if (!isOnline) {
            console.log('☁️ Offline: Sincronização adiada.');
            await SyncService.refreshOutboxCount();
            return { ...syncState };
        }

        isSyncing = true;
        SyncService.notify(true);
        emitState({ status: 'syncing', isSyncing: true, lastError: null });
        console.log('🚀 Iniciando sincronização automática de todas as tabelas...');

        let hadError = false;
        let firstError = null;

        try {
            console.log('📦 Processando Fila de Postagem (Outbox)...');
            const outboxResult = await processOutbox();
            if (outboxResult && (outboxResult.failed > 0 || outboxResult.lastError)) {
                hadError = true;
                firstError = outboxResult.lastError || 'Falha ao enviar um ou mais registros.';
            }

            console.log('📥 Sincronizando novas atualizações (Pull)...');
            for (const table of TABLES_TO_SYNC) {
                const pullResult = await syncTable(table);
                if (pullResult && pullResult.ok === false) {
                    hadError = true;
                    if (!firstError) {
                        firstError = pullResult.error || `Falha ao atualizar ${table}.`;
                    }
                }
            }

            if (hadError) {
                console.warn('⚠️ Sincronização concluída com pendências/falhas:', firstError);
            } else {
                console.log('✅ Sincronização concluída com sucesso.');
            }
        } catch (error) {
            hadError = true;
            firstError = error?.message || String(error);
            console.error('❌ Erro durante o Auto-Sync:', firstError);
        } finally {
            isSyncing = false;
            SyncService.notify(false);
            const outbox = await SyncWorker.getOutboxSummary();
            emitState({
                status: hadError || outbox.failed > 0 ? 'failed' : 'succeeded',
                isSyncing: false,
                lastSyncedAt: hadError ? syncState.lastSyncedAt : new Date().toISOString(),
                lastError: hadError ? firstError : (outbox.failed > 0 ? outbox.lastError : null),
                pendingCount: outbox.pending,
                failedCount: outbox.failed,
            });
        }

        return { ...syncState };
    }
};

export const performSync = SyncService.performSync;
export default SyncService;
