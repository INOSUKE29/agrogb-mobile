# MÓDULO 06 - ESTOQUE E LOGÍSTICA DE VENDAS

Este módulo detalha o fluxo logístico e de vendas do AgroGB, rastreando entradas (Compras) e saídas (Vendas) e o impacto automático financeiro.

## 1. TELA: `VendaFormScreen.js` (T10)

### 1.1. Objetivo Funcional
Registrar a venda efetiva e a saída de produtos produzidos (estoque pronto).
- **Gatilho de Origem:** Dashboard > Menu "Vendas".
- **Permissão Mínima:** Administrador.

### 1.2. Comportamento de Tela e Gestos
- **Toque Simples (Tap):** Selecionar cliente e produto (modais de bottom sheet).
- **Auto-Cálculo:** O sistema calcula `Valor Total` dinamicamente conforme Quantidade e Valor Unitário são digitados.

### 1.3. Dados de Entrada (Mapeamento de Validação)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Cliente** | SmartSelector | **Somente** parceiros comerciais previamente cadastrados podem ser vinculados à venda. | Validar UUID. | No *submit*. | "Selecione o Cliente ou Frigorífico comprador." |
| **Produto** | SmartSelector | O produto vendido **deve** estar classificado como "vendável" no catálogo. | Validar UUID. | No *submit*. | "Selecione um Produto válido para a venda." |
| **Quantidade** | Numérico Decimal | A quantia faturada **deve** ser rigorosamente maior que zero. | Substituir vírgula por ponto, validar > 0. | No *blur* e *submit*. | "A quantidade precisa ser maior que zero." |
| **Valor Unitário (R$)**| Monetário / Decimal| O sistema **deve** aceitar o preço unitário para compor a transação de contas a receber. | Sanitização monetária e float numérico. | No *blur* e *submit*. | "Informe um valor unitário válido." |

### 1.4. Ciclo de Vida e Persistência
- **Step 1:** Validações de integridade e cálculos de Total (`Qtd * ValUnit`).
- **Step 2:** Insere registro oficial na tabela `v2_vendas`.
- **Step 3:** Dispara um `INSERT` na tabela `sync_outbox` garantindo o funcionamento offline.
- **Step 4:** (Regra de Negócio de Estoque) Aciona `atualizarEstoque` negativando o saldo daquele item. Se ficar negativo, dispara Alerta de "Falta de Colheita".

### 1.5. Rastreabilidade de Resultados
- **Estoque (Impacto Direto):** O saldo do produto catalogado despenca fisicamente.
- **Financeiro (Impacto Direto):** (Dependendo do trigger) Uma conta a RECEBER será gerada com os dados desta venda e lançada no `financeiro_transacoes`.

---

## 2. TELA: `NovaEncomendaScreen.js` (T11)

### 2.1. Objetivo Funcional
Módulo de logística para prever demandas futuras (pedidos que ainda não foram entregues ou totalmente faturados).
- **Gatilho de Origem:** Dashboard > Encomendas (Logística).
- **Permissão Mínima:** Administrador.

### 2.2. Comportamento de Tela e Gestos
- **Toque (Tap):** Seletores unificados de Clientes, Produtos e Unidade de medida.

### 2.3. Dados de Entrada (Mapeamento de Validação)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Quantidade** | Numérico Decimal | Uma encomenda **só é válida se** prever volume de escoamento acima de zero. | Converter para numérico float e impedir entrada negativa. | No *blur*. | "A quantidade encomendada deve ser maior que zero." |
| **Data Prevista** | Texto/Máscara Data | O sistema **deve** permitir qualquer data futura para planejamento, porém formatada em dia/mês/ano. | Aplicar máscara `DD/MM/YYYY`. | No *blur*. | "A data inserida não possui formato de calendário (DD/MM/AAAA) válido." |

### 2.4. Ciclo de Vida e Persistência
- **Step 1:** Grava a encomenda (Status: `PENDENTE`) na tabela `v2_encomendas`.
- **Step 2:** Insere registro de envio na `sync_outbox`.
- **Nota:** Encomendas **NÃO** dão baixa no estoque imediatamente.

### 2.5. Rastreabilidade de Resultados
- Quando a carga é despachada na tela de `EncomendasScreen` através do botão "Dar Baixa", a encomenda é transformada em uma Venda Real (T10), consumindo as mesmas lógicas de estoque e finanças descritas acima.
