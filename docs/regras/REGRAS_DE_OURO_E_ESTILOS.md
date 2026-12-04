# REGRAS DE OURO E PADRÕES DE UX/UI DO AGROGB

Este documento consolida os invariantes obrigatórios de design, experiência do usuário (UX), arquitetura offline-first, segurança e formulários que TODOS os desenvolvedores e IAs devem respeitar no AgroGB.

---

## 1. DESIGN, TEMA E LEITURA SOB SOL FORTE

- **Tema Oficial:** Utilizar exclusivamente `SolarLightTheme` via `ThemeContext` (`apps/mobile/src/theme/ThemeContext.js`).
- **Zero Hex Hardcoded:** É proibido usar cores hexadecimais fixas soltas nas telas; todos os tokens vêm de `colors`, `metrics`, `inputs` e `touchTarget` do `ThemeContext`.
- **Contraste de Campo:** Cabeçalhos/Hero em verde-floresta (`#166534 -> #114226 -> #0D1B14`), corpo `#F8FAFC`, cards `#FFFFFF` com borda `#E2E8F0`, ações `#15803D`, destaque/sync `#22C55E`, texto `#0F172A` / `#475569`.
- **Rolagem e Navegação Mobile:** O cabeçalho superior **rola junto** com o conteúdo (`ScrollView`) para preservar área útil; apenas a barra inferior (`BottomDock`) permanece fixa.
- **Acessibilidade:** Fonte mínima `16px` em labels/inputs e área de toque mínima `48x48dp`.
- **Modais e BottomSheets:** Buscas e seletores (`SmartAutocomplete`) devem usar gavetas inferiores animadas (BottomSheet) com gesto de fechamento.

---

## 2. ESTADOS OBRIGATÓRIOS DE TELA (5 ESTADOS)

Toda tela e módulo deve contemplar explicitamente os **5 estados**:
1. **`Loading`:** `ActivityIndicator` ou Skeleton de alto contraste (bloqueando duplo clique no submit).
2. **`Success`:** Dados reais carregados do SQLite local / serviço.
3. **`Empty`:** Estado vazio claro com CTA orientativo, sem números fictícios.
4. **`Error` Acionável:** Título + Problema + Solução + ação de recuperação (proibido `"Erro ao salvar"` ou `"Erro desconhecido"`).
5. **`Offline`:** Operação funcional lendo/gravando localmente e exibindo status da fila de sincronização sem bloquear a UI.

---

## 3. ARQUITETURA, OFFLINE-FIRST E DADOS

- **Offline-First Unificado:** Mutações sincronizáveis seguem `SQLite local + sync_outbox -> SyncWorker.js -> Supabase`. Nenhuma tela cria loop de sincronização paralelo.
- **Soft-Delete:** Entidades sincronizáveis usam deleção lógica (`is_deleted = true` booleano nos contratos suportados / `is_deleted = 1` legado mapeado no `SyncWorker.js`), sem `DELETE` físico operacional.
- **Zero Queries Diretas do Supabase na Tela:** A UI não consulta o Supabase diretamente; utilizar a camada de serviços/repositórios (`View -> Hook -> Service -> Repository/Database`).
- **Imutabilidade de Escopo:** Não alterar tabelas SQLite, schema Supabase nem rotas em `App.js` / `AppNavigator` sem solicitação explícita.

---

## 4. PERMISSÕES (RBAC) E DOMÍNIOS PROTEGIDOS

- **Separação de Papéis:** Respeitar rigorosamente os perfis `PRODUTOR` (`CLIENTE`/`AGRICULTOR`), `AGRONOMO` e `ADM` via `PermissionService` / `PermissionGuard`, mantendo sigilo financeiro estrito (perfil `AGRONOMO` nunca acessa dados financeiros do produtor) e autoridade final no JWT + RLS do Supabase.
- **Módulos e Categorias Protegidas:** Preservar integralmente as categorias ativas `BIOESTIMULANTES`, `NUTRICAO_MINERAL` e `SAUDE_ANIMAL`.

---

## 5. FORMULÁRIOS RURAIS E VALIDAÇÃO

1. **Gatilho de Validação:** Validações invasivas ocorrem exclusivamente em `onBlur` ou `onSubmit`, **nunca** em `onChangeText`.
2. **Sanitização e Padronização:** Aplicar `.trim()` nas entradas de texto; converter automaticamente para **MAIÚSCULAS** nos campos textuais aplicáveis; substituir vírgula por ponto antes de parsear valores numéricos/monetários.
3. **Máscaras Brasileiras Padrão:** Aplicar máscaras de `CPF`, `CNPJ`, `telefone` e `CEP`.
4. **Endereço Condicional:** Exibir campos condicionais adequados para endereço **urbano** vs. **rural**.
5. **Inputs de Alto Contraste:** Todo `<TextInput>` (incluindo busca em modais/tema escuro) mantém fundo `#FFFFFF`, texto `#0F172A` e placeholder `#64748B`.
