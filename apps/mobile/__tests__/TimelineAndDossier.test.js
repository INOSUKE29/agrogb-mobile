jest.mock('expo-notifications', () => ({
    getPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
    requestPermissionsAsync: jest.fn().mockResolvedValue({ status: 'granted' }),
    scheduleNotificationAsync: jest.fn().mockResolvedValue('notif-123'),
    cancelScheduledNotificationAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-crypto', () => ({
    CryptoDigestAlgorithm: { SHA256: 'SHA-256' },
    digestStringAsync: jest
        .fn()
        .mockResolvedValue('abcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890'),
}));

jest.mock('expo-file-system', () => ({
    cacheDirectory: 'file:///tmp/',
    EncodingType: { Base64: 'base64' },
    writeAsStringAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('expo-print', () => ({
    printToFileAsync: jest.fn().mockResolvedValue({ uri: 'file:///tmp/dossie.pdf' }),
}));

jest.mock('expo-sharing', () => ({
    isAvailableAsync: jest.fn().mockResolvedValue(true),
    shareAsync: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(),
    inserirAlerta: jest.fn().mockResolvedValue('alerta-uuid-1'),
}));

jest.mock('../src/services/SyncService', () => ({
    __esModule: true,
    default: {
        refreshOutboxCount: jest.fn().mockResolvedValue({ pendingCount: 1, failedCount: 0 }),
    },
}));

import { executeQuery, inserirAlerta } from '../src/database/database';
import {
    TIMELINE_EVENT_TYPES,
    formatTimelineDate,
    getFieldTimeline,
} from '../src/services/FieldTimelineService';
import {
    getReminderCategoryMeta,
    scheduleOfflineReminder,
} from '../src/services/LocalReminderService';
import {
    buildTraceabilityPayload,
    exportFieldTraceabilityPdf,
    exportFieldTraceabilityXlsx,
    renderDossierHtml,
} from '../src/services/TraceabilityDossierService';

function mockRows(items) {
    return {
        rows: {
            length: items.length,
            item: (idx) => items[idx],
        },
    };
}

describe('FieldTimelineService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('formata datas ISO YYYY-MM-DD para DD/MM/AAAA', () => {
        expect(formatTimelineDate('2026-12-06T10:30:00Z')).toBe('06/12/2026');
        expect(formatTimelineDate('')).toBe('Data não informada');
    });

    it('agrega e ordena eventos do talhão do mais recente para o mais antigo', async () => {
        executeQuery.mockImplementation(async (sql) => {
            if (sql.includes('FROM plantings')) {
                return mockRows([
                    {
                        uuid: 'p1',
                        crop_name: 'MORANGO',
                        variety_name: 'SAN ANDREAS',
                        planting_date: '2026-10-01',
                        expected_yield: 500,
                        status: 'ATIVO',
                    },
                ]);
            }
            if (sql.includes('FROM v2_monitoramentos')) {
                return mockRows([
                    {
                        uuid: 'm1',
                        data: '2026-11-15',
                        observacao_usuario: 'Sem pragas',
                        status: 'CONFIRMADO',
                    },
                ]);
            }
            if (sql.includes('FROM colheitas')) {
                return mockRows([
                    {
                        uuid: 'c1',
                        cultura: 'MORANGO',
                        produto: 'CAIXA MORANGO',
                        quantidade: 42,
                        data: '2026-12-05',
                        observacao: 'TALHAO NORTE',
                    },
                ]);
            }
            return mockRows([]);
        });

        const timeline = await getFieldTimeline({
            fieldUuid: 'field-1',
            fieldName: 'Talhao Norte',
        });

        expect(timeline).toHaveLength(3);
        expect(timeline[0].type).toBe(TIMELINE_EVENT_TYPES.COLHEITA);
        expect(timeline[0].quantity).toBe(42);
        expect(timeline[0].unit).toBe('kg');
        expect(timeline[1].type).toBe(TIMELINE_EVENT_TYPES.MONITORAMENTO);
        expect(timeline[2].type).toBe(TIMELINE_EVENT_TYPES.PLANTIO);
    });
});

describe('LocalReminderService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('reconhece categorias de lavoura e financeiro do AgroGB', () => {
        expect(getReminderCategoryMeta('PULVERIZACAO')?.label).toBe('Pulverização');
        expect(getReminderCategoryMeta('FINANCEIRO')?.label).toBe('Financeiro');
        expect(getReminderCategoryMeta('INEXISTENTE')).toBeNull();
    });

    it('agenda notificação local offline e salva alerta em alertas_pendencias', async () => {
        const result = await scheduleOfflineReminder({
            category: 'PULVERIZACAO',
            message: 'Aplicar fungicida no Talhão 02',
            delaySeconds: 3600,
            delayLabel: 'Em 1 hora',
        });

        expect(result.ok).toBe(true);
        expect(result.notificationScheduled).toBe(true);
        expect(result.alertUuid).toBe('alerta-uuid-1');
        expect(inserirAlerta).toHaveBeenCalledWith(
            'PULVERIZACAO',
            'Aplicar fungicida no Talhão 02 (Em 1 hora)'
        );
    });
});

describe('TraceabilityDossierService', () => {
    it('gera selo SHA-256 e HTML seguro escapando caracteres especiais', async () => {
        const dossier = await buildTraceabilityPayload({
            field: { uuid: 'f-1', nome: 'Talhão <Sul>', area: 12.5, plant_count: 3000 },
            events: [
                {
                    id: 'c1',
                    type: 'COLHEITA',
                    date: '2026-12-05',
                    title: 'Colheita • Morango',
                    subtitle: 'Lote A',
                    quantity: 80,
                    unit: 'kg',
                    statusLabel: 'COLHIDO',
                },
            ],
        });

        expect(dossier.integritySeal.algorithm).toBe('SHA-256');
        expect(dossier.integritySeal.shortCode).toBe('ABCDEF1234567890');

        const html = renderDossierHtml(dossier);
        expect(html).toContain('Talhão &lt;Sul&gt;');
        expect(html).toContain('ABCDEF1234567890');
        expect(html).toContain('80 kg');
    });

    it('exporta e compartilha o PDF do dossiê com sucesso', async () => {
        const res = await exportFieldTraceabilityPdf({
            field: { uuid: 'f-1', nome: 'Talhão Sul', area: 10 },
            events: [],
        });

        expect(res.ok).toBe(true);
        expect(res.shared).toBe(true);
        expect(res.sealCode).toBe('ABCDEF1234567890');
    });

    it('exporta e compartilha a planilha XLSX do dossiê com sucesso', async () => {
        const res = await exportFieldTraceabilityXlsx({
            field: { uuid: 'f-1', nome: 'Talhão Sul', area: 10 },
            events: [],
        });

        expect(res.ok).toBe(true);
        expect(res.shared).toBe(true);
        expect(res.uri).toContain('.xlsx');
        expect(res.sealCode).toBe('ABCDEF1234567890');
    });
});
