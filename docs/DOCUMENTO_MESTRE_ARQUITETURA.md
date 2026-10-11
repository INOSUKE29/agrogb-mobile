# 🏆 DOCUMENTO MESTRE DE ARQUITETURA E REGRAS OFICIAIS DO AGROGB

> [!IMPORTANT]
> **A LEI SUPREMA DO AGROGB:**
> **NÃO RECRIAR FUNCIONALIDADES DO ZERO.**
> Antes de alterar qualquer módulo, a IA (ou desenvolvedor) é **OBRIGADA** a verificar este documento para responder:
> 1. Já existe decisão anterior sobre isso?
> 2. Já existe tela mais nova aprovada?
> 3. Já existe fluxo ou regra aprovada?
> 4. Já existe arquitetura aprovada?
> 5. A alteração quebra algo já existente?
> *Se a resposta for SIM para qualquer uma, a estrutura aprovada deve ser PRESERVADA E EVOLUÍDA. Nunca substituída por versão inferior.*

---

## 1. DESIGN SYSTEM OFICIAL

### Identidade Visual e Tema Principal
*   **Foco:** Uso diário no campo, ERP moderno, aparência premium.
*   **Aprovado (Tema Escuro Oficial):** Azul profundo, preto azulado e tons profundos com contraste elegante.
    *   Cores exatas: `#071224`, `#081728`, `#0A1930`.
*   **PROIBIDO:** Telas predominantemente brancas, cards claros excessivos, visual genérico amador.

---

## 2. REGRAS DE UX (EXPERIÊNCIA DO USUÁRIO)

*   **Todo Botão Funciona:** Nunca exibir botões vazios (ex: Irrigação, Equipes, Biblioteca, Recomendações) se não estiverem implementados. **Regra:** Ocultar, Implementar ou marcar como "Em Desenvolvimento".
*   **Tolerância Zero à Tela Preta:** Se ocorrer erro, exibir "Erro ao carregar dados". NUNCA congelar numa tela preta vazia.
*   **Tolerância Zero a Becos Sem Saída:** Toda tela OBRIGATORIAMENTE deve possuir as opções Voltar, Cancelar ou Fechar. Nenhuma exceção.
*   **Nunca Travar o Usuário:** Se houver erro, mostre mensagem legível e permita voltar ao menu anterior.
*   **Heurística de Prevenção de Erros (Nielsen 5):** Ações destrutivas (deleção, descarte) devem obrigatoriamente possuir uma etapa de confirmação via Modal/Alert para evitar o "fat-finger error".
*   **Heurística de Controle (Nielsen 3):** O usuário deve sempre ter uma rota de saída de emergência ("Cancelar" ou "Voltar") bem delineada e acessível.
*   **Lei do Fluxo Não-Bloqueante no Campo (Paradoxo da Roça):** O aplicativo **NUNCA DEVE TRAVAR UMA OPERAÇÃO FINANCEIRA OU FÍSICA** por falta de dados cadastrais (ex: vender sem estoque, ou comprar um produto não cadastrado). O fluxo deve prosseguir, salvando o estado corrompido de forma rastreável (Estoque Negativo) e acionando um alerta passivo na `Central de Pendências` para que o administrador corrija depois. O trabalho no trator não pode parar.
*   **Psicologia das Cores de Segurança Financeira:** Além do Azul Competente (confiança), utilizar:
    *   **Preto Sólido / Dark Slate:** Transmite peso, estabilidade, solidez e precisão binária.
    *   **Verde:** Transmite harmonia, tranquilidade e equilíbrio na tomada de decisão.
    *   **Laranja/Amarelo:** Utilizado estrategicamente para chamar atenção a coberturas, pendências e cadastros faltantes.
    *   **Vermelho:** Risco extremo e saldos de estoque/caixa negativos.

---

## 3. LOGIN E AUTENTICAÇÃO

### Fluxo Oficial Inviolável
1. Login
2. Validação
3. Carregar Perfil
4. Carregar Permissões
5. Carregar Fazenda
6. Dashboard

**Proibido:** Login > Congelar.
**Biometria e PIN:**
*   Se o SecureStore corromper, o sistema deve limpar automaticamente e recriar credenciais sem exigir ação manual.
*   O PIN e a Biometria usam a **mesma sessão**. Não existem sistemas isolados. Tudo termina obrigatoriamente na função master `authenticateUser()`.

---

## 4. REGRAS DE IMPORTAÇÃO (A ARMADILHA DO RUNTIME)

> [!WARNING]
> **O Cuidado com Auto-Imports:** O motor JS (Hermes) e o Bundler (Metro) perdoam importações que existem no pacote, mas quebram silenciosamente no celular.
> **Regra de Ouro Absoluta:**
> *   `StyleSheet`, `Animated`, `View`, `Text` ➔ **SEMPRE** de `'react-native'`.
> *   `useState`, `useEffect`, `createContext` ➔ **SEMPRE** de `'react'`.
> Se você inverter (ex: tentar puxar `StyleSheet` do `'react'`), o build passa, o CI/CD passa, mas o aplicativo dá Crash Tela Preta (Undefined) no dispositivo do usuário final.

---

## 5. PERFIL E CONFIGURAÇÕES

Todo usuário deve acessar e visualizar, obrigatoriamente:
*   **Perfil:** Nome, Email, Telefone, Plano.
*   **Configurações:** Tema, Notificações, PIN, Biometria, Privacidade, Logout.

---

## 5. MÓDULOS OBRIGATÓRIOS DO SISTEMA

### Biblioteca Global (O Cérebro da IA)
*   **Fluxo:** Cadastro Local > Solicitação > Aprovação ADM > Biblioteca Global > Disponível para todos.
*   **Estrutura Atual:** Culturas, Produtos, Problemas Fitossanitários, Resultados Reais, Misturas, Protocolos, Fichas Técnicas, Bulas, Imagens.
*   **[EXPANSÃO FUTURA - EM ABERTO]:** A Biblioteca Global atual é fortemente focada em **Produtos e Insumos**. Existe o registro no roadmap de que, futuramente, a plataforma poderá evoluir para catalogar **Doenças de cada plantio**, permitindo o anexo de fotos reais de campo, histórico de incidência e inteligência avançada de identificação por imagem. (Observação: Essa feature está em fase de ideação e pode ou não ser implementada nas próximas fases).

### Catálogo de Produtos
*   **Aprovado:** Não é apenas um bloco de "Observações".
*   **Estrutura Exigida:** Resumo, Descrição Técnica, Fabricante, Classe, Nutrientes, Princípios Ativos, Dose, Ficha Técnica, Bula, Imagens.

### Gestão de Usuários
*   Deve escalar. Tabela simples é **proibida**.
*   **Estrutura:** Pesquisa, Filtros, Paginação, Último Acesso, Plano, Status, Histórico, Auditoria.

### Recomendações Agronômicas
*   Módulo próprio contendo: Recomendações, Prescrições, Anexos, Histórico.

### Receitas
*   **Status Aprovado:** Versão Nova (Evoluída). O retorno de versões antigas é considerado regressão crítica e viola a Lei Suprema.

### Clima
*   Deve possuir: Temperatura, Chuva, Vento, Umidade, Previsão (Proibido ser apenas botão estético sem função).

### Talhões
*   Deve permitir: Cadastro, Edição, Área, Cultura, Histórico (Sem falhas de gravação).

---

## 6. ROTINAS DE TESTE DE PREVENÇÃO (QA)

A infraestrutura deverá contar obrigatoriamente com bloqueios sistêmicos caso:
1.  **Login falhe:** Senha, PIN ou Biometria falhou? Compilação bloqueada.
2.  **Navegação quebre:** Teste de rota faltante = erro crítico.
3.  **Banco Dessincronizado:** Coluna/Tabela chamada no código não existe no Supabase (ex: `nome_completo`) = publicação bloqueada.
4.  **Sessão Zumbi:** Instalações novas recuperando caches velhos/inválidos = falha crítica. A sessão de nova instalação deve ser "não autenticada" sempre.
5.  **Exaustão de Memória ("Comportamento Neymar"):** Listas grandes e processamento de imagens devem usar Lazy Loading estrito (`initialNumToRender` no FlatList) para evitar encerramento forçado do SO (Crash de RAM). O app não pode ser o "centro de atenção" do processador.

---

## 7. ARQUITETURA DE MÓDULOS E PERMISSÕES (RBAC)

O princípio básico é: **O Agricultor é o dono dos dados da fazenda.** Ele possui acesso total ao ciclo operacional, financeiro e administrativo. O **Agrônomo** detém acesso às ferramentas de consultoria técnica especializada.

### Módulo de Adubação (Core Operacional)
O Agricultor tem acesso irrestrito para criar:
1. **Programas de Adubação:** (Ex: Plantio > Desenvolvimento > Floração)
2. **Adubação de Solo e Foliar:** (Produto, Dose, Unidade, Data, Talhão, Equipamento)
3. **Fertirrigação:** (Produto, Quantidade, Tanque, Tempo)
4. **Calendário e Histórico:** Rastreabilidade total das aplicações (Hoje, Atrasadas, Próximas, Concluídas).

### Multisessões (Ecossistema Compartilhado)
Permite que múltiplos usuários operem a mesma fazenda (`fazenda_id`):
*   **Proprietário (João):** Controle total, gerencia convites e acessos.
*   **Agrônomo (Pedro):** Convidado. Pode transitar entre Fazenda A, B e C (Botão: Trocar Fazenda). Cria recomendações, programas e receitas.
*   **Gerente:** Executa, registra e aprova operações.
*   **Operador:** Apenas informa execução e registra atividades.

### Exclusividades do Perfil Agrônomo
*   Criar Recomendações Técnicas Oficiais e Prescrições.
*   Emitir Receitas Agronômicas (Documento oficial com assinatura).
*   Realizar consultoria formal e emitir laudos.
*   Alimentar a Biblioteca Global Técnica.
*   Compartilhar recomendações entre múltiplos produtores.

### O Que o Agricultor PODE e NÃO PODE
*   **PODE visualizar, receber e confirmar:** Recomendações e Receitas enviadas pelo Agrônomo. Pode anexar evidências de que executou a recomendação (o sistema gera a aplicação no caderno de campo).
*   **NÃO PODE:** Emitir receitas oficiais ou criar recomendações técnicas formais (prescrições).
*   **PODE utilizar a IA AgroGB:** Para diagnóstico de problemas, sugestões operacionais e auxílio em planejamento.
*   **PODE gerir Estoque, Compras, Custos e Vendas:** Acesso total à gestão corporativa da propriedade (ERP).

> [!TIP]
> **Estratégia de Testes (Fase Atual):** Não impor restrições de paywall ("Planos Grátis/Pro") durante a fase de validação. O sistema deve ser testado com acesso operacional completo para garantir a estabilidade das permissões cruzadas antes da ativação da monetização.

---

## 8. NOVA ESTRUTURA DO MENU PRINCIPAL (CLEAN UX)
Fica **proibido** criar um menu lateral gigantesco e poluído. Funcionalidades relacionadas ao campo não devem ficar soltas no menu principal.

### O Menu Lateral Fixo (Limpo)
*   Dashboard
*   Talhões
*   **Manejo da Lavoura** *(Nova Central)*
*   Monitoramento
*   Estoque
*   Compras
*   Financeiro
*   Relatórios
*   Biblioteca Global
*   Equipe
*   Configurações

### A Central "Manejo da Lavoura" (Navegação por Abas Internas)
Ao clicar em "Manejo da Lavoura", o sistema abre uma área completa estruturada por abas:
*   **Dashboard Interno:** Resumo de aplicações, próximas atividades, alertas e clima resumido.
*   **Aba 1 – Adubação:** Subtelas para Solo, Cobertura, Correção, Foliar (Nutrientes/Histórico) e Programas.
*   **Aba 2 – Fertirrigação:** Programações, Aplicações realizadas, Tanques, Histórico e Custos.
*   **Aba 3 – Irrigação:** Programação, Histórico, Consumo, Setores, Equipamentos.
*   **Aba 4 – Aplicações:** Fungicidas, Inseticidas, Herbicidas, Biológicos, Adjuvantes, Histórico.
*   **Aba 5 – Clima e Estação:** Tempo Atual, Previsão, Chuva, Temperatura, Umidade, Vento, Histórico.
*   **Aba 6 – Recomendações:** Recomendações do Agrônomo (Pendentes, Executadas, Arquivadas).
*   **Aba 7 – Receitas:** Receitas Agronômicas emitidas pelo Agrônomo.

---

## 9. PERMISSÕES OFICIAIS DO AGRÔNOMO (O RESPONSÁVEL TÉCNICO)

Enquanto o Agricultor administra, o Agrônomo **acompanha, orienta, planeja e documenta tecnicamente**.

### Dashboard e Visão Técnica
*   O Agrônomo visualiza: Total de clientes/propriedades, Recomendações (pendentes/executadas), Receitas emitidas, Visitas, Problemas em acompanhamento e Alertas.
*   **Gestão de Clientes e Propriedades:** O Agrônomo pode alternar livremente entre múltiplos clientes e propriedades sem precisar refazer login. Ele visualiza indicadores produtivos e mapas, mas **NÃO PODE** excluir propriedades do cliente.

### Superpoderes (Funções Exclusivas)
O Agrônomo é a única entidade com permissão sistêmica para:
1.  **Criar Recomendações Técnicas:** Diagnosticar problemas e prescrever produtos, doses, prazos e anexar laudos.
2.  **Criar Programas Técnicos Completos:** Programas de Adubação (Solo, Foliar), Programas de Fertirrigação/Irrigação e Programas Fitossanitários (Preventivo/Curativo) divididos por fases da cultura.
3.  **Emitir Receitas Agronômicas:** Geração de documentos legais com assinatura técnica, informando cultura, área, dose e intervalo de segurança.
4.  **Registrar Visitas e Emitir Laudos:** Módulo para agendar/registrar visitas, anexar geolocalização, fotos e emitir laudos nutricionais/fitossanitários.
5.  **Interpretar Análises:** Registrar deficiências, excessos e limitações de análises de solo/foliares fornecidas pelo cliente.
6.  **Alimentar a Biblioteca Global:** Submeter novos protocolos, produtos e casos de campo para o cérebro da IA.

*Rastreabilidade Total:* Todos os passos do Agrônomo geram histórico imutável (Recomendações, Receitas, Visitas e Programas) garantindo compliance e proteção jurídica.

---

## 10. INTERFACE UNIFICADA PREMIUM (SCREENLAYOUT)
A era de telas dispersas e cabeçalhos duplicados acabou. Toda a fundação visual agora repousa sobre o **`ScreenLayout`**, um componente wrapper de segurança que engloba:
- Trato automático de Notch/SafeArea (iOS/Android).
- Renderização do Gradiente Linear V8 (Ex: `#111827` a `#0F172A`).
- Acomodação padronizada de Botões de Voltar e KPIs dinâmicos via prop `headerContent`.

**REGRA MESTRA:** Nenhuma tela (`src/screens/*`) deve instanciar `LinearGradient` de fundo solto ou `SafeAreaView` no root. Tudo deve estar envelopado no `<ScreenLayout>`. Retornar a interfaces genéricas ou desenhar cabeçalhos manuais com `LinearGradient` está permanentemente vetado pelo padrão V8 Premium.

---

## 11. PIPELINE DE CI/CD: TOLERÂNCIA ZERO PARA IMPORTS ("REGRA DE OURO")
O sistema adota uma pipeline de automação pesada no GitHub Actions. Qualquer erro de resolução de módulo (*Module Not Found*) detectado na Nuvem causará a quebra fatal do Android Bundler (`createBundleReleaseJsAndAssets`).

**REGRA DE OURO:** Antes de comitar códigos estruturais e de refatoração, é **OBRIGATÓRIO** validar a estrutura executando a emulação de empacotamento JS (Metro Bundler) com o comando `npx expo export -p android`. O GitHub Actions é estritamente configurado para derrubar qualquer compilação que utilize dependências zumbis (ex: `react-native-uuid` ao invés do padrão local `uuid`), garantindo que apenas APKs nativos imaculados cheguem à etapa de assinatura.
