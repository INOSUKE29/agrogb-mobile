/**
 * Ponto único de entrada da camada de Sincronização Offline-First do Mobile.
 * Centraliza SyncWorker, AutoSyncService, SyncService e cliente Supabase sem quebrar imports legados.
 */
export { SyncWorker, isFinancialTable } from '../services/SyncWorker';
export { default as AutoSyncService } from '../services/AutoSyncService';
export { default as SyncService, performSync } from '../services/SyncService';
export {
    supabase,
    getSupabase,
    testConnection,
    processOutbox,
    syncTable,
} from '../services/supabase';
