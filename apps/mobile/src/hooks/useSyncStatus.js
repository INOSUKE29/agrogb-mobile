import { useCallback, useEffect, useState } from 'react';
import SyncService from '../services/SyncService';
import { SyncWorker } from '../services/SyncWorker';

/**
 * Expõe o estado reativo da sincronização offline-first e ações seguras
 * para disparar envio manual ou reprocessar itens em quarentena.
 */
export function useSyncStatus() {
    const [syncState, setSyncState] = useState(() => SyncService.getState());

    useEffect(() => {
        let active = true;

        const unsubscribe = SyncService.subscribeState((nextState) => {
            if (active && nextState) {
                setSyncState(nextState);
            }
        });

        SyncService.refreshOutboxCount().catch(() => {});

        return () => {
            active = false;
            unsubscribe?.();
        };
    }, []);

    const syncNow = useCallback(async () => {
        return SyncService.performSync();
    }, []);

    const retryFailedAndSync = useCallback(async () => {
        await SyncWorker.retryFailedItems();
        await SyncService.refreshOutboxCount();
        return SyncService.performSync();
    }, []);

    const refreshCounts = useCallback(async () => {
        return SyncService.refreshOutboxCount();
    }, []);

    return {
        ...syncState,
        syncNow,
        retryFailedAndSync,
        refreshCounts,
    };
}

export default useSyncStatus;
