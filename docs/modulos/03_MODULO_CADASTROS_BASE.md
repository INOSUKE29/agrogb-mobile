# MÓDULO 03 - CADASTROS BASE E ESTRUTURAIS

O Módulo 03 define os pilares de dados estáticos ou semiestáticos (a "Biblioteca Global"). Quase todas as outras telas dependem de entidades criadas aqui.

## 1. TELA: `CadastroScreen.js` (Biblioteca Global / T05)

### 1.1. Objetivo Funcional
Cadastrar Insumos, Produtos, Máquinas, Clientes, Fornecedores e Funcionários de maneira unificada.
- **Gatilho de Origem:** Menu Mais -> Cadastros (ou atalho "Novo Produto").
- **Permissão Mínima:** Administrador.

### 1.2. Comportamento de Tela e Gestos
- **Toque (Tap):** Alternar entre abas (Insumos, Pessoas, Máquinas). Clicar no FAB (+) para adicionar.
- **Deslizar (Swipe/Long Press):** Ação sobre um item da lista para Editar ou Excluir.

### 1.3. Dados de Entrada (Mapeamento de Validação)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Nome** | Alfanumérico | O sistema **não deve** permitir itens duplicados no mesmo perfil de catálogo. | Remover espaços excedentes e caracteres especiais inválidos (`SQL Injection protection`). Validar unicidade no banco (case insensitive). | No *submit* (Salvar). | "Já existe um registro com este nome. Escolha um nome diferente para evitar duplicidade." |
| **Tipo** | Picker (Seleção) | **Apenas se** o tipo for selecionado (Insumo ou Produto), a operação de salvar será processada. | Validar se o valor está dentro dos Enums permitidos (`INSUMO`, `PRODUTO`, `MAQUINA`). | No *submit*. | "Selecione o tipo obrigatório (Insumo ou Produto) para o item." |
| **Unidade** | Picker (Seleção) | A movimentação de estoque **deve** respeitar a unidade de medida padrão cadastrada aqui. | Validar lista Enum. | No *submit*. | "A unidade de medida é obrigatória." |
| **Quantidade Inicial** | Numérico Decimal | **Se** for inserida uma quantia, ela deve ser formatada como estoque de abertura real. | Substituir vírgula por ponto, validar como Float. Prevenir valor nulo (fallback `0.0`). | No *blur* (formatação) e no *submit*. | "Formato de quantidade inválido. Insira apenas números." |

### 1.4. Ciclo de Vida e Persistência
- **Step 1:** Validações de completude e unicidade (Client-Side e DB SQLite).
- **Step 2:** Chama `insertCadastro()` do `database.js` -> Salva na tabela local `cadastro`.
- **Step 3:** Atualiza a FlatList local imediatamente.
- **Step 4:** Dispara `INSERT` na tabela `sync_outbox` para sincronização com Supabase (offline-first).

### 1.5. Rastreabilidade de Resultados
- **Quem consome?** `SmartAutocomplete` em Múltiplas Telas (Compras, Vendas, Manejo).
- **Impacto:** Se não houver itens cadastrados aqui, o Agrônomo não consegue lançar um manejo (falta insumo) e o ADM não consegue vender (falta produto).

---

## 2. TELA: `PropriedadesScreen.js` (T06)

### 2.1. Objetivo Funcional
Gerenciar Fazendas (Propriedades) e Talhões (Glebas/Lotes).
- **Gatilho de Origem:** Menu Mais -> Minhas Propriedades.
- **Permissão Mínima:** Administrador.

### 2.2. Comportamento de Tela e Gestos
- **Tap:** Abrir modal de criação de Fazenda. Clicar na Fazenda abre modal de Talhão.

### 2.3. Dados de Entrada (Mapeamento de Validação - Talhão)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Nome/Número** | Alfanumérico | Cada talhão **deve** ser identificável unicamente dentro da mesma fazenda. | Limpar espaços (`trim()`). | No *submit*. | "Nome do talhão em branco ou já existente." |
| **Área (Hectares)** | Numérico Decimal | A área do talhão **deve** ser estritamente maior que zero para compor os cálculos de produtividade. | Substituir `,` por `.`, converter para float e verificar `> 0`. | No *blur* (saída do campo) e *submit*. | "A área precisa ser um valor numérico válido e maior que zero." |

### 2.4. Ciclo de Vida e Persistência
- **Step 1:** Inserção em `fazendas` e `talhoes` (via Foreign Key).
- **Step 2:** Salva localmente (SQLite) e envia para fila `sync_outbox`.

### 2.5. Rastreabilidade de Resultados
- **Quem consome?** Telas de Caderno de Campo (`Manejo`), que necessitam apontar exatamente *onde* a operação foi realizada para rateio de custos.
