# T01 — LOGIN (`LoginScreen`)

- **ID da Tela:** `T01_LOGIN`
- **Arquivo Alvo:** `apps/mobile/src/screens/LoginScreen.js`
- **Referência de Módulo:** `docs/modulos/01_MODULO_ENTRADA_E_IDENTIDADE.md`
- **Mockup Oficial Aprovado:** `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/htmls/01-login.html` e `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/imagens/01-login.png`

---

## 1. Governança e Rastreabilidade de Estado (Regra 02 e Regra 03)

- **ESTADO ATUAL (`[CONFIRMADO-CÓDIGO]`):**
  - `LoginScreen.js` implementa o layout estilo **App de Banco de Alto Contraste para Campo** consumindo `SolarLightTheme` via `src/theme/ThemeContext.js` (zero cores hexadecimais hardcoded na tela).
  - Estrutura `<SafeAreaView>` -> `<KeyboardAvoidingView>` -> `<ScrollView showsVerticalScrollIndicator={false}>`, topo em `colors.loginBg` com a logo oficial transparente (`assets/logo_agrogb_oficial.png`) sem repetição textual de `"AgroGB"`, card em `colors.surface`, validação não invasiva apenas em `onBlur`/`onSubmit`, trava síncrona contra duplo clique, selo de confiança offline-first e rodapé `"Gestão inteligente para o campo"` + `"v1.0.0 Beta"`.
  - Autenticação online via `AuthService.loginWithEmail` (`supabase.auth.signInWithPassword`), gravando `senha = NULL` na tabela local `usuarios` (cache operacional) e sessão JWT no `SecureStore`, com desbloqueio biométrico opcional via `LocalAuthentication` + `SecureStore` (`agrogb_biometric_credentials` contendo apenas `{ uuid }`).
- **HISTÓRICO:**
  - Layout anterior utilizava `ImageBackground` (`farm_bg.png`) com `BlurView` escuro, repetição textual do nome da marca e modal de diagnóstico por 4 toques no rodapé — substituído integralmente sem código morto (Regra 04).
  - Sprint Zero removeu autenticação offline por hash bcrypt local e credenciais administrativas fixas (Master Key), consolidando autoridade exclusiva no JWT do Supabase (`docs/ARQUITETURA_CONFIANCA_OFFLINE_AGROGB.md`).
- **FUTURO:**
  - Suporte opcional a SSO corporativo para cooperativas sem alterar a autoridade do JWT no `SecureStore`.

---

## 2. Objetivo Funcional, Origem e Destino (Regra 37)

- **Objetivo:** Autenticar o usuário junto ao Supabase Auth com máxima legibilidade em ambiente externo (sol forte), inicializar a sessão segura baseada em JWT e encaminhar o usuário ao ambiente correspondente à sua `role`.
- **Gatilhos de Origem:**
  - Inicialização do app sem sessão JWT válida ou após expiração do TTL offline (`App.js` -> Stack de Autenticação -> rota `Login`).
  - Encerramento explícito de sessão (`logout()` via Menu Lateral / Configurações).
- **Destinos de Navegação:**
  - `SessionRouter` -> `Dashboard` (`HomeScreen` -> `HomeAgricultorScreen` para `CLIENTE`/`AGRICULTOR`, `HomeAgronomoScreen` para `AGRONOMO`) `[CONFIRMADO-CÓDIGO]`.
  - `SessionRouter` -> `AdminSelector` (para `ADMIN`/`ADM` com `FASE_2_AGRONOMO_E_GESTAO` ativo) `[CONFIRMADO-CÓDIGO]`.
  - `SessionRouter` -> `OnboardingProfile` (quando `role === 'PENDENTE'` ou `'PENDENTE_AGRONOMO'`) `[CONFIRMADO-CÓDIGO]`.
  - `Register` (botão secundário `"Criar conta"`).
  - `ForgotPassword` (link `"Esqueci minha senha"`).

---

## 3. Layout Visual (ASCII) e Elementos de UI

```text
+--------------------------------------------------+
| [StatusBar: light-content sobre #0D1B14]         |
|                                                  |
|            ( Arte linear sutil #22C55E )         |
|           +--------------------------+           |
|           |   [ LOGO OFICIAL AGROGB ]|           |
|           |  (contém nome e slogan;  |           |
|           |   sem texto JSX extra)   |           |
|           +--------------------------+           |
|                                                  |
|  +--------------------------------------------+  |
|  | Card Alto Contraste (#FFFFFF / r=26)       |  |
|  |                                            |  |
|  | Bem-vindo de volta!            (#0F172A)   |  |
|  | Faça login para continuar      (#475569)   |  |
|  |                                            |  |
|  | E-mail                         (#0F172A)   |  |
|  | [ ✉  seu@email.com                     ]   |  |
|  |                                            |  |
|  | Senha                          (#0F172A)   |  |
|  | [ 🔒 Digite sua senha              👁  ]   |  |
|  |                                            |  |
|  | [✓] Lembrar acesso    Esqueci minha senha  |  |
|  |                                            |  |
|  | [          Entrar (#15803D)            ]   |  |
|  |                                            |  |
|  | ---------------   ou   ---------------     |  |
|  |                                            |  |
|  | [       Criar conta (#FFFFFF)          ]   |  |
|  | [   Entrar com Biometria (se ativo)    ]   |  |
|  |                                            |  |
|  | +----------------------------------------+ |  |
|  | | 🛡 Seus dados ficam salvos offline e   | |  |
|  | |    sincronizam com segurança (#ECFDF5) | |  |
|  | +----------------------------------------+ |  |
|  +--------------------------------------------+  |
|                                                  |
|         Gestão inteligente para o campo          |
|                   v1.0.0 Beta                    |
+--------------------------------------------------+
```

### Elementos e Tokens Obrigatórios (Sem Hex Hardcoded na Tela)
1. **Topo / Fundo da Tela:** Verde-floresta escuro (`colors.loginBg` / `colors.heroEnd` = `#0D1B14`) com linhas topográficas vetoriais sutis (`colors.accent` = `#22C55E`, opacidade `0.14`).
2. **Logo Oficial Centralizada:** Ativo oficial aprovado com fundo transparente, exibido isoladamente no topo sem duplicar `<Text>AgroGB</Text>` ou slogan acima do card.
3. **Card Principal:** Superfície `colors.surface` (`#FFFFFF`), borda `colors.border` (`#E2E8F0`), `borderRadius: 26`, sombra suave de elevação.
4. **Inputs (`AgroInput`):**
   - Fundo `colors.inputBg` (`#FFFFFF`), texto `colors.inputText` (`#0F172A`), placeholder `colors.placeholder` (`#64748B`), borda `colors.inputBorder` (`#CBD5E1`) e foco em `colors.primary` (`#15803D`).
   - Fonte `>= 16px` e área de toque mínima `>= 48x48dp` (ADS #18).
   - Ícones vetoriais limpos (`Ionicons`: `mail-outline` e `lock-closed-outline`) e botão toggle de visibilidade de senha (`eye-outline` / `eye-off-outline`) com `hitSlop` e alvo `>= 48x48dp`.
5. **Botão Primário ("Entrar"):** Fundo `colors.primary` (`#15803D`), texto `colors.textOnPrimary` (`#FFFFFF`), altura mínima `52dp` (`>= 48dp`), travamento contra duplo toque durante `loading`.
6. **Botão Secundário ("Criar conta"):** Fundo `colors.surface` (`#FFFFFF`), borda `1.5px` e texto em `colors.textPrimary` (`#0F172A`), altura mínima `48dp`.
7. **Desbloqueio Biométrico (Condicional):** Exibido apenas quando `LocalAuthentication` indicar hardware + biometria cadastrada e existir chave vinculada no `SecureStore`.
8. **Selo de Confiança Offline-First:** Container em `colors.trustBg` (`#ECFDF5`), borda `colors.trustBorder` (`#A7F3D0`), ícone vetorial `shield-checkmark-outline` em `colors.primary` (`#15803D`) e texto em `colors.trustText` (`#065F46`).
9. **Rodapé Institucional:** Slogan `"Gestão inteligente para o campo"` (`colors.footerTagline` / `#CBD5E1`) e versão `"v1.0.0 Beta"` (`APP_VERSION` / `colors.textSecondary` `#64748B`).

---

## 4. Comportamento, Gestos e Prevenção de Travamento de Scroll

- **Estrutura de Container (ADS #6):** `<SafeAreaView>` -> `<KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined}>` -> `<ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>`.
- **Gestos Permitidos:**
  - Toque simples (Tap) em campos, toggle de visualização de senha, checkbox `"Lembrar acesso"`, links `"Esqueci minha senha"`, botões `"Entrar"`, `"Criar conta"` e `"Entrar com Biometria"`.
  - Botão físico Voltar (Android): encerra ou minimiza o app quando na raiz não autenticada.
  - **Proibido:** Toques múltiplos secretos na logo ou no rodapé (Regra 06 e Regra 33).

---

## 5. Matriz de Campos, Linhagem e Validação (Regras 38 e Estilo #3)

> **Regra Imutável de UX:** Nenhuma validação invasiva, alerta ou mensagem de erro ocorre em `onChangeText`. Toda validação acontece exclusivamente em `onBlur` (feedback inline por campo) e `onSubmit` (bloqueio antes da chamada de rede).

| Campo | Estado Local | Origem -> Destino (Linhagem) | Tipo / Teclado | Sanitização Técnica | Regra de Validação (`onBlur` / `onSubmit`) | Mensagem Acionável |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **E-mail** | `email` | Input -> `supabase.auth.signInWithPassword` -> JWT (`SecureStore`) -> cache `usuarios.email` (SQLite) | `email-address`, `autoCapitalize="none"` | `.trim().toLowerCase()` | Obrigatório; formato de e-mail válido (`/^[^\s@]+@[^\s@]+\.[^\s@]+$/`) ou identificador suportado pelo `AuthService`. | `"Informe um e-mail válido no formato nome@dominio.com para continuar."` |
| **Senha** | `senha` | Input (memória volátil) -> `supabase.auth.signInWithPassword` -> **Descartada** (NUNCA persistida localmente) | `default` + `secureTextEntry` | `.trim()` | Obrigatória; mínimo de 6 caracteres. | `"Digite sua senha com pelo menos 6 caracteres."` |
| **Lembrar acesso** | `lembrarAcesso` | Switch/Checkbox -> habilita oferta/manutenção de sessão no `SecureStore` respeitando TTL por perfil | `boolean` | Booleano estrito | Opcional (`true` por padrão). | N/A |

---

## 6. Segurança, Persistência, Offline e Sync (Regras 05 a 11)

1. **Zero Senha Local (Regra 07):** A coluna `usuarios.senha` no SQLite permanece estritamente `NULL`. É proibido gravar senha ou hash em `SQLite`, `AsyncStorage` ou `SecureStore`.
2. **Autoridade Exclusiva no JWT (Regras 05 e 09):**
   - O token de sessão do Supabase é salvo exclusivamente no cofre criptografado do SO (`expo-secure-store`).
   - O registro em `AsyncStorage` (`user_session`) e na tabela `usuarios` do SQLite atua apenas como cache visual/operacional e nunca confere privilégios.
   - O papel (`role`) é extraído das claims assinadas do JWT (`app_metadata.role` / `user_metadata.role`).
3. **Biometria como Desbloqueio (Regra 08):**
   - A biometria apenas autoriza a leitura da sessão previamente autenticada no `SecureStore` e delega ao `AuthContext.loadSession()` a validação do TTL offline (`7 dias` Produtor/Cliente, `48 horas` Agrônomo, `0 horas` Admin).
4. **Zero Backdoors (Regra 06):** Proibido login mestre, credencial hardcoded ou bypass local.
5. **Sync:** A tela de Login não enfileira mutações na `sync_outbox`; o sincronismo operacional inicia-se após autenticação válida via `AutoSyncService` / `SyncWorker`.

---

## 7. Gerenciamento dos 5 Estados Obrigatórios (ADS #17)

1. **`Empty` (Inicial):** Campos E-mail e Senha vazios, sem mensagens de erro visíveis, botão `"Entrar"` habilitado e selo de confiança offline-first visível.
2. **`Loading`:** Botão `"Entrar"` exibe `ActivityIndicator` com rótulo de progresso (`"Validando acesso..."`), desabilitando `onPress` em todos os botões de ação para impedir duplo submit.
3. **`Success`:** Sessão JWT gravada no `SecureStore`, cache visual atualizado e transição imediata para `SessionRouter` sem flash de erro.
4. **`Error`:** Falha de credenciais ou timeout de 15s exibe feedback acionável com título claro, causa traduzida (`translateAuthError`) e ação de recuperação (`"Tentar novamente"` ou `"Esqueci minha senha"`).
5. **`Offline`:**
   - Caso exista sessão JWT válida dentro do TTL offline, o `AuthContext` restaura o acesso automaticamente (ou via desbloqueio biométrico) sem exigir nova digitação de senha.
   - Caso não exista sessão válida e o aparelho esteja sem rede no `onSubmit`, exibe aviso claro: `"Sem conexão com a internet. O primeiro login com senha exige rede; após entrar, seus dados funcionarão offline."`

---

## 8. Permissões (RBAC) e Dependências

- **Permissão de Acesso:** Pública (usuários não autenticados).
- **Dependências Diretas:**
  - `src/theme/ThemeContext.js` (`useTheme` — tokens `SolarLightTheme`)
  - `src/context/AuthContext.js` (`login`, `loadSession`)
  - `src/services/authService.js` (`AuthService.loginWithEmail`)
  - `src/components/common/AgroInput.js` e `src/components/common/AgroButton.js`
  - `expo-secure-store`, `expo-local-authentication`
