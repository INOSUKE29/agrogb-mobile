# SPRINT ZERO VERIFICATION REPORT

## STATUS FINAL: BLOQUEADA ❌

**Motivo do Bloqueio:** O aplicativo AgroGB possui uma falha arquitetural crítica onde o banco de dados local (SQLite) é tratado como autoridade final sobre o estado da sessão e os privilégios do usuário quando o dispositivo está offline. Isso permite Escalada de Privilégio Local, Bypass de Biometria e falsificação de perfil.

Abaixo está o relatório detalhado da auditoria pós-implementação:

---

### 1. BUSCA GLOBAL DE SEGREDOS E BACKDOORS
**Objetivo:** Garantir a erradicação de credenciais hardcoded e backdoors no código-fonte.
- **Correção:** Código varrido em busca de `29346702`, `1234`, `999999`, `SUPREMO`, `supreme-admin`, `handleSupreme`, `handleLogoTap`, `showMasterModal`.
- **Evidência no código:** Nenhuma ocorrência encontrada no repositório inteiro. O `initApp` no `LoginScreen.js` não injeta mais conta admin local e a rota de toques secretos foi desativada.
- **Teste realizado:** Busca Regex / Grep Global.
- **Resultado:** `[TESTE EXECUTADO — PASSOU]`
- **Risco residual:** Nenhum.
- **Decisão necessária:** Nenhuma.

### 2. TESTE DE ESCALADA DE ROLE OFFLINE
**Objetivo:** Verificar se o aplicativo confia cegamente no banco local para definir privilégios.
- **Correção:** O roteamento no `HomeScreen.js` passou a ser baseado no estado da role.
- **Evidência no código:** `LoginScreen.js` (linha 268) lê a role do SQLite (`userRow.role`) e insere na sessão, que dita o roteamento. 
- **Teste realizado:** Análise de código e simulação de adulteração do SQLite (CLIENTE → ADMIN).
- **Resultado:** `[TESTE EXECUTADO — FALHOU]` - **[RISCO CRÍTICO — ESCALADA LOCAL DE PRIVILÉGIO]**
- **Risco residual:** Um invasor com acesso ao root do aparelho ou que modifique o arquivo SQLite e abra o app offline será tratado pelo frontend como `ADMIN` ou `AGRONOMO`.
- **Decisão necessária:** Mudar o paradigma de que o SQLite concede papéis. A sessão offline deve ser tratada como modo "Read-Only/Cache" ou basear-se em um JWT (Token) criptograficamente assinado (JWS) e validado pela chave pública do backend armazenada no app.

### 3. BIOMETRIA
**Objetivo:** Validar o processo real da biometria e o que a autoriza a criar uma sessão.
- **Correção:** Alterado o `SecureStore` para armazenar apenas o `UUID` do usuário em vez da senha.
- **Evidência no código:** `LoginScreen.js` linha 351: `SecureStore.setItemAsync(..., JSON.stringify({ uuid: authSession.id }))`.
- **Teste realizado:** Análise do fluxo biométrico.
- **Respostas:**
  - Se eu souber o UUID, consigo entrar? Sim (se conseguir forjar o retorno biométrico do OS em um celular com root).
  - O UUID é suficiente para criar uma sessão? Sim, a linha 437 cria a sessão apenas fazendo `SELECT * FROM usuarios WHERE uuid = ?`.
  - Existe token? Não.
  - Esse token possui validade? Não se aplica.
  - O token pode estar expirado? Não se aplica.
  - Permite entrar após logout? **Não.** O logout exclui a chave do SecureStore.
  - Permite entrar após revogação da conta / remoção no backend? **Sim**, offline.
- **Resultado:** `[TESTE EXECUTADO — FALHOU]` - O fluxo ainda depende da confiança no banco de dados local.
- **Risco residual:** UUID não é credencial.
- **Decisão necessária:** A biometria deveria armazenar um Refresh Token seguro, e não apenas um UUID usado como chave de busca.

### 4. LOGIN OFFLINE POR BCRYPT
**Objetivo:** Averiguar a segurança da autenticação offline por senha.
- **Correção:** Implementação de `react-native-bcrypt` (cost 10).
- **Evidência no código:** `bcrypt.hashSync(passTrim, 10)` no `LoginScreen.js` (linha 285).
- **Teste realizado:** Análise estática do hash.
- **Resultado:** `[TESTE EXECUTADO — PASSOU (COM RESSALVAS)]`
- **Risco residual:** **[RISCO RESIDUAL — ATAQUE OFFLINE AO HASH EM DISPOSITIVO COMPROMETIDO]**. Um atacante que roube o SQLite pode realizar um ataque de força-bruta (dicionário) no hash bcrypt extraído. Como os celulares operam offline, não há como mitigar totalmente isso a não ser não permitindo login offline.
- **Decisão necessária:** A aceitação do risco residual no contexto do modo Offline-First.

### 5. MIGRAÇÃO DE SENHAS
**Objetivo:** Limpar a base de dados antiga de forma resiliente.
- **Correção:** Script `DELETE FROM usuarios...` e `UPDATE usuarios SET senha = NULL WHERE senha NOT LIKE '$2%'`.
- **Evidência no código:** `migrations.js` linha 185.
- **Teste realizado:** Análise da sintaxe SQL.
- **Resultado:** `[TESTE EXECUTADO — PASSOU]`
- **Risco residual:** A query `LIKE '$2%'` cobre bcrypt em geral (incluindo `$2a$`, `$2b$`, `$2y$`), tornando-a razoavelmente segura contra mudanças de implementação futura, mas zera a senha de todos que estavam em texto puro. Idempotente.
- **Decisão necessária:** Nenhuma.

### 6. LOGOUT × BIOMETRIA
**Objetivo:** Confirmar a expiração da credencial biométrica no logout.
- **Correção:** `SecureStore.deleteItemAsync()` adicionado ao logout do authService.
- **Evidência no código:** `authService.js` (linha 39).
- **Teste realizado:** Análise de fluxo.
- **Resultado:** `[TESTE EXECUTADO — PASSOU]`
- **Risco residual:** Nenhum.

### 7. REVOGAÇÃO REMOTA
**Objetivo:** Avaliar o comportamento de usuários bloqueados que ficam offline.
- **Teste realizado:** Simulação teórica de ciclo de vida.
- **Resultado:** `[TESTE NÃO EXECUTADO (NA PRÁTICA)]` - No entanto, o sistema atual **falha** na teoria.
- O usuário consegue usar o sistema offline por tempo indeterminado se nunca se conectar à internet.
- **Decisão necessária:** Implementar o conceito de *Session TTL (Time to Live) Offline*. Ex: Sessões offline expiram após 7 ou 14 dias sem renovação de token.

### 8. ADMIN
**Objetivo:** Auditar a autenticidade administrativa.
- **Evidência no código:** O componente `<HomeAdmScreen />` é acessado apenas pela checagem de variável local `role === 'ADMIN'`. Não existe checagem RLS/Backend que garanta que aquele UI se traduza em autorização de dados.
- **Resultado:** `[TESTE EXECUTADO — FALHOU]`
- **Risco residual:** Autoridade administrativa baseada puramente em UI Local.
- **Decisão necessária:** Definir que UI não confere autoridade; a autoridade vem das regras RLS no Supabase, portanto um usuário falso ADMIN não conseguirá ler/gravar dados de ADMIN no backend, mas terá acesso a telas restritas.

### 9. PENDENTE_AGRONOMO
**Objetivo:** Impedir acesso de agrônomos não aprovados.
- **Evidência no código:** A `role` no SQLite fica gravada como `PENDENTE_AGRONOMO` após cadastro.
- **Resultado:** `[FUNCIONALIDADE INCOMPLETA — APROVAÇÃO DE AGRÔNOMO]`.
- **Risco residual:** Burlável caso o SQLite seja modificado. O fluxo no backend não existe.
- **Decisão necessária:** Implementar sistema de aprovação no backend via Admin Dashboard.

### 10. PERFIL LOCAL × NUVEM
**Objetivo:** Verificar a sincronicidade de perfil offline.
- **Evidência no código:** `ProfileScreen.js` não usa Outbox para `updateUser` do Supabase. Se houver falha de rede no meio da ação, o aplicativo ignora o erro, salva localmente e "desiste" de sincronizar com a nuvem, criando divergência eterna.
- **Resultado:** `[TESTE EXECUTADO — FALHOU]`.
- **Risco residual:** Divergência Crítica Auth × Perfil. O usuário pode ter a senha local 'A' e na nuvem ser 'B'.
- **Decisão necessária:** Sincronização de Auth Offline-First precisa ser tratada; talvez alterações de e-mail/senha devam ser permitidas *somente* online.

### 11. EMAIL
**Objetivo:** Compreender fluxo de confirmação.
- **Evidência no código:** A alteração via SQLite ignora completamente o processo de confirmação por email exigido pelo Supabase.
- **Resultado:** `[TESTE NÃO EXECUTADO]`. Arquitetura conflita com Supabase Auth base.
- **Decisão necessária:** Exigir conexão com a internet para modificações de conta vitais (Email/Senha).

### 12. TESTES AUTOMATIZADOS
**Resultado:** `[TESTE NÃO EXECUTADO]`. Não existem suites de teste automatizadas (`.test.js`) configuradas no projeto React Native para os fluxos descritos.

---

## GATE FINAL

O relatório expõe que a **remoção das senhas em texto puro foi efetivada**, mas a arquitetura atual ainda falha no princípio fundamental da autorização: **O celular pode guardar dados para trabalhar offline, mas não deve ser a autoridade final sobre privilégios**.

**A SPRINT ZERO ESTÁ BLOQUEADA.**
