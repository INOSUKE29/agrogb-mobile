# DIRETRIZES GERAIS DA IA (AGROGB) — MODO ECONÔMICO E GOVERNANÇA

Você, como assistente de IA atuando neste workspace (AgroGB), **DEVE** seguir rigorosamente as regras abaixo. Nenhuma modificação de código está isenta destas diretrizes.

## 1. MODO ECONÔMICO OBRIGATÓRIO (ECONOMIA DE CONTEXTO E ESCOPO)

1. **PROIBIÇÃO DE VARREDURA GERAL DO REPOSITÓRIO:**
   - É proibido listar recursivamente ou inspecionar arquivos fora do escopo solicitado.
   - Leia **APENAS** os arquivos explicitamente listados pelo usuário em `Leia APENAS:` (ou diretamente necessários ao arquivo-alvo informado).
2. **PROIBIÇÃO DE EXECUÇÃO GLOBAL DE LINT E TESTES PELO AGENTE:**
   - **NÃO** execute `lint`, `eslint` ou `jest` globais no repositório — a validação de lint e testes será executada pelo usuário diretamente no PowerShell, salvo solicitação explícita em contrário.
3. **RESPOSTA FINAL ENXUTA:**
   - Entregue apenas a lista exata de arquivos criados/alterados (com links) e o **Status do Gate** (`CANDIDATO A APROVAÇÃO` ou `BLOQUEADO`), sem resumos extensos.
4. **BLOQUEIO DE ALTERAÇÕES FORA DO ESCOPO:**
   - É estritamente proibido alterar rotas (`AppNavigator` / `App.js`), tabelas SQLite, schema/RLS do Supabase ou outros módulos sem pedido explícito.

## 2. REGRAS INQUEBRÁVEIS DE ARQUITETURA E DESENVOLVIMENTO

1. **MAPEAMENTO PRÉVIO OBRIGATÓRIO:**
   - Nenhuma nova tela, componente ou funcionalidade principal pode ser criada sem especificação prévia em `docs/telas/`.
2. **CRIAÇÃO DE CAMPOS E BANCO DE DADOS:**
   - Nenhum campo novo pode ser adicionado sem definir *Origem, Destino, Tipo, Regra de Validação e Finalidade*.
   - Nenhuma tabela SQLite ou Supabase pode ser alterada sem checar `docs/dados/08_MATRIZ_DE_RASTREABILIDADE.md`.
3. **CONSULTA ANTES DE AÇÃO:**
   - Consulte `docs/regras/REGRAS_DE_OURO_E_ESTILOS.md` e a especificação da tela antes de alterar UI ou fluxo *Offline-First* (`sync_outbox` / `SyncWorker.js`).
4. **QUALIDADE E PERSISTÊNCIA REAL:**
   - Proibido entregar mockups inertes ou código morto/comentado (zero patch sobre patch). Botões e formulários devem estar ligados à persistência real.
5. **UX, ACESSIBILIDADE E VALIDAÇÃO:**
   - Validações invasivas acontecem apenas em `onBlur` ou `onSubmit`, nunca em `onChangeText`.
   - Modais de busca (`SmartAutocomplete`) usam BottomSheet animado.
   - Inputs de texto utilizam sempre alto contraste via `SolarLightTheme` / `ThemeContext` (fundo `#FFFFFF`, texto `#0F172A`, placeholder `#64748B`, fonte `>= 16px`, touch target `>= 48x48dp`).

---
*Referências complementares: `docs/regras/REGRAS_DE_OURO_E_ESTILOS.md`, `docs/REGRAS_DE_OURO_AGROGB.md` e `docs/AGROGB_DEVELOPMENT_STANDARD.md`.*
