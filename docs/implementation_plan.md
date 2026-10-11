# Objetivo do Mapeamento Mestre do AgroGB

Este documento estabelece o plano tático para realizar o **Mapeamento Funcional, Fluxo de Navegação, Especificação de Dados e Regras de Negócio** do AgroGB, assumindo a posição de Arquiteto de Sistemas Sênior. Nosso objetivo é cobrir todos os módulos restantes (02 ao 08) utilizando as metodologias **TDRRC** (Recuperação Técnica de Requisitos) e **Fusion-RE/I**, garantindo que a aplicação tenha rastreabilidade total (offline/online) e design resiliente.

## User Review Required

> [!IMPORTANT]
> Este plano detalha a auditoria sistemática das centenas de telas do aplicativo AgroGB. O Módulo 01 já foi validado como modelo base. Para garantir que a IA não sofra com sobrecarga cognitiva (Regra dos 15 arquivos), o mapeamento será executado em iterações incrementais. 
> **Ação Necessária:** O usuário deve aprovar a abordagem e indicar qual será o próximo módulo a ser analisado (sugestão: iniciar pelo **Módulo 02 - Navegação e Dashboards** ou ir para a fundação em **Módulo 03 - Cadastros Base**).

## Open Questions

> [!WARNING]
> 1. Devemos adotar a saída final de cada módulo como um novo artefato `.md` único (ex: `MAPEAMENTO_MODULO_02.md`) para ser facilmente lido por outros desenvolvedores?
> 2. Existem fluxos de API específicos ou _endpoints_ do Supabase que requerem um check de segurança adicional (ex: funções RPC personalizadas já mapeadas que precisam de destaque)?

## Abordagem Técnica e Diretrizes 

### Metodologia de Recuperação (TDRRC & Fusion-RE/I)
Para cada módulo e suas telas respectivas, as seguintes ações serão tomadas de forma rigorosa, analisando a lógica via leitura progressiva do código-fonte `React Native`:
1. **Inventário**: Listagem e identificação do componente principal da tela.
2. **Mapeamento de Gestos (User Flow)**: Gatilhos, swipes, inputs e navegação condicional.
3. **Persistência e Lifecycle**: Isolamento entre chamadas de sincronização API e salvamento Offline-first (SQLite/AsyncStorage). **Toda operação crítica será validada contra o risco de erro em conectividade.**
4. **Visão Visual (Os 13 Princípios)**: Estruturação dos elementos chaves de tela.
5. **Estrutura de Saída**: O resultado será documentado no formato exigido, combinando explicações descritivas em Markdown e especificações arquiteturais JSON.

---

## Fases de Execução do Mapeamento

Dividimos as telas catalogadas nos diretórios do projeto para preencher progressivamente as "8 Partes do Mapa Master".

### Fase 1: Módulo 02 — Navegação e Dashboards
- **Foco**: O núcleo operacional que direciona Produtores, Agrônomos e ADMs.
- **Telas Iniciais de Auditoria**: `HomeAgricultorScreen.js`, `HomeAgronomoScreen.js`, `FinanceiroDashboardScreen.js`.
- **Rastreabilidade**: Validação de estados offline, permissões (roles) limitando os atalhos e roteamento principal do aplicativo.

### Fase 2: Módulo 03 — Cadastros Base
- **Foco**: Dados mestres (*Master Data*) que servem de alicerce para toda a operação.
- **Telas Iniciais de Auditoria**: `PropriedadesScreen.js`, `TalhoesScreen.js`, `CulturasScreen.js`, `CadastroScreen.js` (Catálogo/Insumos), `EquipesScreen.js`, `ClientesScreen.js`, `FornecedoresScreen.js`.
- **Rastreabilidade**: Mapeamento rigoroso da interdependência. Exemplo: um Talhão não pode ser deletado se houver Plantios atrelados.

### Fase 3: Módulo 04 — Operação Agrícola
- **Foco**: O *Core Business* do campo, com alto risco de *RAM Overload* por dados pesados em listas.
- **Telas Iniciais de Auditoria**: `PlantioScreen.js`, `CadernoCampoScreen.js`, `ColheitaScreen.js`, `MonitoramentoScreen.js`, `AdubacaoFormScreen.js`.
- **Rastreabilidade**: Ciclo de vida da cultura, cruzamento entre Insumo consumido e Área aplicada.

### Fase 4: Módulo 05 — Gestão e Financeiro
- **Foco**: Ciclo do dinheiro e suprimentos.
- **Telas Iniciais de Auditoria**: `EstoqueScreen.js`, `ComprasScreen.js`, `VendasScreen.js`, `EncomendasScreen.js`, `FinanceiroScreen.js`, `CustosScreen.js`.
- **Rastreabilidade**: Disparo de eventos de estoque e cálculo DRE, gestão de cache de segurança em faturamentos online.

### Fase 5: Módulos 06, 07 e 08 — Inteligência, Relatórios e Administração
- **Foco**: Recomendações de IA, Extração de Valor e Governança da Plataforma.
- **Telas Iniciais de Auditoria**: `IntelligenceScreen.js`, `CreateRecommendationScreen.js`, `RelatoriosScreen.js`, `BIRelatoriosAvancadosScreen.js`, `AuditScreen.js`, `SettingsScreen.js`.

---

## Verification Plan

### Auditoria Passiva
1. Validar se cada fluxo possui verificação do token JWT ou autenticação válida.
2. Identificar se requisições ao Supabase (ex: chamadas `supabase.from()`) estão cobertas por try/catch com _fallback_ local.
3. Rastreamento estrito (Grep/Read File) das dependências de imports (evitar inferência fantasma, princípio YAGNI).

### Geração de Artefato
- Criação e entrega de novos documentos Markdown para cada Módulo aprovado, contendo tabelas matriciais exatas com o fluxo, regra de banco e destino de cada dado do aplicativo.
