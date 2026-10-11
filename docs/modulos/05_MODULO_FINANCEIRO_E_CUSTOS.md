# MÓDULO 05 - FINANCEIRO E CUSTOS

Módulo dedicado à gestão de fluxo de caixa, registro de despesas operacionais (custos) e emissão de relatórios gerenciais como DRE (Demonstrativo do Resultado do Exercício).

## 1. TELA: `FinanceiroScreen.js` (T09)

### 1.1. Objetivo Funcional
Centralizar e listar todas as transações financeiras (Contas a Pagar e a Receber), permitindo dar baixa em parcelas ou registrar transações avulsas.
- **Gatilho de Origem:** Tab "Financeiro" ou Atalho no Dashboard.
- **Permissão Mínima:** Administrador.

### 1.2. Comportamento de Tela e Gestos
- **Toque (Tap):** Alternar abas (A Pagar, A Receber, Efetuadas). Clicar no botão "+" para lançar transação avulsa.
- **Deslizar (Swipe):** Em uma transação pendente, realizar swipe para dar "Baixa" rápida (marcar como PAGO).

### 1.3. Dados de Entrada (Mapeamento de Validação)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Descrição** | Texto Livre | A descrição **deve** ser preenchida para rastreabilidade em auditorias. | Sanitizar caracteres especiais invasivos e aplicar `trim()`. | No *submit*. | "A descrição da transação é obrigatória." |
| **Valor (R$)** | Monetário Decimal | O valor **somente** é aceito se for estritamente positivo (entradas ou saídas). | Remover formatação de moeda local, converter `,` em `.`, validar `> 0`. | No *blur*. | "Insira um valor financeiro válido e maior que zero." |
| **Data de Vencimento**| Data (DatePicker)| O vencimento **deve** ser registrado para compor o fluxo de caixa futuro. | Validar contra calendário gregoriano. Formato ISO local. | Ao fechar modal. | "A data de vencimento não pode ficar em branco." |
| **Categoria** | Picker (Enum) | **Apenas se** categorizada corretamente, a transação entrará na DRE (ex: Insumos, Manutenção). | Validar UUID da Categoria Ativa. | No *submit*. | "Selecione uma categoria de custo/receita." |
| **Tipo da Transação** | Picker (Pagar/Receber)| O tipo **deve** ser definido para classificar como despesa ou receita. | Validar ENUM (`PAGAR`, `RECEBER`). | No *submit*. | "Selecione se é uma conta a pagar ou receber." |

### 1.4. Ciclo de Vida e Persistência
- **Step 1:** Validação completa e cálculos de juros/multas se atrasado no momento da baixa.
- **Step 2:** `INSERT` ou `UPDATE` na tabela `financeiro_transacoes`.
- **Step 3:** Registro na tabela `sync_outbox` para sincronização com banco central.
- **Step 4:** Atualização imediata do balanço consolidado no topo da tela.

### 1.5. Rastreabilidade de Resultados
- **Quem consome?** `FinanceiroDashboardScreen` (DRE), `CustosScreen` (Visão Analítica de Gastos por Categoria/Safra).
- **O que acontece quando muda?** Alterar o valor de uma despesa aqui afeta diretamente o cálculo de Margem Bruta da fazenda.

---

## 2. TELAS ANALÍTICAS: `FinanceiroDashboardScreen.js` & `CentroCustosScreen.js`

### 2.1. Objetivo Funcional
Apresentar gráficos (Pizza, Barras) e consolidar os totais mensais/anuais extraídos da tabela `financeiro_transacoes`.
- **Comportamento:** Telas passivas de relatórios.
- **Dados de Entrada:** Apenas filtros de período (Ex: Últimos 30 Dias, Ano Atual).
- **Ciclo de Vida:** Ao focar (`useFocusEffect`), executa agregações pesadas em SQLite (`SUM(valor) GROUP BY categoria, mes`).
- **Rastreabilidade:** Permitem ao dono da fazenda tomar decisões baseadas em liquidez e custo de produção.
