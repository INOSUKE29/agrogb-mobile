# CONTRATO DE SINCRONIZAÇÃO - FORNECEDORES

Este documento formaliza as regras de negócio para a tabela `fornecedores` entre o aplicativo local e o Supabase.

A entidade `fornecedores` possui uma tabela canônica única (diferente de produtos e clientes que passavam por `cadastro`). Contudo, o aplicativo salvava dados em `fornecedores` apenas no SQLite, sem disparar eventos para a Outbox.

## 1. Dicionário de Dados

| Campo Local (SQLite) | Tipo | Mapeamento Remoto (Supabase) | Regra / Transformação |
| :--- | :--- | :--- | :--- |
| `uuid` | TEXT | `id` (UUID) | Chave primária. Deve existir RLS atrelada a propriedade/usuário |
| `nome` | TEXT | `nome` | Obrigatório |
| `contato` | TEXT | `contato` | Opcional |
| `telefone` | TEXT | `telefone` | Opcional, normalizado s/ máscara |
| `email` | TEXT | `email` | Opcional |
| `observacao` | TEXT | `observacao` | Opcional |
| `last_updated` | TEXT | `updated_at` | Timestamptz ISO-8601 |
| `sync_status` | INTEGER | *(Interno)* | Controla o estado de push na outbox |
| `is_deleted` | INTEGER | `is_deleted` (Boolean) | Marcador de Soft Delete |

## 2. Ações Permitidas (Outbox Payload)

### INSERT / UPDATE
- A fila da outbox enviará um JSON com todos os campos da tabela via trigger na RPC `sync_fornecedores`.

### DELETE
- O `is_deleted` será setado para `1` localmente. A fila enviará um `acao: UPDATE` com o payload `{ "uuid": "...", "is_deleted": true }`.
- Não será executado DELETE físico.

## 3. Regras de Retenção e Resolutiva de Conflitos
- **Ownership:** A tabela remota deverá possuir um `farm_uuid` ou `user_uuid` obrigatório no backend para que os RLS protejam a entidade. A falta deste campo é um **Bloqueador de Enfileiramento**.
- Antes de ativarmos a enfileiração dos 9 fornecedores locais retidos, o Supabase precisa ser alterado para recepcionar essas colunas de relacionamento de ownership (que atualmente o SQLite não tem configuradas em `fornecedores`).

## 4. Status de Auditoria
- **ESTADO ATUAL:** Bloqueado no aplicativo (SQLite isolado).
- **PRÓXIMO PASSO:** Validar script de criação/alteração da tabela `fornecedores` no Supabase, contendo as políticas RLS (`farm_uuid`). Somente após o backend confirmar o contrato, o SyncWorker enfileirará os fornecedores antigos.
