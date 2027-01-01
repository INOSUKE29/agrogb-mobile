import fs from 'fs';
import path from 'path';

const readSrc = (relPath) =>
    fs.readFileSync(path.join(__dirname, '..', 'src', relPath), 'utf8');

describe('Fase 2 — Painel + Kit de Visita (Mobile + Desktop)', () => {
    it('liga os 3 cartões do HomeAgronomoScreen e remove Fazenda Vale Verde fixa', () => {
        const src = readSrc('screens/HomeAgronomoScreen.js');
        expect(src).toContain("navigation.navigate('AgronomistClients')");
        expect(src).toContain("navigation.navigate('NotificacoesAlertas')");
        expect(src).toContain("navigation.navigate('AgronomistRecommendations')");
        expect(src).not.toContain('Fazenda Vale Verde');
        expect(src).toContain('useAgroColors');
    });

    it('alinha SidebarAgronomo sem duplicar 3 rótulos para AgronomistReceitas e libera Biblioteca Global', () => {
        const src = readSrc('components/SidebarAgronomo.js');
        expect(src).toContain('screen="Visitas"');
        expect(src).toContain('screen="AgronomistCaderno"');
        expect(src).toContain('screen="BibliotecaGlobal"');
        expect(src).not.toContain('FEATURE_FLAGS.FASE_3_IA_E_AVANCADO');
        expect(src).not.toContain('screen="AgronomistReceitas"');
    });

    it('remove itens em construção, ano fixo e R$ do AgronomistClientProfileScreen', () => {
        const src = readSrc('screens/agronomist/AgronomistClientProfileScreen.js');
        expect(src).not.toContain('em construção');
        expect(src).not.toContain("'2024'");
        expect(src).not.toContain('R$');
        expect(src).toContain('RESUMO TÉCNICO');
        expect(src).toContain('AgronomistCaderno');
        expect(src).toContain('formatPlantCount');
    });

    it('implementa caderno real com foto, talhão, tag e rascunho de recomendação', () => {
        const src = readSrc('screens/agronomist/AgronomistCadernoScreen.js');
        expect(src).toContain('expo-image-picker');
        expect(src).toContain('launchCameraAsync');
        expect(src).toContain('launchImageLibraryAsync');
        expect(src).toContain('insertCadernoNota');
        expect(src).toContain('Gerar rascunho de recomendação');
        expect(src).toContain('draftNote');
    });

    it('corrige CreateRecommendationScreen para usar farms.nome, sem mock e aceitando rascunho do caderno', () => {
        const src = readSrc('screens/agronomist/CreateRecommendationScreen.js');
        expect(src).toContain(".select('id, nome')");
        expect(src).not.toContain(".select('id, name')");
        expect(src).not.toContain('Fazenda Exemplo');
        expect(src).toContain('draftNote');
        expect(src).toContain('v2_produtos');
    });

    it('expande caderno_notas no database.js com foto, talhão, tag e GPS', () => {
        const src = readSrc('database/database.js');
        expect(src).toContain('foto_uri TEXT');
        expect(src).toContain('praga_doenca_tag TEXT');
        expect(src).toContain('field_uuid TEXT');
        expect(src).toContain('latitude REAL');
    });
});
