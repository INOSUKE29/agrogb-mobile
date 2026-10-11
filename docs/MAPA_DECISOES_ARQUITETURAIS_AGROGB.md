# MAPA DE DECISÕES ARQUITETURAIS (AGROGB)

Este documento registra as decisões críticas tomadas durante a evolução do projeto, garantindo que o motivo de uma arquitetura existir não se perca no tempo.

## Formato Padrão
* **ID:** [MDA-XXX]
* **Data:**
* **Problema:**
* **Alternativas:**
* **Decisão:**
* **Motivo:**
* **Consequências:**
* **Arquivos afetados:**
* **Possibilidade de reversão:**

---

## DECISÕES REGISTRADAS

### MDA-001 — Adoção de UUID como Identidade Global
* **Data:** 2026-06-15 (estimada)
* **Problema:** Uso misto de IDs autoincrementais locais e strings gerava colisões entre offline (SQLite) e remoto (Supabase), impossibilitando relacionamentos resilientes.
* **Alternativas:** UUID nativo do Postgres vs. UUID gerado no Frontend vs. IDs sequenciais com ranges.
* **Decisão:** UUID (v4) gerado sempre no Frontend (SQLite local) como identidade primária antes do envio para a Outbox.
* **Motivo:** Garantir que um registro offline nasça com identidade permanente e não precise remapear IDs nas Foreign Keys quando sincronizar.
* **Consequências:** FKs pesam um pouco mais; migração de tabelas legadas (`id`) exige tabela de mapping (`migration_id_map`).
* **Arquivos afetados:** Todo o schema, `database.js`.
* **Possibilidade de reversão:** Impossível sem corrupção massiva.

### MDA-002 — Fila Universal (Sync Outbox) e Soft Delete
* **Data:** 2026-06-16 (estimada)
* **Problema:** Múltiplas telas faziam chamadas HTTP diretas pro Supabase e deletavam registros no SQLite local, gerando perdas offline e Ghost Data remoto.
* **Alternativas:** Chamadas diretas falhando com retry vs. Sync Engine Universal assíncrono.
* **Decisão:** Inserções, atualizações e exclusões (`is_deleted=1`) gravam em `sync_outbox`. Worker global processa fila.
* **Motivo:** O aplicativo DEVE funcionar sem oscilação ou bloqueio quando offline.
* **Consequências:** Necessidade de backoff exponencial na outbox; consumers devem sempre filtrar `WHERE is_deleted=0`.
* **Arquivos afetados:** `database.js`, `SyncWorker`, Telas CRUD.
* **Possibilidade de reversão:** Difícil, afeta conceito Offline-First.

### MDA-003 — Separação de Cultura (Biológico) e Produto (Logístico)
* **Data:** 2026-08-16
* **Problema:** `plantio.cultura` estava sendo mapeado e comparado contra `v2_produtos`, fundindo um domínio agronômico com catálogo financeiro.
* **Alternativas:** Tudo é "Produto" vs. Separação de domínios.
* **Decisão:** Criação de `culturas` e `variedades` separadas de `v2_produtos`.
* **Motivo:** A IA Agronômica futura precisa separar o que a planta exige biológicamente (Cultura) do que o produtor gasta (Insumo). Morango é diferente de Adubo.
* **Consequências:** Plantios legados necessitam de intervenção ou mapeamento antes de gerar FKs rígidas; FKs de insumos em Aplicações continuam em `v2_produtos`.
* **Arquivos afetados:** `migration_v1_bloco2.js`, `MATRIZ_LEGADO_CANONICO_AGROGB.md`.
* **Possibilidade de reversão:** Sim, mediante schema.

### MDA-004 — Segurança e Autoridade delegadas ao Supabase/JWT
* **Data:** 2026-08-10 (estimada)
* **Problema:** Frontend (SQLite) governava Role de permissões, permitindo escalada local (SQLite hacking).
* **Alternativas:** Criptografia local vs. Sessão Remota Validada (JWT).
* **Decisão:** A claims do JWT gerado no Supabase Auth define a role e autoridade (RLS). O Offline vive dentro dos limites e expiração desse token.
* **Motivo:** Zero Confiança no dispositivo.
* **Consequências:** Login só faz biometria para decriptar token.
* **Arquivos afetados:** `LoginScreen.js`, `AuthContext`.
* **Possibilidade de reversão:** Inválida sob auditoria de segurança.
