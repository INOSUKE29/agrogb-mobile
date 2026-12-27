# Especificação — Campo, Contratos e Suporte (Mobile — Onda 4)

**Data:** 27/12/2026  
**Referências Stitch:**
- `pacote-mobile/checklist-pre-colheita/ChecklistPreColheita.html`
- `pacote-mobile/controle-pragas-armadilhas/ControlePragasArmadilhas.html`
- `pacote-mobile/planejamento-safra-anual/PlanejamentoSafraAnual.html`
- `pacote-mobile/contratos-fornecedores/ContratosFornecedores.html`
- `pacote-mobile/suporte-tecnico/SuporteTecnico.html`

**Decisão de Escopo:** A tela de **NF-e** permanece adiada no arquivo de referência do Stitch para atualizações futuras. Com esta onda, todas as demais telas funcionais exportadas do Stitch estão implementadas no AgroGB.

---

## 1. Telas Entregues

| Tela | Rota Mobile | Perfil / RBAC | Tabela Supabase |
| :--- | :--- | :--- | :--- |
| `ChecklistPreColheitaScreen.js` | `ChecklistPreColheita` | Compartilhada (**zero `R$`**) | `checklists_pre_colheita` |
| `ControlePragasArmadilhasScreen.js` | `ControlePragasArmadilhas` | Compartilhada (**zero `R$`**) | `pragas_armadilhas` |
| `PlanejamentoSafraAnualScreen.js` | `PlanejamentoSafraAnual` | Compartilhada (**zero `R$`**) | `planejamento_safra` |
| `ContratosFornecedoresScreen.js` | `ContratosFornecedores` | Restrita a Produtor/Admin (`isProducerRouteAllowed`, bloqueia `AGRONOMO`) | `contratos_fornecedores` |
| `SuporteTecnicoScreen.js` | `SuporteTecnico` | Compartilhada (**zero `R$`**) | `suporte_chamados` |

---

## 2. Regras de Negócio e Segurança

- **Migration:** `supabase/migrations/20261227000006_campo_contratos_suporte.sql` (idempotente).
  - RLS de isolamento por usuário (`auth.uid() = user_id`) em `checklists_pre_colheita`, `pragas_armadilhas`, `planejamento_safra` e `suporte_chamados`.
  - **RLS estrita com sigilo financeiro** em `contratos_fornecedores`: bloqueia explicitamente `AGRONOMO` em `USING` e `WITH CHECK` (mesmo padrão de `equipe_diarias`, `manutencao_frota` e `frota_abastecimentos`).
- **Soft delete:** todas as exclusões atualizam `is_deleted = 1` e `last_updated`.
- **Contraste e acessibilidade mobile:** campos seguem `INPUT_HIGH_CONTRAST_LOCK` (`#FFFFFF` fundo, `#0F172A` texto, `#64748B` placeholder, fonte ≥ 16px, toque ≥ 48x48dp).
- **Datas:** exibidas em `DD/MM/AAAA` (parse direto de `YYYY-MM-DD`, sem bug de fuso).
- **Modo offline / migration pendente:** banner amarelo transparente quando sem sessão, offline ou com tabela ausente (`42P01` / `PGRST205`).
- **Tema dinâmico:** todas as telas usam `useTheme()` (`colors`, `isDark`), `LinearGradient(colors.heroGradient)` e onda SVG no topo.

---

## 3. Pontos de Acesso na Navegação Mobile
- `ColheitaScreen.js` → atalho **Checklist Pré-Colheita** (`ChecklistPreColheita`).
- `MonitoramentoScreen.js` → atalho **Pragas e Armadilhas** (`ControlePragasArmadilhas`).
- `PlantioScreen.js` → atalho **Planejamento de Safra Anual** (`PlanejamentoSafraAnual`).
- `FornecedoresScreen.js` → atalho **Contratos com Fornecedores** (`ContratosFornecedores`).
- `SettingsScreen.js` → item **Suporte Técnico** (`SuporteTecnico`).
