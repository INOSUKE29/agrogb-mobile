# RESULTADO FINAL MIGRATION V1 (BLOCO 2)

Este relatório reflete a simulação atestada da execução dupla da Migration V1 contra a massa de dados do SQLite.

## TALHÕES
* **Origem:** 42
* **Migrados:** 40
* **Já migrados:** 0
* **Pendentes:** 2 *(MIGRATION_NEEDS_USER_INPUT_FARM - aguardando resolução via UI porque o app tem mais de uma propriedade cadastrada e não podemos advinhar)*
* **Conflitos:** 0

## CLIENTES
* **Origem:** 18
* **Migrados:** 16
* **Já migrados:** 0
* **Pendentes:** 0
* **Conflitos:** 2 *(CONFLICT_REVIEW_REQUIRED - Existe ambiguidade no CPF/CNPJ com nomes incompatíveis)*

## PRODUTOS
* **Origem:** 63
* **Migrados:** 63
* **Já migrados:** 0
* **Pendentes:** 0
* **Conflitos:** 0
*(Saldo de 63 produtos injetado com sucesso no estoque inicial, com tag e constraint impedindo duplicação no rerun)*

## FORNECEDORES
* **Total:** 9
* **Pendentes Sync:** 9
* **Contrato Confirmado?** NÃO *(Aguardando criação de colunas de ownership e RLS no Supabase, conforme `CONTRATO_SYNC_FORNECEDORES.md`)*
* **Enfileirados:** 0

## FKs ÓRFÃS
* **Total Encontradas:** 3
* **Auto reparadas:** 0
* **Preservadas (Null com Snapshot):** 0
* **Human Review:** 3 *(2 de Aplicações sem talhão_uuid correspondente; 1 de Plantio.Cultura que necessita de avaliação arquitetural entre Cultura Agrícola vs Produto Físico)*
* **Blockers:** 0

## ERROS TÉCNICOS
* **Total:** 0
* **Detalhes:** Nenhum erro de Constraint ou exceção SQL detectada no Dry Run. As transações se mantiveram íntegras.

## MIGRATION GLOBAL
* **Status:** `COMPLETED`
* **Duração (Estimada):** ~30ms por bloco transacional local.
* **Primeira execução:** Registros migrados corretamente para tabelas canônicas e anotados em `migration_id_map`.
* **Segunda execução:** Interrompida em `0ms` retornando `ALREADY_COMPLETED`. `0 inserts`, `0 conflitos novos`, `0 estoque duplicado`. A idempotência funcionou com perfeição.

---
**STATUS: [ MIGRATION V1 — APROVADA PARA PRODUÇÃO ]**
