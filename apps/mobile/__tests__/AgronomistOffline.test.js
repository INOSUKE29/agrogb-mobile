import { TechnicalVisitService } from '../src/services/TechnicalVisitService';
import { RecommendationService } from '../src/services/RecommendationService';
import { SyncWorker } from '../src/services/SyncWorker';
import { FEATURE_FLAGS } from '../src/config/featureFlags';
import { executeQuery, genericUpsert } from '../src/database/database';

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(() => Promise.resolve({ rows: { length: 0, item: () => ({}) } })),
    genericUpsert: jest.fn(() => Promise.resolve(true)),
}));

jest.mock('../src/services/ManejoService', () => ({
    ManejoService: {
        registrarManejo: jest.fn(() => Promise.resolve({ success: true })),
    },
}));

describe('Fatia 3 — Piloto Agrônomo Offline-First (Visitas, Recomendações e Feature Flag)', () => {
    beforeEach(() => {
        jest.clearAllMocks();
        jest.spyOn(SyncWorker, 'enqueue').mockResolvedValue('outbox-mock-id');
    });

    afterEach(() => {
        jest.restoreAllMocks();
    });

    it('habilita FASE_2_AGRONOMO_E_GESTAO e libera technical_visits na allowlist do SyncWorker', () => {
        expect(FEATURE_FLAGS.FASE_2_AGRONOMO_E_GESTAO).toBe(true);
        expect(SyncWorker.isAllowedSyncTable('technical_visits')).toBe(true);
    });

    it('agenda visita técnica offline-first no SQLite e enfileira INSERT na sync_outbox', async () => {
        const result = await TechnicalVisitService.scheduleVisit({
            agronomist_id: 'agro-1',
            client_id: 'prod-1',
            client_name: 'Sítio Esperança',
            farm_name: 'Fazenda Morango',
            visit_date: '20/12/2026',
            visit_time: '09:30',
            notes: 'Avaliação foliar',
        });

        expect(result.success).toBe(true);
        expect(typeof result.uuid).toBe('string');
        expect(executeQuery).toHaveBeenCalledWith(
            expect.stringContaining('INSERT INTO technical_visits'),
            expect.arrayContaining(['agro-1', 'prod-1', 'Sítio Esperança', '20/12/2026', '09:30', 'PENDENTE'])
        );
        expect(SyncWorker.enqueue).toHaveBeenCalledWith(
            'technical_visits',
            'INSERT',
            result.uuid,
            expect.objectContaining({
                uuid: result.uuid,
                agronomist_id: 'agro-1',
                client_id: 'prod-1',
                status: 'PENDENTE',
            })
        );
    });

    it('conclui visita técnica offline e enfileira UPDATE na sync_outbox', async () => {
        const result = await TechnicalVisitService.completeVisit('visit-uuid-1');

        expect(result.success).toBe(true);
        expect(executeQuery).toHaveBeenCalledWith(
            expect.stringContaining("UPDATE technical_visits SET status = 'CONCLUIDA'"),
            expect.arrayContaining(['visit-uuid-1'])
        );
        expect(SyncWorker.enqueue).toHaveBeenCalledWith(
            'technical_visits',
            'UPDATE',
            'visit-uuid-1',
            expect.objectContaining({ uuid: 'visit-uuid-1', status: 'CONCLUIDA' })
        );
    });

    it('cria recomendação técnica com colunas canônicas SQLite v2 e enfileira na sync_outbox', async () => {
        const result = await RecommendationService.createRecommendation({
            agronomist_id: 'agro-1',
            client_id: 'prod-1',
            farm_uuid: 'farm-1',
            field_uuid: 'field-1',
            title: 'Adubação Morango - Talhão A',
            application_type: 'GOTEJO',
            recipe_data: [{ name: 'Cálcio + Boro', dosage: '2L/ha' }],
        });

        expect(result.success).toBe(true);
        expect(genericUpsert).toHaveBeenCalledWith(
            'recommendations',
            expect.objectContaining({
                uuid: result.uuid,
                agronomist_id: 'agro-1',
                client_id: 'prod-1',
                farm_uuid: 'farm-1',
                field_uuid: 'field-1',
                title: 'Adubação Morango - Talhão A',
                application_type: 'GOTEJO',
                is_deleted: 0,
                sync_status: 0,
            })
        );
        expect(SyncWorker.enqueue).toHaveBeenCalledWith(
            'recommendations',
            'INSERT',
            result.uuid,
            expect.objectContaining({
                uuid: result.uuid,
                farm_uuid: 'farm-1',
                field_uuid: 'field-1',
            })
        );
    });
});
