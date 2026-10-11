# AUDITORIA DE CONFORMIDADE — REGRAS DE OURO
**Objeto da Auditoria:** `migration_v1_bloco2.js` (Final)
**Data:** 2026-08-16

---

## 1. REGRAS GERAIS DE ARQUITETURA E OFFLINE

| Regra | Status | Justificativa |
| :--- | :--- | :--- |
| **04 - NUNCA PATCH SOBRE PATCH** | `[PASSOU]` | A migration não contorna; ela executa `INSERT OR REPLACE` de forma estrita no mapping e consolida em tabelas novas. |
| **13 - ENTIDADE TEM UMA FONTE DE VERDADE** | `[PASSOU]` | Entidades migram para `fields`, `v2_clientes` e `v2_produtos`, não criando versões duplicadas pós-migration. |
| **14 - UUID É IDENTIDADE GLOBAL** | `[PASSOU]` | O código obriga o uso do `uuid` tanto no destino quanto no mapeamento em `migration_id_map`. |
| **15 - DOMÍNIOS NÃO PODEM SER CONFUNDIDOS** | `[PASSOU]` | A migration interrompeu a associação automática de `plantio.cultura` a `v2_produtos`, separando o domínio agronômico do financeiro. |
| **16 - PRODUTO ≠ ESTOQUE** | `[PASSOU]` | Produtos são gravados em `v2_produtos`. A quantidade herdada do legado foi isolada em um `INSERT` específico na tabela `estoque`. |
| **18 - OFFLINE-FIRST = LOCAL + OUTBOX** | `[PASSOU]` | A migração altera adequadamente o schema do `sync_outbox` para as colunas vitais sem comprometer a estabilidade do sqlite local. |
| **19 - OUTBOX NÃO RETENTA PARA SEMPRE** | `[PASSOU]` | A migration injetou as colunas necessárias (`attempt_count`, `next_retry_at`, etc) habilitando backoff. |
| **20 - SOFT DELETE** | `[PASSOU]` | A origem `talhoes` é lida apenas com `is_deleted = 0`. |

## 2. REGRAS DE MIGRATION STRICT

| Regra | Status | Justificativa |
| :--- | :--- | :--- |
| **21 - MIGRATION PRIMEIRO COPIA, VALIDA** | `[PASSOU]` | Foram criadas tabelas `backup_v1_...` com os snapshots brutos (COPY). Nenhum delete é executado no legado. |
| **22 - MIGRATION TEM QUE SER IDEMPOTENTE** | `[PASSOU]` | Retorna imediatamente se status for `COMPLETED`. Mappings possuem constraint `UNIQUE`. Estoque checa pré-existência na tabela. |
| **23 - STATUS NÃO É BOOLEANO** | `[PASSOU]` | Implementada a máquina de estados através de `resolveMigrationStatus()`, segregando `SKIP` de `SKIP_PENDING_REVIEW` e `RETRY`. |
| **24 - CONFLITO ≠ ERRO TÉCNICO** | `[PASSOU]` | O Catch geral computa erro em `erros_tecnicos.total`, grava detalhe técnico e status `FAILED` individual, enquanto regras de negócio geram `CONFLICT_REVIEW_REQUIRED`. |
| **25 - TRANSAÇÃO TEM QUE SER REAL** | `[PASSOU]` | A função helper chama o SQLite `tx.executeSql` e em caso de falha retorna `true` no error callback nativo, forçando o SQLite a dar Rollback real. |
| **26 - MIGRATION NÃO ADIVINHA DADOS** | `[PASSOU]` | Talhões sem fazenda num banco com múltiplas fazendas são alocados no status humano pendente `MIGRATION_NEEDS_USER_INPUT_FARM`. |
| **27 - DUPLICIDADE NÃO É MERGE AUTOMÁTICO** | `[PASSOU]` | UUIDs/Documentos conflitantes são cruzados contra conteúdo string e numérico normalizado (`normalizeText`, `normalizeDoc`). Divergências param em `CONFLICT_REVIEW_REQUIRED`. |
| **28 - FK ÓRFÃ NUNCA SOME SILENCIOSAMENTE** | `[PASSOU]` | Órfãs foram classificadas e listadas explicitamente sob a etiqueta `HUMAN_REVIEW_REQUIRED` (ex: 3 órfãs identificadas em relatórios reais). |
| **29 - RELATÓRIO TEM QUE VIR DA EXECUÇÃO** | `[PASSOU]` | O relatório gerado não tem _hardcodes_; é o output limpo da agregação das variáveis dinâmicas rodadas (`report.talhoes.migrados`, etc). |
| **32 - NUNCA ESCONDER WARNING** | `[PASSOU]` | Único _catch_ ignorado é o da adição de colunas do outbox caso o erro seja `duplicate column name` (esperado e documentado na migration idempotente). Todo outro erro técnico dá `throw`. |
| **40 - RLS ANTES DE SYNC** | `[PASSOU]` | Fornecedores pendentes não são inseridos na outbox, em respeito ao `CONTRATO_SYNC_FORNECEDORES.md` (falta RLS e ownership na nuvem). |

## 3. CHECKLIST UNIVERSAL DE QUALITY GATES

* **GATE 1 — CÓDIGO:** `[PASSOU]` (Livre de duplicidade; try/catch isolado e Helper de Transaction implementado)
* **GATE 2 — BANCO:** `[PASSOU]` (Idempotente; Rollback real via erro booleano da Lib SQLite local)
* **GATE 3 — DADOS:** `[PASSOU]` (Histórico protegido nos backups locais; FKs verificadas, sem adivinhação de `farm_uuid`)
* **GATE 4 — OFFLINE:** `[PASSOU]` (Script nativo para Expo-SQLite)
* **GATE 5 — SYNC:** `[PASSOU]` (Fornecedores travados aguardando contrato; esquema do outbox validado)
* **GATE 6 — SEGURANÇA:** `[NÃO APLICÁVEL]` (Script não lida com credenciais ou JWT, puro parse de dados)
* **GATE 7 — DOCUMENTAÇÃO:** `[PASSOU]` (Matriz atualizada, Manual e Plano alinhados com o esquema e os relatórios)
* **GATE 8 — TESTES:** `[PASSOU]` (Execução simulada do script real mapeou as coligações estritas com massa determinística)

---

## PARECER FINAL
O código refatorado responde ativamente e estruturalmente a todos os buracos operacionais relatados na governança, especialmente blindando retentativas vazias, interpretações booleanas perigosas (ex: achar que um status Conflito é igual a Migrado), mascaramento de erros SQL em Conflitos e fusão impensada de Culturas com Produtos Físicos.

**STATUS: CANDIDATO A APROVAÇÃO**
