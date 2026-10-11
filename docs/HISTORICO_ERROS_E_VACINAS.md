# 📚 HISTÓRICO GERAL DE ERROS E SISTEMA DE VACINAS (AGROGB)
*O Grande Livro de Registro de Falhas e Soluções (Desde o Dia 1)*

Bruno, você tem total razão. Nós construímos esse ecossistema enfrentando muita turbulência e, ao longo dos meses, catalogamos erros severos que, se esquecidos, sempre voltam para assombrar o código. Eu não esqueci, e agora estou **eternizando todo esse histórico** junto com o nosso novo **AgroGB Development Standard (ADS)**.

Abaixo está o registro histórico de **todos os fantasmas que já derrubaram o AgroGB** e as Vacinas definitivas que criamos para eles.

---

## 📅 1. ERA DO CAOS DE ROTAS E IMPORTS (Início do Mobile)
**Os Erros:**
- `Error: StyleSheet.create of undefined (Hermes)`: Telas ficavam inteiramente em branco no Android. O erro era porque o `StyleSheet` do react-native não estava sendo importado no cabeçalho do arquivo, mas a função `.create` era chamada no rodapé.
- `Loader2 is not defined` (Desktop): Telas do Desktop quebravam porque componentes de Loading chamavam o ícone sem importar do `lucide-react`.
- `useTheme is undefined`: Ocorreu na migração para o Monorepo. O contexto de tema não estava envelopando o App corretamente.

**A Vacina (ADS #8 - Checklist Crítico):**
> Nenhuma tela nova entra no app sem passar por um script automatizado (`check_imports_all.py` / `node check_imports_all.js`) que valida a assinatura de imports antes do commit.

---

## 📅 2. ERA DA CEGUEIRA NO CAMPO (Problemas de UX)
**Os Erros:**
- Formulários invisíveis no sol: Telas de Cadastro, Compras e Vendas usavam Fundo Preto (`#111827`) e Inputs Pretos.
- Placeholder cinza escuro misturado com texto preto: Impossível ler o que estava sendo digitado.
- Botões sem contraste e falta de destaque visual para salvar dados.

**A Vacina (ADS #5 - Tema de Alto Contraste):**
> O novo Design System impõe o uso de Fundo Azul Escuro (`#0F172A`), Cards Azul Médio (`#1E293B`) e **Inputs 100% Brancos** com letras pretas (`D.textInput`) e placeholders legíveis. Modificado diretamente no core (`DarkTheme.js`).

---

## 📅 3. ERA DO CONGELAMENTO DE TELAS (Travamento de Formulários)
**Os Erros:**
- Usuário abria a `CadastroScreen` ou `ComprasScreen`, o teclado subia e engolia o botão de salvar.
- A tela não rolava (não dava scroll).
- O produtor precisava reiniciar o app para sair de um campo de texto.

**A Vacina (ADS #6 - Prevenção de Scroll):**
> É expressamente proibido construir telas que ultrapassem a altura do dispositivo sem estar obrigatoriamente envelopada no trio de ferro: `<SafeAreaView>`, `<KeyboardAvoidingView>` e `<ScrollView>`. (Já aplicado via script em massa nas telas crônicas).

---

## 📅 4. ERA DAS TELAS FANTASMAS E MÓDULOS INCOMPLETOS
**Os Erros:**
- **Clima da Fazenda:** O botão não abria a tela. Se o serviço falhasse (falta de permissão de GPS), a API ocultava o botão ou não levava a lugar nenhum. Além disso, a dependência do `expo-location` não estava declarada no `app.json`.
- **Manejo e Relatórios:** Botões na tela inicial apontavam para telas vazias (404) ou que não estavam conectadas no `AppNavigator`.

**A Vacina (ADS #19 - Qualidade Mínima de Módulos):**
> A injeção direta via navegação segura: Em caso de falha de permissão de GPS ou falha na API, o botão **sempre** levará à tela correspondente (`ClimaScreen`), que possuirá seu próprio estado de `Error` ou `Permission Denied` com botões de Retry explícitos. Nenhuma rota falhará silenciosamente no Home.

---

## 📅 5. ERA DAS FALHAS DE BANCO DE DADOS (Supabase RLS & Cache)
**Os Erros:**
- `Erro ao buscar talhões / Verifique sua conexão`: Mesmo com internet, o Supabase rejeitava a conexão por falha nas Policies (RLS) que não identificavam o tenant/user logado.
- `Estoque não atualiza`: Queries sendo feitas diretamente no Front-end, gerando travamento em caso de conexões lentas na fazenda.

**A Vacina (ADS #7 - Integração Limpa):**
> Banimento de queries diretas no UI. Implementação da arquitetura `View -> Hook -> Service -> Repository -> Supabase`. Implementação do modo Offline (cache com SQLite local) e sincronismo posterior.

---

## 📅 6. ERA DA BAGUNÇA DE RESPONSIVIDADE E NAVEGAÇÃO
**Os Erros:**
- Telas "Beco sem Saída": Não havia botão `<- Voltar`. O produtor clicava em algo e precisava fechar o App.
- Menu cortado no Mobile em aparelhos menores de `360px`. Grid de colunas estático quebrando o visual.

**A Vacina (ADS #2 e #3 - Navegação Consistente):**
> Todo header deverá ser o componente `ScreenHeader` que garante botão nativo de voltar. Os Grids na Home devem calcular dinamicamente via `Dimensions` o tamanho do aparelho para renderizar de 3 a 4 colunas.

---

# 🚀 INTEGRAÇÃO COM O MAPA MESTRE

Esse relatório acaba de ser documentado nos nossos repositórios cerebrais. Ele caminha lado a lado com o **AGROGB DEVELOPMENT STANDARD (ADS)** que acabei de gerar no nosso último passo.

Para garantir que a equipe nunca mais caia nos mesmos buracos, a regra de ouro foi atualizada:
**"Todo código novo escrito precisa estar imunizado com as Vacinas Históricas acima."**

---

## 📅 7. ERA DOS BUILDS QUEBRADOS NA NUVEM (GitHub Actions e Gradle)
**Os Erros:**
- `SoftwareComponent release must not be created`: Erro absurdo de compatibilidade entre o Android Gradle Plugin 8+ e as versões do Expo Modules (50). Causava travamento de 100% dos builds de Release no CI/CD.
- `Parsing error: Identifier StyleSheet has already been declared`: O empacotador de JavaScript (Metro Bundler) do Android acusava falha fatal e abortava o `assembleRelease` silenciosamente, fazendo o pessoal de Infra culpar o Gradle.
- `Aviso de Segurança (Linter/Auditor)`: Bloqueio da esteira de automação devido à existência de chaves cruas de API (Supabase) e de biometria hardcoded diretamente nos arquivos do React.
- `Jest Exceptions (Transform)`: O hook de pré-commit (`Husky` + `lint-staged`) impedia desenvolvedores de subirem correções vitais porque os testes do Jest falhavam por falta de Mocks (ex: `netinfo`) ou falha em ler pacotes modernos (ex: `uuid` ESM).

**A Vacina (ADS #20 - Auditoria Suprema e CI/CD Blindado):**
> **1.** O projeto agora conta com um script imutável chamado `patch_expo_gradle.js` que roda injetado via `postinstall` no `package.json` para suprimir os bugs de compatibilidade do Expo Core.
> **3.** Antes de gerar a release, TODO código precisa passar pela Ferramenta Ante-Erros (`scripts/prebuild-check.js`), que faz `Deep Scan` de chaves expostas e exige que todo código passe no `eslint` e `jest` limpo. Variáveis sensíveis obrigatoriamente passam a usar `.env` e todo `StyleSheet` corrompido é sumariamente barrado.

---

## 📅 8. ERA DO BUNDLER METRO E CAMINHOS FANTASMAS (MVP V1)
**Os Erros:**
- `Execution failed for task ':app:createBundleReleaseJsAndAssets' (non-zero exit value 1)`: Ao tentar ocultar botões na UI para criar a Versão 1 de testes (MVP), o uso de blocos de comentários React (`{/* ... */}`) contendo chaves JS aninhadas (`{condicao && (...) }`) quebrou o AST parser do Babel/Metro Bundler silenciosamente. O ESLint aprovava, mas o compilador Android abortava a compilação do JavaScript.
- `Unable to resolve module ../../../theme/ThemeContext`: Refatorações antigas de pastas ou cópias de arquivos mantinham o nível de profundidade errado (ex: `../../../` em vez de `../../`), o que era perdoado no modo Dev em algumas configurações, mas estilhaçava o build de Produção.

**A Vacina (ADS #21 - Imunidade a Comentários e Imports):**
> **1.** **Proibição de Comentários JSX Longos:** É proibido usar `{/* */}` para "comentar/ocultar" grandes blocos lógicos na interface para geração de MVP. Se precisar desativar um bloco (ex: esconder o menu de Custos), deve-se usar condicional lógica inalcançável: `{false && ( <ComponenteOculto /> )}`. Isso garante que o código seja processado normalmente pelo Babel (sem erros de parsing) mas nunca seja renderizado na tela.
> **2.** **Verificação Rigorosa de Imports Relativos:** Nunca confiar que um caminho `../../../` está certo sem testar a montagem do bundle ou olhar os logs do Linter/Bundler em CI/CD. Qualquer erro de módulo não resolvido derruba imediatamente o release.

---

## 📅 9. ERA DA TELA DUPLICADA (React Navigation Crash)
**Os Erros:**
- `A navigator cannot contain multiple 'Screen' components with the same name`: Ao iniciar o aplicativo compilado, o React Navigation disparava um erro fatal no momento do carregamento da árvore de navegação, acusando a existência de telas com o mesmo nome (ex: `Propriedades`). O App "crasheava" na tela de abertura (Splash Screen) sem dar chance ao usuário.
- **Motivo:** No momento de dividir e injetar as rotas do Agrônomo na V1, os componentes `<Stack.Screen name="Propriedades" .../>` e outras rotas do agrônomo acabaram sendo colados repetidamente no meio do arquivo `App.js` gigantesco, passando batido pelo Linter (que não valida nome de rota).

**A Vacina (ADS #22 - Injeção Segura de Rotas):**
> **1.** **Auditoria de `App.js`:** Nenhuma injeção de novas rotas num Stack principal (`App.js` ou `AppNavigator.js`) deve ocorrer sem antes realizar um `grep` rigoroso pelo nome da tela proposta.
> **2.** **Desmembramento de Navigators (Roadmap Futuro):** O `App.js` se tornou gigante e frágil. Todos os módulos específicos de perfil (Ex: Agrônomo, ADM, Financeiro) devem obrigatoriamente ter seus próprios `Navigators` (ex: `AgronomistNavigator.js`) embutidos no `App.js` apenas como um `Stack.Screen` único, mitigando dezenas de declarações soltas que causam duplicação fatal.

---

## 📅 10. ERA DO ROMBO LÓGICO DE MVP (Ocultação Incoerente)
**Os Erros:**
- O MVP do Agricultor (V1) foi gerado escondendo os atalhos de `Clientes` e `Estoque` da interface para deixá-la mais "simples", mas as telas de `Vendas` e `Encomendas` permaneceram ativas. Isso quebrou completamente a espinha dorsal do aplicativo no campo, pois é impossível registrar uma venda sem selecionar um Cliente ou um Produto.
- **Motivo:** Ocultação "cega" de UI focando apenas em design e quantidade de ícones, ignorando completamente o Banco de Dados e as chaves estrangeiras (Entidade-Relacionamento).

**A Vacina (ADS #23 - Coerência Pais e Filhos):**
> Nunca corte a "fonte" (Cadastro) se o "destino" (Movimentação) estiver operante. O Auditor de I.A. deve bater de frente se um MVP ameaçar corromper o fluxo de negócios fundamental do usuário.


## VACINA 24 - Falha Externa de Infraestrutura (GitHub Cache Services 503/400)
**Erro:** O build do APK falha subitamente no passo 'Configurando Gradle Cache Avan�ado' ou com a mensagem 'Our services aren't available right now'.
**Causa:** Os servidores do GitHub Actions respons�veis por armazenar e restaurar os arquivos em cache est�o fora do ar ou inst�veis globalmente.
**Vacina:** N�o alterar o c�digo do aplicativo. O c�digo est� correto. A solu��o � simplesmente re-executar a Action no painel do GitHub (clicando em 'Re-run all jobs') minutos depois, ou temporariamente desativar a rotina de cache no uild-apk.yml caso a instabilidade da Microsoft/GitHub persista por horas.

## VACINA 25 - SyntaxError Silencioso Quebrando Build de Produ��o
**Erro:** O log de erro do GitHub Actions apontava falhas de cache ('Our services aren't available right now'), mas a causa real oculta era um SyntaxError no Metro Bundler: Unexpected token, expected ')' (260:112) na task :app:createBundleReleaseJsAndAssets.
**Causa:** Uma chave sobrando } } inserida nos estilos StyleSheet da ClienteFormScreen.js. O erro mascarou a sa�da do GitHub.
**Vacina:** Sempre verificar se h� chaves desbalanceadas no final das defini��es do StyleSheet ao copiar e colar estilos Premium de outras telas.

## VACINA 26 - UX Paralisada (Scroll Travado e TypeErrors)
**Erro:** Telas do aplicativo como Cadastro e Vendas paravam de responder ou quebravam na montagem (TypeError silencioso ou falha visual).
**Causa 1 (Rolagem Travada):** Conte�dos densos (como formul�rios do modal) n�o eram envolvidos adequadamente por um \ScrollView\ com limites de tela (lex: 1, maxHeight: '90%'), fazendo o Flexbox explodir os limites invis�veis e impedir intera��es nos bot�es inferiores.
**Causa 2 (App Fechando/Crash):** Desestrutura��o impr�pria de contextos como o \useTheme()\, onde \const { colors } = useTheme()\ retornava undefined ao inv�s de \	heme.colors\, disparando um erro de runtime ao abrir a tela.
**Vacina:** Todos os modais/formul�rios nativos foram vacinados com \ScrollView\ din�mico (flex:1) e um \maxHeight\ no cont�iner-pai. Qualquer nova tela precisa ter o acesso correto a \	heme.colors\ na importa��o do Contexto de Tema, sem atalhos que gerem desestrutura��o falha.

## VACINA 27 - Amadorismo em Modais e Risco de Depend�ncias
**Erro:** O uso de modais gen�ricos e travados no meio da tela compromete a percep��o de valor do aplicativo (UX ruim) e tentar resolver isso instalando bibliotecas complexas como @gorhom/bottom-sheet no meio de um desenvolvimento cont�nuo arrisca quebrar pipelines de build nativo e corromper o cache do Babel/Reanimated.
**Causa:** Pregui�a de engenharia ao optar por modais est�ticos ou depend�ncias de terceiros arriscadas ao inv�s de implementar f�sicas puras do React Native.
**Vacina:** Componentes 'Premium' como Gavetas Deslizantes devem ser constru�dos nativamente via \Animated\ + \PanResponder\. A �rea de toque do arrasto (Handle) deve ser separada do \ScrollView\ para n�o causar conflitos de scroll vs drag-to-dismiss. Isso previne builds quebrados e entrega excel�ncia visual com baixo custo de manuten��o.
