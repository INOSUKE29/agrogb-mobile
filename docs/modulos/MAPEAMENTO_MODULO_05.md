# MÓDULO 05 — FINANCEIRO E CUSTOS

Este documento detalha o fluxo das operações financeiras e gestão de custos do AgroGB, mapeando as telas envolvidas, entradas de dados e onde essas informações refletem.

---

## 1. TELA: `FinanceiroScreen.js`
**Função:** Tela principal do financeiro (contas a pagar e receber), exibindo saldo em caixa e transações.
**Como Acessa:** Dashboard > Botão Rápido ou Menu "Financeiro".
**Componentes Principais:**
- **KPIs (Header):** Exibe "SALDO EM CAIXA", "A PAGAR" e "A RECEBER".
- **Filtros (Pills):** TODAS, A PAGAR, A RECEBER, PAGAS.
- **Lista de Transações:** Cartões detalhando cada lançamento, com status (A PAGAR, A RECEBER, ATRASADO, VENCE HOJE, PAGO) e botão rápido para dar baixa ("PAGAR"/"RECEBER").
- **FAB (+):** Abre Modal para Novo Lançamento.
- **Modal Novo Lançamento:**
  - **Inputs:** `descricao` (Texto), `valor` (Numérico), `vencimento` (Data), `entidade_nome` (Fornecedor/Cliente), `categoria` (Texto).
  - **Toggle:** DESPESA (PAGAR) / RECEITA (RECEBER).
**Persistência (Onde Salva):**
- Tabela `financeiro_transacoes` (via `insertFinanceiroTransacao`, `updateFinanceiroTransacaoStatus`, `deleteFinanceiroTransacao`).
**Onde Reflete:**
- Altera os KPIs no topo da tela (`getFinanceiroDashboardStats`).
- Alimenta os dados do `FinanceiroDashboardScreen.js` (DRE e Fluxo de Caixa).
- Reflete no `CentroCustosScreen.js`.

---

## 2. TELA: `FinanceiroLancamentosScreen.js`
**Função:** Versão alternativa/focada na gestão de contas a pagar e receber, similar ao `FinanceiroScreen`, mas com abas dedicadas e modal interativo "FriendlyModal".
**Como Acessa:** Acesso via navegação de atalhos (ex: Contas a Pagar / Contas a Receber a partir do FinanceiroDashboard).
**Componentes Principais:**
- **Abas Topo:** A PAGAR e A RECEBER.
- **Botão Baixar:** Permite liquidar o título diretamente na listagem.
- **Modal Novo Lançamento:**
  - **Inputs:** `descricao`, `entidade_nome` (Fornecedor/Cliente), `valor`, `vencimento`, `categoria` (Centro de Custo).
**Persistência (Onde Salva):**
- Insere e atualiza na tabela `financeiro_transacoes`.

---

## 3. TELA: `FinanceiroDashboardScreen.js` (Financeiro PRO)
**Função:** Visão gerencial e analítica das finanças, apresentando DRE (Demonstrativo do Resultado do Exercício) e Fluxo de Caixa.
**Como Acessa:** Dashboard > Menu "Financeiro PRO" ou "DRE".
**Componentes Principais:**
- **DRE:** Exibe "Receita Bruta", "Custos Variáveis", "MARGEM BRUTA", "Despesas Fixas", e "LUCRO LÍQUIDO" (com margem percentual). Os dados são consumidos via `FinanceService.getDRE`.
- **Conversão USD:** Apresenta os valores convertidos para dólar.
- **Gráfico de Fluxo de Caixa (LineChart):** Evolução financeira ao longo do tempo (via `FinanceService.getCashFlow`).
- **Ações:** Botões para exportar DRE para Excel (`ExportService.exportToExcel`), ir para Centro de Custos, Contas a Pagar e Contas a Receber.
**Persistência:** Somente leitura/agregação e exportação (não salva novos dados).
**Onde Reflete:** O export consolida os dados numa planilha para o usuário.

---

## 4. TELA: `CustosScreen.js`
**Função:** Registro detalhado de custos operacionais e despesas avulsas vinculadas a categorias (Centro de Custos).
**Como Acessa:** Dashboard > Menu "Custos".
**Componentes Principais:**
- **SmartEntitySelector:** Escolhe a `categoria` a partir do `CostCenterLibraryService`.
- **Inputs:** `quantidade`, `valorUnitario`, `observacao`.
- **Card Resumo:** Exibe "Custos no Mês" (Soma das despesas do mês atual).
- **Box Total:** Calcula dinamicamente `quantidade * valorUnitario`.
**Persistência (Onde Salva):**
- Tabela `costs` (via `insertCost`).
**Onde Reflete:**
- O valor registrado aqui impacta nas Despesas Fixas / Custos Variáveis do DRE (`FinanceiroDashboardScreen`).

---

## 5. TELA: `CentroCustosScreen.js`
**Função:** Exibe a distribuição percentual das despesas por categoria.
**Como Acessa:** `FinanceiroDashboardScreen` > Ícone de Gráfico (Pie Chart).
**Componentes Principais:**
- **Gráfico de Pizza (VictoryPie):** Distribuição dos custos ("PAGAR") agrupados por categoria.
- **Detalhamento (Lista):** Cards exibindo a categoria, o valor total e uma barra de progresso visual relativa ao total geral.
**Fonte de Dados:**
- Agregação (SUM) da tabela `financeiro_transacoes` onde `tipo = "PAGAR"`, agrupado por `categoria`.
**Onde Reflete:** Tela puramente analítica (Read-Only).

---

## RESUMO DA INTEGRAÇÃO
1. **Entradas:** `FinanceiroScreen`, `FinanceiroLancamentosScreen` e `CustosScreen` são responsáveis por coletar receitas, despesas e pagamentos/recebimentos.
2. **Processamento:** A lógica de banco de dados (`FinanceService`) agrega esses valores mensalmente.
3. **Análise:** O `FinanceiroDashboardScreen` e o `CentroCustosScreen` geram visualizações (DRE, gráficos, exportação) e KPIs vitais para a saúde financeira do negócio rural.
