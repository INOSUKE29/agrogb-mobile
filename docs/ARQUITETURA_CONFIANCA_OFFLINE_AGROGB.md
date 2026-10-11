# ARQUITETURA DE CONFIANÇA OFFLINE, AUTORIZAÇÃO E SESSÕES

Este documento formaliza o modelo de segurança arquitetural do AgroGB adotado a partir da Sprint Zero (Fase 2).

## 1. Fonte da Verdade da Sessão e Role

O aplicativo AgroGB foi desenhado para operar **Offline-First**, no entanto, o ambiente offline **não** é autorizado a criar privilégios ou burlar controles de acesso.

A autoridade final de acesso e permissões (`role`) provém estritamente do **JWT (Access Token) emitido pelo Supabase**.
- O JWT é assinado pelo servidor e não pode ser forjado localmente sem a chave secreta.
- O SQLite local serve **apenas como um Cache Visual e Operacional**. Editar a `role` diretamente no SQLite não concede ao usuário acesso às funcionalidades, pois o mecanismo de roteamento e permissões do App.js e do AuthContext baseia-se unicamente nas *Custom Claims* contidas no JWT (`app_metadata.role`).

## 2. Validação Offline e TTL (Time To Live)

Como dispositivos rurais costumam operar dias sem internet, implementamos uma regra de **TTL Offline**. 
Isso previne que um usuário revogado, excluído ou rebaixado consiga operar o app indefinidamente sem internet.

Sempre que o usuário abre o aplicativo sem internet, o **JWT no SecureStore** é decodificado e sua idade (tempo desde a última validação no servidor, `expires_at`) é comparada com a seguinte matriz:

| Role JWT | Permissão de Acesso Offline | Tempo Máximo (TTL) | Ação Excedida |
| :--- | :--- | :--- | :--- |
| **CLIENTE** / **AGRICULTOR** | Total (Modo Cache/Outbox) | **7 Dias** | Logout forçado. Requer login online. |
| **AGRONOMO** | Operacional Técnico | **48 Horas** | Logout forçado. Requer login online. |
| **ADMIN** | **Bloqueado** | **0 Horas** | Bloqueado. Ações administrativas exigem rede. |

## 3. Fluxo de Biometria

A autenticação biométrica (Digital/FaceID) não cria uma sessão local arbitrária.
O fluxo real de biometria é puramente uma interface de destrancamento:
1. O usuário é autenticado inicialmente online. O JWT é validado e criptografado nativamente no **Cofre do SO (SecureStore)**.
2. O usuário fecha e reabre o app.
3. A biometria é exigida. Ao passar o dedo, o aplicativo apenas **desbloqueia o acesso de leitura ao SecureStore**.
4. O `AuthContext` recupera o JWT, analisa a sua validade (TTL) e se estiver tudo correto, a sessão continua. Se tiver expirado, a biometria rejeitará o acesso silenciosamente, exigindo senha online.

## 4. O Fim da Senha Local (Bcrypt Offline)

Removemos a funcionalidade de "autenticação digitando senha e checando com SQLite local".
Embora usássemos Bcrypt para hashear as senhas offline, caso um dispositivo fosse furtado/roteado, um atacante com acesso ao banco SQLite poderia fazer ataques de dicionário offline contra aquele hash.
Ao delegar 100% da manutenção de sessão offline ao JWT criptografado (e limitado por TTL), nós eliminamos qualquer armazenamento de credencial ou hash no aparelho. O SQLite agora armazena a coluna `senha` como `NULL`.

## 5. Edição de Dados Pessoais vs Credenciais

Na tela de Perfil (`ProfileScreen`):
- **Dados Operacionais (Nome, Avatar):** Podem ser alterados offline e caem na fila Outbox para envio futuro.
- **Credenciais Sensíveis (E-mail, Senha):** Tiveram seu modo offline removido. Alterar a senha de acesso ou o e-mail de recuperação afeta diretamente a sessão no Supabase e deve respeitar fluxos de confirmação (OTP/Links). Portanto, se o aplicativo estiver offline, os campos de alteração de senha bloqueiam o usuário alertando sobre a necessidade de internet.

## 6. RLS (Row Level Security) — Última Linha de Defesa

Independente das proteções do front-end, o back-end (Supabase) continua sendo o soberano da informação.
Mesmo que um invasor com *root* intercepte o React Native e pule a verificação TTL:
1. Qualquer dado postado pela fila Outbox conterá o Access Token expirado ou falso.
2. O servidor rejeitará a gravação.
3. O invasor não terá acesso para corromper dados alheios devido ao bloqueio fundamental no RLS (O usuário deve ser dono da linha para alterá-la, exceto Admin).

## 7. Agrônomo Pendente

O estado `PENDENTE_AGRONOMO` é uma *role* injetada no JWT pelo backend após o cadastro. Um usuário pendente que tentar forjar localmente sua `role` no SQLite para `AGRONOMO` não terá sucesso, pois a interface usará a *claim* do JWT (que continua como `PENDENTE_AGRONOMO`). A promoção a agrônomo oficial só ocorre após análise de um `ADMIN` conectado online. O próximo login refrescará o JWT do agromono e carregará a role correta e aprovada.
