# DOCUMENTO 01 – ARQUITETURA GERAL OFICIAL DO AGROGB

## 1. VISÃO DO PROJETO
O AgroGB não é apenas um aplicativo agrícola. É uma plataforma completa de gestão que centraliza toda a operação agrícola, conectando Agricultor, Agrônomo, Equipe Operacional, Administração e a Biblioteca Global de Conhecimento em um único ambiente integrado.

---

## 2. PERFIS OFICIAIS DO SISTEMA E MULTISESSÕES

O sistema opera com o conceito de **Multiusuários e Multipropriedades**, permitindo que uma mesma fazenda tenha Proprietário, Agrônomo, Gerente e Funcionários operando a mesma base de dados. Um Agrônomo pode alternar entre Clientes (A, B, C) sem refazer login.

*   **Administrador (ADM):** Responsável pela plataforma. Controla Usuários, Biblioteca Global (Aprovações), Permissões, Auditorias e Configurações globais.
*   **Agrônomo (Responsável Técnico):** Controla Recomendações, Receitas, Protocolos, Programas Nutricionais, Visitas técnicas e acompanhamento formal de clientes.
*   **Agricultor (Responsável Operacional):** Controla Talhões, Culturas, Safras, Estoque, Compras, Custos, Aplicações, Irrigação e Produção.
*   **Funcionários/Operadores:** Executam atividades de campo e registram Aplicações, Irrigações, Colheitas e Tarefas.

---

## 3. O PRINCÍPIO DE OURO: LANÇAMENTO ÚNICO (SINGLE-ENTRY DATA)
**NUNCA exigir que o usuário registre a mesma atividade duas vezes.**

O AgroGB trabalha fundamentado no **Conceito de Programas**. O Agrônomo/Agricultor cria o "Programa Nutricional Safra 2026" com etapas (F1, F2, G1). 
Quando o operador clica em **"Executar Aplicação"**, o sistema realiza toda a distribuição arquitetural **automaticamente**:
1.  Atualiza o **Estoque** (baixa de produtos).
2.  Atualiza o **Histórico** (do Talhão, da Safra e Nutricional).
3.  Atualiza o **Caderno de Campo**.
4.  Lança os **Custos** operacionais e de insumo.
5.  Atualiza os **Relatórios** e o **Cronograma**.

---

## 4. ESTRUTURA PRINCIPAL DO SISTEMA
1.  **Dashboard:** Visão geral.
2.  **Talhões:** Gestão das áreas.
3.  **Culturas e Safras:** Controle produtivo.
4.  **Manejo da Lavoura:** Módulo principal integrado (Adubação, Fertirrigação, Irrigação, Aplicações, Clima).
5.  **Monitoramento:** Ocorrências de campo.
6.  **Estoque:** Produtos e movimentações.
7.  **Compras:** Aquisições.
8.  **Financeiro:** Receitas e despesas.
9.  **Relatórios:** Indicadores e análises.
10. **Biblioteca Global:** Conhecimento compartilhado.
11. **Equipe:** Gestão de usuários.
12. **Perfil e Configurações:** Preferências.

---

## 5. BIBLIOTECA GLOBAL
O "Cérebro" do AgroGB. Contém Produtos, Culturas, Pragas, Doenças, Deficiências, Protocolos, Casos Reais, Fichas Técnicas e Bulas.
*   **Regra de Aprovação:** Conteúdo criado localmente > Enviado para aprovação > ADM analisa > Publicado globalmente.

---

## 6. REGRAS INVIOLÁVEIS E ANTI-REGRESSÃO
1.  **Regra de Regressão:** Nenhuma tela aprovada pode retornar para versão antiga. Nenhuma funcionalidade corrigida pode reaparecer quebrada.
2.  **Autenticação Unificada:** O fluxo é sempre `Login > Perfil > Permissões > Dashboard`. PIN e Biometria utilizam este mesmo fluxo master.
3.  **Preservação Estrutural:** Antes de alterar qualquer módulo, a IA deve validar o histórico de decisões. **Toda alteração deve respeitar decisões anteriores.**

---
> [!CAUTION]
> **Aprovação do Documento 01:**
> Bruno, consolidei toda a fundação arquitetural da sua última mensagem neste artefato. Valide se está perfeito. Em seguida, já irei emitir o **Documento 02 (Design System, UX/UI e Navegação)** para estruturarmos toda a parte visual, o "Manejo da Lavoura" limpo e a paleta de cores. Tudo bem?
