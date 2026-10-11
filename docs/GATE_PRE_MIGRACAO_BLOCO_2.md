# GATE PRÉ-MIGRAÇÃO DO BLOCO 2

**Objetivo:** Este documento serve como barreira de segurança, garantindo que o mapeamento estrutural das tabelas legadas e canônicas foi completado juntamente com a prova rigorosa de todos os seus consumidores, e que as políticas de migração evitam a destruição de dados (sem perdas ou quebra silenciosa).

---

## 1. Mapeamento Fundamental e Prova de Consumo Concluída

- **`talhoes` vs `fields`:** Identificamos exatamente 5 módulos operacionais (`PlantioScreen`, `IrrigacaoScreen`, `AplicacoesScreen`, `FertirrigacaoScreen`, `ColheitaScreen`) que possuem injeções de SQL puxando ou referenciando `talhoes`. Não se pode simplesmente deletar a tabela `talhoes` sem antes refatorar **todas** estas telas para consultar a nova referência (`fields.uuid`).
- **`cadastro`:** Múltiplas telas (como Autocompletes em Caderno de Campo, Estoque e CRM) rodam o comando `SELECT * FROM cadastro WHERE tipo = ...`. Dividir esta tabela impõe a reescrita desses pickers para que consultem as tabelas canônicas adequadas (`v2_clientes` ou `v2_produtos`).
- **`fornecedores`:** A prova aponta a inexistência de fluxo Outbox (`SyncWorker`), atestando o risco real de ghost data local, provando a necessidade de migração e correção de contrato.

---

## 2. Decisão de Migração Destrutiva

**Status:** BLOQUEADO PARA DESTRUIÇÃO.

A arquitetura define que a primeira versão da migração será **somente aditiva**:
1. O banco (`database.js`) criará as novas tabelas canônicas (caso não existam).
2. O script JS de migração fará `SELECT` no legado.
3. Transcreverá (conversão/transformação) e fará `INSERT` no canônico.
4. As tabelas legadas permanecerão intactas. Telas produtoras passam a gravar no canônico, mas as tabelas antigas não são apagadas nesta sprint.

---

## 3. Política Rigorosa de ID vs UUID

Auditoria em `database.js` e em módulos V1 revelou que tabelas como `colheitas`, `compras`, `vendas`, `plantio`, `custos`, `descarte`, e `talhoes` nasceram contendo **ambos**:
`id INTEGER PRIMARY KEY AUTOINCREMENT`
e
`uuid TEXT UNIQUE NOT NULL`

A transição V2 definiu formalmente a abolição silenciosa do `id` autoincrementado nas chaves estrangeiras.

**Regra Absoluta do Gate:**
> *Nenhuma migration poderá transcrever um dado se não possuir uma forma 100% segura de relacionar o ID legado ao UUID correspondente. Se um histórico operacional (ex: Venda) utilizar o `id` local em vez do `uuid` para fazer um JOIN visual, a migração precisará usar o dicionário em cache `id -> uuid` durante o INSERT.*

---

## 4. Revisão Documental do Bloco 1 Concluída

As diretrizes no `MANUAL_MESTRE_AGROGB.md` foram alteradas:
- AsyncStorage foi retirado em favor de `SecureStore/JWT` para atestar a segurança e a hierarquia baseada nas *Claims* JWT embutidas.
- Autenticação offline via senha local de banco (armazenamento inseguro ou bcryot local) foi substituída por um fluxo baseado em **token criptográfico validado**.

## 5. CONCLUSÃO DO GATE

**STATUS: [ APTO PARA MIGRAR ]**

A fase arquitetural documental está cimentada. Todas as restrições foram modeladas.
As matrizes de dependência e dry run estão finalizadas:
- `MATRIZ_DEPENDENCIAS_ENTIDADES_BLOCO_2.md`
- `PLANO_MIGRACAO_DRY_RUN_BLOCO_2.md`

Os limites foram estabelecidos para garantir zero perda de dados.
Podemos iniciar a etapa de `MIGRATION DRY-RUN / MIGRAÇÃO REAL` através de código JS (Atualização do versionador interno do banco `database.js`).
