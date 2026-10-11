# DOCUMENTO 02 – DASHBOARD, NAVEGAÇÃO, DESIGN SYSTEM E UX/UI OFICIAL DO AGROGB

## 1. OBJETIVO E FILOSOFIA VISUAL
Este documento define a aparência oficial, organização das telas, navegação e experiência do usuário do AgroGB. O aplicativo **deve transmitir:** Profissionalismo, Tecnologia, Organização, Facilidade de uso e Confiabilidade (evitando aparência de app genérico ou sistema antigo).

---

## 2. IDENTIDADE VISUAL OFICIAL

### Tema Escuro (Padrão Principal)
Projetado para uso prolongado no campo, menor fadiga visual e aparência premium.
*   **Base:** Azul profundo, preto azulado e tons escuros elegantes (`#071224`, `#081728`, `#0A1930`).
*   **Proibido:** Telas totalmente brancas, cards brancos excessivos, fundos cinza genéricos.

### Cores Secundárias e Funcionais
*   **Verde:** Sucesso, Produção, Operações concluídas.
*   **Amarelo:** Alertas, Atenção.
*   **Vermelho:** Erros, Pendências.
*   **Azul:** Informações, Navegação.

---

## 3. ESTRUTURA DO MENU PRINCIPAL

### Menu Agricultor
Dashboard > Talhões > Culturas e Safras > Manejo da Lavoura > Monitoramento > Estoque > Compras > Financeiro > Relatórios > Biblioteca Global > Equipe > Perfil > Configurações.

### Menu Agrônomo
Dashboard Técnico > Clientes > Propriedades > Recomendações > Receitas > Visitas > Protocolos > Biblioteca Global > Relatórios Técnicos > Perfil > Configurações.

### O Novo Centro: "Manejo da Lavoura"
O "Manejo da Lavoura" centraliza operações de campo em abas internas, limpando o menu lateral.
*   **Abas Internas:** Dashboard, Adubação, Fertirrigação, Irrigação, Aplicações, Clima, Recomendações, Receitas.

---

## 4. REGRAS DE NAVEGAÇÃO E UX
*   **Regra dos 3 Cliques:** Todo usuário deve chegar em qualquer funcionalidade em no máximo 3 cliques.
*   **Sem Becos Sem Saída:** Telas/Modais devem ter "Voltar", "Cancelar" ou "Fechar".
*   **Feedback Visual:** Toda ação exige resposta (Sucesso, Erro com mensagem clara). Proibido usar "Erro desconhecido".
*   **Carregamento (Loading):** Sempre mostrar Spinner ou Skeleton.
*   **Responsividade Mobile:** Campos nunca podem ultrapassar a tela, cortar conteúdo ou esconder botões.

---

## 5. ESTRUTURA DE COMPONENTES
*   **Formulários:** Título > Descrição > Campos > Ações (Salvar, Cancelar, Voltar).
*   **Listagens (Tabelas/Cards):** Pesquisa, Filtro, Ordenação e Paginação. Visualizar, Editar, Excluir.
*   **Perfil e Configurações:** Devem existir em todas as versões (com controle de PIN, Biometria, Tema).
*   **Botões em Desenvolvimento:** Se não existir a função, deve mostrar "Em Desenvolvimento". Botão morto é proibido.

---

## 6. REGRA DE REGRESSÃO
Uma tela aprovada nunca pode voltar para uma versão anterior. O objetivo final é uma experiência rápida, organizada e profissional, que aguente o uso diário no campo sem causar confusão visual.

---

## 7. STATUS DE IMPLANTAÇÃO V8 PREMIUM (CONCLUÍDO)
A arquitetura visual atingiu o padrão **AgroGB Black Premium V8** ao longo de todas as telas essenciais. A identidade agora abraça um formato de *Super App* elegante, espelhando frameworks de ponta:

*   **Dashboards e Grids:** A `HomeScreen` usa um Grid 4x4 compacto (estilo Nubank/Apple) com ícones brancos em fundo escuro, `Glow` verde no card de boas-vindas. Outras telas como `Categorias` usam Grid de 3 colunas para legibilidade máxima.
*   **Fim dos Modais Espremidos:** Modais flutuantes minúsculos (antigo problema em *Custos* e *Frota*) foram banidos e substituídos por telas limpas em `Fullscreen` com backgrounds dark e formatação outline, eliminando acidentes de "fat-finger".
*   **Relatórios e BI Elevados:** Todos os gráficos e listagens financeiras receberam contornos premium de cor e sombreamentos condizentes com a estética de TradingView.
*   **Perfis *iOS Config*:** Informações do usuário dispostas em listagens escuras com contornos fluídos estilo configuração de iPhone (`#1C1C1E`), abandonando divisórias agressivas.
