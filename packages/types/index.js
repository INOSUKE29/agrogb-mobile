/**
 * @agrogb/types — Contrato Canônico Compartilhado (Mobile <-> Desktop <-> Supabase)
 * Fonte única de nomes de tabelas, perfis de acesso, sigilo financeiro e módulos de domínio.
 */

const ROLES = Object.freeze({
  ADMIN: 'ADMIN',
  AGRONOMO: 'AGRONOMO',
  AGRICULTOR: 'AGRICULTOR',
  CLIENTE: 'CLIENTE',
  PRODUTOR: 'PRODUTOR',
  STAFF: 'STAFF',
});

const PRODUCER_ROLES = Object.freeze([ROLES.AGRICULTOR, ROLES.CLIENTE, ROLES.PRODUTOR]);

const DOMAIN_MODULES = Object.freeze({
  BIOESTIMULANTES: 'BIOESTIMULANTES',
  NUTRICAO_MINERAL: 'NUTRICAO_MINERAL',
  SAUDE_ANIMAL: 'SAUDE_ANIMAL',
});

const TABLE_NAMES = Object.freeze({
  // Identidade & Multi-tenancy
  PROFILES: 'profiles',
  ORGANIZATIONS: 'organizations',
  AGRONOMIST_CODES: 'agronomist_codes',
  AGRONOMIST_CLIENT_LINKS: 'agronomist_client_links',

  // Estrutura Agrícola
  FARMS: 'farms',
  FIELDS: 'fields',
  PLANTINGS: 'plantings',
  V2_FAZENDAS: 'v2_fazendas',
  V2_TALHOES: 'v2_talhoes',
  V2_CULTURAS: 'v2_culturas',
  V2_PLANTIOS: 'v2_plantios',

  // Operacional & Campo
  APLICACOES: 'aplicacoes',
  DESCARTE: 'descarte',
  MAQUINAS: 'maquinas',
  MANUTENCAO_FROTA: 'manutencao_frota',
  ETAPAS_ADUBACAO: 'etapas_adubacao',
  EQUIPES: 'equipes',
  V2_PRODUTOS: 'v2_produtos',
  GLOBAL_LIBRARY_SUBMISSIONS: 'global_library_submissions',
  V2_ESTOQUE_ATUAL: 'v2_estoque_atual',
  V2_ESTOQUE_MOVIMENTACOES: 'v2_estoque_movimentacoes',
  V2_ENCOMENDAS: 'v2_encomendas',
  V2_MONITORAMENTOS: 'v2_monitoramentos',
  V2_MONITORAMENTOS_MIDIA: 'v2_monitoramentos_midia',
  V2_TAREFAS: 'v2_tarefas',

  // Técnico / Agrônomo
  RECOMMENDATIONS: 'recommendations',
  TECHNICAL_VISITS: 'technical_visits',
  ANALISES_LABORATORIAIS: 'analises_laboratoriais',
  V2_RECOMENDACOES_TECNICAS: 'v2_recomendacoes_tecnicas',
  V2_FICHAS_TECNICAS: 'v2_fichas_tecnicas',

  // Comercial & Financeiro (Sigilo Estrito — bloqueado para AGRONOMO)
  CLIENTES: 'clientes',
  V2_CLIENTES: 'v2_clientes',
  VENDAS: 'vendas',
  V2_VENDAS: 'v2_vendas',
  COMPRAS: 'compras',
  CUSTOS: 'custos',
  V2_CUSTOS: 'v2_custos',
  V2_FORNECEDORES: 'v2_fornecedores',
  V2_COTACOES: 'v2_cotacoes',
  FINANCEIRO_TRANSACOES: 'financeiro_transacoes',
  FINANCIAL_ACCOUNTS: 'financial_accounts',
  FINANCIAL_INSTALLMENTS: 'financial_installments',
});

// Lista oficial de tabelas existentes no Supabase sincronizáveis via Pull incremental no Mobile
const SYNC_PULL_TABLES = Object.freeze([
  TABLE_NAMES.FARMS,
  TABLE_NAMES.FIELDS,
  TABLE_NAMES.PLANTINGS,
  TABLE_NAMES.V2_TALHOES,
  TABLE_NAMES.V2_CULTURAS,
  TABLE_NAMES.V2_PLANTIOS,
  TABLE_NAMES.APLICACOES,
  TABLE_NAMES.VENDAS,
  TABLE_NAMES.V2_VENDAS,
  TABLE_NAMES.COMPRAS,
  TABLE_NAMES.CUSTOS,
  TABLE_NAMES.V2_CUSTOS,
  TABLE_NAMES.DESCARTE,
  TABLE_NAMES.CLIENTES,
  TABLE_NAMES.V2_CLIENTES,
  TABLE_NAMES.V2_PRODUTOS,
  TABLE_NAMES.V2_ESTOQUE_ATUAL,
  TABLE_NAMES.V2_ESTOQUE_MOVIMENTACOES,
  TABLE_NAMES.MAQUINAS,
  TABLE_NAMES.MANUTENCAO_FROTA,
  TABLE_NAMES.ETAPAS_ADUBACAO,
  TABLE_NAMES.EQUIPES,
  TABLE_NAMES.FINANCEIRO_TRANSACOES,
  TABLE_NAMES.FINANCIAL_ACCOUNTS,
  TABLE_NAMES.FINANCIAL_INSTALLMENTS,
  TABLE_NAMES.AGRONOMIST_CODES,
  TABLE_NAMES.AGRONOMIST_CLIENT_LINKS,
  TABLE_NAMES.RECOMMENDATIONS,
  TABLE_NAMES.V2_ENCOMENDAS,
  TABLE_NAMES.V2_MONITORAMENTOS,
  TABLE_NAMES.V2_MONITORAMENTOS_MIDIA,
]);

// Tabelas protegidas por sigilo financeiro do produtor (bloqueadas para AGRONOMO)
const FINANCIAL_RESTRICTED_TABLES = Object.freeze([
  'vendas',
  'custos',
  'compras',
  'financeiro',
  'financeiro_transacoes',
  'financial_accounts',
  'financial_installments',
  'contas_pagar',
  'contas_receber',
  'fluxo_caixa',
  'despesas',
  'receitas',
  'notas_fiscais',
  'v2_vendas',
  'v2_custos',
  'v2_custos_agricolas',
  'v2_compras',
  'v2_financeiro',
  'v2_fornecedores',
  'v2_cotacoes',
]);

// Tabelas cuja coluna is_deleted é BOOLEAN no Postgres (demais usam INTEGER 0/1)
const BOOLEAN_IS_DELETED_TABLES = Object.freeze([
  'financial_accounts',
  'financial_installments',
]);

const FINANCIAL_SET = new Set(FINANCIAL_RESTRICTED_TABLES);

function normalizeRole(role) {
  return String(role || '').trim().toUpperCase();
}

function isProducerRole(role) {
  return PRODUCER_ROLES.includes(normalizeRole(role));
}

function isAgronomoRole(role) {
  return normalizeRole(role) === ROLES.AGRONOMO;
}

function isFinancialTable(tableName) {
  if (!tableName || typeof tableName !== 'string') return false;
  const normalized = tableName.trim().toLowerCase();
  return (
    FINANCIAL_SET.has(normalized) ||
    normalized.includes('financ') ||
    normalized.includes('custo') ||
    normalized.includes('venda')
  );
}

module.exports = {
  ROLES,
  PRODUCER_ROLES,
  DOMAIN_MODULES,
  TABLE_NAMES,
  SYNC_PULL_TABLES,
  FINANCIAL_RESTRICTED_TABLES,
  BOOLEAN_IS_DELETED_TABLES,
  normalizeRole,
  isProducerRole,
  isAgronomoRole,
  isFinancialTable,
};
