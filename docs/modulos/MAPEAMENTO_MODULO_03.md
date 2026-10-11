# Mapeamento Funcional: Módulo 03 — Cadastros Base e Estruturais

Este documento descreve detalhadamente o fluxo, as regras de negócios, os campos e as integrações da camada de cadastros do AgroGB. Estes cadastros servem como a espinha dorsal de dados para os módulos de manejo, finanças e estoque.

## 1. Cadastro de Propriedades e Áreas

### 1.1 `PropriedadesScreen.js` (Fazendas)
- **O que faz:** Permite o registro e gestão das fazendas/propriedades físicas do usuário.
- **Tabela Local SQLite:** `propriedades`
- **Campos do Formulário:**
  - Nome da Propriedade (Obrigatório)
  - Área Total (Hectares)
  - Município / Estado
  - Matrícula / Registro
- **Regras de Negócio / UX:**
  - Ponto de partida estrutural: Tudo pertence a uma propriedade (Owner ID implícito ou explícito nas queries).
  - Utiliza `Modal` com fundo escuro e cards sobrepostos (`Card`, `AgroInput`) mantendo o contraste de alto nível (fundo claro/branco nos inputs para leitura).

### 1.2 `TalhoesScreen.js` (Talhões / Áreas Produtivas)
- **O que faz:** Subdivisão das propriedades em áreas de manejo menores (Talhões).
- **Tabela Local SQLite:** `areas` (geralmente com FK/relacionamento `propriedade_id`)
- **Campos do Formulário:**
  - Nome do Talhão (Ex: Talhão 01, Lote A)
  - Área (Hectares)
  - Tipo de Solo / Topografia
  - Observações
- **Regras de Negócio:**
  - Necessita que exista uma Propriedade pai vinculada.

### 1.3 `CulturasScreen.js` (Culturas e Plantios)
- **O que faz:** Cadastro dos tipos de cultivares que a fazenda gerencia (Ex: Soja, Milho, Tomate, Morango).
- **Tabela Local SQLite:** `culturas`
- **Regras de Negócio:**
  - Define o ciclo produtivo. Impacta diretamente o módulo de Manejo Agronômico, pois receituários são aplicados nas áreas que contém culturas específicas.

---

## 2. Estoque e Catálogo de Produtos

### 2.1 `CadastroScreen.js` (Insumos, Produtos Finais, Embalagens)
Este é o cadastro mais complexo do app (V8.0 Cadastro Rico).
- **O que faz:** Gerencia o catálogo unificado de tudo que entra (insumos/compras) e sai (produtos/vendas) da fazenda.
- **Tabela Local SQLite:** `cadastro` e tabelas de relacionamento (`receitas` para composição).
- **Fluxo UX/UI Premium (Regra de Ouro Aplicada!):**
  - Utiliza o componente nativo customizado `BottomSheet` (Gaveta deslizante com PanResponder) para seleção de categorias, evitando modais duros. Possui indicador de toque (barrinha cinza).
  - Scanner de código de barras embutido (Via tela `Scanner`).
- **Campos Dinâmicos (Por Categoria):**
  - **Base:** Nome, Unidade (KG, LT, HA, CX, SC, UNI), Tipo/Categoria, Fator de Conversão, Flags booleanas (`estocavel`, `vendavel`), Observação, Custos (Unitário / Venda).
  - **Defensivos/Biológicos:** Princípio ativo, Classe toxicológica, Bula.
  - **Fertilizantes/Bioestimulantes:** Composição, Nutrientes principais, Fabricante, Dose padrão recomendada.
- **Receitas (Ficha Técnica de Baixa):**
  - Permite configurar que a venda de "1 Cx de Morango Padrão" dê baixa automaticamente em "4 Cambucas" e "1 Caixa de Papelão" do estoque, através de vinculação de insumos.

---

## 3. CRM Agrícola (Pessoas e Entidades)

### 3.1 `EquipesScreen.js` (Colaboradores e Funcionários)
- **O que faz:** Gestão do time e hierarquia da fazenda.
- **Tabela Local SQLite:** `equipes`
- **Campos:** Nome Completo, Cargo/Nível (GERENTE, CAPATAZ, OPERADOR), Documento (CPF/RG).
- **UX/UI:** Identificação visual através de cores e badges de hierarquia.

### 3.2 `ClientesScreen.js` (Parceiros Comerciais - Compradores)
- **O que faz:** CRM para gerenciar para quem a produção é vendida.
- **Tabela Local SQLite:** `v2_clientes`
- **Campos:** Nome/Empresa, Telefone/WhatsApp, CPF/CNPJ, Endereço/Localização, Observações.
- **Regras de Negócio / UX (Regras de Ouro Aplicadas):**
  - Integração profunda nativa: Botões rápidos de ação (`ActionRoundBtn`) que disparam ligação (DeepLink `tel:`) ou abrem o WhatsApp (DeepLink `https://wa.me/...`).
  - **Captura de GPS (Location):** Botão que aciona a API `expo-location` para gravar a exata Latitude/Longitude do cliente no campo de endereço.
  - Lista em formato "Premium Card" com ícones e subtextos estilizados.

### 3.3 `FornecedoresScreen.js` (Parceiros Comerciais - Vendedores)
- **O que faz:** CRM para gerenciar as revendas e fabricantes de onde se compra os insumos.
- **Tabela Local SQLite:** `fornecedores`
- **Campos:** Nome/Razão Social, Nome do Contato, Telefone, Email, Observações.
- **UX/UI:** Card clean com distinção de contato/telefone.

---

## 4. Análise de Conformidade (Regras de Ouro & Vacinas)

| Requisito | Status | Arquivos | Observação |
| :--- | :---: | :--- | :--- |
| **Rolagem e BottomSheets (UX App 1ª Linha)** | ✅ APROVADO | `CadastroScreen.js` | Implementado `BottomSheet` animado com `PanResponder` e animações de spring. |
| **Gatilhos de Ação Rápidos** | ✅ APROVADO | `ClientesScreen.js` | Atalhos diretos para WhatsApp, Ligação e Captura GPS. |
| **Contraste de Inputs Escuros** | ✅ APROVADO | Todos os modais | Componente `AgroInput` sendo padronizado com fundo branco `#FFF` no modal escuro, facilitando leitura. |
| **Ausência de "Em Manutenção"** | ✅ APROVADO | Todas analisadas | Fluxo de CRUD fluído e funcional. Nenhuma tela bloqueante ou inútil. |
| **Offline-First com SQLite** | ✅ APROVADO | Todas analisadas | Inserções chamam as tabelas locais (ex: `v2_clientes`, `cadastro`) marcando o `last_updated`. Prontas para o `SyncWorker`. |

## Próximos Passos (Para o Mapeamento Geral):
Iniciar o **Módulo 04 — Operações de Campo (Manejo e Receituário)** para entender como o Agrônomo utiliza o Cadastro de Insumos (`CadastroScreen.js`) cruzado com o de Áreas (`TalhoesScreen.js`).
