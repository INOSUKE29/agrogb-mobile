# Especificação de Componente — QuickMonitoramentoModal (2º Quick Form de Campo)

**Caminho:** `apps/mobile/src/components/QuickMonitoramentoModal.js`  
**Serviço Associado:** `saveQuickMonitoramento` em `apps/mobile/src/services/QuickFieldService.js`  
**Persistência:** Tabela existente `v2_monitoramentos` + `sync_outbox` (`executeTransaction` + `enqueueOutboxInTx`)  
**Ponto de Entrada na UI:** Botão aditivo **"+ Ocorrência"** dentro de `FieldTimelineModal.js` (já pré-vinculado ao talhão selecionado)  
**Tema Obrigatório:** `SolarLightTheme` via `ThemeContext` (zero hex hardcoded)

---

## 1. Objetivo
Permitir que produtor ou agrônomo registre uma observação/ocorrência de monitoramento em campo em menos de 10 segundos sob sol forte, 100% offline, aparecendo imediatamente na **Linha do Tempo do Talhão** e no **Dossiê PDF/XLSX**.

## 2. Campos e Validação (Regras de Ouro)
- **Tipo rápido (chips `>= 48dp`):** `Praga`, `Doença`, `Nutrição`, `Irrigação/Solo`, `Vistoria OK`.
- **Observação de Campo** (obrigatório, texto, sanitizado com `.trim()`, validação apenas em `onBlur` ou `onSubmit` — nunca em `onChangeText`).
- **Status** (`RASCUNHO` ou `CONFIRMADO`, padrão `CONFIRMADO`).

## 3. Acessibilidade e Contraste
- Inputs com `colors.inputBg` (`#FFFFFF`), `colors.inputText` (`#0F172A`), `colors.placeholder` (`#64748B`), fonte `>= 16px`, botões e chips `>= 48dp`.
- Bloqueio de duplo clique com `ActivityIndicator` durante o salvamento.
