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

const SyncService = {
    subscribe: (callback) => {
        listeners.push(callback);
        return () => {
            listeners = listeners.filter(l => l !== callback);
        };
    },

    notify: (status) => {
        listeners.forEach(l => l(status));
    },

    // Mantido por compatibilidade de API: timer duplicado de 5 min desativado
    // em favor do orquestrador único AutoSyncService.
    startAutoSync: () => {
        console.log('ℹ️ SyncService.startAutoSync: orquestração delegada ao AutoSyncService.');
        return () => {};
    },

    performSync: async () => {
        if (isSyncing) return;

        // Evita tráfego de rede e leituras repetidas do SecureStore antes do usuário autenticar
        try {
            const authContext = await SyncWorker.getAuthenticatedContext();
            if (!authContext) {
                return;
            }
        } catch (_) {
            return;
        }

        const isOnline = await testConnection();
        if (!isOnline) {
            console.log('☁️ Offline: Sincronização adiada.');
            return;
        }

        isSyncing = true;
        SyncService.notify(true);
        console.log('🚀 Iniciando sincronização automática de todas as tabelas...');

        try {
            console.log('📦 Processando Fila de Postagem (Outbox)...');
            await processOutbox();

            console.log('📥 Sincronizando novas atualizações (Pull)...');
            for (const table of TABLES_TO_SYNC) {
                await syncTable(table);
            }
            console.log('✅ Sincronização concluída com sucesso.');
        } catch (error) {
            console.error('❌ Erro durante o Auto-Sync:', error);
        } finally {
            isSyncing = false;
            SyncService.notify(false);
        }
    }
};

export const performSync = SyncService.performSync;
export default SyncService;
