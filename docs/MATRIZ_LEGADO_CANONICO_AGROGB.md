# MATRIZ LEGADO → CANÔNICO (AGROGB)

Esta matriz define a arquitetura final (canônica) para os Cadastros Base do sistema. Nenhuma tabela legada deverá ser removida até que os dados sejam completamente migrados para as entidades canônicas, e o código seja refatorado para apontar para o novo destino.

| Domínio | Estrutura Antiga / Solta | Estrutura V2 | Canônica Futura | Ação Estratégica |
| :--- | :--- | :--- | :--- | :--- |
| **Propriedade (Fazenda)** | `farms` | - | `farms` | Manter `farms`. Consolidar `uuid` como PK oficial (abandonar `id` numérico, se houver, em FKs). |
| **Área / Gleba / Talhão** | `talhoes` (Sem FK p/ Fazenda) | `fields` (FK `farm_uuid`) | `fields` | **Migrar**. Transformar registros de `talhoes` em `fields` e atrelá-los à fazenda correta. Descontinuar `talhoes`. O termo de tela deve ser "Áreas/Talhões", mapeado sempre para `fields`. |
| **Cliente** | `cadastro` (tipo="CLIENTE") | `v2_clientes` | `v2_clientes` | **Migrar**. Localizar todos os clientes na tabela genérica `cadastro` e migrá-los para `v2_clientes`. Descontinuar cadastro de clientes na tela antiga. |
| **Produto Local / Insumo** | `cadastro` (tipo="PRODUTO" ou "INSUMO") | `v2_produtos` (Curadoria) | `v2_produtos` | **Migrar**. Migrar itens de `cadastro` para `v2_produtos` marcando como item local do produtor (`is_global=false`). Separar definitivamente o "Produto Base" do "Estoque" (quantidade). A identidade oficial de `v2_produtos` é **UUID textual** na coluna `id`. Não usar inteiros. |
| **Fornecedor** | `cadastro` (tipo="FORNECEDOR") | `fornecedores` | `fornecedores` | **Migrar / Corrigir**. Migrar de `cadastro` para `fornecedores`. **Urgente:** Implementar trigger/código de `sync_outbox` em `fornecedores`, pois atualmente os dados estão nascendo órfãos locais. |
| **Cultura / Variedade** | Strings soltas | - | `culturas`, `variedades` | **Bloqueador Conceitual:** Cultura Agrícola (ex: Morango) e Variedade (ex: San Andreas) são domínios agronômicos próprios e não devem ser misturados com a tabela de Insumos (`v2_produtos`). As FKs em `plantio` e `aplicacoes` devem referenciar essas entidades corretamente, evitando a corrupção do modelo de IA futuro. |
| **Operação / Venda (CRM)**| N/A | `v2_vendas` | `v2_vendas` | **Preservar Snapshot**. O campo `cliente_nome` em Vendas deve ser interpretado como um **Snapshot Histórico** no momento da venda, protegendo o registro financeiro contra mudanças futuras no nome do Cliente. `cliente_id` atua como relacionamento opcional. |
