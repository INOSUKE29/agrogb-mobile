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
| **Colaborador da Equipe** (`EquipesScreen` Mobile / `EquipeDiariasScreen` Desktop) | `equipes` (SQLite + Supabase) | `EquipeDiariasScreen` (preenchimento automático de `valor_diaria_padrao` e `setor_talhao` ao lançar diária). | Exclusão é soft delete (`is_deleted = 1`), preservando histórico de diárias já lançadas. |
| **Ponto e Diária** (`EquipeDiariasScreen` Desktop) | `equipe_diarias` (Supabase — RLS bloqueia Agrônomo) | KPIs de presença/folha/horas extras e, no fechamento, gera despesa `PAGAR` / `MÃO DE OBRA` em `financeiro_transacoes` com `origem_uuid = diaria.uuid`. | Flag `financeiro_lancado` impede lançamento financeiro duplicado. |
| **Silo / Câmara Fria** (`SilosRastreabilidadeScreen` Desktop/Mobile) | `silos_armazenagem` (Supabase) | `SilosRastreabilidadeScreen` Desktop e Mobile (vínculo com lotes e cálculo real de capacidade ocupada em %). | Soft delete (`is_deleted = 1`); lotes vinculados mantêm referência nula segura (`ON DELETE SET NULL`). |
| **Lote Rastreável** (`SilosRastreabilidadeScreen` Desktop/Mobile) | `lotes_rastreabilidade` (Supabase) | KPIs de ocupação, expedição, selo `hash_sha256` (Web Crypto / `expo-crypto`) e etiqueta PDF (`jsPDF` no Desktop / `expo-print` + `expo-sharing` no Mobile). | Código único por usuário ativo (`UNIQUE (user_id, codigo_lote) WHERE is_deleted = 0`). |
| **Ordem de Manutenção** (`ManutencaoCombustivelScreen` Desktop / `ManutencaoMaquinasScreen` Mobile) | `manutencao_frota` (Supabase — RLS bloqueia Agrônomo) | KPIs de OS pendentes e custo mensal da frota; no Desktop, lança despesa `PAGAR` / `MANUTENÇÃO FROTA` em `financeiro_transacoes` com `origem_uuid = manutencao.uuid`. | Flag `financeiro_lancado` impede lançamento duplicado; exclusão é soft delete (`is_deleted = 1`). |
| **Abastecimento de Frota** (`ManutencaoCombustivelScreen` Desktop / `ControleCombustivelScreen` Mobile) | `frota_abastecimentos` (Supabase — RLS bloqueia Agrônomo) | KPIs de litros abastecidos, gasto mensal e média `R$/L`; no Desktop, lança despesa `PAGAR` / `COMBUSTÍVEL` em `financeiro_transacoes` com `origem_uuid = abastecimento.uuid`. | Flag `financeiro_lancado` impede lançamento duplicado; exclusão é soft delete (`is_deleted = 1`). |
| **Checklist Pré-Colheita** (`ChecklistPreColheitaScreen` Mobile) | `checklists_pre_colheita` (Supabase — zero `R$`) | Critérios de liberação do talhão (`carencia_ok`, `brix_ok`, `higiene_ok`, `etiquetas_ok`), status `EM_INSPECAO` / `LIBERADO` / `BLOQUEADO` e referência opcional de lote. | Exclusão é soft delete (`is_deleted = 1`). |
| **Armadilha / Contagem de Praga** (`ControlePragasArmadilhasScreen` Mobile) | `pragas_armadilhas` (Supabase — zero `R$`) | KPIs de armadilhas ativas e pontos acima do nível de ação (`contagem >= limite_acao`), com incremento rápido em campo. | Exclusão é soft delete (`is_deleted = 1`). |
| **Plano de Safra Anual** (`PlanejamentoSafraAnualScreen` Mobile) | `planejamento_safra` (Supabase — zero `R$`) | KPIs de área planejada (`ha`), culturas ativas e calendário de rotação por talhão/safra. | Exclusão é soft delete (`is_deleted = 1`). |
| **Contrato de Fornecedor / Comprador** (`ContratosFornecedoresScreen` Mobile) | `contratos_fornecedores` (Supabase — RLS bloqueia Agrônomo) | KPIs de contratos ativos e em renovação, vigência, preço unitário (`R$`) e prazo de pagamento. | Exclusão é soft delete (`is_deleted = 1`). |
| **Chamado de Suporte Técnico** (`SuporteTecnicoScreen` Mobile) | `suporte_chamados` (Supabase — zero `R$`) | Histórico de chamados do usuário (`ABERTO`, `EM_ATENDIMENTO`, `RESOLVIDO`) e FAQ offline. | Exclusão é soft delete (`is_deleted = 1`). |
