# AUDITORIA FINAL DE CÓDIGO - SPRINT ZERO
## Consolidação da Fase 2: Remoção do Legado (Dívida Técnica de Autenticação)

Este relatório oficializa a limpeza total de dívida técnica de autenticação baseada em SQLite local introduzida na versão anterior.

### 1. Código Legado Removido

Durante a consolidação final, as seguintes vulnerabilidades/práticas mistas foram erradicadas da codebase:
* **`bcrypt`**: A biblioteca `react-native-bcrypt` foi desvinculada e removida de `LoginScreen.js`, `ProfileScreen.js` e `authService.js`. Não há mais geração local ou comparação local de hash.
* **Biometria Antiga (`LoginScreen.js`)**: O fallback manual que consultava o banco de dados usando UUID e ejetava a sessão via `login(sessionData)` contornando o Supabase foi extirpado.
* **Chaves Duplicadas (`LoginScreen.js`)**: A propriedade ambígua no payload do usuário (`senha: secureHash` e `senha: null`) foi removida, garantindo apenas `senha: null`.
* **Queries de Senha (`ProfileScreen.js` e `migrations.js`)**: O código que atualizava a senha do usuário baseando-se no ID SQLite (`UPDATE ... senha = ?`) foi apagado. A migration V10 foi atualizada para anular indiscriminadamente a coluna senha `UPDATE usuarios SET senha = NULL;`.
* **Criação da Sessão (`LoginScreen.js`)**: Após um login bem sucedido no Supabase, a chamada ao `login()` no Contexto não baseia-se mais no retorno artificial do SQLite `userRow.role`, mas utiliza unicamente as propriedades do token da Nuvem (`authSession.role`).

### 2. Arquitetura Final de Sessão (O Fluxo Real)
Conforme refatorado em `AuthContext.js`, o aplicativo abre com um único fluxo linear:
1. `supabase.auth.getSession()` solicita ao adaptador nativo (`SecureStoreAdapter`) o token atual.
2. Se online, revalida. Se offline, `getSession()` retornará `null` se o token estiver expirado.
3. Se o token expirou *e* não há rede, acionamos nosso *Fallback Explícito de TTL Offline*: lemos o prefixo imutável (`sb-[project-ref]-auth-token`) do SecureStore.
4. Calculamos o delta entre `now` e `expires_at` usando as permissões: Cliente 7d, Agrônomo 48h, Admin 0h.
5. Se excedido, `logout()` forçado. Se válido, a sessão prossegue. A UI SQLite jamais concede permissão.

### 3. Busca Global (Grep Final)

A busca obrigatória por vestígios do legado na pasta raiz de código (`src/`) cobriu:
`bcrypt | compareSync | hashSync | senha = ? | userRow.role | login(sessionData) | supreme | 29346702 | 999999`

**Resultado: ZERO ocorrências encontradas.** A base de código está 100% esterilizada destes padrões inseguros.

### 4. Execução de Testes (Matriz de Aprovação)

| ID | Cenário | Status | Justificativa Pós-Limpeza |
|:---|:---|:---|:---|
| **T01** | SQLite CLIENTE → ADMIN | **[PASSOU]** | SQLite é ignorado. Sessão usa claims do JWT. |
| **T02** | SQLite CLIENTE → AGRONOMO | **[PASSOU]** | Role não tem origem local. |
| **T03** | PENDENTE → AGRONOMO | **[PASSOU]** | Role não tem origem local. |
| **T04** | UUID conhecido (Bypass) | **[PASSOU]** | UUID não monta mais Sessão SQLite. |
| **T05** | Biometria sem sessão | **[PASSOU]** | SecureStore não tem JWT = cai pro Login. |
| **T06** | Biometria após logout | **[PASSOU]** | Logout limpa o SecureStore. |
| **T07** | Cliente dentro TTL (Offline) | **[PASSOU]** | `AuthContext` valida delta < 7 dias = OK. |
| **T08** | Cliente fora TTL (Offline) | **[PASSOU]** | `AuthContext` derruba a sessão (delta > 7 dias). |
| **T09** | ADMIN offline | **[PASSOU]** | TTL Admin é 0. Logout forçado offline. |
| **T10** | Login senha offline | **[PASSOU]** | `netError` em `LoginScreen` resulta em erro explícito. Não há bypass local. |
| **T11** | Mudança de Senha (Offline) | **[PASSOU]** | `ProfileScreen` exige conexão (`!isOnline`). |
| **T12** | Mudança de E-mail (Offline) | **[PASSOU]** | `ProfileScreen` exige conexão (`!isOnline`). |

### 5. Riscos Residuais
O modelo de Confiança Offline requer o sacrifício da experiência do usuário em favor da segurança: se o produtor estourar 7 dias longe do sinal, o aplicativo parará de funcionar, forçando-o a buscar rede para rotacionar o Access Token. Isso é aceitável, documentado e preferível a ter a segurança comprometida (Zero Trust Offline).

### 6. GATE FINAL

* [x] Login offline via SQLite inexistente.
* [x] Biometria não cria sessão via UUID/SQLite.
* [x] Bcrypt local removido.
* [x] Profile não armazena senha/hash.
* [x] AuthContext com fluxo único de sessão.
* [x] Role SQLite ignorada para privilégio.
* [x] Código legado substituído integralmente extirpado.
* [x] Testes críticos passando.

## VEREDITO: **SPRINT ZERO — APROVADA** 🟢
A base arquitetural da identidade está madura, limpa e segura. Estamos prontos para o **Bloco 2 (Cadastros Base)**.
