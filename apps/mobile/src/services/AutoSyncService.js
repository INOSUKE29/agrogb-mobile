/**
 * AutoSyncService — Sincronização automática em background
 *
 * Funciona com 3 gatilhos:
 * 1. Ao abrir o app (imediato)
 * 2. A cada 2 minutos enquanto o app estiver aberto (polling)
 * 3. Ao salvar qualquer dado (chamado pelas telas via triggerSync)
 *
 * Uso:
 *   import AutoSyncService from '../services/AutoSyncService';
 *   AutoSyncService.start();   // no App.js
 *   AutoSyncService.stop();    // opcional
 *   AutoSyncService.trigger(); // após salvar dados
 */

import { performSync } from './SyncService';
import { SyncWorker } from './SyncWorker';
import NetInfo from '@react-native-community/netinfo';

const SYNC_INTERVAL_MS = 2 * 60 * 1000; // 2 minutos
const DEBOUNCE_MS = 3000; // aguarda 3s após último trigger para evitar spam

class AutoSyncService {
    constructor() {
        this._interval = null;
        this._initialTimer = null;
        this._debounceTimer = null;
        this._isSyncing = false;
        this._listeners = [];
        this._lastSync = null;
        this._unsubscribeNetInfo = null;
        this._wasOffline = false;
    }

    // Inicia o serviço de auto-sync
    start() {
        if (this._interval) return; // já iniciado

        console.log('🔁 AutoSyncService: iniciado (Sync agendado para daqui a 25s)');
        this._wasOffline = false;

        // Atrasar o sync inicial em 25 segundos para não competir com o login/boot
        this._initialTimer = setTimeout(() => {
            this._initialTimer = null;
            this._runSync();
        }, 25000);

        // Gatilho de Reconexão de Rede (dispara apenas na transição offline -> online,
        // evitando sync imediato no boot durante o login)
        this._unsubscribeNetInfo = NetInfo.addEventListener(state => {
            if (state.isConnected === null) return;
            const isNowOnline = Boolean(state.isConnected && state.isInternetReachable !== false);
            if (!isNowOnline) {
                this._wasOffline = true;
                return;
            }
            if (this._wasOffline) {
                this._wasOffline = false;
                console.log('🌐 AutoSyncService: Reconexão detectada (' + state.type + '). Agendando sync...');
                this.trigger();
            }
        });

        // Sync a cada 2 minutos
        this._interval = setInterval(() => {
            this._runSync();
        }, SYNC_INTERVAL_MS);
    }

    // Para o serviço
    stop() {
        if (this._initialTimer) {
            clearTimeout(this._initialTimer);
            this._initialTimer = null;
        }
        if (this._interval) {
            clearInterval(this._interval);
            this._interval = null;
        }
        if (this._debounceTimer) {
            clearTimeout(this._debounceTimer);
            this._debounceTimer = null;
        }
        if (this._unsubscribeNetInfo) {
            this._unsubscribeNetInfo();
            this._unsubscribeNetInfo = null;
        }
        console.log('⏹ AutoSyncService: parado');
    }

    // Enfileira uma mutação offline na sync_outbox via SyncWorker
    async queueItem(tabela, registroUuid, acao = 'INSERT', payload = {}) {
        return SyncWorker.enqueue(tabela, acao, registroUuid, payload);
    }

    // Gatilho manual — chame após salvar dados
    // Usa debounce para evitar múltiplos syncs em sequência rápida
    trigger() {
        if (this._debounceTimer) clearTimeout(this._debounceTimer);
        this._debounceTimer = setTimeout(() => {
            this._runSync();
        }, DEBOUNCE_MS);
    }

    // Retorna há quantos segundos foi o último sync bem-sucedido
    getLastSyncAge() {
        if (!this._lastSync) return null;
        return Math.round((Date.now() - this._lastSync) / 1000);
    }

    // Registra listener para ser notificado sobre status do sync
    // callback(status: 'syncing' | 'done' | 'offline' | 'error')
    addListener(callback) {
        this._listeners.push(callback);
        return () => {
            this._listeners = this._listeners.filter(l => l !== callback);
        };
    }

    _notify(status) {
        this._listeners.forEach(fn => {
            try { fn(status); } catch { }
        });
    }

    async _runSync() {
        if (this._isSyncing) return;

        this._isSyncing = true;
        this._notify('syncing');

        try {
            console.log('🔄 AutoSync: Iniciando Sincronização Unificada...');
            const result = await performSync();
            const hasFailure =
                result?.status === 'failed' ||
                (typeof result?.failedCount === 'number' && result.failedCount > 0);

            if (hasFailure) {
                console.warn(
                    '⚠️ AutoSync: concluído com falhas/pendências -',
                    result?.lastError || 'falha na sincronização'
                );
                this._notify('error');
            } else {
                this._lastSync = Date.now();
                this._notify('done');
                console.log('✅ AutoSync: Concluído com sucesso');
            }
        } catch (e) {
            console.log('❌ AutoSync: erro -', e?.message || e);
            this._notify('error');
        } finally {
            this._isSyncing = false;
        }
    }
}

// Singleton global
export default new AutoSyncService();
