# MÓDULO 04 — OPERAÇÕES DE CAMPO E MANEJO AGRONÔMICO

Este documento detalha o fluxo de operações de campo, abordando a visão do Produtor (Aplicações, Monitoramento) e do Agrônomo (Receituário), bem como a centralização dessas informações no Caderno de Campo.

---

## 1. TELA: `AplicacoesScreen.js` (Produtor/Operador)
**Função:** Registro de aplicações de defensivos e controle fitossanitário.
**Como Acessa:** Dashboard > Botão Rápido ou Menu "Aplicações".
**Componentes Principais:**
- **Seletores via Modal:** Talhão (`talhoes` via Cadastro Base) e Produto (`cadastro` via Cadastro Base).
- **Gesto/UI:** Modais customizados para seleção de área e insumo (conectados à biblioteca global).
- **Inputs:** `praga_alvo` (Praga Alvo), `dose_ha` (Dose/ha), `carencia_dias` (Carência).
**Persistência (Onde Salva):** 
- Insere na tabela `aplicacoes` (sqlite local) via `ManejoService.registrarManejo`.
- Registra na fila de sincronização `sync_outbox`.
**Onde Reflete:**
- Aparece no histórico da própria tela (`history`).
- Compõe o histórico unificado no `CadernoCampoScreen.js`.
- O período de carência é utilizado para bloquear/avisar sobre colheitas prematuras.

---

## 2. TELA: `MonitoramentoScreen.js` (Produtor/Agrônomo)
**Função:** Registro de pragas, doenças, fotos do campo e análise com IA (Inteligência Artificial).
**Como Acessa:** Dashboard > Menu "Monitoramento".
**Componentes Principais:**
- **SmartAutocomplete:** Seleção de Talhão/Área.
- **Inputs:** `observacao` (Texto livre).
- **Mídia:** Integração com Câmera (Tirar foto da praga) e Anexo de PDF.
- **Diagnóstico IA:** Envia dados/fotos para serviço de IA analisar sintomas e sugerir controles (Integração com `AIService`).
- **Base Técnica (KB):** Aba de consulta de biblioteca de pragas/doenças (tabela `base_conhecimento_pro`).
**Persistência (Onde Salva):**
- Registros na tabela `v2_monitoramentos`.
- Arquivos salvos localmente e linkados em `v2_monitoramentos_midia`.
- Análise da IA salva na tabela `analise_ia`.
- Fila de sync `sync_outbox`.
**Onde Reflete:**
- Gera relatórios em PDF compartilháveis.
- Pode servir de base para o Agrônomo criar um Receituário.
- Registrado no `CadernoCampoScreen.js`.

---

## 3. TELAS: `ReceitasScreen.js` e `CreateRecommendationScreen.js` (Visão Agrônomo)
**Função:** O Agrônomo elabora prescrições (receituários agronômicos) para os Produtores.
**Como Acessa:** Dashboard do Agrônomo > Prescrições > Nova Prescrição.
**Componentes Principais:**
- **Seletores Modais:** Seleciona Cliente (Produtor) e Talhão do Cliente.
- **Tabs Gesto:** Alterna entre ADUBAÇÃO GOTEJO e FOLIAR.
- **Tabela Dinâmica:** Adição de linhas dinâmicas de Insumos (`recipeRows`).
- **Autocompletar de Produtos:** Sugere produtos globais ou do `cadastro` do cliente conforme digita.
- **Outputs:** Geração de PDF oficial da prescrição e envio via WhatsApp.
**Persistência (Onde Salva):**
- Tabela `recommendations` e `recommendation_items` (via `RecommendationService.createRecommendation`).
- Enviado ao servidor (`sync_outbox`).
**Onde Reflete:**
- O produtor recebe a receita e ela entra no status `PENDING`.
- Reflete no app do Produtor como uma "Tarefa" a ser executada/aplicada.

---

## 4. TELA: `CadernoCampoScreen.js` (O Hub)
**Função:** Linha do tempo centralizada de toda a história da fazenda.
**Como Acessa:** Dashboard > "Caderno de Campo" ou "Histórico".
**Componentes Principais:**
- **Timeline UI:** `FlatList` renderizando cartões com ícones e cores diferentes dependendo do evento.
- **Filtros (Chips):** Permite filtrar por `PLANTIO`, `MANEJO` (Aplicações), `FINANCEIRO` (Custos/Vendas), `COLHEITA`.
**Fonte de Dados:**
- Faz um `UNION` ou leitura agregada de diversas tabelas: `plantio`, `aplicacoes`, `financeiro`, `v2_monitoramentos`.
**Onde Reflete:**
- É uma tela puramente de leitura (Read-Only) para o gerente da fazenda entender o status operacional e cronológico de tudo que foi feito, com base no que foi alimentado pelas outras telas deste módulo.

---

## RESUMO DA INTEGRAÇÃO
1. **Cadastro Base (Módulo 03)**: Alimenta todos os inputs deste módulo (Fornece as listas de Talhões e Produtos).
2. **Operações (Módulo 04)**: Registram-se Aplicações, Monitoramentos e Receitas com base nesses dados.
3. **Consolidação**: Tudo é centralizado no `CadernoCampoScreen` para histórico da fazenda.
