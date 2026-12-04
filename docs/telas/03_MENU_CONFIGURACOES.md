# T03 — MENU LATERAL ESQUERDO: CONTA E CONFIGURAÇÕES (`SidebarDrawer`)

- **ID do Componente / Tela:** `T03_MENU_CONFIGURACOES`
- **Arquivo Base Alvo:** `apps/mobile/src/components/SidebarDrawer.js`
- **Telas Conectadas:** `PropriedadesScreen.js`, `SyncScreen.js`, `PendenciasScreen.js`, `SettingsScreen.js`, `ProfileScreen.js`
- **Mockups e Diretrizes Relacionadas:** `apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/htmls/03-menu-config.html` e `docs/regras/REGRAS_DE_OURO_E_ESTILOS.md`

---

## 1. Governança e Rastreabilidade de Estado (Regra 02, Regra 03 e Regra 04)

- **ESTADO ATUAL (`[CONFIRMADO-CÓDIGO]`):**
  - `apps/mobile/src/components/SidebarDrawer.js` consolidado como implementação canônica do **Menu Lateral Esquerdo exclusivo para Conta e Configurações**, consumindo `SolarLightTheme` via `ThemeContext.js` (ZERO cores hex hardcoded).
  - `apps/mobile/src/components/ui/SidebarDrawer.js` re-exporta diretamente `../SidebarDrawer` (Regra 04 — eliminação de implementação duplicada).
  - Exibe cabeçalho com degradê verde-floresta (`colors.headerGradient`), avatar/iniciais, nome, propriedade + perfil, e-mail, `"Editar perfil"`, itens exclusivos (**Minha Propriedade**, **Sincronização Offline** com status real da `sync_outbox`/`SyncWorker.js`, **Notificações e Alertas**, **Preferências e Unidades**, **Segurança e Senha** com bloqueio explícito offline via `NetInfo` conforme Regra 10, **Ajuda e Suporte**, **Sair da conta** com checagem de pendências na `sync_outbox` conforme Regra 42) e rodapé `AgroGB` / `v1.0.0 Beta`.
  - **Pendência Conhecida Fora deste Escopo (`[CONFIRMADO-CÓDIGO]`):** `SettingsScreen.js` (fluxo legado de senha) continua marcado para saneamento em tarefa dedicada sem tocar em `usuarios.senha`.
- **HISTÓRICO:**
  - Versões anteriores (`SidebarDrawer.js` e `ui/SidebarDrawer.js`) duplicavam mais de 20 rotas operacionais diárias e exibiam versão `v8.0.0 (Premium)` com cores hardcoded — substituídas integralmente sem código morto (Regra 04).
- **FUTURO:**
  - Central de ajuda contextual com abertura de chamado técnico anexando diagnóstico sanitizado da `sync_outbox`.

---

## 2. Objetivo Funcional, Origem e Destino (Regra 37)

- **Objetivo:** Centralizar em uma gaveta lateral esquerda limpa, rápida e de alto contraste todas as ações administrativas da conta do usuário, propriedade vinculada, saúde da sincronização offline (`SyncWorker.js`), preferências visuais/métricas, credenciais de segurança e encerramento seguro de sessão.
- **Gatilho de Origem:**
  - Toque no Avatar / Botão de Menu no canto superior esquerdo do cabeçalho da Home (`HomeAgricultorScreen`, e reutilizável por perfil respeitando RBAC).
- **Destinos dos Itens Exclusivos do Menu:**
  1. **Minha Propriedade** -> navega para `Propriedades` (gestão/seleção da fazenda ativa e dados cadastrais).
  2. **Sincronização Offline** -> exibe resumo em tempo real do `SyncWorker.js` e navega para `Sync` (`SyncScreen`).
  3. **Notificações e Alertas** -> navega para `Pendencias` / seção de alertas em `Settings`.
  4. **Preferências e Unidades** -> navega para `Settings` (foco em Tema Solar/Claro/Escuro, Idioma, Unidade padrão `kg`/`sc`/`L` e Safra ativa).
  5. **Segurança e Senha (somente online)** -> navega para fluxo de Segurança (`Profile` / seção de Segurança online em `Settings`), bloqueando edição de credenciais caso offline (Regra 10).
  6. **Ajuda e Suporte** -> abre central/modal de suporte, diagnóstico de armazenamento local e termos de uso.
  7. **Sair da conta** -> executa verificação de pendências na `sync_outbox`, pede confirmação explícita e aciona `AuthContext.logout()`.

---

## 3. Layout Visual (ASCII) e Elementos de UI

```text
+----------------------------------------+---------+
| CABEÇALHO DO DRAWER                    |         |
| (#166534 -> #114226 -> #0D1B14)        |         |
|                                        |         |
| [BP]  Bruno Pedro                  [✕] |         |
|       bruno@email.com                  |         |
|       [Produtor • Sítio Boa Vista]     |         |
+----------------------------------------+         |
| CORPO (#FFFFFF / separadores #E2E8F0)  |         |
|                                        |         |
| CONTA E PROPRIEDADE                    | Backdrop|
|  🏡  Minha Propriedade              >  | Escuro  |
|      Sítio Boa Vista                   | (Toque  |
|                                        |  fecha) |
|  🔄  Sincronização Offline          >  |         |
|      [• Em dia | 0 pendentes]          |         |
|                                        |         |
|  🔔  Notificações e Alertas         >  |         |
|      Clima, estoque e pendências       |         |
|                                        |         |
| SISTEMA E SEGURANÇA                    |         |
|  ⚙️  Preferências e Unidades        >  |         |
|      Alto Contraste • kg • Safra       |         |
|                                        |         |
|  🔒  Segurança e Senha              >  |         |
|      Biometria • [Somente online]      |         |
|                                        |         |
|  ❓  Ajuda e Suporte                >  |         |
|      Atendimento e diagnóstico         |         |
+----------------------------------------+         |
| RODAPÉ (#F8FAFC / borda #E2E8F0)       |         |
|  [ 🚪  Sair da conta (#EF4444)      ]  |         |
|          AgroGB • v1.0.0 Beta          |         |
+----------------------------------------+---------+
```

### Elementos e Tokens Obrigatórios (Sem Hex Hardcoded)
- **Largura Responsiva:** `Math.min(width * 0.82, 340)` para garantir leitura confortável de `320px` até tablets (`768px+`, ADS #2).
- **Cabeçalho da Gaveta:** Gradiente `colors.headerGradient` (`['#166534', '#114226', '#0D1B14']`), avatar com iniciais/foto bordado em `colors.accent` (`#22C55E`), tipografia clara `#FFFFFF` / `#CBD5E1`, botão fechar com alvo `>= 48x48dp`.
- **Lista de Itens:** Superfície `colors.surface` (`#FFFFFF`), texto principal `colors.textPrimary` (`#0F172A`, fonte `>= 16px`), subtítulo de status `colors.textSecondary` (`#475569` / `#64748B`), divisórias `colors.border` (`#E2E8F0`), altura mínima de cada linha `>= 52dp` (`>= 48dp` touch target).
- **Indicador do `SyncWorker.js`:** Badge semântico usando `colors.accent` (`#22C55E` — sincronizado), `colors.warning` (`#F59E0B` — sincronizando / fila pendente) ou `colors.error` (`#EF4444` — itens com falha na `sync_outbox`).
- **Rodapé:** Botão `"Sair da conta"` com contorno/texto em `colors.error` (`#EF4444`) e texto de versão unificado `APP_VERSION` (`v1.0.0 Beta`).

---

## 4. Comportamento, Gestos e Regras de Negócio Críticas

- **Abertura e Fechamento:** Animação fluida horizontal (`Animated.timing`, `useNativeDriver: true`), fechamento via botão `[✕]`, toque no `backdrop` externo ou botão físico `Voltar` do Android (`onRequestClose`).
- **Proteção de Credenciais Offline (Regra 10):**
  - O item **Segurança e Senha** exibe explicitamente a indicação `"Somente online"` para alteração de senha/e-mail.
  - Se o dispositivo estiver sem internet (`NetInfo` / checagem de conectividade), a tentativa de alterar senha ou e-mail deve ser bloqueada imediatamente com mensagem clara, mantendo disponível apenas a ativação/desativação local do desbloqueio biométrico.
- **Proteção contra Perda de Dados no Logout (Regra 42):**
  - Ao tocar em **"Sair da conta"**, o componente consulta `SELECT COUNT(*) as total FROM sync_outbox WHERE status != 'CONCLUIDO'`.
  - Se `total > 0`, o modal de confirmação alerta explicitamente que existem `total` registros pendentes de envio na `sync_outbox` e recomenda sincronizar antes de encerrar a sessão, garantindo que nenhum lançamento local seja apagado silenciosamente.

---

## 5. Matriz de Dados Consumidos (Leitura)

*(A gaveta é um componente de navegação e status; não cria campos novos no banco de dados.)*

| Origem do Dado | Tabela / Fonte | Uso no `SidebarDrawer` |
| :--- | :--- | :--- |
| Sessão Autenticada | `AuthContext` (JWT `SecureStore` + cache `usuarios`) | Nome, e-mail, avatar e `role` confiável do usuário. |
| Propriedade Ativa | `v2_fazendas` / `app_settings` (SQLite) | Exibe subtítulo da propriedade atual em `"Minha Propriedade"`. |
| Fila Offline | `sync_outbox` + `SyncWorker.isSyncing` | Exibe status em tempo real (`Em dia`, `Sincronizando...` ou `N pendentes`) no item `"Sincronização Offline"`. |
| Preferências Visuais/Métricas | `ThemeContext` + `app_settings` (`unidade_padrao`, `safra_ativa`) | Exibe resumo atual no subtítulo de `"Preferências e Unidades"`. |

---

## 6. Gerenciamento dos 5 Estados Obrigatórios (ADS #17)

1. **`Loading`:** Enquanto consulta a contagem da `sync_outbox` e o nome da propriedade no SQLite ao abrir a gaveta, exibe placeholders discretos nos subtítulos sem atrasar a animação de abertura (`300ms`).
2. **`Success`:** Todos os 6 itens de navegação + botão `"Sair da conta"` exibidos com subtítulos reais (nome da fazenda, status `SyncWorker`, tema/unidade ativa e estado online/offline).
3. **`Empty`:** Caso nenhuma propriedade esteja cadastrada/selecionada para o produtor, o subtítulo de `"Minha Propriedade"` exibe `"Toque para cadastrar sua propriedade"` em destaque (`colors.primary`).
4. **`Error`:** Caso a leitura de status da `sync_outbox` ou `usuarios` falhe no SQLite, registra log estruturado sem travar a gaveta, exibe fallback seguro nos dados da sessão do `AuthContext` e permite acesso normal às telas de sincronização e suporte.
5. **`Offline`:**
   - Exibe badge `"Modo Offline"` no item `"Sincronização Offline"` com a contagem exata de itens aguardando envio na `sync_outbox`.
   - Marca `"Segurança e Senha"` com badge `"Requer internet para alterar senha"`, impedindo operações de credencial sem rede (Regra 10).

---

## 7. Permissões (RBAC) e Dependências

- **Permissões por Perfil (`PermissionService`):**
  - `CLIENTE` / `AGRICULTOR`: Todos os 6 itens + Sair.
  - `AGRONOMO`: `"Minha Propriedade"` adapta-se ou oculta-se via `PermissionService.isSettingsVisible(role)` (exibindo `"Meu Perfil Técnico"` -> `Profile`), mantendo Sincronização Offline, Notificações, Preferências, Segurança (online), Ajuda e Sair — **zero rotas financeiras**.
  - `STAFF`: Oculta configurações administrativas restritas conforme `PermissionService.isSettingsVisible('STAFF')`.
- **Dependências Diretas:**
  - `src/theme/ThemeContext.js`
  - `src/context/AuthContext.js`
  - `src/services/SyncWorker.js`
  - `src/services/PermissionService.js`
  - `src/database/database.js`
  - `src/constants/iconMap.js` e `APP_VERSION`
