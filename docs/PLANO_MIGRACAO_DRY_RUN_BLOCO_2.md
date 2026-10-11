# PLANO DE MIGRAÇÃO - DRY RUN CONCEITUAL (BLOCO 2)

Este documento simula os cenários lógicos esperados durante a migração dos dados legados para o schema V2/canônico, determinando como as edge-cases serão tratadas e definindo políticas de conflito, conforme o Gate Pré-Migração.

---

## 1. Dry Run 1: `talhoes` ➔ `fields`

- **Origem (Legado):** `talhoes (id, uuid, nome, area_ha, cultura_id, status)`
- **Destino (Canônico):** `fields (uuid, farm_uuid, nome, area, ...)`

### Cenário Simulado
**Registro Encontrado:** `id: 1, uuid: '550e8400-e29b-41d4-a716-446655440000', nome: 'Talhão 01', area_ha: 150`
**Conversão Lógica:**
1. O aplicativo busca a Fazenda Principal do Produtor (via `profiles` ou prompt de UI, já que a tabela antiga não possuía `farm_uuid`). 
2. Supondo que a Fazenda resolvida seja `farm_uuid = 'XYZ-123'`.
3. Executa: `INSERT INTO fields (uuid, farm_uuid, nome, area) VALUES ('550e...', 'XYZ-123', 'Talhão 01', 150);`
4. Dispara a atualização em cascata (FK Repair): Busca todas as aplicações em `AplicacoesScreen`, `PlantioScreen` que usavam `talhao_uuid = '550e...'` para assegurar que continuam válidas.
5. Em caso de sucesso, seta `is_deleted = 1` no registro original de `talhoes` ou sinaliza `migrated_at`.

---

## 2. Dry Run 2: `cadastro` (Cliente) ➔ `v2_clientes`

- **Origem (Legado):** `cadastro (id, tipo='CLIENTE', razao_social, documento, contato)`
- **Destino (Canônico):** `v2_clientes (id, uuid, nome, cpf_cnpj, telefone, ...)`
- *Nota: Na tabela SQLite atual a tabela legada era tratada em v2_clientes, mas o aplicativo salva pessoas genéricas.*

### Cenário Simulado
**Registro Encontrado:** `tipo: 'CLIENTE', razao_social: 'João Silva', documento: '000.000.000-00'`
**Conversão Lógica:**
1. Mapear: `nome` = `razao_social`, `cpf_cnpj` = `documento`.
2. Se o registro no Cadastro Antigo não tem um `uuid` em formato v4, gerar um novo UUIDv4 seguro no momento da migração (Ex: `abc-123`).
3. Percorrer a tabela `vendas` e `compras` procurando `cliente_id` associado ao ID antigo e atualizar o banco para utilizar o novo `abc-123`.

---

## 3. Dry Run 3: `cadastro` (Produto) ➔ `v2_produtos`

- **Origem (Legado):** `cadastro (tipo IN ('INSUMO', 'PRODUTO'), nome, quantidade_estoque, estocavel)`
- **Destino (Canônico):** `v2_produtos (uuid, nome, categoria)` + `estoque (produto_uuid, quantidade)`

### Cenário Simulado
**Registro Encontrado:** `nome: 'Glifosato 5L', tipo: 'INSUMO', quantidade_estoque: 15`
**Conversão Lógica:**
1. Inserir em `v2_produtos`: `nome = 'Glifosato 5L', categoria = 'INSUMO', is_global = 0 (Produto Próprio/Local)`.
2. Como havia estoque no mesmo registro legado, a separação canônica obriga um INSERT paralelo na tabela física de `estoque`: `INSERT INTO estoque (produto_uuid, quantidade) VALUES (UUID_DO_PRODUTO, 15)`.

---

## 4. Dry Run 4: Fornecedores (O Dado Órfão)

- **Problema Atual:** A tela `FornecedoresScreen` salva no SQLite, com UUID, mas **NÃO popula** a `sync_outbox`. O dado está preso offline.
- **Resolução Sem Destruição:**
1. A migration listará todos os registros de `fornecedores` que possuam `sync_status = 0` (Não sincronizado).
2. Para cada um deles, o código fará o insert retroativo: `INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json) VALUES (new_uuid, 'fornecedores', forn.uuid, 'INSERT', json(fornecedor))`.
3. Na próxima vez que tiver internet, o SyncWorker lerá esses itens e finalmente os enviará para o Supabase.

---

## 5. Políticas de Resolução de Conflitos (Edge Cases)

Durante a migração de registros e o sincronismo offline-first, adotaremos as seguintes regras restritas:

1. **MESMO UUID EXISTENTE NO CANÔNICO E NO LEGADO:**
   * Regra: Comparar os campos essenciais do registro.
   * `IGUAL`: O registro legado é marcado como `migrated = 1` silenciosamente (já migrado).
   * `DIFERENTE`: O registro é classificado como `CONFLITO`. Ele não será migrado automaticamente e precisará de intervenção humana (merge manual). Nunca sobrescrever silenciosamente.

2. **MESMO NOME + UUID DIFERENTE (Ex: Dois 'Talhão 01'):**
   * Regra: Mantém-se a duplicidade aparente, pois podem ser glebas diferentes cadastradas em momentos offline (UUIDs distintos). A resolução de duplicação humana (Merge) será feita na UI.

3. **ID REFERENCIADO MAS REGISTRO NÃO EXISTE (FK Órfã):**
   * Regra: Preservar o Snapshot Histórico na tabela relacional (ex: `cliente_nome` gravado na venda) mas setar a FK `cliente_id = NULL`. O recibo continua visível, mas desvinculado do banco relacional.

4. **REGISTRO LEGADO JÁ SINCRONIZADO:**
   * Regra: A migração remota deve ser feita em etapas seguras. A Outbox enviará o `INSERT/UPSERT canonico_remoto`. Somente após o backend confirmar o sucesso (retornar 200 OK), o app marcará o legado como migrado localmente, e só então aposentará (DELETE) o legado remoto.
   * Fluxo: `LEGADO → INSERT/UPSERT CANÔNICO → CONFIRMAÇÃO REMOTA → MARCA MIGRADO → SOMENTE DEPOIS APOSENTA LEGADO`. (Nunca tratar como transação atômica entre duas requisições independentes).

5. **REGISTRO LEGADO SOMENTE LOCAL:**
   * Regra: Se o legado nunca foi pro Supabase (`sync_status = 0`), apenas migra-se localmente e gera um evento de `INSERT canonico` na Outbox. O backend nem precisa saber do legado.

---

## 6. Sincronização Padronizada da Outbox (Para todas entidades base)

Para padronizar a nuvem e acabar com implementações individuais por tela, cada tabela do Bloco 2 utilizará obrigatoriamente a assinatura:

* `entity_type`: Nome da tabela (ex: `v2_clientes`).
* `registro_uuid`: O UUID do item no SQLite.
* `acao`: `INSERT`, `UPDATE` ou `DELETE`.
* `payload_json`: Objeto JSON completo.
* `status`: `PENDING`, `SYNCED` ou `FAILED`.
* `attempt_count`: Inteiro contando o número de tentativas.
* `last_attempt_at`: Timestamp da última tentativa.
* `last_error`: String contendo o log do erro se houver.

**Política de Resiliência:**
O `SyncWorker` tentará enviar o payload com um _backoff exponencial_. Caso o `attempt_count` alcance um limite configurável (ex: 5 vezes), o status passa para `FAILED/REVIEW_REQUIRED`. O dado é retido localmente para diagnóstico e o sistema para de tentar enviar aquele registro eternamente.

---

## 7. Gatilhos de Rollback e Backup

**Condição Restritiva:** "Nenhuma migration destrutiva. Toda migration deve ser idempotente (rodar N vezes sem duplicar/destruir)."

Antes da rotina de migração no JS (`database.js`) rodar:
1. Registra-se o início da corrida na tabela de auditoria (`migration_version`, `started_at`).
2. O app deve fazer um dump/cópia com versão da tabela legado (ex: `CREATE TABLE IF NOT EXISTS talhoes_backup_v1 AS SELECT * FROM talhoes`). Backups terão nomes únicos baseados na versão.
3. A migração fará `INSERT OR IGNORE` e processamento (idempotência) no destino.
4. Um script de auditoria rodará um count para comparar. Somente se tudo estiver conforme, atualizam-se os apontamentos de FK.
5. Registra-se o fim (`completed_at`, `result`). Se der erro, desfaz a transação SQLite completa.
