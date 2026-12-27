# 07 — Especificação: Onda 1 Mobile (Autenticação e Configuração de Tema)

> **Status:** Implementação Onda 1 — Mobile (`01_PRODUCAO/apps/mobile`)
> **Origem Visual:** Exportação Google Stitch (`pacote-mobile/` e `pacote-mobile-dark/`)
> **Persistência:** Supabase Auth + SQLite local (`app_settings.theme_mode` / `usuarios`) + `AsyncStorage` (sem alteração de schema/migrations nesta onda)

---

## 1. Inventário de Telas e Rotas

| Tela Stitch | Componente React Native | Rota (`App.js` / `RootNavigator.js`) | Proteção |
|---|---|---|---|
| `LoginAgrogb` / `MobileDarkLoginAgrogb` | `src/screens/LoginScreen.js` | `Login` | Pública |
| `CadastroUsuario` / `MobileDarkCadastroUsuario` | `src/screens/RegisterScreen.js` | `Register` | Pública |
| `RecuperacaoSenha` / `MobileDarkRecuperacaoSenha` | `src/screens/ForgotPasswordScreen.js` | `ForgotPassword` | Pública |
| `ConfiguracaoTemaMobile` | `src/screens/ThemeSettingsScreen.js` | `ThemeSettings` | Autenticada |

---

## 2. Matriz de Campos

### 2.1 Cadastro (`RegisterScreen.js`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| Perfil pretendido (`Produtor` / `Agrônomo`) | Usuário | `auth.signUp` `options.data.role_intent` | `'AGRICULTOR' \| 'AGRONOMO'` | Obrigatório (padrão `AGRICULTOR`) | Pré-selecionar intenção no Onboarding (`role` permanece `'PENDENTE'` até conclusão segura) |
| Nome completo | Usuário | `options.data.nome_completo` + SQLite `usuarios.nome_completo` | `text` (MAIÚSCULAS) | Opcional no cadastro expresso | Identificação inicial |
| Registro CREA / UF *(se Agrônomo)* | Usuário | `options.data.crea_informado` | `text` | Opcional no cadastro expresso | Pré-preencher no Onboarding |
| E-mail | Usuário | `auth.signUp` + SQLite `usuarios.email` | `email` | Obrigatório; formato válido | Login e recuperação |
| Senha | Usuário | `auth.signUp` | `password` | Obrigatório; força e mín. 8 caracteres | Credencial |
| Confirmar senha | Usuário | Validação local | `password` | Igual à senha | Evitar erro de digitação |
| Aceite Termos / Privacidade | Usuário | `terms_accepted_at`, `privacy_accepted_at`, `terms_version` | `boolean` | Obrigatório | Conformidade LGPD |

### 2.2 Recuperação de Senha (`ForgotPasswordScreen.js`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| E-mail cadastrado | Usuário | `AuthService.requestPasswordReset` | `email` | Obrigatório; formato válido | Envio de código/link de recuperação |

> **LGPD Art. 6º e Art. 46:** Recuperação **estritamente por e-mail** (sem CPF/telefone/WhatsApp) e resposta neutra impedindo enumeração de contas.

### 2.3 Aparência e Tema (`ThemeSettingsScreen.js`)
| Preferência | Destino | Valores | Padrão |
|---|---|---|---|
| Modo de exibição | SQLite `app_settings.theme_mode` | `'light' \| 'solar' \| 'dark' \| 'system'` | `'light'` |
| Cor de destaque | `AsyncStorage['@agrogb_accent_color']` | `'green' \| 'emerald' \| 'amber' \| 'sky'` | `'green'` |
| Destaque nas caixas de texto | `AsyncStorage['@agrogb_input_highlight']` | `'true' \| 'false'` | `'true'` |
| Tamanho da fonte | `AsyncStorage['@agrogb_font_scale']` | `'compact' \| 'normal' \| 'large' \| 'xlarge'` | `'normal'` |

---

## 3. Regras Inquebráveis

1. **Invariante `INPUT_HIGH_CONTRAST_LOCK`:** caixas de texto mantêm fundo `#FFFFFF`, texto `#0F172A`, placeholder `#64748B`, fonte `>= 16px` e touch target `>= 48x48dp` em todos os temas.
2. **Validações não invasivas:** apenas em `onBlur` ou `onSubmit`.
3. **Preservação de `testID`s:** todos os `testID`s existentes em `LoginScreen.js` permanecem inalterados.
4. **Botão rápido Claro/Escuro:** disponível em `Login`, `Register` e `ForgotPassword`.
