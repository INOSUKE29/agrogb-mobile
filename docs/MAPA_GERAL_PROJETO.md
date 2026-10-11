# MAPA GERAL DO PROJETO AGROGB

Este é o índice central do mapeamento técnico completo do AgroGB. A arquitetura foi dividida em 7 módulos distintos que cobrem toda a operação da fazenda, desde o login até a gestão de estoque e o mecanismo offline.

## 🗂️ Módulos Mapeados

### 1️⃣ [Módulo 01: Core, Autenticação e Sincronização Inicial](file:///C:/Users/Bruno/.gemini/antigravity/brain/0dea86f6-86d7-4607-ae4c-0a0711bd4641/artifacts/DOCUMENTO_01_ARQUITETURA_GERAL.md) *(Artefato antigo de Arquitetura Geral atende a este escopo)*
- **Telas:** `LoginScreen`, `SplashScreen`
- **Função:** Autenticação, definição de perfil (Admin, Cliente, Agrônomo) e validação de sessão.

### 2️⃣ [Módulo 02: Dashboards e Navegação](file:///C:/Users/Bruno/.gemini/antigravity/brain/0dea86f6-86d7-4607-ae4c-0a0711bd4641/artifacts/MAPEAMENTO_MODULO_02.md)
- **Telas:** `DashboardScreen`, `AgronomoDashboardScreen`, `ClienteDashboardScreen`, `BottomTabNavigator`
- **Função:** Centro nervoso de roteamento, KPIs em tempo real, Atalhos rápidos baseados em cargo.

### 3️⃣ [Módulo 03: Cadastros Estruturais](file:///C:/Users/Bruno/.gemini/antigravity/brain/0dea86f6-86d7-4607-ae4c-0a0711bd4641/artifacts/MAPEAMENTO_MODULO_03.md)
- **Telas:** `PropriedadesScreen`, `CadastroScreen` (Biblioteca Global)
- **Função:** Gestão da infraestrutura da fazenda (Talhões, Culturas, Insumos, Maquinários, Equipes, Fornecedores). Fornece dados para os SmartSelectors.

### 4️⃣ [Módulo 04: Operações de Campo](file:///C:/Users/Bruno/.gemini/antigravity/brain/0dea86f6-86d7-4607-ae4c-0a0711bd4641/artifacts/MAPEAMENTO_MODULO_04.md)
- **Telas:** `CadernoCampoScreen`, `AplicacoesScreen`, `MonitoramentoScreen`, `CreateRecommendationScreen`
- **Função:** Coração agronômico. Onde ocorre a aplicação de insumos, identificação de pragas/doenças (com foto), e geração de receituário agronômico (PDF).

### 5️⃣ [Módulo 05: Financeiro e Custos](file:///C:/Users/Bruno/.gemini/antigravity/brain/0dea86f6-86d7-4607-ae4c-0a0711bd4641/artifacts/MAPEAMENTO_MODULO_05.md)
- **Telas:** `FinanceiroScreen`, `FinanceiroDashboardScreen`, `CustosScreen`, `CentroCustosScreen`
- **Função:** Controle do fluxo de caixa, registro de despesas, contas a pagar/receber e emissão da DRE e Margem Bruta.

### 6️⃣ [Módulo 06: Estoque e Logística de Vendas](file:///C:/Users/Bruno/.gemini/antigravity/brain/0dea86f6-86d7-4607-ae4c-0a0711bd4641/artifacts/MAPEAMENTO_MODULO_06.md)
- **Telas:** `EstoqueScreen`, `ComprasScreen`, `VendasScreen` (VendaFormScreen), `EncomendasScreen`
- **Função:** Gestão de suprimentos e safra. Entradas geram despesas; saídas geram contas a receber e baixas no estoque físico.

### 7️⃣ [Módulo 07: Mecanismo Offline-First](file:///C:/Users/Bruno/.gemini/antigravity/brain/0dea86f6-86d7-4607-ae4c-0a0711bd4641/artifacts/MAPEAMENTO_MODULO_07.md)
- **Arquivo/Função:** `SyncWorker.js`, tabela `sync_outbox`
- **Função:** Fila assíncrona local (SQLite) que capta alterações e efetua o upload para o Supabase (JSON e Mídia/Fotos) em background sem travar a navegação do usuário.

---

## 🎯 Conclusão

Com esse mapeamento completo, qualquer desenvolvimento, refatoração ou adição de funcionalidade no AgroGB passa a ser previsível. Entendemos agora exatamente quais telas "conversam" com quais tabelas, onde os `SmartSelectors` puxam dados e como o financeiro é impactado magicamente nos bastidores.
