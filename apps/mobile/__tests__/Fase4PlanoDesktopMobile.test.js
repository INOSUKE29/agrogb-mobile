import fs from 'fs';
import path from 'path';

const MOBILE_ROOT = path.resolve(__dirname, '..');
const DESKTOP_ROOT = path.resolve(MOBILE_ROOT, '..', 'desktop');

const readMobile = (rel) => fs.readFileSync(path.join(MOBILE_ROOT, rel), 'utf8');
const readDesktop = (rel) => fs.readFileSync(path.join(DESKTOP_ROOT, rel), 'utf8');

describe('Fase 4 — Plano no Desktop + Visão no Mobile', () => {
    it('corrige RecommendationDetailScreen para mapear APPLIED como Aplicada e usar useAgroColors', () => {
        const src = readMobile('src/screens/agronomist/RecommendationDetailScreen.js');
        expect(src).toContain("if (statusUpper === 'APPLIED') return 'Aplicada pelo produtor';");
        expect(src).toContain("if (statusUpper === 'CANCELLED') return 'Recusada pelo produtor';");
        expect(src).toContain('recipe_data');
        expect(src).toContain('useAgroColors');
        expect(src).not.toContain('R$');
    });

    it('alinha RecommendationsListScreen com title, product/name e notes/description sem undefined', () => {
        const src = readMobile('src/screens/RecommendationsListScreen.js');
        expect(src).toContain('item.title ||');
        expect(src).toContain('r.product || r.name || r.produto');
        expect(src).toContain('item.notes || item.description');
        expect(src).not.toContain('Adubação {item.recipe_type}');
    });

    it('sincroniza recomendações remotas e propaga resposta do produtor em RecommendationService', () => {
        const src = readMobile('src/services/RecommendationService.js');
        expect(src).toContain("from('recommendations')");
        expect(src).toContain("update({ status, last_updated: now })");
        expect(src).toContain('receita_adubacao_id');
    });

    it('alinha Desktop: RecommendationLinkService, ReceituarioAgronomicoScreen, RecomendacoesScreen e AgroDashboard', () => {
        if (!fs.existsSync(DESKTOP_ROOT)) return;

        const linkSvc = readDesktop('src/services/RecommendationLinkService.ts');
        expect(linkSvc).toContain('normalizeReceitaStatus');
        expect(linkSvc).toContain('farm_id: resolvedFarmId');
        expect(linkSvc).toContain('title: input.title');

        const receituario = readDesktop('src/screens/Dashboard/ReceituarioAgronomicoScreen.tsx');
        expect(receituario).not.toContain('João (Fazenda Ouro Verde)');
        expect(receituario).not.toContain('Maria (Sítio das Flores)');
        expect(receituario).not.toContain('URÉIA 46%');
        expect(receituario).not.toContain('SULFATO DE POTÁSSIO');
        expect(receituario).not.toContain('R$');
        expect(receituario).toContain('linkReceitaToRecommendation');
        expect(receituario).toContain('sendNotification');

        const recsScreen = readDesktop('src/screens/Dashboard/RecomendacoesScreen.tsx');
        expect(recsScreen).not.toContain('em breve!');
        expect(recsScreen).toContain("key: 'cancelada'");
        expect(recsScreen).toContain('Enviar ao Produtor');
        expect(recsScreen).toContain('receita_insumos');
        expect(recsScreen).not.toContain('R$');

        const agroDash = readDesktop('src/screens/Dashboard/AgroDashboard.tsx');
        expect(agroDash).not.toContain('profiles!recommendations_client_id_fkey');
        expect(agroDash).not.toContain("cultura: 'Geral'");
        expect(agroDash).not.toContain('fetchHyperlocalWeather(0, 0)');
        expect(agroDash).toContain("'APPLIED'");
    });
});
