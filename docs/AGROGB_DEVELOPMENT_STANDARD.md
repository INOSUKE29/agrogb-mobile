# AGROGB DEVELOPMENT STANDARD (ADS)

Este documento centraliza as "Vacinas" contra erros recorrentes, consolidando o padrão obrigatório para qualquer novo desenvolvimento no AgroGB. A filosofia principal é:
> **"Nenhuma tela é criada sem arquitetura, nenhuma funcionalidade é criada sem validação, nenhum código é enviado sem checklist."**

## 1. Arquitetura de Componentes
- **Vacina:** Todo componente visual deve pertencer à biblioteca única de componentes (`components/common/`).
- **Obrigatórios:** `AgroButton`, `AgroInput`, `Card`, `Header` (ou `ScreenHeader`), etc. Nenhuma tela deve ter código de UI duplicado ad-hoc.

## 2. Responsividade Universal
- **Vacina:** Toda tela deve ser responsiva e adaptável aos breakpoints: `320px`, `360px`, `390px`, `412px`, `768px`, `1024px`, e `Desktop`.

## 3. Navegação Consistente
- **Vacina:** Toda tela deve possuir botão Voltar (`←`) operante, retornando de forma segura à tela anterior ou dashboard, usando o `ScreenHeader`. 

## 4. Agilidade de Cadastro (Seletores Inteligentes)
- **Vacina:** O componente de Seleção deve fornecer Pesquisa, Cadastro Rápido, Recentes, Favoritos e Histórico. Use o `SmartEntitySelector` para entidades conectadas.

## 5. Tema de Alto Contraste (UX)
- **Vacina:** Usar as variáveis do Design System (`DarkTheme.js` e `globalStyles.js`):
  - **Tela:** Azul escuro (`D.bg`)
  - **Cards:** Azul médio (`D.bgCard`)
  - **Inputs:** Fundo Branco (`#FFFFFF`) com texto Preto (`D.textInput`) e Placeholder Cinza.
  - **Botões:** Verde AgroGB (`D.green`).

## 6. Prevenção de Travamento de Scroll
- **Vacina:** Toda tela de formulário ou lista extensa deve estar englobada em:
  - `<SafeAreaView>`
  - `<KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>`
  - `<ScrollView showsVerticalScrollIndicator={false}>`

## 7. Integração Limpa com Supabase
- **Vacina:** Nunca usar queries Supabase direto nos arquivos de UI. Usar a arquitetura: `View -> Hook -> Service -> Repository -> Supabase` (ex: `database.js` e funções limpas).

## 8. Segurança Contra Erros Críticos (Checklist)
- **Vacina:** Validar a existência de Imports/Exports e Componentes. Rodar validação de versão e build local antes de commits.

## 9. Build e Pipeline
- **Vacina:** Checklist de pre-commit obrigatório: `npm install`, `npm run lint`, `npm run build`, `expo start (android/desktop)`. Tudo deve compilar sem tela branca.

## 10. Design System Único
- **Vacina:** Cores e componentes importados apenas do `ThemeContext.js` ou `DarkTheme.js`. Fim do uso de cores hexadecimais *hardcoded* nas telas (ex: `#000` ou `#111` soltos no arquivo).

## 11. Biblioteca Visual Única
- **Vacina:** Consolidar botões, modais, headers e listagens.

## 12. Permissões Globais (RBAC)
- **Vacina:** Acesso bloqueado por Perfil (ADM, Agrônomo, Produtor, Funcionário, Cliente). Cada tela ou módulo valida via `PermissionGuard`.

## 13. Integridade de Navegação Mobile
- **Vacina:** Centralizar navegação em `AppNavigator` e garantir validações de `ErrorBoundary`.

## 14. Validação de Formulários
- **Vacina:** Impedir datas inconsistentes ou valores negativos no front-end e no SQL. Utilizar formatação robusta e validação antes do commit (Alerts claros).

## 15. Tratamento de Exceções
- **Vacina:** Evitar erro genérico. Toda exceção deve exibir um Título, Descrição do Erro e ação ("Tentar Novamente").

## 16. Experiência de Loading (UX Fluida)
- **Vacina:** Exibir `ActivityIndicator` ou Skeleton View enquanto os dados não chegarem.

## 17. Gerenciamento Completo de Estados
- **Vacina:** Prever sempre 5 estados para cada módulo: `Loading`, `Success`, `Empty` (Zero dados), `Error`, `Offline`.

## 18. Acessibilidade Aprimorada
- **Vacina:** Tamanho de fonte mínima (16px para labels/inputs), área de toque touch target (48x48) e contraste seguro.

## 19. Qualidade Mínima de Módulos (MVP)
- **Vacina:** Nenhum módulo deve ir ao ar sem ciclo completo (Listar, Criar, Editar, Excluir) e tratamento dos 5 estados (Loading, Error, Empty, Success, Offline).

## 20. Checklist de Padronização AgroGB
- **Vacina:** Revisar `Arquitetura`, `Banco`, `Navegação`, etc., antes de escrever código.

## 21. Imunidade de Bundler e Ocultação para MVP (Regra de Ouro 14)
- **Vacina:** É terminantemente proibido deletar código para gerar um MVP, a regra é ocultar na UI. Além disso, é proibido usar comentários React (`{/* */}`) para ocultar grandes blocos lógicos na tela, pois aninhamentos de chaves quebram o AST Parser do Metro Bundler no Android. Para ocultar funcionalidades no MVP, envolva-as com renderização condicional inalcançável: `{false && ( <Componente /> )}`.

## 22. Injeção Segura de Rotas (Prevenção de Duplicatas)
- **Vacina:** Nenhuma rota nova deve ser injetada no `AppNavigator` sem pesquisar se o nome exato já existe. Telas duplicadas no React Navigation causam "Crash on Launch" absoluto. Em frentes de batalha longas, delegue sub-rotas a seus próprios navegadores (`AgronomistNavigator`) em vez de inflar o `App.js` principal.

## 23. Coerência de Relacionamentos no MVP (Pais e Filhos)
- **Vacina:** Ao ocultar funcionalidades para gerar um MVP enxuto, é proibido ocultar módulos "Pai" (ex: Clientes, Estoque) se módulos "Filhos" (ex: Vendas, Encomendas) continuarem ativos na UI. Todo ciclo lógico de negócio deve estar 100% testado na ponta. Se há um cadastro que depende de uma Foreign Key, a tela de gestão dessa chave deve estar operante.

---
*Este artefato serve como fonte da verdade. Todos os próximos componentes desenvolvidos pela equipe ou pelas IAs devem passar por estes critérios.*
