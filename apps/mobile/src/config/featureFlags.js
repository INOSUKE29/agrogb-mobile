/**
 * AgroGB Mobile — Feature Flags de Lançamento por Fases
 *
 * Controla a visibilidade e proteção de rotas, menus e atalhos sem apagar
 * telas ou serviços das Fases 2, 3 ou legadas.
 *
 * - FASE_1_CORE_PRODUTOR: Core do produtor (Auth, Onboarding, Home Produtor,
 *   Cadastros Canônicos V2, Colheita, Estoque, Compras, Vendas, Caderno de Campo,
 *   Financeiro básico, Perfil, Configurações e Sync).
 * - FASE_2_AGRONOMO_E_GESTAO: Portal do Agrônomo e Portal Admin/Gestão.
 * - FASE_3_IA_E_AVANCADO: Inteligência (IA), Biblioteca Global e BI Avançado.
 * - OCULTAR_TELAS_LEGADAS: Oculta telas legadas (TalhoesScreen, CadastroScreen)
 *   dos menus visíveis, direcionando para telas canônicas V2.
 */
export const FEATURE_FLAGS = Object.freeze({
    FASE_1_CORE_PRODUTOR: true,
    FASE_2_AGRONOMO_E_GESTAO: false,
    FASE_3_IA_E_AVANCADO: false,
    OCULTAR_TELAS_LEGADAS: true,
});

export const isFeatureEnabled = (flagName) => Boolean(FEATURE_FLAGS[flagName]);

export default FEATURE_FLAGS;
