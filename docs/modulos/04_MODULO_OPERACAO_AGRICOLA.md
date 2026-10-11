# MÓDULO 04 - OPERAÇÕES DE CAMPO E AGRONOMIA

Coração operacional do sistema. Usado pelo Agrônomo no campo (geralmente offline) para registrar tudo o que acontece biologicamente ou mecanicamente na fazenda.

## 1. TELA: `ManejoScreen` / `AplicacoesScreen.js` (T07)

### 1.1. Objetivo Funcional
Registrar uma aplicação de insumo ou intervenção (Plantio, Colheita, Pulverização) em um Talhão.
- **Gatilho de Origem:** Tab "Manejo" ou Atalho "Novo Manejo".
- **Permissão Mínima:** Agrônomo / ADM.

### 1.2. Comportamento de Tela e Gestos
- **Tap:** Escolher Talhão, Data e Tipo de Operação.
- **Interativo:** Adicionar múltiplos insumos numa mesma operação (Lista dinâmica).

### 1.3. Dados de Entrada (Mapeamento de Validação)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Talhão** | SmartSelector | **Somente** talhões previamente cadastrados na fazenda ativa podem receber manejos. | Validar UUID (ForeignKey) do talhão selecionado. | No *submit*. | "Selecione um Talhão válido para registrar o manejo." |
| **Data da Operação** | DatePicker | A data do manejo **não pode** ser futura. | Validar se Data <= Data Atual do sistema (considerando timezone local). | Ao selecionar (Blur/Change). | "A data da operação não pode ser no futuro. Selecione a data de hoje ou anterior." |
| **Operação (Tipo)** | Picker | **Apenas se** a operação for especificada, os cálculos corretos de safra serão acionados. | Validar presença contra Enum (`PLANTIO`, `MANEJO`, `COLHEITA`, etc). | No *submit*. | "Selecione o tipo de operação (ex: Plantio, Colheita)." |
| **Insumo Utilizado** | Lista Dinâmica | O usuário **somente** pode apontar a saída de insumos que possuam cadastro válido. | Garantir UUID válido. | Ao adicionar item à lista. | "Insumo inválido ou não cadastrado." |
| **Quantidade do Insumo** | Numérico Decimal | A quantidade consumida **deve** ser rigorosamente maior que zero. | Substituir vírgula por ponto, validar > 0. | No *blur* da linha. | "A quantidade do insumo precisa ser maior que zero." |

### 1.4. Ciclo de Vida e Persistência
- **Step 1:** Validação da Data, Operação e Insumos (linhas sem quantidade são bloqueadas ou ignoradas).
- **Step 2:** Insere Cabeçalho em `caderno_campo`.
- **Step 3:** Itera sobre a lista de Insumos e insere cada um em `caderno_insumos`.
- **Step 4:** **Efeito Colateral (Estoque):** Chama `atualizarEstoque()` para descontar as quantidades utilizadas.
- **Step 5:** Cria payloads no `sync_outbox` para envio à nuvem.

### 1.5. Rastreabilidade de Resultados
- **Estoque:** Reduz o saldo dos insumos (Módulo 06).
- **Custos:** O custo médio do insumo aplicado é creditado àquela Safra/Talhão (Custeio no Módulo 05).

---

## 2. TELA: `MonitoramentoScreen.js` (T08)

### 2.1. Objetivo Funcional
Registro de pragas, doenças, daninhas ou anomalias no campo com evidência fotográfica.
- **Gatilho de Origem:** Dashboard Agrônomo -> Monitoramento.
- **Permissão Mínima:** Agrônomo.

### 2.2. Comportamento de Tela e Gestos
- **Câmera / Galeria:** Botão invoca API nativa (`expo-image-picker`) para capturar evidência fotográfica da praga.

### 2.3. Dados de Entrada (Mapeamento de Validação)

| Campo de Input | Tipo de Teclado/Dado | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) | Mensagem de Erro (Feedback) |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Diagnóstico / Alvo** | Texto Livre | A identificação **deve** ser clara para que o ADM compreenda o problema. | Higienização de injeções (`trim`, remover tags HTML). | No *submit*. | "O diagnóstico não pode estar vazio. Descreva o que encontrou no campo." |
| **Nível de Severidade** | Picker | Uma severidade **deve** ser atribuída para priorização de resposta (Baixa/Média/Alta). | Validação Enum. | No *submit*. | "Selecione o nível de severidade (Baixo, Médio, Alto)." |
| **Foto da Evidência** | Binário (Imagem) | Opcional, porém o sistema **sugere** fortemente a inserção em severidades ALTAS. | Checar tamanho da imagem se possível, comprimir em JPEG/WebP. | Na captura da Câmera. | "Falha ao anexar imagem. Tente capturar novamente." |

### 2.4. Ciclo de Vida e Persistência
- **Step 1:** Grava os dados descritivos em `v2_monitoramentos`.
- **Step 2:** Salva o caminho da foto (URI local `file://`) na tabela `v2_monitoramentos_midia`.
- **Step 3:** Aciona `sync_outbox` para ambos os registros com ação `INSERT`.

### 2.5. Rastreabilidade de Resultados
- **SyncWorker (Módulo 07):** Fará o upload do arquivo de imagem para o Storage na nuvem quando houver internet, limpando a mídia do celular.
- **Receituário:** Monitoramentos severos alertam a propriedade e frequentemente acionam a necessidade de Receituário Agronômico (`CreateRecommendationScreen.js`).
