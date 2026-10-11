# MAPA DE CADASTROS BASE - AGROGB (BLOCO 2)

## HIERARQUIA DE ENTIDADES E FLUXOS DE DADOS

O diagrama abaixo representa a estrutura atual (e suas inconsistências) mapeada durante a auditoria do Bloco 2.

```ascii
========================================================================
                          CADASTROS BASE (SQLITE)
========================================================================

1. GEOLOCALIZAÇÃO E TERRA (Módulo Operacional)

   [FAZENDAS] (PropriedadesScreen.js -> tabela: farms)
       | (PK: uuid)
       |
       +---> [ÁREAS / FIELDS] (AreasScreen.js -> tabela: fields)
       |       | (FK: farm_uuid)
       |       |
       |       +---> [CULTURAS / PLANTINGS] (CulturasScreen.js -> tabela: plantings)
       |               (FK: field_uuid)
       |
       +---> [TALHÕES - LEGACY/DUPLICADO] (TalhoesScreen.js -> tabela: talhoes)
               (PK: uuid | FK: N/A - Desconectado da Fazenda)
               * ALERTA: Concorre conceitualmente com ÁREAS (fields).


2. BIBLIOTECA GLOBAL E INSUMOS (Módulo Catálogo)

   [PRODUTOS V2] (BibliotecaFormScreen.js -> tabela: v2_produtos)
       | (PK: id/uuid, status_curadoria, is_global)
       | * Sincroniza via sync_outbox
       |
   [CADASTRO GENÉRICO] (CadastroScreen.js -> tabela: cadastro)
       | (PK: uuid, tipo: INSUMO/PRODUTO/MAQUINA/CLIENTE/FORNECEDOR)
       | * Sincroniza via sync_outbox
       | * ALERTA: Concorre com v2_produtos, v2_clientes e fornecedores.


3. CRM, PESSOAS E COMERCIAL (Módulo CRM)

   [CLIENTES V2] (ClienteFormScreen.js -> tabela: v2_clientes)
       | (PK: uuid/id)
       | * Sincroniza via sync_outbox (ação INSERT/UPDATE)
       |
       +---> [VENDAS V2] (CRMScreen.js -> tabela: v2_vendas)
               (FK: cliente_id | Denormalizado: cliente_nome, produto_nome)

   [FORNECEDORES] (FornecedoresScreen.js -> tabela: fornecedores)
       | (PK: uuid)
       | * ALERTA: Ausência de código de sync_outbox na função de save.
       | * ALERTA: Concorre com CadastroScreen.js (tipo='FORNECEDOR').
```

## IDENTIFICAÇÃO DE INCONSISTÊNCIAS E GAPS (MATRIZ)

| Entidade / Tabela | Inconsistência Principal | Severidade | Sincroniza (Outbox)? | PK Local |
| :--- | :--- | :--- | :--- | :--- |
| **Talhões (`talhoes`)** | Concorre com `fields`. Não possui FK para a fazenda. | **CRÍTICO** | A confirmar | `uuid` |
| **Fornecedores (`fornecedores`)**| Não envia payload para `sync_outbox` ao criar/editar/excluir. | **ALTO** | NÃO | `uuid` |
| **Cadastro Geral (`cadastro`)**| Agrupa Pessoas, Produtos e Máquinas na mesma tabela, concorrendo com telas/tabelas especializadas (`v2_produtos`, `v2_clientes`). | **CRÍTICO** | SIM | `uuid` |
| **Clientes (`v2_clientes`)** | Ao excluir via UI (`is_deleted=1`), não adiciona evento 'DELETE' na outbox. | **MÉDIO** | SIM (Insert/Update)| `uuid` |
| **Vendas (`v2_vendas`)** | Usa nomes denormalizados (`cliente_nome`) o que quebra reatividade se o nome do cliente for atualizado no SQLite. | **BAIXO** | A confirmar | `id` |
