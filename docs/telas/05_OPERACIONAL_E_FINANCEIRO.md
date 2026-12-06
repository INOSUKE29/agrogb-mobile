# 05 — Estoque, Compras, Colheita, Vendas, Encomendas e Financeiro

## 1. Objetivo e Escopo
Especificação unificada dos módulos operacionais, comerciais e financeiros do **AgroGB Mobile**, alinhada à [08_MATRIZ_DE_RASTREABILIDADE.md](../dados/08_MATRIZ_DE_RASTREABILIDADE.md) e ao schema SQLite atual (`database.js`, sem alterações estruturais).

## 2. Telas Cobertas (Rotas Preservadas)
| Tela | Rota (`RootNavigator`) | Tabelas SQLite | Acesso RBAC |
| :--- | :--- | :--- | :--- |
| `EstoqueScreen` | `Estoque` | `cadastro`, `v2_estoque_atual`, `v2_estoque_movimentacoes` | `AGRICULTOR`, `STAFF`, `ADMIN` |
| `ComprasScreen` | `Compras` | `compras`, `cadastro`, `financeiro_transacoes` | `AGRICULTOR`, `ADMIN` |
| `ColheitaScreen` | `Colheita` | `colheitas`, `cadastro` | `AGRICULTOR`, `STAFF`, `ADMIN` |
| `VendasScreen` | `Vendas` | `vendas`, `v2_vendas`, `cadastro`, `financeiro_transacoes` | `AGRICULTOR`, `ADMIN` |
| `EncomendasScreen` | `Encomendas` | `v2_encomendas` | `AGRICULTOR`, `ADMIN` |
| `FinanceiroDashboardScreen` | `FinanceiroDashboard` | `financeiro_transacoes`, `vendas`, `compras`, `custos` | `AGRICULTOR`, `ADMIN` |
| `FinanceiroLancamentosScreen` | `FinanceiroLancamentos` | `financeiro_transacoes`, `financial_accounts`, `financial_installments` | `AGRICULTOR`, `ADMIN` |
| `CentroCustosScreen` | `CentroCustos` | `custos`, `v2_custos`, `plantio` | `AGRICULTOR`, `ADMIN` |

## 3. Regras de Negócio, Rastreabilidade e Sigilo
1. **Sigilo Financeiro Estrito (`AGRONOMO` / `STAFF`):**
   - `AGRONOMO` e `STAFF` não têm permissão (`PermissionService.isFinancialVisible === false`) para `Compras`, `Vendas`, `Custos`, `FinanceiroDashboard`, `FinanceiroLancamentos` ou `CentroCustos`.
   - `SyncWorker` bloqueia qualquer envio de tabelas financeiras (`isFinancialTable`) para perfis sem permissão.
2. **Rastreabilidade Cross-Module (`08_MATRIZ_DE_RASTREABILIDADE.md`):**
   - **Compra (`compras`)** → aumenta estoque em `cadastro` + lança saída em `financeiro_transacoes`.
   - **Venda (`vendas` / `v2_vendas`)** → reduz estoque de produto em `cadastro` + lança receita em `financeiro_transacoes`.
   - **Encomenda (`v2_encomendas`)** → controla logística sem impactar estoque/financeiro até conversão em venda.
   - **Toda escrita** grava em `sync_outbox` para sincronização offline-first pelo `SyncWorker.js`.
3. **Cálculos Determinísticos (`FinanceService`):**
   - `margemBruta = receitas - custosVariaveis`
   - `lucroLiquido = margemBruta - despesasOp`
   - `percentualMargem = receitas > 0 ? (margemBruta / receitas) * 100 : 0`
4. **Os 5 Estados Obrigatórios:** Loading, Success, Empty, Error acionável e Offline.
