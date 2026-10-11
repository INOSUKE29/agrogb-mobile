# PLANO DE CONSOLIDAÇÃO DOS CADASTROS BASE (BLOCO 2)

Este documento detalha o plano estrutural e arquitetural para sanar os problemas identificados no Bloco 2, removendo as ambiguidades das fontes de verdade (entidades legadas vs V2) de forma segura, sem exclusão acidental de dados, pavimentando o caminho para o Sync V2 (Supabase) e a Inteligência Artificial.

---

## 1. Diagnóstico Atual
A arquitetura do AgroGB atravessa um estado transicional crítico. Existem duas cabeças de cadastros base operando simultaneamente:
- O módulo legado (representado por tabelas generalistas como `cadastro` e tabelas órfãs como `talhoes`), onde as FKs não são reforçadas e muitos dados não disparam eventos de sincronização.
- O módulo V2 (representado por tabelas especialistas como `v2_clientes`, `v2_produtos` e `fields`), mais robusto, com FKs, injeção de UUID, e suporte nativo ao `sync_outbox`.

## 2. Entidades Duplicadas
- **Divisão de Terra:** `talhoes` concorre com `fields`.
- **Insumos / Produtos:** Aba de insumos/produtos da tabela `cadastro` concorre com a nova `v2_produtos`.
- **Clientes / Parceiros:** Aba de pessoas da tabela `cadastro` concorre com `v2_clientes`.
- **Fornecedores:** Aba de fornecedores de `cadastro` concorre com a tabela `fornecedores`.

## 3. Entidades Canônicas Propostas
| Domínio | Entidade Canônica a ser Adotada |
| :--- | :--- |
| Fazenda (Propriedade) | `farms` |
| Gleba / Talhão / Área | `fields` |
| Cliente | `v2_clientes` |
| Produto / Insumo | `v2_produtos` |
| Fornecedor | `fornecedores` |

## 4. Razões para as Escolhas
1. **`fields` sobre `talhoes`:** A tabela `fields` possui a ForeignKey `farm_uuid` obrigatória, garantindo que a terra pertença a uma Fazenda e a um Usuário, habilitando segurança (RLS no Supabase) e filtros corretos em tela.
2. **`v2_clientes` / `v2_produtos` sobre `cadastro`:** A tabela `cadastro` virou um "Deus Ex Machina" sem tipagem rígida, gerando JSONs de sync confusos. Tabelas específicas possuem schemas precisos, validações, e fluxos de aprovação (curadoria global para produtos).
3. **`fornecedores` sobre `cadastro`:** Centralizar fornecedores permite amarração com o módulo de Contas a Pagar e Estoque de forma mais limpa, contudo, a tabela precisa ser plugada no Sync.

## 5. Consumidores de Cada Entidade Antiga
- `talhoes`: Consumido por `TalhoesScreen.js`, `PlantioScreen.js` (em selects) e potencialmente no módulo de Manejo.
- `cadastro`: Consumido por dezenas de telas, incluindo `SmartAutocomplete`, telas de `Plantio`, `Estoque`, `Caderno de Campo`, e `Compras`.

## 6. Dados Que Precisam Migrar
- Registros existentes em `talhoes` precisarão ser lidos via SQLite local e injetados em `fields`, preferencialmente exigindo que o usuário atrele o talhão órfão a uma `Fazenda` antes de migrar.
- Itens da tabela `cadastro` deverão ser divididos. `tipo='CLIENTE'` -> `v2_clientes`, etc.

## 7. Riscos de Migração
- **Geração de Chaves:** Se os itens legados usavam auto-incremento (ID) nas antigas operações, a migração para UUID forçará a busca e substituição de todas as operações (Manejo/Estoque) que dependiam desse ID numérico.
- **Isolamento Offline:** A migração de dados deve ocorrer localmente no dispositivo (Migrations SQLite) para não travar produtores sem internet.

## 8. Estratégia de UUID (Padrão de Identificadores)
**Regra Oficial:** O UUID será a Identidade Global.
Nenhuma ForeignKey (FK) funcional nova entre módulos deverá depender de ID autoincremental (`id`). O `id` pode permanecer nas tabelas por questões de paginação e performance em listas locais, mas as conexões entre `Venda -> Cliente`, `Manejo -> Field` devem **sempre** utilizar o `uuid` correspondente.

## 9. Estratégia de FK
Ao sincronizar para o Supabase, o modelo enviará a string UUID da FK correspondente. Não haverá deleções em cascata puras ("ON DELETE CASCADE") de forma agressiva no banco remoto, a fim de evitar perda acidental por deleção de uma fazenda, por exemplo.

## 10. Estratégia de Snapshots Históricos
Em módulos transacionais, a denormalização é permitida intencionalmente na forma de Snapshots:
- `v2_vendas.cliente_nome`: É um **Snapshot Histórico**. Registra o nome da empresa naquele exato momento financeiro. 
- A existência de um Snapshot **não anula** a necessidade da FK referencial (`cliente_id/uuid`), que servirá para vincular ao cadastro caso ele mude de nome, mas o recibo impresso continuará com o Snapshot.

## 11. Estratégia Outbox (Contrato de Sincronização)
Nenhum módulo deverá se autossincronizar chamando o Supabase diretamente.
**Contrato Universal:**
```sql
INSERT INTO sync_outbox (uuid, tabela, registro_uuid, acao, payload_json, status, criado_em, attempt_count, last_attempt_at, last_error, next_retry_at)
```
- Toda tela deve chamar o insert/update local na sua tabela e, no mesmo bloco de query/transação, popular a `sync_outbox`. O Sync Worker cuidará do resto.
- A tabela `fornecedores` deve ser conectada a este contrato SOMENTE APÓS a confirmação da modelagem de RLS/ownership no backend (`CONTRATO_SYNC_FORNECEDORES.md`).
- A Outbox agora exige **Backoff Exponencial** estrito para retentativas (ex: 1min, 5min, 15min, 1h, FAILED), proibindo loop infinito de falhas de rede/payload.

## 12. Estratégia de Soft Delete
A exclusão definitiva (DELETE físico local) está proibida para cadastros sincronizáveis, pois cria "Ghost Data" na nuvem caso ocorra offline.
- Ao clicar em Excluir, o aplicativo deve definir `is_deleted = 1` no registro local.
- E lançar um evento na `sync_outbox` com `acao = 'DELETE'` e o payload contendo apenas o `uuid`.
- Telas consumidoras (Listas, Autocompletes) devem possuir na clausula WHERE: `is_deleted = 0`.

## 13. Contexto de Propriedade
Todo dado operacional futuro da plataforma deve descender do nó hierárquico `farm_uuid`.
- `user_uuid` -> possui `farm_uuid` -> possui `field_uuid` -> possui `plantings` -> possui `operacoes`.
Isso habilita a arquitetura Multi-Tenant para que Consultores (Agrônomos) acessem apenas fazendas específicas de Clientes, sem misturar talhões.

## 14. Impacto nas Telas
- `TalhoesScreen.js` será arquivada e unida funcionalmente à `AreasScreen.js` (`fields`).
- `CadastroScreen.js` será desmembrada. O botão de "Novo Cliente" chamará `ClienteFormScreen.js`. O botão "Novo Produto" chamará `BibliotecaFormScreen.js`. A tela `CadastroScreen.js` será descontinuada após o fim da refatoração.

## 15. Impacto no Supabase (Nuvem)
- Serão criadas tabelas robustas no Postgres (Supabase) mapeando estritamente os campos e tipos das tabelas canônicas V2.
- A aplicação de RLS (Row Level Security) usará as FKs de `farm_uuid` para autorização.

## 16. Impacto na Inteligência Artificial (AIA)
Os identificadores estáveis (UUID) nas FKs permitirão que Modelos de Agentes de IA construam Dataframes com precisão (ex: cruzar os custos aplicados ao `field_uuid` versus a colheita em `plantings`), impossível na versão legada onde o plantio recebia uma string genérica de talhão.
**Atenção de Domínio IA:** O conceito de "Cultura Agrícola" (ex: Soja, Morango) e "Variedade" NÃO devem ser acoplados à tabela de Insumos/Produtos (`v2_produtos`). Cultura é um domínio agronômico biológico; Insumo é domínio logístico-financeiro. Essa diferenciação é vital para o ecossistema de recomendação inteligente futuro.

## 17. Ordem Segura de Implementação (Roadmap)

1. **Definição e Scripts de Migração (`.sql` / `database.js`):** Criar rotina de inicialização no SQLite que mapeie registros antigos (`cadastro`, `talhoes`) para os novos sem excluir os velhos ainda.
2. **Ajuste dos Produtores de Dado:** Mudar a navegação para que o usuário não consiga mais abrir as telas legadas para inserir *novos* registros. Todo novo input vai para a UI V2.
3. **Ajuste dos Consumidores de Dado:** Refatorar Listas, Autocompletes, Dashboards e Relatórios para puxar SELECTs exclusivamente das tabelas canônicas.
4. **Implantação e Correção de Sync:** Atualizar `fornecedores` e as rotinas de DELETE para utilizarem `is_deleted = 1` + Outbox.
5. **Verificação de Orfandade (Ghost check):** Garantir que nenhuma query legada continua ativa.
6. **Desativação (Drop):** Somente na Sprint Final do Bloco 2, apagar estruturalmente `talhoes` e `cadastro` do esquema do banco de dados e remover as telas arquivadas.
