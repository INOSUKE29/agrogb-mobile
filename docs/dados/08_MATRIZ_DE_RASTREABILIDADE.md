# MÓDULO 08 - MATRIZ DE RASTREABILIDADE (CROSS-MODULES)

Esta matriz conecta os dados em sua jornada dentro do ecossistema AgroGB. Ela responde à pergunta fundamental: *"Se eu inserir o dado X, onde mais ele será usado e quem será impactado?"*

---

## 1. DADOS CADASTRAIS (Módulo 03)

| O que entra (Tela) | Onde Salva (SQLite) | Quem consome / Onde Aparece | Impacto se mudar/excluir |
| :--- | :--- | :--- | :--- |
| **Talhões** (`PropriedadesScreen`) | `talhoes` | `AplicacoesScreen`, `MonitoramentoScreen`. | Não pode ser excluído se houver manejos associados. |
| **Insumo** (`CadastroScreen`) | `cadastro` (tipo INSUMO) | `AplicacoesScreen` (para dar baixa), `ComprasScreen` (para dar entrada). | Alterar a unidade de medida quebra o histórico de custos e volumes. |
| **Produto** (`CadastroScreen`) | `cadastro` (tipo PRODUTO) | `VendaFormScreen` (saída), `NovaEncomendaScreen` (planejamento). | Exclusão gera orfandade nas Vendas feitas. |

---

## 2. OPERAÇÕES DE CAMPO (Módulo 04)

| O que entra (Tela) | Onde Salva (SQLite) | Quem consome / Onde Aparece | Impacto se mudar/excluir |
| :--- | :--- | :--- | :--- |
| **Manejo de Insumos** (`AplicacoesScreen`) | `caderno_campo` e `caderno_insumos` | **Módulo 06 (Estoque):** Reduz a quantidade na tabela `cadastro`. **Módulo 05 (Custos):** Apropria custo para a safra. | Excluir um manejo devolve o saldo do insumo ao estoque físico. |
| **Monitoramento / Praga** (`MonitoramentoScreen`) | `v2_monitoramentos` | `DashboardScreen` (Alertas de Pragas). `CreateRecommendationScreen` (Receituário Agronômico). | Alterar a severidade muda o alerta no dashboard do Agrônomo. |

---

## 3. LOGÍSTICA E ESTOQUE (Módulo 06)

| O que entra (Tela) | Onde Salva (SQLite) | Quem consome / Onde Aparece | Impacto se mudar/excluir |
| :--- | :--- | :--- | :--- |
| **Compra de Insumo** (`ComprasScreen`) | `compras` | **Módulo 03:** Aumenta o saldo em `cadastro`. **Módulo 05:** Gera "Conta a Pagar" em `financeiro_transacoes`. | Ao cancelar, inverte a adição no estoque e remove do financeiro. |
| **Venda de Safra** (`VendaFormScreen`) | `v2_vendas` | **Módulo 03:** Reduz o saldo de PRODUTO em `cadastro`. **Módulo 05:** Gera "Conta a Receber". | Estorno exige desfazer caixa financeiro e repor produto. |
| **Encomenda** (`NovaEncomendaScreen`) | `v2_encomendas` | `EncomendasScreen` (Status Logístico). | Não impacta estoque nem finanças ATÉ que vire uma VENDA (Baixa). |

---

## 4. FINANCEIRO E OFF-LINE (Módulos 05 e 07)

| O que entra (Tela) | Onde Salva (SQLite) | Quem consome / Onde Aparece | Impacto se mudar/excluir |
| :--- | :--- | :--- | :--- |
| **Baixa / Pagamento** (`FinanceiroScreen`) | `financeiro_transacoes` | `FinanceiroDashboardScreen` (DRE e Fluxo de Caixa Realizado). | Muda a cor do mês no gráfico de DRE. |
| **Qualquer Ação de Escrita** (Telas acima) | `sync_outbox` (`status`: `PENDENTE` / `CONCLUIDO` / `FAILED`, `tentativas`, `last_error`) | `SyncWorker.js` (`processSyncQueue`, `getOutboxSummary`, `retryFailedItems`) e `SyncService.js` (`getState`, `subscribeState`). | Após 5 falhas (`MAX_SYNC_ATTEMPTS`), o item entra em quarentena (`FAILED`) para não travar a fila; pode ser reabilitado via `retryFailedItems()`. |
| **Pull Incremental do Servidor** (`syncTable` em `supabase.js`) | `sync_metadata` (`table_name`, `last_pull_watermark`, `updated_at`) | `supabase.js` (`getSyncWatermark`, `setSyncWatermark`) e `genericUpsert` (`ON CONFLICT DO UPDATE`). | Controla o cursor de pull por tabela usando o maior `last_updated` do servidor; nunca sobrescreve registros locais pendentes (`sync_status = 0`). |
