import fs from 'fs';
import path from 'path';

const MOBILE_ROOT = path.resolve(__dirname, '..');
const readSrc = (rel) => fs.readFileSync(path.join(MOBILE_ROOT, 'src', rel), 'utf8');

const WAVE_2A_SCREENS = [
    'screens/RecoverScreen.js',
    'screens/VerifyCodeScreen.js',
    'screens/ResetPasswordScreen.js',
    'screens/AnaliseSoloFormScreen.js',
    'screens/FinanceiroDashboardScreen.js',
    'screens/FinanceiroLancamentosScreen.js',
    'screens/PlanoAdubacaoScreen.js',
    'screens/AuditScreen.js',
    'screens/CadernoCampoScreen.js',
    'screens/TalhoesScreen.js',
    'screens/IrrigacaoScreen.js',
    'screens/AnalisesSoloScreen.js',
];

const NO_FAB_SCREENS = [
    'screens/PlanoAdubacaoScreen.js',
    'screens/AuditScreen.js',
    'screens/CadernoCampoScreen.js',
    'screens/TalhoesScreen.js',
    'screens/IrrigacaoScreen.js',
    'screens/AnalisesSoloScreen.js',
    'screens/FinanceiroLancamentosScreen.js',
];

describe('Stitch UI — Onda 2A (Produtor / Core Light + Dark)', () => {
    it('padroniza as 12 telas da Onda 2A em BaseInternalScreen com tema dinâmico e sem cores legadas', () => {
        WAVE_2A_SCREENS.forEach((rel) => {
            const src = readSrc(rel);
            expect(src).toContain('BaseInternalScreen');
            expect(src).toMatch(/useAgroColors|useTheme/);
            expect(src).not.toContain('#0B121E');
            expect(src).not.toContain('#1E2937');
            expect(src).not.toContain('#0B3D2E');
        });
    });

    it('remove SafeBlurView de AnaliseSoloFormScreen e elimina FAB circular (+) das telas migradas', () => {
        const analiseForm = readSrc('screens/AnaliseSoloFormScreen.js');
        expect(analiseForm).not.toContain('SafeBlurView');
        expect(analiseForm).not.toContain('ImageBackground');

        NO_FAB_SCREENS.forEach((rel) => {
            const src = readSrc(rel);
            expect(src).not.toContain('styles.fab');
        });
    });

    it('usa AgroAddButton nos fluxos de adição atualizados da Onda 2A', () => {
        [
            'screens/FinanceiroLancamentosScreen.js',
            'screens/PlanoAdubacaoScreen.js',
            'screens/CadernoCampoScreen.js',
            'screens/TalhoesScreen.js',
            'screens/IrrigacaoScreen.js',
            'screens/AnalisesSoloScreen.js',
        ].forEach((rel) => {
            const src = readSrc(rel);
            expect(src).toContain('AgroAddButton');
        });
    });

    it('preserva contrato de margem em FinanceiroDashboardScreen', () => {
        const src = readSrc('screens/FinanceiroDashboardScreen.js');
        expect(src).toContain('MARGEM:');
        expect(src).toContain('FinanceService.getDRE');
    });
});
