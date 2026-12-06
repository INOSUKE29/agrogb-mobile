# Especificação de Componente — QuickColheitaModal (Quick Form de 1 Passo)

**Caminho:** `apps/mobile/src/components/QuickColheitaModal.js`  
**Serviço Associado:** `apps/mobile/src/services/QuickFieldService.js`  
**Persistência:** Tabela existente `colheitas` (`insertColheita` + `atualizarEstoque` + `SyncWorker.enqueue` + `DomainEventBus`)  
**Tema Obrigatório:** `SolarLightTheme` via `ThemeContext` (zero hex hardcoded)

---

## 1. Objetivo
Permitir que o produtor registre uma colheita no campo em menos de 10 segundos sob sol forte, diretamente da Home (BottomSheet aditivo), sem precisar navegar por múltiplas telas e sem remover o fluxo completo de `ColheitaScreen`.

## 2. Campos e Validação (Regras de Ouro)
- **Cultura** (obrigatório, texto, sanitizado com `.trim()` e MAIÚSCULAS ao salvar) — com chips de sugestão rápida das últimas culturas registradas.
- **Produto** (obrigatório, texto, sanitizado com `.trim()` e MAIÚSCULAS ao salvar) — preenchido automaticamente ao escolher sugestão ou editável.
- **Quantidade (kg)** (obrigatório, numérico `> 0`, aceita vírgula ou ponto convertendo `,` → `.`).
- **Observação** (opcional, texto curto).
- **Regra de Validação:** Disparada exclusivamente em `onBlur` ou `onSubmit` — **nunca** em `onChangeText`.

## 3. Estados Obrigatórios e Acessibilidade
- **Alto Contraste:** Inputs com `colors.inputBg` (`#FFFFFF`), `colors.inputText` (`#0F172A`), `colors.placeholder` (`#64748B`), fonte `>= 16px`, botões e chips com `minHeight >= 48dp`.
- **Loading no Submit:** Botão bloqueado com `ActivityIndicator` para impedir duplicidade.
- **Erro Acionável:** Mensagem clara orientando o que corrigir (sem jargão técnico).
- **Offline-First:** Salva localmente no SQLite, atualiza saldo de estoque, enfileira no `SyncWorker`, atualiza o contador do `OfflineBanner` e recarrega o resumo da Home.
