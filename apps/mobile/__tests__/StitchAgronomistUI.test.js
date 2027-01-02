import fs from 'fs';
import path from 'path';

const MOBILE_ROOT = path.resolve(__dirname, '..');
const readSrc = (rel) => fs.readFileSync(path.join(MOBILE_ROOT, 'src', rel), 'utf8');

const AGRONOMIST_INTERNAL_SCREENS = [
    'screens/agronomist/ConsultorDashboardScreen.js',
    'screens/agronomist/AgronomistClientsScreen.js',
    'screens/agronomist/AgronomistClientProfileScreen.js',
    'screens/agronomist/VisitsScreen.js',
    'screens/agronomist/ScheduleVisitFormScreen.js',
    'screens/agronomist/AgronomistRecommendationsScreen.js',
    'screens/agronomist/CreateRecommendationScreen.js',
    'screens/agronomist/RecommendationDetailScreen.js',
    'screens/agronomist/TalhoesAgronomoScreen.js',
    'screens/agronomist/AgronomistEstoqueScreen.js',
    'screens/agronomist/ReceitasScreen.js',
    'screens/agronomist/NovaReceitaScreen.js',
];

const ALL_UPDATED_FILES = [
    ...AGRONOMIST_INTERNAL_SCREENS,
    'screens/agronomist/AgronomistCadernoScreen.js',
    'screens/HomeAgronomoScreen.js',
    'components/SidebarAgronomo.js',
    'screens/BibliotecaGlobalScreen.js',
];

describe('Stitch UI — Onda 1 (Seção do Agrônomo Light + Dark)', () => {
    it('usa tema dinâmico (useTheme/useAgroColors) e elimina cores legadas em todas as 16 telas/componentes', () => {
        ALL_UPDATED_FILES.forEach((rel) => {
            const src = readSrc(rel);
            expect(src).toMatch(/useAgroColors|useTheme/);
            expect(src).not.toContain('#0B121E');
            expect(src).not.toContain('#1565C0');
            expect(src).not.toContain('#06111C');
        });
    });

    it('impõe sigilo financeiro estrito (zero R$) em todas as telas do agrônomo', () => {
        const agroDir = path.join(MOBILE_ROOT, 'src', 'screens', 'agronomist');
        const agroFiles = fs
            .readdirSync(agroDir)
            .filter((f) => f.endsWith('.js'))
            .map((f) => `screens/agronomist/${f}`);

        [...agroFiles, 'screens/HomeAgronomoScreen.js', 'components/SidebarAgronomo.js'].forEach((rel) => {
            const src = readSrc(rel);
            expect(src).not.toContain('R$');
            expect(src).not.toContain('formatBRL');
        });
    });

    it('usa BaseInternalScreen ou AgroHeader com roleLabel="Agrônomo" em todas as telas internas', () => {
        AGRONOMIST_INTERNAL_SCREENS.forEach((rel) => {
            const src = readSrc(rel);
            expect(src).toContain('BaseInternalScreen');
            expect(src).toContain('roleLabel="Agrônomo"');
        });

        ['screens/agronomist/AgronomistCadernoScreen.js', 'screens/BibliotecaGlobalScreen.js'].forEach((rel) => {
            const src = readSrc(rel);
            expect(src).toContain('AgroHeader');
            expect(src).toContain('roleLabel="Agrônomo"');
        });
    });

    it('elimina FAB circular (+) e usa AgroAddButton nos fluxos de adição atualizados', () => {
        [
            'screens/agronomist/AgronomistCadernoScreen.js',
            'screens/agronomist/VisitsScreen.js',
            'screens/agronomist/AgronomistRecommendationsScreen.js',
            'screens/agronomist/CreateRecommendationScreen.js',
            'screens/agronomist/ReceitasScreen.js',
            'screens/BibliotecaGlobalScreen.js',
        ].forEach((rel) => {
            const src = readSrc(rel);
            expect(src).toContain('AgroAddButton');
            expect(src).not.toContain('styles.fab');
        });
    });
});
