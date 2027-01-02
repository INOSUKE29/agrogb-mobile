import fs from 'fs';
import path from 'path';

const MOBILE_ROOT = path.resolve(__dirname, '..');
const readSrc = (rel) => fs.readFileSync(path.join(MOBILE_ROOT, 'src', rel), 'utf8');

const WAVE_2B_SCREENS = [
    'screens/AreasScreen.js',
    'screens/EncomendasScreen.js',
    'screens/FrotaScreen.js',
    'screens/FornecedoresScreen.js',
    'screens/EquipesScreen.js',
    'screens/DiagnosticosScreen.js',
    'screens/MonitoramentoScreen.js',
    'screens/RecommendationsListScreen.js',
    'screens/ManutencaoMaquinasScreen.js',
    'screens/ControleCombustivelScreen.js',
    'screens/ContratosFornecedoresScreen.js',
    'screens/ChecklistPreColheitaScreen.js',
    'screens/ControlePragasArmadilhasScreen.js',
    'screens/PlanejamentoSafraAnualScreen.js',
    'screens/SilosRastreabilidadeScreen.js',
];

describe('Stitch UI — Onda 2B (Eliminação total dos FABs circulares)', () => {
    it('usa AgroAddButton com tema dinâmico e elimina styles.fab em todas as 15 telas', () => {
        WAVE_2B_SCREENS.forEach((rel) => {
            const src = readSrc(rel);
            expect(src).toContain('AgroAddButton');
            expect(src).toMatch(/useAgroColors|useTheme/);
            expect(src).not.toContain('styles.fab');
        });
    });

    it('preserva guarda de permissão isAgro para Nova prescrição em RecommendationsListScreen', () => {
        const src = readSrc('screens/RecommendationsListScreen.js');
        expect(src).toMatch(/isAgro\s*\?\s*\(\s*<AgroAddButton/);
        expect(src).toContain('item.title ||');
        expect(src).toContain('r.product || r.name || r.produto');
        expect(src).toContain('item.notes || item.description');
    });
});
