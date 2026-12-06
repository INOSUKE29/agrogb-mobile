jest.mock('uuid', () => ({ v4: () => 'test-uuid-001' }));

jest.mock('../src/database/database', () => ({
    insertColheita: jest.fn().mockResolvedValue(true),
    getColheitasRecentes: jest.fn().mockResolvedValue([
        { cultura: 'MORANGO', produto: 'CAIXA MORANGO' },
        { cultura: 'MORANGO', produto: 'CAIXA MORANGO' },
        { cultura: 'CAFE', produto: 'SACA 60KG' },
    ]),
    executeTransaction: jest.fn(async (cb) => cb({ executeSql: jest.fn() })),
    enqueueOutboxInTx: jest.fn(),
}));

jest.mock('../src/services/SyncWorker', () => ({
    SyncWorker: {
        enqueue: jest.fn().mockResolvedValue('outbox-001'),
    },
}));

jest.mock('../src/services/SyncService', () => ({
    __esModule: true,
    default: {
        refreshOutboxCount: jest.fn().mockResolvedValue({ pendingCount: 1, failedCount: 0 }),
    },
}));

import { DomainEventBus, DOMAIN_EVENTS } from '../src/services/DomainEventBus';
import { parseFieldQrData } from '../src/utils/qrFieldParser';
import {
    getQuickColheitaSuggestions,
    parseFieldNumber,
    saveQuickColheita,
    saveQuickMonitoramento,
    validateQuickColheitaField,
} from '../src/services/QuickFieldService';
import { enqueueOutboxInTx, insertColheita } from '../src/database/database';
import { SyncWorker } from '../src/services/SyncWorker';

describe('DomainEventBus', () => {
    beforeEach(() => {
        DomainEventBus.clear();
    });

    it('entrega eventos para inscritos e permite cancelar inscrição', () => {
        const received = [];
        const off = DomainEventBus.on(DOMAIN_EVENTS.STOCK_CHANGED, (payload) => {
            received.push(payload);
        });

        DomainEventBus.emit(DOMAIN_EVENTS.STOCK_CHANGED, { delta: 10 });
        off();
        DomainEventBus.emit(DOMAIN_EVENTS.STOCK_CHANGED, { delta: 20 });

        expect(received).toEqual([{ delta: 10 }]);
    });

    it('dispara listener once apenas uma vez', () => {
        const handler = jest.fn();
        DomainEventBus.once(DOMAIN_EVENTS.SYNC_COMPLETED, handler);

        DomainEventBus.emit(DOMAIN_EVENTS.SYNC_COMPLETED, { ok: true });
        DomainEventBus.emit(DOMAIN_EVENTS.SYNC_COMPLETED, { ok: true });

        expect(handler).toHaveBeenCalledTimes(1);
    });
});

describe('parseFieldQrData', () => {
    it('interpreta QR em formato JSON estruturado', () => {
        const parsed = parseFieldQrData(
            '{"cultura":"morango","produto":"caixa 1kg","lote":"L26-01","quantidade":12.5}'
        );
        expect(parsed.cultura).toBe('MORANGO');
        expect(parsed.produto).toBe('CAIXA 1KG');
        expect(parsed.lote).toBe('L26-01');
        expect(parsed.quantidade).toBe('12.5');
    });

    it('interpreta QR em formato chave=valor separado por ponto e vírgula', () => {
        const parsed = parseFieldQrData('CULTURA=Milho;PRODUTO=Saca;LOTE=A99;QTD=30');
        expect(parsed.cultura).toBe('MILHO');
        expect(parsed.produto).toBe('SACA');
        expect(parsed.lote).toBe('A99');
        expect(parsed.quantidade).toBe('30');
    });

    it('interpreta código de barras ou etiqueta simples como lote/código', () => {
        const parsed = parseFieldQrData('7891234567890');
        expect(parsed.code).toBe('7891234567890');
        expect(parsed.lote).toBe('7891234567890');
    });
});

describe('QuickFieldService', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        DomainEventBus.clear();
    });

    it('converte números com vírgula ou ponto corretamente', () => {
        expect(parseFieldNumber('25,5')).toBe(25.5);
        expect(parseFieldNumber('10.25')).toBe(10.25);
        expect(Number.isNaN(parseFieldNumber('abc'))).toBe(true);
    });

    it('valida campos obrigatórios de colheita rápida', () => {
        expect(validateQuickColheitaField('cultura', '')).toBeTruthy();
        expect(validateQuickColheitaField('produto', '   ')).toBeTruthy();
        expect(validateQuickColheitaField('quantidade', '0')).toBeTruthy();
        expect(validateQuickColheitaField('quantidade', '15,5')).toBe('');
    });

    it('deduplica sugestões das últimas colheitas', async () => {
        const list = await getQuickColheitaSuggestions();
        expect(list).toHaveLength(2);
        expect(list[0]).toEqual({ cultura: 'MORANGO', produto: 'CAIXA MORANGO' });
    });

    it('persiste colheita, enfileira no SyncWorker e emite evento de domínio', async () => {
        const eventHandler = jest.fn();
        DomainEventBus.on(DOMAIN_EVENTS.FIELD_OPERATION_RECORDED, eventHandler);

        const res = await saveQuickColheita({
            cultura: ' morango ',
            produto: ' caixa 2kg ',
            quantidade: '18,5',
            observacao: 'talhao sul',
        });

        expect(res.ok).toBe(true);
        expect(insertColheita).toHaveBeenCalledTimes(1);
        expect(SyncWorker.enqueue).toHaveBeenCalledWith(
            'colheitas',
            'INSERT',
            'test-uuid-001',
            expect.objectContaining({
                cultura: 'MORANGO',
                produto: 'CAIXA 2KG',
                quantidade: 18.5,
                is_deleted: 0,
            })
        );
        expect(eventHandler).toHaveBeenCalledTimes(1);
    });

    it('persiste monitoramento rápido em v2_monitoramentos e enfileira na outbox', async () => {
        const res = await saveQuickMonitoramento({
            areaId: 'field-01',
            tag: 'PRAGA',
            observacao: 'Foco de ácaro na bordadura',
        });

        expect(res.ok).toBe(true);
        expect(res.record.observacao_usuario).toBe('[PRAGA] Foco de ácaro na bordadura');
        expect(enqueueOutboxInTx).toHaveBeenCalledWith(
            expect.any(Object),
            'v2_monitoramentos',
            'test-uuid-001',
            'INSERT',
            expect.objectContaining({ area_id: 'field-01' }),
            expect.any(String)
        );
    });
});
