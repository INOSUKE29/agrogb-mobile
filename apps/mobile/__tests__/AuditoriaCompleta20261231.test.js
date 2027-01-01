import fs from 'fs';
import path from 'path';
import { formatMonitoramentoDisplay } from '../src/utils/monitoramentoFormat';
import FEATURE_FLAGS from '../src/config/featureFlags';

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
});
