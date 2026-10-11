# MÓDULO 06 — ESTOQUE E LOGÍSTICA DE VENDAS

Este documento detalha o fluxo das operações de estoque, compras, vendas e logística do AgroGB, mapeando as telas envolvidas, os dados transacionados e suas integrações.

---

## 1. TELA: `EstoqueScreen.js`
**Função:** Visão geral e controle rápido de todos os itens cadastrados no estoque (insumos, produtos).
**Como Acessa:** Dashboard > Menu "Estoque" (ou "Meu Estoque").
**Componentes Principais:**
- **KPIs (Header):** "VALOR EM ESTOQUE", "ITENS TOTAIS", "ACABANDO" (quantidade <= 10) e "ESGOTADOS" (quantidade <= 0).
- **Filtros e Busca:** Abas (TODOS, BAIXO, ACABOU) e Input de Pesquisa por nome.
- **Lista de Produtos:** Cards mostrando quantidade atual e status dinâmico.
- **Ações Rápidas (Entrada/Saída):** Botões (+ e -) que abrem um modal para ajuste rápido.
- **Modal de Ajuste:**
  - **Inputs:** `quantidade` (recebida ou retirada) e `valorTotal` (opcional na entrada).
**Persistência (Onde Salva):**
- Atualiza a tabela de `cadastro` (quantidade do item) através da função `atualizarEstoque`.
**Integrações:**
- Se for uma ENTRADA com valor preenchido, insere silenciosamente uma despesa na tabela `financeiro_transacoes` (`insertFinanceiroTransacao`).

---

## 2. TELA: `ComprasScreen.js`
**Função:** Registro detalhado de aquisição de insumos ou produtos para o estoque.
**Como Acessa:** Dashboard > Menu "Compras" (ou Botão no Dashboard).
**Componentes Principais:**
- **Seletores (SmartEntitySelector):** `produto` (via `ProductLibraryService`) e `fornecedor` (via `FornecedorLibraryService`).
- **Inputs Detalhados:** `quantidade`, `valor` total, `cultura` vinculada, `detalhes` técnicos e `observacao`.
- **Câmera:** Possibilidade de fotografar/anexar a nota fiscal (`ImagePicker`).
- **Histórico:** Lista as compras recentes abaixo do formulário.
**Persistência (Onde Salva):**
- Insere na tabela `compras` (`insertCompra`).
**Integrações e Gatilhos:**
- **Estoque:** Atualiza o saldo do produto (`atualizarEstoque`).
- **Financeiro:** Gera automaticamente uma conta a Pagar (`financeiro_transacoes`) e envia para sincronização offline (`sync_outbox`).
- **Alertas:** Se o produto comprado não existir previamente no `cadastro`, gera um registro na tabela `alertas` (Aviso: "CADASTRO_FALTANTE").

---

## 3. TELAS: `VendasScreen.js` / `VendaFormScreen.js` (Novo Padrão)
**Função:** Registrar a venda e a saída de produtos produzidos. A estrutura foi refatorada para suportar a arquitetura *offline-first* via versão V2 (`VendaFormScreen.js`).
**Como Acessa:** Dashboard > Menu "Vendas".
**Componentes Principais:**
- **Seletores (SmartEntitySelector / SmartAutocomplete):** `cliente` (via `ClientLibraryService`) e `produto` (via `ProductLibraryService`).
- **Inputs:** `quantidade`, `valorUnitario` (o form calcula automaticamente o Valor Total).
**Persistência (Onde Salva):**
- **Nova v2:** Insere na tabela `v2_vendas` e já gera entrada na tabela `sync_outbox`.
- **Antiga:** Usava a tabela `vendas` e inseria as transações financeiras acopladas.
**Integrações e Gatilhos (Fluxo Padrão V2):**
- **Estoque:** Realiza baixa no estoque. Se a quantidade ficar negativa, dispara um alerta (Aviso: "ESTOQUE_NEGATIVO"), lembrando o usuário de registrar a colheita que originou a venda.
- **Financeiro:** A venda deve alimentar o Contas a Receber, idealmente utilizando o `SyncWorker` em segundo plano para enviar ao Supabase.

---

## 4. TELAS: `EncomendasScreen.js` / `NovaEncomendaScreen.js`
**Função:** Módulo de logística para prever demandas futuras. Representa pedidos de venda que ainda não foram entregues ou faturados completamente.
**Como Acessa:** Dashboard > Encomendas (ou "Logística").
**Componentes Principais (`EncomendasScreen.js`):**
- **Dashboard (Strip):** Total (R$) "EM ABERTO" e número de encomendas "ATIVAS".
- **Filtros:** TODOS, PENDENTE, ENTREGUE, CANCELADA.
- **Lista:** Cada card mostra Produto, Quantidade, Cliente e Data Prevista. Permite "Editar Pedido" ou "Dar Baixa".
**Componentes Principais (`NovaEncomendaScreen.js`):**
- **Formulário:** Seleção de Cliente e Produto. Definição da Unidade de medida (CAIXA, KG, etc.), `quantidade`, `valorUnitario` e `dataPrevista`.
**Persistência (Onde Salva):**
- Operações de `INSERT` ou `UPDATE` na tabela `v2_encomendas`. Todas as ações (inclusive exclusão) mandam payload JSON para a tabela `sync_outbox` garantindo o funcionamento offline.
**Integrações e Gatilhos:**
- A encomenda, quando concluída ("Dar Baixa"), aciona a abertura da tela de Venda (`VendasScreen.js`) com os dados auto-preenchidos, transformando a encomenda em uma venda real e movimentando o estoque e financeiro.

---

## RESUMO DA INTEGRAÇÃO
1. O Módulo 06 conecta fisicamente e financeiramente a fazenda.
2. Compras (+) = Aumentam o estoque e geram despesas.
3. Vendas (-) = Diminuem o estoque e geram receitas.
4. Encomendas = Não movimentam estoque imediatamente, são um planejamento logístico que vira uma Venda no momento da entrega.
5. As telas V2 (`VendaFormScreen` e `NovaEncomendaScreen`) utilizam fortemente o modelo `sync_outbox` para gerenciar a fila de transações offline.
