# MÓDULO 01 - ENTRADA E IDENTIDADE

Este módulo descreve o fluxo de entrada do usuário no aplicativo, englobando autenticação, seleção de perfis e sincronização inicial.

## 1. TELA: `LoginScreen.js` (T01)

### 1.1. Objetivo Funcional
Autenticar o usuário no sistema e definir a sessão local e online (via Supabase).
- **Gatilho de Origem:** Abertura do App (via `App.js` -> `AppNavigator.js`).
- **Permissão Mínima:** Nenhuma (Acesso Público).

### 1.2. Comportamento de Tela e Gestos
- **Toque Simples (Tap):** Inputs de E-mail e Senha; botão "Entrar"; botão "Criar Conta"; botão "Recuperar Senha".
- **Voltar (Hardware):** Sai do aplicativo (se na raiz).

### 1.3. Dados de Entrada (Mapeamento de Validação)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Email** | E-mail | **Apenas se** o e-mail estiver cadastrado na base Supabase, o usuário pode prosseguir. | Remover espaços em branco iniciais/finais (trim). Validar regex padrão de e-mail. | No *submit* (ao clicar em "Entrar"). | "O e-mail digitado não é válido. Verifique se possui o formato correto (ex: nome@dominio.com)." |
| **Senha** | Alfanumérico (Oculto) | A senha **deve** garantir aspectos de confidencialidade e corresponder ao hash salvo no servidor. | Sanitizar tentativas de injeção. Verificar mínimo de 6 caracteres. | No *submit* (ao clicar em "Entrar"). | "A senha deve ter no mínimo 6 caracteres." |

### 1.4. Ciclo de Vida e Persistência
- **Step 1:** Validação Client-Side no Submit.
- **Step 2:** Chamada via `supabase.auth.signInWithPassword()`.
- **Step 3:** (Se Sucesso) Dispara `AsyncStorage.setItem('userSession')` ou atualiza Context API.
- **Step 4:** Redirecionamento para a Home (Dashboard) ou para a tela de Seleção de Perfil.

### 1.5. Rastreabilidade de Resultados
- **Qual tela exibirá o dado?** Nenhuma (A senha nunca é exibida; o E-mail pode aparecer no `PerfilScreen`).
- **Qual módulo consumirá o dado?** Todos os módulos. O ID do usuário logado vincula as inserções no banco local e os uploads (`auth.uid()`).
- **Impacto em Dashboards:** Define o nível de permissão visual do Dashboard.

---

## 2. TELA: `SplashScreen.js` (T02)

### 2.1. Objetivo Funcional
Apresentar a marca enquanto verifica se existe uma sessão salva e inicializa os bancos locais (SQLite).
- **Gatilho de Origem:** Lançamento do App.
- **Permissão Mínima:** Nenhuma.

### 2.2. Comportamento de Tela e Gestos
- Tela passiva. Sem interação do usuário.

### 2.3. Dados de Entrada
- N/A

### 2.4. Ciclo de Vida e Persistência
- **Step 1:** Verifica `AsyncStorage` (tem token/sessão?).
- **Step 2:** Executa Migrations do SQLite (se necessário).
- **Step 3:** Se logado, redireciona para `BottomTabNavigator`. Se deslogado, para `LoginScreen`.

### 2.5. Rastreabilidade de Resultados
- Previne que usuários não autenticados acessem as rotas protegidas do sistema.
