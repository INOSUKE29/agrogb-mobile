import fs from 'fs';
import path from 'path';
import { normalizePlantCount, formatPlantCount } from '../src/utils/plantCount';
import {
    mapMobileStatusToDesktop,
    mapDesktopStatusToMobile,
} from '../src/services/RecommendationService';

const readSrc = (relPath) =>
    fs.readFileSync(path.join(__dirname, '..', 'src', relPath), 'utf8');

describe('Fase 1 — Base alinhada (Mobile + Desktop)', () => {
    it('formata quantidade de plantas canônica sem inventar valores', () => {
        expect(normalizePlantCount(null)).toBe(0);
        expect(normalizePlantCount(undefined)).toBe(0);
        expect(normalizePlantCount('')).toBe(0);
        expect(normalizePlantCount(-5)).toBe(0);
        expect(normalizePlantCount('1200')).toBe(1200);

        expect(formatPlantCount(0)).toBe('Não informado');
        expect(formatPlantCount(null)).toBe('Não informado');
        expect(formatPlantCount(1200)).toBe(`${(1200).toLocaleString('pt-BR')} plantas`);
    });

    it('mapeia status entre recommendations (mobile) e receitas_adubacao (desktop)', () => {
        expect(mapMobileStatusToDesktop('PENDING')).toBe('enviada');
        expect(mapMobileStatusToDesktop('APPLIED')).toBe('concluida');
        expect(mapMobileStatusToDesktop('CANCELLED')).toBe('cancelada');
        expect(mapMobileStatusToDesktop('DRAFT')).toBe('rascunho');

        expect(mapDesktopStatusToMobile('enviada')).toBe('PENDING');
        expect(mapDesktopStatusToMobile('concluida')).toBe('APPLIED');
        expect(mapDesktopStatusToMobile('Aprovada')).toBe('APPLIED');
        expect(mapDesktopStatusToMobile('cancelada')).toBe('CANCELLED');
        expect(mapDesktopStatusToMobile('Rejeitada')).toBe('CANCELLED');
        expect(mapDesktopStatusToMobile('rascunho')).toBe('DRAFT');
    });

    it('filtra talhões da agrônoma por clientes vinculados e corrige título', () => {
        const src = readSrc('screens/agronomist/TalhoesAgronomoScreen.js');
        expect(src).toContain('agronomist_client_links');
        expect(src).toContain("UPPER(COALESCE(status, '')) = 'ACTIVE'");
        expect(src).toContain('formatPlantCount');
        expect(src).toContain('>Talhões<');
        expect(src).not.toContain('MAPA DE TALHÕES');
    });

    it('remove mock do estoque do agrônomo e lê v2_estoque_atual sem valores em R$', () => {
        const src = readSrc('screens/agronomist/AgronomistEstoqueScreen.js');
        expect(src).not.toContain('Calcário Dolomítico');
        expect(src).not.toContain('R$');
        expect(src).toContain('v2_estoque_atual');
        expect(src).toContain('Sem produtos em estoque para este produtor.');
    });

    it('alinha database.js com v2_notifications local, status ACTIVE e receita_adubacao_id', () => {
        const src = readSrc('database/database.js');
        expect(src).toContain('CREATE TABLE IF NOT EXISTS v2_notifications');
        expect(src).toContain('receita_adubacao_id TEXT');
        expect(src).toContain("UPPER(COALESCE(status, '')) = 'ACTIVE'");
        expect(src).toContain('export const syncFieldPlantCount');
    });

    it('remove formatBRL e exibe Tudo em dia no painel do agrônomo', () => {
        const src = readSrc('screens/HomeAgronomoScreen.js');
        expect(src).not.toContain('formatBRL');
        expect(src).toContain('Tudo em dia');
        expect(src).toContain('getDashboardAgronomoStats(user?.id || null)');
    });
});
