# Especificação de Componente — LocalReminderModal (Lembretes Locais Offline)

**Caminho:** `apps/mobile/src/components/LocalReminderModal.js`  
**Serviço Associado:** `apps/mobile/src/services/LocalReminderService.js`  
**Persistência e Disparo:** `expo-notifications` (agendamento local 100% offline no dispositivo) + `inserirAlerta` em `alertas_pendencias` (`sync_outbox`)  
**Tema Obrigatório:** `SolarLightTheme` via `ThemeContext` (zero hex hardcoded)

---

## 1. Objetivo
Permitir que o produtor ou agrônomo agende lembretes de lavoura e financeiro (manejo, pulverização, irrigação, carência fitossanitária ou vencimento financeiro) que disparam no aparelho **mesmo sem sinal de celular ou internet**.

## 2. Campos e Validação (Regras de Ouro)
- **Categoria** (chips `>= 48dp`): `Manejo`, `Pulverização`, `Irrigação`, `Carência`, `Financeiro`.
- **Descrição do Lembrete** (obrigatório, texto, sanitizado com `.trim()`, validação apenas em `onBlur` ou `onSubmit`).
- **Quando lembrar** (chips `>= 48dp`): `Em 1 hora`, `Amanhã (24h)`, `Em 3 dias`, `Em 7 dias`.

## 3. Estados Obrigatórios e Acessibilidade
- **Alto Contraste:** Inputs com `colors.inputBg` (`#FFFFFF`), `colors.inputText` (`#0F172A`), `colors.placeholder` (`#64748B`), fonte `>= 16px`, botões e chips com `minHeight >= 48dp`.
- **Loading no Submit:** Botão bloqueado com `ActivityIndicator` para impedir duplicidade.
- **Fallback sem permissão de notificação:** Salva o lembrete na lista de pendências do app e orienta o usuário de forma amigável sem quebrar o fluxo.
