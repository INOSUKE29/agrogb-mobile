import fs from 'fs';
import path from 'path';

jest.mock('expo-notifications', () => ({
    setNotificationHandler: jest.fn(),
    requestPermissionsAsync: jest.fn(() => Promise.resolve({ status: 'granted' })),
    getExpoPushTokenAsync: jest.fn(() => Promise.resolve({ data: 'ExponentPushToken[mock-token]' })),
    scheduleNotificationAsync: jest.fn(() => Promise.resolve('local-id')),
}));

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(() => Promise.resolve({ rows: { length: 0, item: () => ({}) } })),
}));

jest.mock('../src/services/SyncWorker', () => ({
    SyncWorker: {
        enqueue: jest.fn(() => Promise.resolve('outbox-id')),
        isAllowedSyncTable: jest.fn(() => true),
    },
    ID_PRIMARY_KEY_TABLES: new Set(['v2_produtos', 'v2_notifications']),
    getPrimaryKeyColumn: jest.fn((t) => (t === 'v2_notifications' || t === 'v2_produtos' ? 'id' : 'uuid')),
}));

jest.mock('../src/services/supabase', () => ({
    getSupabase: jest.fn(() => null),
}));

jest.mock('uuid', () => ({
    v4: () => 'notif-mock-uuid',
}));

const { executeQuery } = require('../src/database/database');
const { SyncWorker } = require('../src/services/SyncWorker');
const { NotificationService, formatReadReceipt } = require('../src/services/notificationService');

const MOBILE_ROOT = path.resolve(__dirname, '..');
const DESKTOP_ROOT = path.resolve(MOBILE_ROOT, '..', 'desktop');

const readMobile = (rel) => fs.readFileSync(path.join(MOBILE_ROOT, rel), 'utf8');
const readDesktop = (rel) => fs.readFileSync(path.join(DESKTOP_ROOT, rel), 'utf8');

describe('Fase 3 — Comunicação (v2_notifications, Push, Recibo e P0-3b)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('formata recibo de leitura corretamente (modelo KrishiVoice)', () => {
        expect(formatReadReceipt({ is_read: 0, read_at: null })).toEqual({
            read: false,
            label: 'Enviado • Aguardando leitura',
        });

        const readWithDate = formatReadReceipt({ is_read: 1, read_at: '2027-01-01T14:30:00.000Z' });
        expect(readWithDate.read).toBe(true);
        expect(readWithDate.label).toContain('Lido em ');

        expect(formatReadReceipt({ is_read: true, read_at: null })).toEqual({
            read: true,
            label: 'Lido pelo destinatário',
        });
    });

    it('createAndSendNotification persiste localmente e enfileira na sync_outbox preservando sender_id', async () => {
        const res = await NotificationService.createAndSendNotification({
            recipientId: 'prod-1',
            senderId: 'agro-1',
            title: 'Recado da Visita',
            message: 'Atenção à umidade no Talhão 2',
            type: 'info',
            category: 'VISIT_NOTE',
            referenceId: 'nota-1',
            link: 'NotificacoesAlertas',
        });

        expect(res.success).toBe(true);
        expect(res.id).toBe('notif-mock-uuid');
        expect(executeQuery).toHaveBeenCalledWith(
            expect.stringContaining('INSERT OR REPLACE INTO v2_notifications'),
            expect.arrayContaining(['notif-mock-uuid', 'prod-1', 'agro-1', 'Recado da Visita', 'VISIT_NOTE']),
            expect.any(Object)
        );
        expect(SyncWorker.enqueue).toHaveBeenCalledWith(
            'v2_notifications',
            'INSERT',
            'notif-mock-uuid',
            expect.objectContaining({
                id: 'notif-mock-uuid',
                user_id: 'prod-1',
                sender_id: 'agro-1',
                category: 'VISIT_NOTE',
                reference_id: 'nota-1',
            })
        );
    });

    it('markNotificationAsRead grava read_at no SQLite e enfileira UPDATE na outbox', async () => {
        const res = await NotificationService.markNotificationAsRead('notif-123');
        expect(res.success).toBe(true);
        expect(typeof res.read_at).toBe('string');
        expect(executeQuery).toHaveBeenCalledWith(
            expect.stringContaining('UPDATE v2_notifications SET is_read = 1, read_at = ?'),
            expect.arrayContaining(['notif-123']),
            expect.any(Object)
        );
        expect(SyncWorker.enqueue).toHaveBeenCalledWith(
            'v2_notifications',
            'UPDATE',
            'notif-123',
            expect.objectContaining({ id: 'notif-123', is_read: true })
        );
    });

    it('SyncWorker trata v2_notifications com PK id e sender_id sem enviar last_updated', () => {
        const src = readMobile('src/services/SyncWorker.js');
        expect(src).toMatch(/ID_PRIMARY_KEY_TABLES\s*=\s*new Set\(\[[\s\S]*'v2_notifications'/);
        expect(src).toContain("if (normalizedTable === 'v2_notifications')");
        expect(src).toContain('read_at: readAtVal');
        expect(src).toContain('sender_id: derivedSender');
    });

    it('liga pull incremental de v2_notifications em supabase.js usando created_at', () => {
        const src = readMobile('src/services/supabase.js');
        expect(src).toContain("const watermarkCol = safeTable === 'v2_notifications' ? 'created_at' : 'last_updated';");
    });

    it('liga escritor de v2_notifications e push em todos os fluxos mobile', () => {
        expect(readMobile('src/services/ManejoService.js')).toContain('NotificationService.createAndSendNotification');
        expect(readMobile('src/services/RecommendationService.js')).toContain('NotificationService.sendRecommendationNotification');
        expect(readMobile('src/services/TechnicalVisitService.js')).toContain('NotificationService.createAndSendNotification');
        expect(readMobile('src/screens/agronomist/AgronomistCadernoScreen.js')).toContain('Enviar como recado ao produtor');
        expect(readMobile('src/screens/NotificacoesAlertasScreen.js')).toContain('formatReadReceipt');
        expect(readMobile('src/screens/NotificacoesAlertasScreen.js')).toContain('Novo Recado');
        expect(readMobile('src/context/AuthContext.js')).toContain('NotificationService.registerExpoPushToken');
        expect(readMobile('src/screens/agronomist/CreateRecommendationScreen.js')).not.toContain('sendPushNotification');
    });

    it('alinha Desktop com escritor, recibo de leitura em NotificacoesFullScreen e P0-3b no Caderno', () => {
        if (!fs.existsSync(DESKTOP_ROOT)) return;

        const notifScreen = readDesktop('src/screens/Dashboard/NotificacoesFullScreen.tsx');
        expect(notifScreen).toContain('useNotifications()');
        expect(notifScreen).not.toContain('useState<Notification[]>([])');
        expect(notifScreen).toContain('Enviados (Recibo)');
        expect(notifScreen).toContain('formatReadReceiptDesktop');

        const notifCtx = readDesktop('src/contexts/NotificationContext.tsx');
        expect(notifCtx).toContain('sentNotifications');
        expect(notifCtx).toContain('sender_id=eq.');

        const caderno = readDesktop('src/screens/Dashboard/CadernoAgricolaScreen.tsx');
        expect(caderno).toContain('FORA DO PLANO');
        expect(caderno).toContain('sendNotification');

        expect(readDesktop('src/components/recomendacoes/RecomendacaoWizard.tsx')).toContain('sendNotification');
        expect(readDesktop('src/screens/Dashboard/ReceituarioAgronomicoScreen.tsx')).toContain('sendNotification');
        expect(readDesktop('src/screens/Dashboard/VisitasScreen.tsx')).toContain('sendNotification');
        expect(readDesktop('src/screens/Dashboard/VisitasTecnicasScreen.tsx')).toContain('sendNotification');
        expect(readDesktop('src/App.tsx')).toContain('cliente/notificacoes');
    });
});
