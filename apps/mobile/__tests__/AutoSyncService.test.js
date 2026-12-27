import AutoSyncService from '../src/services/AutoSyncService';
import { performSync } from '../src/services/SyncService';

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(() => Promise.resolve({ rows: { length: 0, _array: [] } }))
}));

jest.mock('../src/services/SyncService', () => ({
    performSync: jest.fn(),
}));

describe('AutoSyncService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        AutoSyncService._isSyncing = false;
        AutoSyncService._listeners = [];
        AutoSyncService._lastSync = null;
    });

    it('should not throw when starting and stopping sync worker', () => {
        expect(() => {
            AutoSyncService.start();
            AutoSyncService.stop();
        }).not.toThrow();
    });

    it('should have a queueItem method that accepts data', async () => {
        expect(AutoSyncService.queueItem).toBeDefined();
        // Just checking if we can queue safely without crashing
        await expect(AutoSyncService.queueItem('teste_tabela', '123', 'INSERT', {})).resolves.not.toThrow();
    });

    it('notifies error and does not update lastSync when performSync reports failure', async () => {
        const events = [];
        const unsubscribe = AutoSyncService.addListener((status) => events.push(status));
        const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
        performSync.mockResolvedValueOnce({
            status: 'failed',
            failedCount: 1,
            lastError: 'permission denied',
        });

        await AutoSyncService._runSync();
        unsubscribe();
        warnSpy.mockRestore();

        expect(events).toEqual(['syncing', 'error']);
        expect(AutoSyncService._lastSync).toBeNull();
    });

    it('notifies done and updates lastSync when performSync succeeds', async () => {
        const events = [];
        const unsubscribe = AutoSyncService.addListener((status) => events.push(status));
        performSync.mockResolvedValueOnce({
            status: 'succeeded',
            failedCount: 0,
        });

        await AutoSyncService._runSync();
        unsubscribe();

        expect(events).toEqual(['syncing', 'done']);
        expect(typeof AutoSyncService._lastSync).toBe('number');
    });
});
