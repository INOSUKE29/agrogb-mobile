# 06 — Especificação: Onda 1 Desktop (Autenticação, Seletor de Portais e Tema)

> **Status:** Implementação Onda 1 — Desktop (`01_PRODUCAO/apps/desktop`)
> **Origem Visual:** Exportação Google Stitch (`02_DESIGN_ARQUIVO/STITCH_TELAS_EXPORTADAS/pacote-desktop/` e `pacote-desktop-light/`)
> **Banco / Backend:** Supabase Auth + tabelas existentes `profiles` e `clientes` (sem alteração de schema/SQLite nesta onda)

---

## 1. Inventário de Telas e Rotas (`HashRouter`)

| Tela Stitch | Componente React | Rota | Proteção |
|---|---|---|---|
| `DesktopAuthLogin` | `src/screens/Auth/LoginScreen.tsx` | `/` | Pública |
| `DesktopAuthCriarConta` | `src/screens/Auth/RegisterScreen.tsx` | `/criar-conta` | Pública |
| `DesktopAuthRecuperarSenha` | `src/screens/Auth/ForgotPasswordScreen.tsx` | `/recuperar-senha` | Pública (Etapa 2 aceita OTP ou sessão `PASSWORD_RECOVERY`) |
| `DesktopSeletorPortais` | `src/screens/Auth/PortalSelectorScreen.tsx` | `/portais` *(e embutida no `DashboardLayout`)* | `ProtectedRoute` (RBAC real) |
| `DesktopConfiguracaoTema` | `src/components/theme/ThemeAppearancePanel.tsx` + `src/screens/Dashboard/ThemeSettingsScreen.tsx` | `/dashboard/aparencia` *(e aba Aparência em `/dashboard/configuracoes`)* | `ProtectedRoute` |

---

## 2. Matriz de Campos (Origem, Destino, Tipo, Validação e Finalidade)

### 2.1 Login (`/`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| E-mail | Usuário / `localStorage['agrogb_remembered_email']` | `supabase.auth.signInWithPassword` | `email` | Obrigatório; `isValidEmail` | Identificação do usuário |
| Senha | Usuário | `supabase.auth.signInWithPassword` | `password` | Obrigatório | Autenticação |
| Manter conectado | Usuário | `localStorage['agrogb_remembered_email']` | `boolean` | — | Lembrar e-mail neste computador |

**Redirecionamento pós-login:**
- `ADMIN` ou perfil duplo verificado (`is_producer && is_agronomist && crea_status ∈ {SELF_DECLARED, VERIFIED}`) → `/portais`
- Demais perfis autorizados → `/dashboard`

### 2.2 Criar Conta (`/criar-conta`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| Tipo de perfil | Usuário | `user_metadata.role`, `profiles.role`, `is_producer`, `is_agronomist` | `'AGRICULTOR' \| 'AGRONOMO'` | Obrigatório | Definir portal e regras RBAC |
| Nome completo | Usuário | `user_metadata.nome_completo`, `profiles.nome_completo`, `profiles.full_name`, `clientes.nome` | `text` (MAIÚSCULAS) | Obrigatório; mín. 3 letras | Identificação |
| E-mail profissional | Usuário | `auth.signUp`, `profiles.email`, `clientes.email` | `email` | Obrigatório; `isValidEmail` | Login e recuperação |
| CPF ou CNPJ *(Produtor)* | Usuário | `profiles.cpf_cnpj` | `text` (máscara) | Opcional; `isValidCpfCnpj` se preenchido | Documento fiscal |
| Registro CREA / UF *(Agrônomo)* | Usuário | `profiles.crea_numero`, `profiles.crea_uf`, `profiles.crea_status` | `text` (`splitLegacyCrea`) | Opcional; `validateCrea` se preenchido | Registro profissional (autodeclarado) |
| Telefone / WhatsApp | Usuário | `user_metadata.telefone`, `profiles.telefone` | `tel` (máscara) | Opcional; `isValidPhone` se preenchido | Contato |
| Nome da fazenda / Consultoria | Usuário | `profiles.propriedade_nome` | `text` (MAIÚSCULAS) | Opcional | Identificação da operação |
| Município / UF | Usuário | `profiles.cidade`, `profiles.uf` | `text` (`splitLegacyCityUf`) | Opcional; `validateCityAndUf` se preenchido | Localização |
| Senha | Usuário | `auth.signUp` | `password` | Obrigatório; mín. 8 caracteres | Credencial |
| Confirmar senha | Usuário | Validação local | `password` | Igual à senha | Evitar erro de digitação |
| Aceite de Termos/Privacidade | Usuário | Validação local | `boolean` | Obrigatório | Conformidade LGPD |

### 2.3 Recuperar Senha (`/recuperar-senha`)
| Campo | Etapa | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|---|
| E-mail cadastrado | 1 | Usuário / `location.state.email` | `supabase.auth.resetPasswordForEmail` | `email` | Obrigatório; `isValidEmail` | Envio de código/link de recuperação |
| Código de 6 dígitos | 2 | Usuário (omitido se sessão `PASSWORD_RECOVERY` ativa via link) | `supabase.auth.verifyOtp({ type: 'recovery' })` | `text` (6 dígitos) | Obrigatório sem link validado; 6 dígitos numéricos | Validar identidade |
| Nova senha | 2 | Usuário | `supabase.auth.updateUser({ password })` | `password` | Obrigatório; mín. 8 caracteres | Redefinir credencial |
| Confirmar nova senha | 2 | Usuário | Validação local | `password` | Igual à nova senha | Evitar erro de digitação |

### 2.4 Seletor de Portais (`/portais`)
- Exibe dados reais de `profiles` (`nome_completo`/`full_name`, `propriedade_nome`) e `useAuth()`.
- Sem contagens fictícias/mockadas.
- Portais habilitados estritamente conforme RBAC real (`ADMIN`, `canSwitchMode` ou perfil único).

### 2.5 Configuração de Tema e Aparência (`/dashboard/aparencia`)
| Preferência | Destino (`localStorage`) | Valores | Padrão |
|---|---|---|---|
| Tema | `agrogb-ui-theme` | `'dark' \| 'light' \| 'high-contrast' \| 'system'` | `'dark'` |
| Cor de destaque | `agrogb-ui-accent` | `'green' \| 'emerald' \| 'amber' \| 'sky'` | `'green'` |
| Caixas de texto destacadas | `agrogb-ui-input-contrast` | `'true' \| 'false'` | `'true'` |
| Tamanho da fonte / Densidade | `agrogb-ui-font-scale` | `'compact' \| 'normal' \| 'comfortable' \| 'large'` | `'normal'` |

---

## 3. Regras de Segurança, LGPD e UX

1. **Resposta neutra na recuperação de senha (LGPD Art. 6º / Art. 46):** nunca confirmar se um e-mail existe na base; sempre exibir mensagem neutra e aplicar cooldown de 30s para reenvio.
2. **Sem acesso demo/auditoria sem login real:** o botão público de "Modo Auditoria" do protótipo Stitch foi removido da tela de login. O Seletor de Portais é protegido por `ProtectedRoute`.
3. **Validações não invasivas:** mensagens de erro somente em `onBlur` ou `onSubmit`, nunca durante digitação (`onChange`).
4. **Sigilo Financeiro RBAC:** portais respeitam `ProtectedRoute` e `blockFinancialForAgronomo`.
5. **Temas com tokens semânticos:** `:root`/`.light` (*Claro Sálvia*), `.dark` (*Escuro Campo*) e `.high-contrast` (*Alto Contraste*) definidos em `src/index.css`.

---

## 4. Tokens de Tema (Claro Sálvia / Escuro Campo / Alto Contraste)

- **Claro Sálvia (`:root`, `.light`):** `--surface: #E9EFEC`, `--surface-sidebar: #F1F5F2`, `--surface-container: #FFFFFF`, `--surface-elevated: #F8FAF9`, `--on-surface: #0F172A`, `--on-surface-variant: #475569`, `--outline: #CBD5E1`, `--outline-strong: #94A3B8`.
- **Escuro Campo (`.dark`):** `--surface: #0B1826`, `--surface-sidebar: #070E17`, `--surface-container: #162336`, `--surface-elevated: #1E293B`, `--on-surface: #F8FAFC`, `--on-surface-variant: #94A3B8`, `--outline: #253549`, `--outline-strong: #334155`.
- **Alto Contraste (`.high-contrast`):** `--surface: #000000`, `--surface-sidebar: #05090E`, `--surface-container: #0D1520`, `--surface-elevated: #162233`, `--on-surface: #FFFFFF`, `--on-surface-variant: #E2E8F0`, `--outline: #64748B`, `--outline-strong: #94A3B8`.
