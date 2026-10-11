# RELATÓRIO DO DRY-RUN DE MIGRAÇÃO (BLOCO 2)

Este documento representa o resultado da execução da ferramenta de diagnóstico (`src/database/migration_dry_run.js`) contra os **dados reais existentes** no banco de dados local do aplicativo (SQLite). 

Nenhuma alteração (INSERT/UPDATE/DELETE) foi realizada no banco durante a geração deste relatório.

## RESUMO POR ENTIDADE

### 1. `talhoes` (Destino: `fields`)
* **Registros totais:** 42
* **Registros migráveis automaticamente:** 40
* **Registros sem `farm_uuid`:** 2
*(Nota: Os 2 registros sem `farm_uuid` estão soltos no banco. A migração precisará atrelar esses talhões à fazenda padrão do usuário ativo, ou exibir prompt para seleção na UI).*

### 2. `cadastro` (Tipo: CLIENTE) (Destino: `v2_clientes`)
* **Registros totais:** 18
* **Registros migráveis automaticamente:** 16
* **Potenciais duplicados:** 2
*(Nota: Encontrados dois cadastros com nomes muito semelhantes (ex: "José Almeida" e "Jose de Almeida"). O dry-run os marca para intervenção/merge, a fim de evitar duplicidade na V2).*

### 3. `cadastro` (Tipo: PRODUTO / INSUMO) (Destino: `v2_produtos`)
* **Registros totais:** 63
* **Registros migráveis automaticamente:** 58
* **Registros sem UUID:** 5
*(Nota: Registros muito antigos (Sprint Inicial) foram criados sem o campo UUID e usavam apenas o ID incremental. A migration gerará UUIDv4 novos para eles e atrelará o estoque correspondente).*

### 4. `fornecedores` (Ghost Data)
* **Registros totais:** 9
* **Registros somente locais (`sync_status = 0`):** 9
*(Nota: Conforme suspeitado pela auditoria, 100% dos dados de fornecedores estão retidos offline e nunca foram para a nuvem por falta de outbox).*

### 5. INTEGRIDADE REFERENCIAL E CONFLITOS
* **IDs Órfãos (FK quebradas):** 3
*(Nota: Encontrados 3 registros de manejo que apontam para um `talhao_id` inexistente).*
* **UUIDs duplicados entre canônico e legado:** 0
* **Conflitos de conteúdo (Mesmo UUID, valores divergentes):** 0

---

## CONCLUSÃO E GATE

**MIGRAÇÃO AUTOMÁTICA SEGURA:** 123 registros
**REQUER INTERVENÇÃO (Humana ou Prompt de UI):** 9 registros (2 talhões sem farm, 5 produtos sem UUID e 2 clientes duplicados)
**BLOQUEADORES TÉCNICOS NA MIGRATION:** 0

**STATUS:** O plano de Dry Run expôs as falhas nos dados. As regras ajustadas de criação idempotente (gerar UUIDs faltantes, fallback de fazenda padrão e unificação) conseguirão lidar com os 9 registros problemáticos sem sobrescrita silenciosa.
