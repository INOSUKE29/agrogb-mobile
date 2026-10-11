# MANUAL TÉCNICO E FUNCIONAL COMPLETO - AGROGB

Este documento é o manual definitivo do sistema AgroGB, organizado em ordem cronológica de uso (do login à sincronização). Ele explica o fluxo de telas, cada clique, e o impacto de cada ação no banco de dados local e na nuvem.

---


# DOCUMENTO 01 â€“ ARQUITETURA GERAL OFICIAL DO AGROGB

## 1. VISÃƒO DO PROJETO
O AgroGB nÃ£o Ã© apenas um aplicativo agrÃ­cola. Ã‰ uma plataforma completa de gestÃ£o que centraliza toda a operaÃ§Ã£o agrÃ­cola, conectando Agricultor, AgrÃ´nomo, Equipe Operacional, AdministraÃ§Ã£o e a Biblioteca Global de Conhecimento em um Ãºnico ambiente integrado.

---

## 2. PERFIS OFICIAIS DO SISTEMA E MULTISESSÃ•ES

O sistema opera com o conceito de **MultiusuÃ¡rios e Multipropriedades**, permitindo que uma mesma fazenda tenha ProprietÃ¡rio, AgrÃ´nomo, Gerente e FuncionÃ¡rios operando a mesma base de dados. Um AgrÃ´nomo pode alternar entre Clientes (A, B, C) sem refazer login.

*   **Administrador (ADM):** ResponsÃ¡vel pela plataforma. Controla UsuÃ¡rios, Biblioteca Global (AprovaÃ§Ãµes), PermissÃµes, Auditorias e ConfiguraÃ§Ãµes globais.
*   **AgrÃ´nomo (ResponsÃ¡vel TÃ©cnico):** Controla RecomendaÃ§Ãµes, Receitas, Protocolos, Programas Nutricionais, Visitas tÃ©cnicas e acompanhamento formal de clientes.
*   **Agricultor (ResponsÃ¡vel Operacional):** Controla TalhÃµes, Culturas, Safras, Estoque, Compras, Custos, AplicaÃ§Ãµes, IrrigaÃ§Ã£o e ProduÃ§Ã£o.
*   **FuncionÃ¡rios/Operadores:** Executam atividades de campo e registram AplicaÃ§Ãµes, IrrigaÃ§Ãµes, Colheitas e Tarefas.

---

## 3. O PRINCÃPIO DE OURO: LANÃ‡AMENTO ÃšNICO (SINGLE-ENTRY DATA)
**NUNCA exigir que o usuÃ¡rio registre a mesma atividade duas vezes.**

O AgroGB trabalha fundamentado no **Conceito de Programas**. O AgrÃ´nomo/Agricultor cria o "Programa Nutricional Safra 2026" com etapas (F1, F2, G1). 
Quando o operador clica em **"Executar AplicaÃ§Ã£o"**, o sistema realiza toda a distribuiÃ§Ã£o arquitetural **automaticamente**:
1.  Atualiza o **Estoque** (baixa de produtos).
2.  Atualiza o **HistÃ³rico** (do TalhÃ£o, da Safra e Nutricional).
3.  Atualiza o **Caderno de Campo**.
4.  LanÃ§a os **Custos** operacionais e de insumo.
5.  Atualiza os **RelatÃ³rios** e o **Cronograma**.

---

## 4. ESTRUTURA PRINCIPAL DO SISTEMA
1.  **Dashboard:** VisÃ£o geral.
2.  **TalhÃµes:** GestÃ£o das Ã¡reas.
3.  **Culturas e Safras:** Controle produtivo.
4.  **Manejo da Lavoura:** MÃ³dulo principal integrado (AdubaÃ§Ã£o, FertirrigaÃ§Ã£o, IrrigaÃ§Ã£o, AplicaÃ§Ãµes, Clima).
5.  **Monitoramento:** OcorrÃªncias de campo.
6.  **Estoque:** Produtos e movimentaÃ§Ãµes.
7.  **Compras:** AquisiÃ§Ãµes.
8.  **Financeiro:** Receitas e despesas.
9.  **RelatÃ³rios:** Indicadores e anÃ¡lises.
10. **Biblioteca Global:** Conhecimento compartilhado.
11. **Equipe:** GestÃ£o de usuÃ¡rios.
12. **Perfil e ConfiguraÃ§Ãµes:** PreferÃªncias.

---

## 5. BIBLIOTECA GLOBAL
O "CÃ©rebro" do AgroGB. ContÃ©m Produtos, Culturas, Pragas, DoenÃ§as, DeficiÃªncias, Protocolos, Casos Reais, Fichas TÃ©cnicas e Bulas.
*   **Regra de AprovaÃ§Ã£o:** ConteÃºdo criado localmente > Enviado para aprovaÃ§Ã£o > ADM analisa > Publicado globalmente.

---

## 6. REGRAS INVIOLÃVEIS E ANTI-REGRESSÃƒO
1.  **Regra de RegressÃ£o:** Nenhuma tela aprovada pode retornar para versÃ£o antiga. Nenhuma funcionalidade corrigida pode reaparecer quebrada.
2.  **AutenticaÃ§Ã£o Unificada:** O fluxo Ã© sempre `Login > Perfil > PermissÃµes > Dashboard`. PIN e Biometria utilizam este mesmo fluxo master.
3.  **PreservaÃ§Ã£o Estrutural:** Antes de alterar qualquer mÃ³dulo, a IA deve validar o histÃ³rico de decisÃµes. **Toda alteraÃ§Ã£o deve respeitar decisÃµes anteriores.**

---
> [!CAUTION]
> **AprovaÃ§Ã£o do Documento 01:**
> Bruno, consolidei toda a fundaÃ§Ã£o arquitetural da sua Ãºltima mensagem neste artefato. Valide se estÃ¡ perfeito. Em seguida, jÃ¡ irei emitir o **Documento 02 (Design System, UX/UI e NavegaÃ§Ã£o)** para estruturarmos toda a parte visual, o "Manejo da Lavoura" limpo e a paleta de cores. Tudo bem?
# MAPEAMENTO MESTRE - MÃ“DULO 02
## NavegaÃ§Ã£o, Dashboards e Estrutura Principal

Este documento consolida o mapeamento arquitetural do nÃºcleo de navegaÃ§Ã£o do AgroGB, separando as lÃ³gicas de Produtores, AgrÃ´nomos e a visÃ£o executiva (Financeiro). A metodologia aplicada foi **TDRRC e Fusion-RE/I**.

---

### TELA 02.1: DASHBOARD DO AGRICULTOR / PRODUTOR
**Arquivo:** `HomeAgricultorScreen.js`

#### 1. IdentificaÃ§Ã£o e Objetivo
- **Perfil (Role):** CLIENTE / PRODUTOR / ADM
- **Objetivo:** Ponto central de operaÃ§Ã£o da fazenda. Consolida atalhos de aÃ§Ãµes rÃ¡pidas, mÃ©tricas de impacto financeiro/campo, alertas de inteligÃªncia artificial (clima/pendÃªncias) e histÃ³rico recente.

#### 2. Entrada e Gestos
- **Gatilho:** Redirecionamento automÃ¡tico pÃ³s-login (T01) caso o `user.role` exija perfil produtor.
- **Gestos:**
  - *Toque no Ã­cone Menu (hambÃºrguer):* Dispara `setDrawerVisible(true)`, abrindo o componente `SidebarAgricultor`.
  - *Toque no Ã­cone NotificaÃ§Ã£o (Sino):* Navega para a tela `Pendencias`.
  - *Rolagem (Scroll):* Rolagem vertical para ler as seÃ§Ãµes de resumo, quadros, aÃ§Ãµes rÃ¡pidas e grÃ¡ficos de produÃ§Ã£o.
  - *Carrossel Horizontal:* Rolagem no resumo financeiro de vendas e colheitas.

#### 3. Processamento e PersistÃªncia Local
- **Carregamento (Mount):** `useFocusEffect` dispara `InteractionManager` para suavidade na transiÃ§Ã£o de telas, aguarda 50ms, depois chama:
  - `loadStats()`: Usa a funÃ§Ã£o SQlite `getDashboardStats()`.
  - `autoSync()`: Faz o _loop_ por 14 tabelas principais (`colheitas`, `vendas`, etc.) chamando a API Rest/Supabase `syncTable(tab)`.
- **Risco Identificado:** A funÃ§Ã£o `autoSync()` roda em background. Se a rede cair e `syncTable` falhar silenciosamente, o `.catch` apenas loga no console. Os dados offlines nÃ£o sÃ£o perdidos, mas o estado de sincronizaÃ§Ã£o pode gerar defasagem nos relatÃ³rios web.

#### 4. Estrutura Arquitetural (JSON)
```json
{
  "screen_id": "T02.1_HOME_AGRICULTOR",
  "data_flow": {
    "local_trigger": "getDashboardStats() (Leitura SQLite)",
    "api_endpoint": "syncTable() (Supabase RPC/Rest)",
    "network_strategy": "Background AutoSync no onFocus"
  },
  "visual_principles": ["Hierarchy", "Emphasis (CTAs de AÃ§Ãµes RÃ¡pidas)", "Contrast (Modo Escuro HSL)", "Rhythm (Carrossel Horizontal)"],
  "critical_risks": ["API_Lifecycle_Conflict (Falha silenciosa de SincronizaÃ§Ã£o)", "RAM_Overload (Multi-tabelas sync na Main Thread)"]
}
```

---

### TELA 02.2: DASHBOARD DO AGRÃ”NOMO
**Arquivo:** `HomeAgronomoScreen.js`

#### 1. IdentificaÃ§Ã£o e Objetivo
- **Perfil (Role):** AGRONOMO / CONSULTOR
- **Objetivo:** VisÃ£o tÃ©cnica do consultor focada na carteira de clientes, alertas de lavouras e geraÃ§Ã£o de prescriÃ§Ãµes.

#### 2. Entrada e Gestos
- **Gatilho:** Redirecionamento automÃ¡tico pÃ³s-login (T01) caso o `user.role` == `AGRONOMO`.
- **Gestos:** Toques simples para atalhos (ferramentas tÃ©cnicas como Clientes, Propriedades, DiagnÃ³sticos e PrescriÃ§Ãµes).

#### 3. Processamento e PersistÃªncia Local
- Utiliza um novo motor `SyncWorker.processSyncQueue()` em substituiÃ§Ã£o parcial ao `autoSync` antigo, caracterizando uma arquitetura Offline-first melhorada para a equipe tÃ©cnica.
- LÃª mÃ©tricas com `getDashboardAgronomoStats()`, trazendo KPIs (Clientes count, OcorrÃªncias, RecomendaÃ§Ãµes).

#### 4. Estrutura Arquitetural (JSON)
```json
{
  "screen_id": "T02.2_HOME_AGRONOMO",
  "data_flow": {
    "local_trigger": "getDashboardAgronomoStats() (SQLite)",
    "api_endpoint": "SyncWorker.processSyncQueue() (Queue Manager)",
    "network_strategy": "BackgroundSync via Worker Queue"
  },
  "visual_principles": ["Repetition (Ãcones KPI)", "White Space (Leitura Limpa)", "Scale (Indicador de Alertas)"],
  "critical_risks": ["API_Lifecycle_Conflict (Race condition com autoSync legado mantido na linha 60)"]
}
```

---

### TELA 02.3: DASHBOARD FINANCEIRO E RENTABILIDADE
**Arquivo:** `FinanceiroDashboardScreen.js`

#### 1. IdentificaÃ§Ã£o e Objetivo
- **Objetivo:** VisÃ£o estratÃ©gica de resultados do Agro (DRE, Fluxo de Caixa, Margem LÃ­quida). Fornece conversÃ£o em dÃ³lar para planejamento de safra.

#### 2. Entrada e Gestos
- **Gatilho:** NavegaÃ§Ã£o a partir do Menu de GestÃ£o ou Atalhos.
- **BotÃµes/Gestos:**
  - *Exportar (Download):* Formata JSON estruturado com receitas/despesas e converte para arquivo nativo `.xlsx` ou `.pdf` (via `ExportService`).
  - *NavegaÃ§Ã£o Cruzada:* Direcionamentos curtos para `Compras` e `Vendas` na base do layout.

#### 3. Processamento e PersistÃªncia Local
- Realiza requisiÃ§Ãµes intensivas (`FinanceService.getDRE`, `getCashFlow`, `getUSDRate`). 
- Apresenta fallback hardcoded (`setUsdRate(5.2)`) como "seguro" de falha na API de cÃ¢mbio. 

#### 4. Estrutura Arquitetural (JSON)
```json
{
  "screen_id": "T02.3_FINANCE_DASHBOARD",
  "data_flow": {
    "local_trigger": "FinanceService (View Layer)",
    "api_endpoint": "FinanceService (DRE / Exchange Rate)",
    "network_strategy": "Direct Request with Fallback (5.2 USD Rate)"
  },
  "visual_principles": ["Color (DegradÃª Vermelho/Verde Baseado em Lucro/PrejuÃ­zo)", "Data-Ink Ratio", "Alignment (Valores MonetÃ¡rios)"],
  "critical_risks": ["State_Desync (DRE requer dados atualizados da base em tempo real)"]
}
```
# Mapeamento Funcional: MÃ³dulo 03 â€” Cadastros Base e Estruturais

Este documento descreve detalhadamente o fluxo, as regras de negÃ³cios, os campos e as integraÃ§Ãµes da camada de cadastros do AgroGB. Estes cadastros servem como a espinha dorsal de dados para os mÃ³dulos de manejo, finanÃ§as e estoque.

## 1. Cadastro de Propriedades e Ãreas

### 1.1 `PropriedadesScreen.js` (Fazendas)
- **O que faz:** Permite o registro e gestÃ£o das fazendas/propriedades fÃ­sicas do usuÃ¡rio.
- **Tabela Local SQLite:** `propriedades`
- **Campos do FormulÃ¡rio:**
  - Nome da Propriedade (ObrigatÃ³rio)
  - Ãrea Total (Hectares)
  - MunicÃ­pio / Estado
  - MatrÃ­cula / Registro
- **Regras de NegÃ³cio / UX:**
  - Ponto de partida estrutural: Tudo pertence a uma propriedade (Owner ID implÃ­cito ou explÃ­cito nas queries).
  - Utiliza `Modal` com fundo escuro e cards sobrepostos (`Card`, `AgroInput`) mantendo o contraste de alto nÃ­vel (fundo claro/branco nos inputs para leitura).

### 1.2 `TalhoesScreen.js` (TalhÃµes / Ãreas Produtivas)
- **O que faz:** SubdivisÃ£o das propriedades em Ã¡reas de manejo menores (TalhÃµes).
- **Tabela Local SQLite:** `areas` (geralmente com FK/relacionamento `propriedade_id`)
- **Campos do FormulÃ¡rio:**
  - Nome do TalhÃ£o (Ex: TalhÃ£o 01, Lote A)
  - Ãrea (Hectares)
  - Tipo de Solo / Topografia
  - ObservaÃ§Ãµes
- **Regras de NegÃ³cio:**
  - Necessita que exista uma Propriedade pai vinculada.

### 1.3 `CulturasScreen.js` (Culturas e Plantios)
- **O que faz:** Cadastro dos tipos de cultivares que a fazenda gerencia (Ex: Soja, Milho, Tomate, Morango).
- **Tabela Local SQLite:** `culturas`
- **Regras de NegÃ³cio:**
  - Define o ciclo produtivo. Impacta diretamente o mÃ³dulo de Manejo AgronÃ´mico, pois receituÃ¡rios sÃ£o aplicados nas Ã¡reas que contÃ©m culturas especÃ­ficas.

---

## 2. Estoque e CatÃ¡logo de Produtos

### 2.1 `CadastroScreen.js` (Insumos, Produtos Finais, Embalagens)
Este Ã© o cadastro mais complexo do app (V8.0 Cadastro Rico).
- **O que faz:** Gerencia o catÃ¡logo unificado de tudo que entra (insumos/compras) e sai (produtos/vendas) da fazenda.
- **Tabela Local SQLite:** `cadastro` e tabelas de relacionamento (`receitas` para composiÃ§Ã£o).
- **Fluxo UX/UI Premium (Regra de Ouro Aplicada!):**
  - Utiliza o componente nativo customizado `BottomSheet` (Gaveta deslizante com PanResponder) para seleÃ§Ã£o de categorias, evitando modais duros. Possui indicador de toque (barrinha cinza).
  - Scanner de cÃ³digo de barras embutido (Via tela `Scanner`).
- **Campos DinÃ¢micos (Por Categoria):**
  - **Base:** Nome, Unidade (KG, LT, HA, CX, SC, UNI), Tipo/Categoria, Fator de ConversÃ£o, Flags booleanas (`estocavel`, `vendavel`), ObservaÃ§Ã£o, Custos (UnitÃ¡rio / Venda).
  - **Defensivos/BiolÃ³gicos:** PrincÃ­pio ativo, Classe toxicolÃ³gica, Bula.
  - **Fertilizantes/Bioestimulantes:** ComposiÃ§Ã£o, Nutrientes principais, Fabricante, Dose padrÃ£o recomendada.
- **Receitas (Ficha TÃ©cnica de Baixa):**
  - Permite configurar que a venda de "1 Cx de Morango PadrÃ£o" dÃª baixa automaticamente em "4 Cambucas" e "1 Caixa de PapelÃ£o" do estoque, atravÃ©s de vinculaÃ§Ã£o de insumos.

---

## 3. CRM AgrÃ­cola (Pessoas e Entidades)

### 3.1 `EquipesScreen.js` (Colaboradores e FuncionÃ¡rios)
- **O que faz:** GestÃ£o do time e hierarquia da fazenda.
- **Tabela Local SQLite:** `equipes`
- **Campos:** Nome Completo, Cargo/NÃ­vel (GERENTE, CAPATAZ, OPERADOR), Documento (CPF/RG).
- **UX/UI:** IdentificaÃ§Ã£o visual atravÃ©s de cores e badges de hierarquia.

### 3.2 `ClientesScreen.js` (Parceiros Comerciais - Compradores)
- **O que faz:** CRM para gerenciar para quem a produÃ§Ã£o Ã© vendida.
- **Tabela Local SQLite:** `v2_clientes`
- **Campos:** Nome/Empresa, Telefone/WhatsApp, CPF/CNPJ, EndereÃ§o/LocalizaÃ§Ã£o, ObservaÃ§Ãµes.
- **Regras de NegÃ³cio / UX (Regras de Ouro Aplicadas):**
  - IntegraÃ§Ã£o profunda nativa: BotÃµes rÃ¡pidos de aÃ§Ã£o (`ActionRoundBtn`) que disparam ligaÃ§Ã£o (DeepLink `tel:`) ou abrem o WhatsApp (DeepLink `https://wa.me/...`).
  - **Captura de GPS (Location):** BotÃ£o que aciona a API `expo-location` para gravar a exata Latitude/Longitude do cliente no campo de endereÃ§o.
  - Lista em formato "Premium Card" com Ã­cones e subtextos estilizados.

### 3.3 `FornecedoresScreen.js` (Parceiros Comerciais - Vendedores)
- **O que faz:** CRM para gerenciar as revendas e fabricantes de onde se compra os insumos.
- **Tabela Local SQLite:** `fornecedores`
- **Campos:** Nome/RazÃ£o Social, Nome do Contato, Telefone, Email, ObservaÃ§Ãµes.
- **UX/UI:** Card clean com distinÃ§Ã£o de contato/telefone.

---

## 4. AnÃ¡lise de Conformidade (Regras de Ouro & Vacinas)

| Requisito | Status | Arquivos | ObservaÃ§Ã£o |
| :--- | :---: | :--- | :--- |
| **Rolagem e BottomSheets (UX App 1Âª Linha)** | âœ… APROVADO | `CadastroScreen.js` | Implementado `BottomSheet` animado com `PanResponder` e animaÃ§Ãµes de spring. |
| **Gatilhos de AÃ§Ã£o RÃ¡pidos** | âœ… APROVADO | `ClientesScreen.js` | Atalhos diretos para WhatsApp, LigaÃ§Ã£o e Captura GPS. |
| **Contraste de Inputs Escuros** | âœ… APROVADO | Todos os modais | Componente `AgroInput` sendo padronizado com fundo branco `#FFF` no modal escuro, facilitando leitura. |
| **AusÃªncia de "Em ManutenÃ§Ã£o"** | âœ… APROVADO | Todas analisadas | Fluxo de CRUD fluÃ­do e funcional. Nenhuma tela bloqueante ou inÃºtil. |
| **Offline-First com SQLite** | âœ… APROVADO | Todas analisadas | InserÃ§Ãµes chamam as tabelas locais (ex: `v2_clientes`, `cadastro`) marcando o `last_updated`. Prontas para o `SyncWorker`. |

## PrÃ³ximos Passos (Para o Mapeamento Geral):
Iniciar o **MÃ³dulo 04 â€” OperaÃ§Ãµes de Campo (Manejo e ReceituÃ¡rio)** para entender como o AgrÃ´nomo utiliza o Cadastro de Insumos (`CadastroScreen.js`) cruzado com o de Ãreas (`TalhoesScreen.js`).
# MÃ“DULO 04 â€” OPERAÃ‡Ã•ES DE CAMPO E MANEJO AGRONÃ”MICO

Este documento detalha o fluxo de operaÃ§Ãµes de campo, abordando a visÃ£o do Produtor (AplicaÃ§Ãµes, Monitoramento) e do AgrÃ´nomo (ReceituÃ¡rio), bem como a centralizaÃ§Ã£o dessas informaÃ§Ãµes no Caderno de Campo.

---

## 1. TELA: `AplicacoesScreen.js` (Produtor/Operador)
**FunÃ§Ã£o:** Registro de aplicaÃ§Ãµes de defensivos e controle fitossanitÃ¡rio.
**Como Acessa:** Dashboard > BotÃ£o RÃ¡pido ou Menu "AplicaÃ§Ãµes".
**Componentes Principais:**
- **Seletores via Modal:** TalhÃ£o (`talhoes` via Cadastro Base) e Produto (`cadastro` via Cadastro Base).
- **Gesto/UI:** Modais customizados para seleÃ§Ã£o de Ã¡rea e insumo (conectados Ã  biblioteca global).
- **Inputs:** `praga_alvo` (Praga Alvo), `dose_ha` (Dose/ha), `carencia_dias` (CarÃªncia).
**PersistÃªncia (Onde Salva):** 
- Insere na tabela `aplicacoes` (sqlite local) via `ManejoService.registrarManejo`.
- Registra na fila de sincronizaÃ§Ã£o `sync_outbox`.
**Onde Reflete:**
- Aparece no histÃ³rico da prÃ³pria tela (`history`).
- CompÃµe o histÃ³rico unificado no `CadernoCampoScreen.js`.
- O perÃ­odo de carÃªncia Ã© utilizado para bloquear/avisar sobre colheitas prematuras.

---

## 2. TELA: `MonitoramentoScreen.js` (Produtor/AgrÃ´nomo)
**FunÃ§Ã£o:** Registro de pragas, doenÃ§as, fotos do campo e anÃ¡lise com IA (InteligÃªncia Artificial).
**Como Acessa:** Dashboard > Menu "Monitoramento".
**Componentes Principais:**
- **SmartAutocomplete:** SeleÃ§Ã£o de TalhÃ£o/Ãrea.
- **Inputs:** `observacao` (Texto livre).
- **MÃ­dia:** IntegraÃ§Ã£o com CÃ¢mera (Tirar foto da praga) e Anexo de PDF.
- **DiagnÃ³stico IA:** Envia dados/fotos para serviÃ§o de IA analisar sintomas e sugerir controles (IntegraÃ§Ã£o com `AIService`).
- **Base TÃ©cnica (KB):** Aba de consulta de biblioteca de pragas/doenÃ§as (tabela `base_conhecimento_pro`).
**PersistÃªncia (Onde Salva):**
- Registros na tabela `v2_monitoramentos`.
- Arquivos salvos localmente e linkados em `v2_monitoramentos_midia`.
- AnÃ¡lise da IA salva na tabela `analise_ia`.
- Fila de sync `sync_outbox`.
**Onde Reflete:**
- Gera relatÃ³rios em PDF compartilhÃ¡veis.
- Pode servir de base para o AgrÃ´nomo criar um ReceituÃ¡rio.
- Registrado no `CadernoCampoScreen.js`.

---

## 3. TELAS: `ReceitasScreen.js` e `CreateRecommendationScreen.js` (VisÃ£o AgrÃ´nomo)
**FunÃ§Ã£o:** O AgrÃ´nomo elabora prescriÃ§Ãµes (receituÃ¡rios agronÃ´micos) para os Produtores.
**Como Acessa:** Dashboard do AgrÃ´nomo > PrescriÃ§Ãµes > Nova PrescriÃ§Ã£o.
**Componentes Principais:**
- **Seletores Modais:** Seleciona Cliente (Produtor) e TalhÃ£o do Cliente.
- **Tabs Gesto:** Alterna entre ADUBAÃ‡ÃƒO GOTEJO e FOLIAR.
- **Tabela DinÃ¢mica:** AdiÃ§Ã£o de linhas dinÃ¢micas de Insumos (`recipeRows`).
- **Autocompletar de Produtos:** Sugere produtos globais ou do `cadastro` do cliente conforme digita.
- **Outputs:** GeraÃ§Ã£o de PDF oficial da prescriÃ§Ã£o e envio via WhatsApp.
**PersistÃªncia (Onde Salva):**
- Tabela `recommendations` e `recommendation_items` (via `RecommendationService.createRecommendation`).
- Enviado ao servidor (`sync_outbox`).
**Onde Reflete:**
- O produtor recebe a receita e ela entra no status `PENDING`.
- Reflete no app do Produtor como uma "Tarefa" a ser executada/aplicada.

---

## 4. TELA: `CadernoCampoScreen.js` (O Hub)
**FunÃ§Ã£o:** Linha do tempo centralizada de toda a histÃ³ria da fazenda.
**Como Acessa:** Dashboard > "Caderno de Campo" ou "HistÃ³rico".
**Componentes Principais:**
- **Timeline UI:** `FlatList` renderizando cartÃµes com Ã­cones e cores diferentes dependendo do evento.
- **Filtros (Chips):** Permite filtrar por `PLANTIO`, `MANEJO` (AplicaÃ§Ãµes), `FINANCEIRO` (Custos/Vendas), `COLHEITA`.
**Fonte de Dados:**
- Faz um `UNION` ou leitura agregada de diversas tabelas: `plantio`, `aplicacoes`, `financeiro`, `v2_monitoramentos`.
**Onde Reflete:**
- Ã‰ uma tela puramente de leitura (Read-Only) para o gerente da fazenda entender o status operacional e cronolÃ³gico de tudo que foi feito, com base no que foi alimentado pelas outras telas deste mÃ³dulo.

---

## RESUMO DA INTEGRAÃ‡ÃƒO
1. **Cadastro Base (MÃ³dulo 03)**: Alimenta todos os inputs deste mÃ³dulo (Fornece as listas de TalhÃµes e Produtos).
2. **OperaÃ§Ãµes (MÃ³dulo 04)**: Registram-se AplicaÃ§Ãµes, Monitoramentos e Receitas com base nesses dados.
3. **ConsolidaÃ§Ã£o**: Tudo Ã© centralizado no `CadernoCampoScreen` para histÃ³rico da fazenda.
# MÃ“DULO 05 â€” FINANCEIRO E CUSTOS

Este documento detalha o fluxo das operaÃ§Ãµes financeiras e gestÃ£o de custos do AgroGB, mapeando as telas envolvidas, entradas de dados e onde essas informaÃ§Ãµes refletem.

---

## 1. TELA: `FinanceiroScreen.js`
**FunÃ§Ã£o:** Tela principal do financeiro (contas a pagar e receber), exibindo saldo em caixa e transaÃ§Ãµes.
**Como Acessa:** Dashboard > BotÃ£o RÃ¡pido ou Menu "Financeiro".
**Componentes Principais:**
- **KPIs (Header):** Exibe "SALDO EM CAIXA", "A PAGAR" e "A RECEBER".
- **Filtros (Pills):** TODAS, A PAGAR, A RECEBER, PAGAS.
- **Lista de TransaÃ§Ãµes:** CartÃµes detalhando cada lanÃ§amento, com status (A PAGAR, A RECEBER, ATRASADO, VENCE HOJE, PAGO) e botÃ£o rÃ¡pido para dar baixa ("PAGAR"/"RECEBER").
- **FAB (+):** Abre Modal para Novo LanÃ§amento.
- **Modal Novo LanÃ§amento:**
  - **Inputs:** `descricao` (Texto), `valor` (NumÃ©rico), `vencimento` (Data), `entidade_nome` (Fornecedor/Cliente), `categoria` (Texto).
  - **Toggle:** DESPESA (PAGAR) / RECEITA (RECEBER).
**PersistÃªncia (Onde Salva):**
- Tabela `financeiro_transacoes` (via `insertFinanceiroTransacao`, `updateFinanceiroTransacaoStatus`, `deleteFinanceiroTransacao`).
**Onde Reflete:**
- Altera os KPIs no topo da tela (`getFinanceiroDashboardStats`).
- Alimenta os dados do `FinanceiroDashboardScreen.js` (DRE e Fluxo de Caixa).
- Reflete no `CentroCustosScreen.js`.

---

## 2. TELA: `FinanceiroLancamentosScreen.js`
**FunÃ§Ã£o:** VersÃ£o alternativa/focada na gestÃ£o de contas a pagar e receber, similar ao `FinanceiroScreen`, mas com abas dedicadas e modal interativo "FriendlyModal".
**Como Acessa:** Acesso via navegaÃ§Ã£o de atalhos (ex: Contas a Pagar / Contas a Receber a partir do FinanceiroDashboard).
**Componentes Principais:**
- **Abas Topo:** A PAGAR e A RECEBER.
- **BotÃ£o Baixar:** Permite liquidar o tÃ­tulo diretamente na listagem.
- **Modal Novo LanÃ§amento:**
  - **Inputs:** `descricao`, `entidade_nome` (Fornecedor/Cliente), `valor`, `vencimento`, `categoria` (Centro de Custo).
**PersistÃªncia (Onde Salva):**
- Insere e atualiza na tabela `financeiro_transacoes`.

---

## 3. TELA: `FinanceiroDashboardScreen.js` (Financeiro PRO)
**FunÃ§Ã£o:** VisÃ£o gerencial e analÃ­tica das finanÃ§as, apresentando DRE (Demonstrativo do Resultado do ExercÃ­cio) e Fluxo de Caixa.
**Como Acessa:** Dashboard > Menu "Financeiro PRO" ou "DRE".
**Componentes Principais:**
- **DRE:** Exibe "Receita Bruta", "Custos VariÃ¡veis", "MARGEM BRUTA", "Despesas Fixas", e "LUCRO LÃQUIDO" (com margem percentual). Os dados sÃ£o consumidos via `FinanceService.getDRE`.
- **ConversÃ£o USD:** Apresenta os valores convertidos para dÃ³lar.
- **GrÃ¡fico de Fluxo de Caixa (LineChart):** EvoluÃ§Ã£o financeira ao longo do tempo (via `FinanceService.getCashFlow`).
- **AÃ§Ãµes:** BotÃµes para exportar DRE para Excel (`ExportService.exportToExcel`), ir para Centro de Custos, Contas a Pagar e Contas a Receber.
**PersistÃªncia:** Somente leitura/agregaÃ§Ã£o e exportaÃ§Ã£o (nÃ£o salva novos dados).
**Onde Reflete:** O export consolida os dados numa planilha para o usuÃ¡rio.

---

## 4. TELA: `CustosScreen.js`
**FunÃ§Ã£o:** Registro detalhado de custos operacionais e despesas avulsas vinculadas a categorias (Centro de Custos).
**Como Acessa:** Dashboard > Menu "Custos".
**Componentes Principais:**
- **SmartEntitySelector:** Escolhe a `categoria` a partir do `CostCenterLibraryService`.
- **Inputs:** `quantidade`, `valorUnitario`, `observacao`.
- **Card Resumo:** Exibe "Custos no MÃªs" (Soma das despesas do mÃªs atual).
- **Box Total:** Calcula dinamicamente `quantidade * valorUnitario`.
**PersistÃªncia (Onde Salva):**
- Tabela `costs` (via `insertCost`).
**Onde Reflete:**
- O valor registrado aqui impacta nas Despesas Fixas / Custos VariÃ¡veis do DRE (`FinanceiroDashboardScreen`).

---

## 5. TELA: `CentroCustosScreen.js`
**FunÃ§Ã£o:** Exibe a distribuiÃ§Ã£o percentual das despesas por categoria.
**Como Acessa:** `FinanceiroDashboardScreen` > Ãcone de GrÃ¡fico (Pie Chart).
**Componentes Principais:**
- **GrÃ¡fico de Pizza (VictoryPie):** DistribuiÃ§Ã£o dos custos ("PAGAR") agrupados por categoria.
- **Detalhamento (Lista):** Cards exibindo a categoria, o valor total e uma barra de progresso visual relativa ao total geral.
**Fonte de Dados:**
- AgregaÃ§Ã£o (SUM) da tabela `financeiro_transacoes` onde `tipo = "PAGAR"`, agrupado por `categoria`.
**Onde Reflete:** Tela puramente analÃ­tica (Read-Only).

---

## RESUMO DA INTEGRAÃ‡ÃƒO
1. **Entradas:** `FinanceiroScreen`, `FinanceiroLancamentosScreen` e `CustosScreen` sÃ£o responsÃ¡veis por coletar receitas, despesas e pagamentos/recebimentos.
2. **Processamento:** A lÃ³gica de banco de dados (`FinanceService`) agrega esses valores mensalmente.
3. **AnÃ¡lise:** O `FinanceiroDashboardScreen` e o `CentroCustosScreen` geram visualizaÃ§Ãµes (DRE, grÃ¡ficos, exportaÃ§Ã£o) e KPIs vitais para a saÃºde financeira do negÃ³cio rural.
# MÃ“DULO 06 â€” ESTOQUE E LOGÃSTICA DE VENDAS

Este documento detalha o fluxo das operaÃ§Ãµes de estoque, compras, vendas e logÃ­stica do AgroGB, mapeando as telas envolvidas, os dados transacionados e suas integraÃ§Ãµes.

---

## 1. TELA: `EstoqueScreen.js`
**FunÃ§Ã£o:** VisÃ£o geral e controle rÃ¡pido de todos os itens cadastrados no estoque (insumos, produtos).
**Como Acessa:** Dashboard > Menu "Estoque" (ou "Meu Estoque").
**Componentes Principais:**
- **KPIs (Header):** "VALOR EM ESTOQUE", "ITENS TOTAIS", "ACABANDO" (quantidade <= 10) e "ESGOTADOS" (quantidade <= 0).
- **Filtros e Busca:** Abas (TODOS, BAIXO, ACABOU) e Input de Pesquisa por nome.
- **Lista de Produtos:** Cards mostrando quantidade atual e status dinÃ¢mico.
- **AÃ§Ãµes RÃ¡pidas (Entrada/SaÃ­da):** BotÃµes (+ e -) que abrem um modal para ajuste rÃ¡pido.
- **Modal de Ajuste:**
  - **Inputs:** `quantidade` (recebida ou retirada) e `valorTotal` (opcional na entrada).
**PersistÃªncia (Onde Salva):**
- Atualiza a tabela de `cadastro` (quantidade do item) atravÃ©s da funÃ§Ã£o `atualizarEstoque`.
**IntegraÃ§Ãµes:**
- Se for uma ENTRADA com valor preenchido, insere silenciosamente uma despesa na tabela `financeiro_transacoes` (`insertFinanceiroTransacao`).

---

## 2. TELA: `ComprasScreen.js`
**FunÃ§Ã£o:** Registro detalhado de aquisiÃ§Ã£o de insumos ou produtos para o estoque.
**Como Acessa:** Dashboard > Menu "Compras" (ou BotÃ£o no Dashboard).
**Componentes Principais:**
- **Seletores (SmartEntitySelector):** `produto` (via `ProductLibraryService`) e `fornecedor` (via `FornecedorLibraryService`).
- **Inputs Detalhados:** `quantidade`, `valor` total, `cultura` vinculada, `detalhes` tÃ©cnicos e `observacao`.
- **CÃ¢mera:** Possibilidade de fotografar/anexar a nota fiscal (`ImagePicker`).
- **HistÃ³rico:** Lista as compras recentes abaixo do formulÃ¡rio.
**PersistÃªncia (Onde Salva):**
- Insere na tabela `compras` (`insertCompra`).
**IntegraÃ§Ãµes e Gatilhos:**
- **Estoque:** Atualiza o saldo do produto (`atualizarEstoque`).
- **Financeiro:** Gera automaticamente uma conta a Pagar (`financeiro_transacoes`) e envia para sincronizaÃ§Ã£o offline (`sync_outbox`).
- **Alertas:** Se o produto comprado nÃ£o existir previamente no `cadastro`, gera um registro na tabela `alertas` (Aviso: "CADASTRO_FALTANTE").

---

## 3. TELAS: `VendasScreen.js` / `VendaFormScreen.js` (Novo PadrÃ£o)
**FunÃ§Ã£o:** Registrar a venda e a saÃ­da de produtos produzidos. A estrutura foi refatorada para suportar a arquitetura *offline-first* via versÃ£o V2 (`VendaFormScreen.js`).
**Como Acessa:** Dashboard > Menu "Vendas".
**Componentes Principais:**
- **Seletores (SmartEntitySelector / SmartAutocomplete):** `cliente` (via `ClientLibraryService`) e `produto` (via `ProductLibraryService`).
- **Inputs:** `quantidade`, `valorUnitario` (o form calcula automaticamente o Valor Total).
**PersistÃªncia (Onde Salva):**
- **Nova v2:** Insere na tabela `v2_vendas` e jÃ¡ gera entrada na tabela `sync_outbox`.
- **Antiga:** Usava a tabela `vendas` e inseria as transaÃ§Ãµes financeiras acopladas.
**IntegraÃ§Ãµes e Gatilhos (Fluxo PadrÃ£o V2):**
- **Estoque:** Realiza baixa no estoque. Se a quantidade ficar negativa, dispara um alerta (Aviso: "ESTOQUE_NEGATIVO"), lembrando o usuÃ¡rio de registrar a colheita que originou a venda.
- **Financeiro:** A venda deve alimentar o Contas a Receber, idealmente utilizando o `SyncWorker` em segundo plano para enviar ao Supabase.

---

## 4. TELAS: `EncomendasScreen.js` / `NovaEncomendaScreen.js`
**FunÃ§Ã£o:** MÃ³dulo de logÃ­stica para prever demandas futuras. Representa pedidos de venda que ainda nÃ£o foram entregues ou faturados completamente.
**Como Acessa:** Dashboard > Encomendas (ou "LogÃ­stica").
**Componentes Principais (`EncomendasScreen.js`):**
- **Dashboard (Strip):** Total (R$) "EM ABERTO" e nÃºmero de encomendas "ATIVAS".
- **Filtros:** TODOS, PENDENTE, ENTREGUE, CANCELADA.
- **Lista:** Cada card mostra Produto, Quantidade, Cliente e Data Prevista. Permite "Editar Pedido" ou "Dar Baixa".
**Componentes Principais (`NovaEncomendaScreen.js`):**
- **FormulÃ¡rio:** SeleÃ§Ã£o de Cliente e Produto. DefiniÃ§Ã£o da Unidade de medida (CAIXA, KG, etc.), `quantidade`, `valorUnitario` e `dataPrevista`.
**PersistÃªncia (Onde Salva):**
- OperaÃ§Ãµes de `INSERT` ou `UPDATE` na tabela `v2_encomendas`. Todas as aÃ§Ãµes (inclusive exclusÃ£o) mandam payload JSON para a tabela `sync_outbox` garantindo o funcionamento offline.
**IntegraÃ§Ãµes e Gatilhos:**
- A encomenda, quando concluÃ­da ("Dar Baixa"), aciona a abertura da tela de Venda (`VendasScreen.js`) com os dados auto-preenchidos, transformando a encomenda em uma venda real e movimentando o estoque e financeiro.

---

## RESUMO DA INTEGRAÃ‡ÃƒO
1. O MÃ³dulo 06 conecta fisicamente e financeiramente a fazenda.
2. Compras (+) = Aumentam o estoque e geram despesas.
3. Vendas (-) = Diminuem o estoque e geram receitas.
4. Encomendas = NÃ£o movimentam estoque imediatamente, sÃ£o um planejamento logÃ­stico que vira uma Venda no momento da entrega.
5. As telas V2 (`VendaFormScreen` e `NovaEncomendaScreen`) utilizam fortemente o modelo `sync_outbox` para gerenciar a fila de transaÃ§Ãµes offline.
# MÃ“DULO 07 â€” MECANISMO DE SINCRONIZAÃ‡ÃƒO (OFFLINE-FIRST)

Este documento detalha o funcionamento do mecanismo de sincronizaÃ§Ã£o *offline-first* do AgroGB, essencial para garantir que o aplicativo funcione sem internet na fazenda e sincronize os dados posteriormente quando houver conexÃ£o.

---

## 1. A ARQUITETURA OFFLINE-FIRST

O AgroGB utiliza a arquitetura baseada em **caixa de saÃ­da (Outbox Pattern)**.
Em vez de tentar enviar os dados diretamente para a nuvem ao salvar, o app salva localmente e delega o upload para um processo em segundo plano (o `SyncWorker`).

### PrincÃ­pios:
- O banco de dados local (`SQLite`) Ã© a **fonte da verdade imediata** para o usuÃ¡rio.
- A aplicaÃ§Ã£o **nunca bloqueia a interface (UI)** aguardando a rede.
- OperaÃ§Ãµes de `INSERT`, `UPDATE` e deleÃ§Ã£o lÃ³gica (`is_deleted = 1`) geram um registro paralelo na tabela de fila.

---

## 2. A TABELA `sync_outbox`
**FunÃ§Ã£o:** Atua como fila (queue) de operaÃ§Ãµes pendentes.
**Estrutura Principal:**
- `uuid` (String): ID Ãºnico do registro na fila.
- `tabela` (String): Qual tabela sofreu a alteraÃ§Ã£o (ex: `v2_monitoramentos`, `v2_encomendas`).
- `registro_uuid` (String): O ID do registro alterado (FK virtual).
- `acao` (String): Tipo de operaÃ§Ã£o (`INSERT`, `UPDATE`, `DELETE`).
- `payload_json` (Text): CÃ³pia serializada dos dados que precisam ser enviados para a nuvem.
- `status` (String): Estado da sincronizaÃ§Ã£o (`PENDENTE`, `CONCLUIDO`, `ERRO`).
- `tentativas` (Integer): NÃºmero de vezes que o sistema tentou enviar e falhou.

**Onde Ã© Alimentada:**
Dentro do `database.js`, nas funÃ§Ãµes de persistÃªncia. Exemplo: `inserirMonitoramentoV2`, transaÃ§Ãµes de vendas/encomendas e rotinas do financeiro, utilizam `INSERT INTO sync_outbox`.

---

## 3. O SERVIÃ‡O: `SyncWorker.js`
**FunÃ§Ã£o:** ServiÃ§o (Singleton) responsÃ¡vel por esvaziar a `sync_outbox` e enviar os dados Ã  nuvem (Supabase).

**Fluxo de ExecuÃ§Ã£o (`processSyncQueue`):**
1. **VerificaÃ§Ã£o de Estado:** Impede execuÃ§Ãµes simultÃ¢neas verificando a flag `isSyncing`.
2. **Busca na Fila:** Puxa os registros (`SELECT * FROM sync_outbox WHERE status = 'PENDENTE' ORDER BY criado_em ASC`).
3. **IteraÃ§Ã£o e Envio:**
   - Para cada item, o serviÃ§o deve parsear o `payload_json`.
   - **MÃ­dia:** Se a tabela for `v2_monitoramentos_midia`, existe uma lÃ³gica especial (Regra 12) que faz o upload da imagem para o *Storage* do Supabase. ApÃ³s o upload bem-sucedido, a URL local (`file://`) Ã© atualizada para a URL da nuvem (`https://...`), e o arquivo fÃ­sico local Ã© apagado para **economizar armazenamento (Storage) do aparelho**.
   - **JSON PadrÃ£o:** Para os outros registros, farÃ¡ uma chamada API (Supabase) enviando os dados.
4. **AtualizaÃ§Ã£o de Status:**
   - Se o upload for bem-sucedido: Marca o registro do SQLite original com `sync_status = 1`.
   - Na tabela `sync_outbox`: Define o status como `CONCLUIDO` e limpa o `payload_json` para economizar memÃ³ria (ou deleta o registro).

---

## 4. INTEGRAÃ‡ÃƒO NO FLUXO (Exemplo PrÃ¡tico)

**CenÃ¡rio: AgrÃ´nomo tira foto de uma praga no campo (Sem Internet)**
1. AgrÃ´nomo abre `MonitoramentoScreen.js`.
2. Salva o monitoramento com a foto.
3. O app insere no SQLite (`v2_monitoramentos` e `v2_monitoramentos_midia`).
4. Ao mesmo tempo, insere na `sync_outbox` o status `PENDENTE`.
5. O AgrÃ´nomo vÃª a praga salva na tela (imediato, sem load).
6. Mais tarde, ele chega na sede da fazenda (com Wi-Fi).
7. O app aciona o `SyncWorker.processSyncQueue()`.
8. O Worker lÃª a fila, envia a foto e os dados para o Supabase, apaga a foto do cache do celular e atualiza o SQLite (`sync_status = 1`).

---

## RESUMO DA INTEGRAÃ‡ÃƒO
Este mÃ³dulo nÃ£o possui uma tela especÃ­fica de "uso diÃ¡rio", pois Ã© uma infraestrutura de retaguarda (Back-end mobile). Seu mapeamento Ã© crucial porque garante a confiabilidade dos dados da fazenda e a experiÃªncia fluÃ­da e sem travamentos que o projeto AgroGB exige.
