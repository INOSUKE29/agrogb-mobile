# T02 — HOME DO PRODUTOR (`HomeAgricultorScreen`)

- **ID da Tela:** `T02.1_HOME_PRODUTOR`
- **Arquivo Alvo:** `apps/mobile/src/screens/HomeAgricultorScreen.js` (roteada por `apps/mobile/src/screens/HomeScreen.js`)
- **Referência de Módulo:** `docs/modulos/MAPEAMENTO_MODULO_02.md`
- **Mockup Oficial Aprovado:** `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/htmls/02-home-produtor.html` e `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/htmls/04-servicos.html`

---

## 1. Governança e Rastreabilidade de Estado (Regra 02 e Regra 03)

- **ESTADO ATUAL (`[CONFIRMADO-CÓDIGO]`):**
  - `HomeScreen.js` roteia os perfis `CLIENTE` e `AGRICULTOR` para `HomeAgricultorScreen.js`, isolando `AGRONOMO` (`HomeAgronomoScreen.js`) e `ADMIN`/`ADM` (`HomeAdmScreen.js`).
  - `HomeAgricultorScreen.js` refatorada para o padrão **App de Banco Rural (`SolarLightTheme` via `ThemeContext.js`, ZERO cores hex hardcoded)**:
    - Rolagem vertical única (`ScrollView`) onde o cabeçalho rola junto com o conteúdo e apenas `<BottomDock>` permanece fixo na base (com botão central destacado `Monitorar` e aba `Financeiro` protegida por `<PermissionGuard permission="financial">`).
    - Hero em degradê verde-floresta (`colors.headerGradient`), bloco `"Resultado do mês"` + toggle ocultar/exibir (`@agrogb_hide_balance`) + `"Ver extrato"` protegidos por `<PermissionGuard permission="financial">`, busca em pílula, grade **Favoritos 4x2** (com `Financeiro` protegido por `<PermissionGuard>` e fallback `Clima`) e botão `"Ver todos os serviços"` conectado ao `ServicesSheet.js` (`04-servicos.html`).
    - Destaques do Dia reutilizando `WeatherIntelligenceCard.js` (atualizado para `SolarLightTheme`) e Resumo do Campo retrátil em carrossel tipo folha.
    - Os **5 estados obrigatórios** (`Loading`, `Success`, `Empty`, `Error` acionável com `"Tentar novamente"` e `Offline` com contagem da `sync_outbox`) implementados.
    - Removido o `autoSync()` legado (loop direto em 14 tabelas) e o uso de `SidebarAgricultor.js`, consolidando `SyncWorker.run()` e o `SidebarDrawer.js` canônico (Regra 04 e Regra 18).
  - Componente declarativo `<PermissionGuard>` ativo em `apps/mobile/src/components/common/PermissionGuard.js` (`[CONFIRMADO-CÓDIGO]`).
- **HISTÓRICO:**
  - Versão anterior mantinha cabeçalho fixo fora do `ScrollView`, grade 3x2 com cores hardcoded, card financeiro sem `<PermissionGuard>`, `SidebarAgricultor` duplicado e loop `autoSync()` concorrente com `SyncWorker.js` — substituídos integralmente sem código morto (Regra 04).
- **FUTURO:**
  - Personalização persistida da ordem dos itens da grade 4x2 por usuário/fazenda via BottomSheet.

---

## 2. Objetivo Funcional, Origem e Destino (Regra 37)

- **Objetivo:** Oferecer ao produtor rural visão imediata da saúde operacional da propriedade e acesso de 1 toque às rotinas diárias de campo, estoque, clima e resultado mensal sob luz solar direta, funcionando 100% offline.
- **Gatilhos de Origem:**
  - Redirecionamento pós-login (`SessionRouter` -> `Dashboard` -> `HomeScreen` -> `HomeAgricultorScreen`) quando `role` do JWT for `CLIENTE` ou `AGRICULTOR`.
  - Aba `"Início"` na barra inferior fixa (`BottomDock`).
- **Destinos de Navegação (1 Toque):**
  - Avatar / Botão Menu (topo esquerdo) -> abre `SidebarDrawer` (exclusivo para Conta e Configurações — `03_MENU_CONFIGURACOES.md`).
  - `SyncStatusWidget` -> dispara sincronização / navega para `Sync`.
  - Sino de Notificações -> `Pendencias`.
  - Atalho `"Ver extrato"` (dentro de `PermissionGuard`) -> `FinanceiroLancamentos` / `FinanceiroDashboard`.
  - Barra de Busca em Pílula -> abre BottomSheet de busca rápida de módulos, talhões, insumos e clientes (`SmartAutocomplete`).
  - Grade Favoritos 4x2 -> `Monitoramento`, `Plantio`, `Colheita`, `Estoque`, `Encomendas` (Pedidos), `FinanceiroDashboard` (protegido por `PermissionGuard`), `Clima`, e BottomSheet `Personalizar`.
  - Resumo do Campo -> `Areas` (Talhões), `Encomendas`, `Tasks` / `CadernoCampo`, `Sync`.

---

## 3. Layout Visual (ASCII) e Elementos de UI

```text
+--------------------------------------------------+
| [ScrollView Único — Cabeçalho rola com o corpo]  |
| +----------------------------------------------+ |
| | HERO DEGRADÊ (#166534 -> #114226 -> #0D1B14) | |
| |                                              | |
| | [BP] Olá, Produtor        [•Sync] [🔔]       | |
| |      Sítio Boa Vista ▾                       | |
| |                                              | |
| | +------------------------------------------+ | |
| | | <PermissionGuard require="financial">    | | |
| | | Resultado do mês                  [👁]   | | |
| | | R$ 12.450,00 (ou ••••••)   Ver extrato > | | |
| | +------------------------------------------+ | |
| |                                              | |
| | +------------------------------------------+ | |
| | | 🔍 Buscar talhão, insumo ou serviço...   | | |
| | |    (Pílula #FFFFFF / texto #0F172A)      | | |
| | +------------------------------------------+ | |
| +----------------------------------------------+ |
|                                                  |
| CORPO ALTO CONTRASTE (#F8FAFC)                   |
|                                                  |
| Favoritos (Grade 4x2 — alvos >= 48x48dp)         |
|  (📷)       (🌱)       (🛍)       (📦)           |
| Monitorar  Plantio   Colheita   Estoque          |
|                                                  |
|  (🛒)       (💵)*      (☀)        (⚙)            |
| Pedidos   Financeiro*  Clima   Personalizar      |
| (*protegido por PermissionGuard)                 |
|                                                  |
| Destaques do Dia (Carrossel Horizontal)          |
| +--------------------------------------+ +-----+ |
| | [WeatherIntelligenceCard]            | | ... | |
| | 26°C • Condição ideal p/ pulverizar  | |     | |
| +--------------------------------------+ +-----+ |
|                                                  |
| Resumo Rápido do Campo               Ver tudo >  |
| +--------------------+  +----------------------+ |
| | 4 talhões ativos   |  | 3 pedidos pendentes  | |
| | Morango • em dia   |  | Entrega hoje         | |
| +--------------------+  +----------------------+ |
| +----------------------------------------------+ |
| | 📅 Próxima atividade: Manejo / Caderno     > | |
| +----------------------------------------------+ |
| +----------------------------------------------+ |
| | ✓ Sincronização offline (SyncWorker)       > | |
| +----------------------------------------------+ |
|               AgroGB • v1.0.0 Beta               |
+--------------------------------------------------+
| [BottomDock Fixo: Início | Campo | (📷) | Extrato* | Serviços] |
+--------------------------------------------------+
```

---

## 4. Sigilo Financeiro Obrigatório (Regra 12, Regra 05 e Regra 11)

1. **Bloqueio Estrito para `AGRONOMO` e `STAFF`:**
   - O perfil `AGRONOMO` possui dashboard próprio (`HomeAgronomoScreen.js` — Regra 47) e **jamais** pode visualizar faturamento, resultado do mês, saldo, fluxo de caixa, vendas ou atalhos financeiros do produtor.
2. **Dupla Camada de Proteção no Frontend + Backend:**
   - **Camada UI (`PermissionGuard`):** O bloco `"Resultado do mês"` + `"Ver extrato"`, o item `"Financeiro"` na grade 4x2 e a aba `"Extrato"` no `BottomDock` devem ser envolvidos por `<PermissionGuard permission="financial">` (validando `PermissionService.isFinancialVisible(role)` a partir da `role` assinada no JWT do `AuthContext`). Quando o perfil não possuir permissão financeira (ex.: `STAFF` operando na fazenda ou inspeção técnica), o bloco do cabeçalho não é renderizado e o slot da grade exibe atalho técnico operacional (`Talhões` -> `Areas`).
   - **Privacidade de Tela (Olho Mágico):** Mesmo para o `PRODUTOR`/`CLIENTE` autorizado, o valor monetário possui botão toggle `ocultar/exibir` (`showBalance`, persistido em `AsyncStorage` `@agrogb_hide_balance`), permitindo uso em público no campo sem expor valores a terceiros próximos.
   - **Camada Sync e Backend (`[CONFIRMADO-CÓDIGO]`):** `SyncWorker.js` bloqueia sincronização de `FINANCIAL_RESTRICTED_TABLES` para `AGRONOMO`, e o Supabase RLS atua como barreira soberana final (Regra 11).

---

## 5. Matriz de Campos, Controles e Validação

| Controle / Campo | Estado / Persistência | Tipo | Regra e Sanitização | Gatilho (Trigger) |
| :--- | :--- | :--- | :--- | :--- |
| **Busca Rápida (Pílula)** | `searchQuery` (memória) | Texto (`#FFFFFF` bg / `#0F172A` texto / `#64748B` placeholder, fonte `>= 16px`) | `.trim()`; filtragem leve local de atalhos/entidades sem disparar alertas ou validações bloqueantes na digitação. | `onFocus` (abre BottomSheet de busca) / `onSubmitEditing`. **Nunca** validar com erro em `onChangeText`. |
| **Toggle Exibir/Ocultar Saldo** | `isBalanceVisible` -> `AsyncStorage` (`@agrogb_hide_balance`) | Booleano | Alterna entre `formatBRL(resultadoMes)` e máscara `"R$ ••••••"`. Área de toque `>= 48x48dp`. | `onPress` (Tap imediato). |
| **Seletor de Propriedade Ativa** | `activeFarmUuid` -> `app_settings` / SQLite (`v2_fazendas` / `fazendas`) | UUID | Seleciona fazenda ativa via BottomSheet quando o produtor possui mais de uma propriedade (Regra 39). | `onPress` -> seleção no BottomSheet. |

---

## 6. Persistência Local, Offline-First e Sincronização (Regras 18, 19 e 42)

- **Leitura Imediata (SQLite):**
  - Ao receber foco (`useFocusEffect` + `InteractionManager.runAfterInteractions`), carrega indicadores locais via repositório/serviço (`getDashboardStats()` / `DashboardService`) sem aguardar rede.
  - Tabelas lidas localmente: `v2_fazendas` / `fazendas`, `talhoes`, `plantio`, `colheitas`, `v2_encomendas` / `encomendas`, `v2_monitoramentos`, `sync_outbox` e (somente se `PermissionService.isFinancialVisible(role) === true`) `vendas`, `compras`, `custos`.
- **Sincronização Unificada (`SyncWorker.js`):**
  - A Home **não** deve manter loops paralelos de sync ad-hoc concorrendo com a fila oficial (Regra 04 e Regra 18). O sincronismo em background utiliza `AutoSyncService` / `SyncWorker.processSyncQueue()`, enquanto `SyncStatusWidget` reflete em tempo real os itens `PENDENTE` ou `FALHA` na `sync_outbox`.

---

## 7. Gerenciamento dos 5 Estados Obrigatórios (ADS #17)

1. **`Loading`:** Exibe `SkeletonDashboard` de alto contraste (blocos claros animados sobre `#F8FAFC`) enquanto a leitura inicial do SQLite é concluída, sem travar a rolagem nem exibir valores zerados falsos antes da leitura.
2. **`Success`:** Exibe saudação, propriedade ativa, resultado do mês (se permitido por RBAC), grade Favoritos 4x2 operante, `WeatherIntelligenceCard` e cards de Resumo do Campo populados com dados reais do SQLite.
3. **`Empty` (Zero Dados):** Quando o produtor recém-cadastrado ainda não possui propriedade/talhões ou movimentações:
   - Grade 4x2 permanece 100% funcional para iniciar operações.
   - Seção `"Resumo do Campo"` exibe card orientativo limpo: *"Sua propriedade está pronta para começar. Cadastre seu primeiro talhão ou registre um plantio."* com botão de 1 toque para `Areas` / `Plantio`.
4. **`Error`:** Em caso de falha na consulta local ou no carregamento de métricas, renderiza card de erro acionável contendo Título (`"Não foi possível carregar o resumo"`), Descrição clara e botão `"Tentar Novamente"` que reexecuta `loadStats()`.
5. **`Offline`:**
   - Todas as leituras do painel, busca local e navegação para formulários funcionam normalmente a partir do SQLite.
   - `SyncStatusWidget` no cabeçalho e o card de status de sincronização exibem claramente o estado `"Modo Offline • X registros aguardando conexão"`, preservando integralmente a `sync_outbox` (Regra 42).

---

## 8. Permissões (RBAC) e Dependências

- **Perfis Autorizados na Tela:** `CLIENTE` / `AGRICULTOR` (acesso completo operacional + financeiro via `PermissionGuard`); `STAFF` (acesso operacional caso roteado, com blocos financeiros suprimidos pelo `PermissionGuard`). Perfis `AGRONOMO` e `ADMIN` possuem Homes dedicadas (Regras 47 e 48).
- **Dependências Diretas:**
  - `src/theme/ThemeContext.js` (`SolarLightTheme`)
  - `src/context/AuthContext.js` e `src/services/PermissionService.js` (+ `PermissionGuard` planejado)
  - `src/components/common/SyncStatusWidget.js`
  - `src/components/ui/WeatherIntelligenceCard.js`
  - `src/components/BottomDock.js` e `src/constants/iconMap.js`
  - `src/components/SidebarDrawer.js` (`03_MENU_CONFIGURACOES.md`)
  - `src/services/SyncWorker.js` e `src/database/database.js`
