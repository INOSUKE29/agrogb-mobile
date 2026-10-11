# Relatório de Auditoria Extraordinária - AgroGB Mobile (CRÍTICA)

Este documento atua como o Plano de Implementação definitivo para resolver os problemas catastróficos encontrados na arquitetura base do aplicativo. Nenhuma feature nova será construída até que estes pontos sejam extirpados.

## User Review Required
> [!CAUTION]
> **Aprovação Necessária:** As correções abaixo envolvem **Destruição de Caches**, **Limpeza Nuclear de AsyncStorage/SecureStore** e **Alterações de Cores Globais**. O usuário precisará relogar após esta atualização. Por favor, aprove este plano para iniciarmos as correções.

---

## 1. AUTENTICAÇÃO E CACHE (Sessões Zumbi)

### 🔴 Problema
Aplicativo recém-instalado (ou após limpar dados) entra diretamente no Dashboard sem solicitar login.

### 🔍 Causa Raiz
1. **Android Auto Backup / iCloud Keychain:** Por padrão, sistemas operacionais modernos fazem backup silencioso do `AsyncStorage` (SharedPreferences) e `SecureStore` na nuvem do usuário. Ao reinstalar o app, o SO injeta os dados antigos *antes* mesmo do App abrir.
2. **Confiança Cega no AsyncStorage:** O `AuthContext.js` na função `loadSession()` lê o `user_session` e autentica o usuário sem fazer uma validação de expiração do Token JWT com o servidor Supabase.

### 🛠️ Solução (Correção Definitiva)
*   **Desativar Auto Backup:** Injetar `"allowBackup": false` no `app.json` (seção Android/iOS).
*   **Validação JWT:** O `loadSession` deverá chamar `supabase.auth.getUser()`. Se o token remoto for inválido, o sistema fará a "Limpeza Nuclear" do AsyncStorage e expulsará o usuário para a `LoginScreen`.
*   **Centralização:** Apenas o `AuthService.js` terá permissão para invocar `AsyncStorage.setItem`.

---

## 2. BIOMETRIA (Falsos Positivos e Falha de Leitura)

### 🔴 Problema
Biometria é cadastrada com sucesso, mas ao fechar e abrir o App, o sistema diz "Biometria não cadastrada".

### 🔍 Causa Raiz
1. **Corrupção Preventiva Involuntária:** No `LoginScreen.js`, a função `initApp()` e `handleBiometricLogin` possuem um bloco `catch` que detecta qualquer lentidão ou erro de descriptografia do `SecureStore` (ex: Keychain demorando para responder) e, por precaução, executa um `deleteItemAsync(BIO_KEY)`. Ele está apagando a própria chave prematuramente!
2. **Opções de Acessibilidade Ausentes:** O `SecureStore.setItemAsync` está sendo chamado sem os parâmetros de segurança (`keychainAccessible`), fazendo com que o OS descarte a chave ao fechar o App.

### 🛠️ Solução (Correção Definitiva)
*   Remover a "Limpeza Nuclear Prematura" nos blocos `catch` da Biometria.
*   Passar configurações explícitas no `setItemAsync` para garantir persistência.

---

## 3, 4, 5 e 6. RENDERIZAÇÃO, DESIGN SYSTEM E TEXTOS INVISÍVEIS

### 🔴 Problema
Telas do Menu Lateral, Dashboard, Cards e Acesso Rápido renderizam os fundos e ícones, mas **todos os textos somem**.

### 🔍 Causa Raiz
**Conflito de Herança no ThemeContext (Contraste Zero).**
O arquivo `ThemeContext.js` faz um `merge` entre o `themeDark.js` e o `styles/theme.js` (legado).
O tema escuro aplica um fundo Azul-Preto (`#0F172A`). No entanto, o `themeDark.js` esqueceu de sobrescrever as propriedades legadas `text` e `textDark`. Como resultado, os textos nessas telas estão usando a cor legada (`#1F2937` - Cinza Escuro).
**Cinza escuro sobre Fundo escuro = Textos invisíveis!**

### 🛠️ Solução (Correção Definitiva)
*   Injetar imediatamente no `themeDark.js`:
    *   `text: '#F8FAFC'` (Branco Gelo)
    *   `textMuted: '#94A3B8'` (Cinza Suave)
    *   `textDark: '#FFFFFF'`

---

## 7 e 8. AUDITORIA DE ESTADO GLOBAL

### 🔍 Causa Raiz
Falta de um "Source of Truth" (Fonte da Verdade). O `App.js`, o `LoginScreen.js` e o `AuthContext.js` estão todos tomando decisões paralelas.

### 🛠️ Solução (Correção Definitiva)
Reverteremos à arquitetura de ouro (Commit `12d0d4de7`), onde:
1. O Boot do App chama o `AuthContext`.
2. O `AuthContext` bloqueia a tela na Splash.
3. Verifica Token.
4. Só libera o `NavigationContainer` quando tiver certeza matemática do estado (Logado ou Deslogado).

---

## 9. LOGS TEMPORÁRIOS

*   Será injetado um sistema de console robusto: `[AGROGB BOOT]`, `[AGROGB AUTH]`, `[AGROGB BIO]`, para garantir rastreabilidade no Metro Bundler.

---

## PLANO DE AÇÃO EM ORDEM DE PRIORIDADE (Execução Imediata)

1.  **[UI/Renderização]** Corrigir o `themeDark.js` para ressuscitar todos os textos invisíveis do App (Menu Lateral, Dashboard, Cards).
2.  **[Autenticação/Cache]** Refatorar `AuthContext.js` para exigir checagem rígida do JWT (impedir bypass zombie).
3.  **[Segurança]** Atualizar `app.json` desativando `allowBackup`.
4.  **[Biometria]** Consertar o `SecureStore` no `LoginScreen.js` removendo a deleção prematura.
5.  **[Arquitetura]** Injetar Logs temporários de ciclo de vida.
