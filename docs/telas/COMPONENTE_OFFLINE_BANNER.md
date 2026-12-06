# Especificação de Componente — OfflineBanner (Transparência Offline)

**Caminho:** `apps/mobile/src/components/OfflineBanner.js`  
**Hooks Associados:** `useNetworkStatus.js`, `useSyncStatus.js`  
**Tema Obrigatório:** `SolarLightTheme` via `ThemeContext` (zero hex hardcoded)

---

## 1. Objetivo
Informar ao produtor e ao agrônomo, com linguagem simples e alto contraste sob sol forte, quando o aparelho está sem internet, quando há registros salvos localmente aguardando envio ou quando alguma sincronização precisa ser tentada novamente — sem expor termos técnicos (`sync_outbox`, `SQLite`, `queue`, códigos de rede).

## 2. Regras de Exibição (Interface Limpa)
- **Oculto por padrão** quando o aparelho está **online**, não está sincronizando e não possui pendências (`pendingCount === 0 && failedCount === 0`).
- **Visível** apenas nos 4 cenários acionáveis:
  1. **Sem internet (`!isOnline`):** Fundo `colors.amberCardBg`, borda `colors.amberCardBorder`, texto `colors.warningDeep` / `colors.textPrimary`. Mensagem: *"Sem sinal de internet"* + subtítulo com contagem amigável (ex.: *"3 registros salvos no aparelho — serão enviados ao reconectar"* ou *"Você pode continuar registrando normalmente"*).
  2. **Sincronizando (`isSyncing`):** Fundo `colors.trustBg`, borda `colors.trustBorder`, texto `colors.trustText`. Mensagem: *"Atualizando dados..."* com `ActivityIndicator`.
  3. **Aguardando envio online (`isOnline && pendingCount > 0`):** Fundo `colors.amberCardBg`, borda `colors.amberCardBorder`. Mensagem: *"X registro(s) salvo(s) no aparelho"* + botão de ação **"Enviar agora"** (`minHeight >= 48dp`).
  4. **Falha persistente (`failedCount > 0`):** Fundo `colors.dangerSoftBg`, borda `colors.danger`. Mensagem: *"Não foi possível enviar X registro(s)"* + solução amigável + botão **"Tentar novamente"** (`minHeight >= 48dp`), que reabilita os itens via `SyncWorker.retryFailedItems()` e dispara `SyncService.performSync()`.

## 3. Acessibilidade e Contraste
- Fonte principal `>= 16px` (`fontWeight: '700'`), texto auxiliar `>= 14px`.
- Botão de ação com `minHeight >= 48` e `minWidth >= 48`, `accessibilityRole="button"`.
- Não bloqueia a rolagem nem a navegação da tela.
