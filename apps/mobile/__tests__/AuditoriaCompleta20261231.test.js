import fs from 'fs';
import path from 'path';
import { formatMonitoramentoDisplay } from '../src/utils/monitoramentoFormat';
import FEATURE_FLAGS from '../src/config/featureFlags';

jest.mock('../src/database/database', () => ({
    executeQuery: jest.fn(),
    atualizarEstoque: jest.fn(),
    inserirAlerta: jest.fn(),
}));
jest.mock('../src/services/SyncWorker', () => ({
    SyncWorker: { enqueue: jest.fn() },
}));
jest.mock('uuid', () => ({
    v4: () => 'mock-uuid',
}));

const { checkApplicationAgainstPlans } = require('../src/services/ManejoService');

const MOBILE_ROOT = path.resolve(__dirname, '..');

const readMobile = (rel) => fs.readFileSync(path.join(MOBILE_ROOT, rel), 'utf8');

describe('Auditoria Completa 31/12/2026 — Regressão P0/P1/P2', () => {
    it('formata espelho JSON de colheita sem expor chaves nem aspas', () => {
        const result = formatMonitoramentoDisplay({
            status: 'COLHEITA',
            observacao_usuario: JSON.stringify({
                cultura: 'MORANGO',
                produto: 'MORANGO N',
                quantidade: 3,
                congelado: 0,
                descarte: 0,
                observacao: '',
                data: '2026-12-31',
            }),
        });

        expect(result.isHarvestMirror).toBe(true);
        expect(result.tagLabel).toBe('COLHEITA');
        expect(result.title).toBe('MORANGO');
        expect(result.description).toContain('Colheita: 3 kg de MORANGO N');
        expect(result.description).toContain('31/12');
        expect(result.description).not.toContain('{');
        expect(result.description).not.toContain('"');
    });

    it('preserva observação comum de monitoramento em texto simples', () => {
        const result = formatMonitoramentoDisplay({
            status: 'ABERTO',
            cultura_id: 'TALHAO 1',
            observacao_usuario: 'Manchas leves nas folhas inferiores',
        });

        expect(result.isHarvestMirror).toBe(false);
        expect(result.description).toBe('Manchas leves nas folhas inferiores');
    });

    it('mantém FASE_3_IA_E_AVANCADO desligada (decisão 24/12)', () => {
        expect(FEATURE_FLAGS.FASE_3_IA_E_AVANCADO).toBe(false);
    });

    it('registra rotas obrigatórias em App.js e move BibliotecaGlobal para fora da flag FASE_3', () => {
        const appSrc = readMobile('App.js');
        [
            'RecommendationsList',
            'ManejoLavoura',
            'AnalisesSolo',
            'AnaliseSoloForm',
            'Talhoes',
            'CentroCustos',
            'BibliotecaGlobal',
            'BibliotecaForm',
        ].forEach((routeName) => {
            expect(appSrc).toContain(`name="${routeName}"`);
        });

        const fase3BlockMatch = appSrc.match(/FASE_3_IA_E_AVANCADO\s*&&\s*\(([\s\S]*?)\)\}/);
        expect(fase3BlockMatch?.[1] || '').not.toContain('BibliotecaGlobal');
    });

    it('expõe Caderno, Biblioteca, Recomendações, Histórico, Manejo e Análises no ServicesSheet', () => {
        const sheetSrc = readMobile('src/components/ui/ServicesSheet.js');
        [
            'CadernoCampo',
            'BibliotecaGlobal',
            'RecommendationsList',
            'HistoricoAplicacoes',
            'ManejoLavoura',
            'AnalisesSolo',
        ].forEach((screenName) => {
            expect(sheetSrc).toContain(`screen: '${screenName}'`);
        });
    });

    it('elimina leituras da tabela legada cadastro nos 5 arquivos migrados (P0-2)', () => {
        [
            'src/screens/AplicacoesScreen.js',
            'src/screens/ComprasScreen.js',
            'src/screens/CreateRecommendationScreen.js',
            'src/modules/finance/services/FinanceService.js',
            'src/modules/inventory/services/InventoryService.js',
        ].forEach((rel) => {
            const src = readMobile(rel);
            expect(src).not.toMatch(/FROM\s+cadastro\b/i);
        });
    });

    it('P0-3b: identifica aplicação dentro do plano da recomendação', () => {
        const recs = [
            {
                uuid: 'rec-1',
                agronomist_id: 'agro-1',
                field_uuid: 'field-1',
                status: 'PENDING',
                recipe_data: JSON.stringify([{ product: 'Nitrato de Cálcio', dosage: '2' }]),
            },
        ];
        const res = checkApplicationAgainstPlans('NITRATO DE CALCIO', 'field-1', recs);
        expect(res).toEqual({
            matched: true,
            foraDoPlano: false,
            recommendationUuid: 'rec-1',
            agronomistId: 'agro-1',
        });
    });

    it('P0-3b: marca produto fora do plano (ex.: estresse) e mantém agrônomo para notificação', () => {
        const recs = [
            {
                uuid: 'rec-1',
                agronomist_id: 'agro-1',
                field_uuid: 'field-1',
                status: 'PENDING',
                recipe_data: JSON.stringify([{ product: 'Nitrato de Cálcio', dosage: '2' }]),
            },
        ];
        const res = checkApplicationAgainstPlans('BIOESTIMULANTE ESTRESSE', 'field-1', recs);
        expect(res).toEqual({
            matched: false,
            foraDoPlano: true,
            recommendationUuid: null,
            agronomistId: 'agro-1',
        });
    });

    it('P0-3b: AgronomistRecommendationsScreen mapeia APPLIED como Aplicada (não Rejeitada)', () => {
        const src = readMobile('src/screens/agronomist/AgronomistRecommendationsScreen.js');
        expect(src).toContain("r.status === 'APPLIED'");
        expect(src).toContain("'Aplicada'");
    });

    it('Fase 0 (Desktop + Mobile): AgroDashboard conta APPLIED sem mock (0,0) e CreateRecommendation vivo não lê cadastro', () => {
        const agroLive = readMobile('src/screens/agronomist/CreateRecommendationScreen.js');
        expect(agroLive).not.toMatch(/FROM\s+cadastro\b/i);

        const desktopDashPath = path.resolve(MOBILE_ROOT, '..', 'desktop', 'src', 'screens', 'Dashboard', 'AgroDashboard.tsx');
        if (fs.existsSync(desktopDashPath)) {
            const dashSrc = fs.readFileSync(desktopDashPath, 'utf8');
            expect(dashSrc).not.toContain('fetchHyperlocalWeather(0, 0)');
            expect(dashSrc).toContain("'APPLIED'");
        }
    });
});
