# MAPEAMENTO MESTRE - MÓDULO 02
## Navegação, Dashboards e Estrutura Principal

Este documento consolida o mapeamento arquitetural do núcleo de navegação do AgroGB, separando as lógicas de Produtores, Agrônomos e a visão executiva (Financeiro). A metodologia aplicada foi **TDRRC e Fusion-RE/I**.

---

### TELA 02.1: DASHBOARD DO AGRICULTOR / PRODUTOR
**Arquivo:** `HomeAgricultorScreen.js`

#### 1. Identificação e Objetivo
- **Perfil (Role):** CLIENTE / PRODUTOR / ADM
- **Objetivo:** Ponto central de operação da fazenda. Consolida atalhos de ações rápidas, métricas de impacto financeiro/campo, alertas de inteligência artificial (clima/pendências) e histórico recente.

#### 2. Entrada e Gestos
- **Gatilho:** Redirecionamento automático pós-login (T01) caso o `user.role` exija perfil produtor.
- **Gestos:**
  - *Toque no ícone Menu (hambúrguer):* Dispara `setDrawerVisible(true)`, abrindo o componente `SidebarAgricultor`.
  - *Toque no ícone Notificação (Sino):* Navega para a tela `Pendencias`.
  - *Rolagem (Scroll):* Rolagem vertical para ler as seções de resumo, quadros, ações rápidas e gráficos de produção.
  - *Carrossel Horizontal:* Rolagem no resumo financeiro de vendas e colheitas.

#### 3. Processamento e Persistência Local
- **Carregamento (Mount):** `useFocusEffect` dispara `InteractionManager` para suavidade na transição de telas, aguarda 50ms, depois chama:
  - `loadStats()`: Usa a função SQlite `getDashboardStats()`.
  - `autoSync()`: Faz o _loop_ por 14 tabelas principais (`colheitas`, `vendas`, etc.) chamando a API Rest/Supabase `syncTable(tab)`.
- **Risco Identificado:** A função `autoSync()` roda em background. Se a rede cair e `syncTable` falhar silenciosamente, o `.catch` apenas loga no console. Os dados offlines não são perdidos, mas o estado de sincronização pode gerar defasagem nos relatórios web.

#### 4. Estrutura Arquitetural (JSON)
```json
{
  "screen_id": "T02.1_HOME_AGRICULTOR",
  "data_flow": {
    "local_trigger": "getDashboardStats() (Leitura SQLite)",
    "api_endpoint": "syncTable() (Supabase RPC/Rest)",
    "network_strategy": "Background AutoSync no onFocus"
  },
  "visual_principles": ["Hierarchy", "Emphasis (CTAs de Ações Rápidas)", "Contrast (Modo Escuro HSL)", "Rhythm (Carrossel Horizontal)"],
  "critical_risks": ["API_Lifecycle_Conflict (Falha silenciosa de Sincronização)", "RAM_Overload (Multi-tabelas sync na Main Thread)"]
}
```

---

### TELA 02.2: DASHBOARD DO AGRÔNOMO
**Arquivo:** `HomeAgronomoScreen.js`

#### 1. Identificação e Objetivo
- **Perfil (Role):** AGRONOMO / CONSULTOR
- **Objetivo:** Visão técnica do consultor focada na carteira de clientes, alertas de lavouras e geração de prescrições.

#### 2. Entrada e Gestos
- **Gatilho:** Redirecionamento automático pós-login (T01) caso o `user.role` == `AGRONOMO`.
- **Gestos:** Toques simples para atalhos (ferramentas técnicas como Clientes, Propriedades, Diagnósticos e Prescrições).

#### 3. Processamento e Persistência Local
- Utiliza um novo motor `SyncWorker.processSyncQueue()` em substituição parcial ao `autoSync` antigo, caracterizando uma arquitetura Offline-first melhorada para a equipe técnica.
- Lê métricas com `getDashboardAgronomoStats()`, trazendo KPIs (Clientes count, Ocorrências, Recomendações).

#### 4. Estrutura Arquitetural (JSON)
```json
{
  "screen_id": "T02.2_HOME_AGRONOMO",
  "data_flow": {
    "local_trigger": "getDashboardAgronomoStats() (SQLite)",
    "api_endpoint": "SyncWorker.processSyncQueue() (Queue Manager)",
    "network_strategy": "BackgroundSync via Worker Queue"
  },
  "visual_principles": ["Repetition (Ícones KPI)", "White Space (Leitura Limpa)", "Scale (Indicador de Alertas)"],
  "critical_risks": ["API_Lifecycle_Conflict (Race condition com autoSync legado mantido na linha 60)"]
}
```

---

### TELA 02.3: DASHBOARD FINANCEIRO E RENTABILIDADE
**Arquivo:** `FinanceiroDashboardScreen.js`

#### 1. Identificação e Objetivo
- **Objetivo:** Visão estratégica de resultados do Agro (DRE, Fluxo de Caixa, Margem Líquida). Fornece conversão em dólar para planejamento de safra.

#### 2. Entrada e Gestos
- **Gatilho:** Navegação a partir do Menu de Gestão ou Atalhos.
- **Botões/Gestos:**
  - *Exportar (Download):* Formata JSON estruturado com receitas/despesas e converte para arquivo nativo `.xlsx` ou `.pdf` (via `ExportService`).
  - *Navegação Cruzada:* Direcionamentos curtos para `Compras` e `Vendas` na base do layout.

#### 3. Processamento e Persistência Local
- Realiza requisições intensivas (`FinanceService.getDRE`, `getCashFlow`, `getUSDRate`). 
- Apresenta fallback hardcoded (`setUsdRate(5.2)`) como "seguro" de falha na API de câmbio. 

#### 4. Estrutura Arquitetural (JSON)
```json
{
  "screen_id": "T02.3_FINANCE_DASHBOARD",
  "data_flow": {
    "local_trigger": "FinanceService (View Layer)",
    "api_endpoint": "FinanceService (DRE / Exchange Rate)",
    "network_strategy": "Direct Request with Fallback (5.2 USD Rate)"
  },
  "visual_principles": ["Color (Degradê Vermelho/Verde Baseado em Lucro/Prejuízo)", "Data-Ink Ratio", "Alignment (Valores Monetários)"],
  "critical_risks": ["State_Desync (DRE requer dados atualizados da base em tempo real)"]
}
```
