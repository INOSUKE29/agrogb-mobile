# 📖 Diário de Aprendizado de Bugs: AgroGB Mobile

Este documento registra os principais incidentes técnicos ("bugs") enfrentados durante o desenvolvimento e estabilização do AgroGB, para servir de consulta e ensino para novas implementações.

## Incidentes Registrados

### Bug #010: "Falha ao Injetar Payload Mestre" (SQLite Sync Error)
* **Status:** RESOLVIDO
* **Sintomas:**
  * Login era aceito, mas travava e exibia erro de `table usuarios has no column named nome_completo`.
  * PIN e Biometria falhavam sem motivo aparente.
  * O aplicativo ficava congelado com a "Sessão Zumbi".
* **Causa Raiz:**
  * No `database.js` (SQLite), as migrações estruturais estavam agrupadas num mesmo bloco `try/catch`. 
  * O comando `ALTER TABLE usuarios ADD COLUMN uuid TEXT` falhava (pois o uuid já estava na declaração original) e **abortava silenciosamente** o restante das migrações, impedindo a criação da coluna `nome_completo`.
  * Sem essa coluna, quando o "Payload Mestre" tentava salvar os dados vindos do Supabase no banco local SQLite, o SQLite lançava erro fatal.
* **Cura Aplicada:**
  * No `database.js`, as colunas completas (`nome_completo`, `email`, `role`, etc.) foram incluídas na própria instrução original de `CREATE TABLE`.
  * Todas as operações de `ALTER TABLE` foram **isoladas em blocos `try/catch` independentes**. Assim, se uma coluna já existe, ela não aborta a criação das próximas.
* **Prevenção Contínua:**
  * NUNCA agrupe comandos de `ALTER TABLE` num único `try/catch` no SQLite. Trate-os linha a linha para garantir tolerância a falhas.

## 1. O Conflito do Painel Web (Violação de Check Constraint)

> [!WARNING]
> **O Sintoma:** Ao criar um usuário pelo Painel Web, o Supabase retornava um erro silencioso e bloqueava o login no celular com a mensagem "Acesso Negado".
> 
> **A Causa:** O código Web estava enviando a permissão (role) do usuário como `AGRICULTOR`. Porém, o banco de dados (Supabase) tinha uma "trava de segurança" (Check Constraint) exigindo que os perfis fossem classificados apenas como `CLIENTE`, `AGRONOMO` ou `ADMIN`. O banco recusava o salvamento e o usuário ficava no limbo.
> 
> **A Solução e o Aprendizado:** O código do Painel Web foi ajustado para enviar a role `CLIENTE` em vez de `AGRICULTOR`. **A Lição:** O "front-end" sempre deve falar a mesma língua do "back-end".

## 2. A Queda do Sincronismo (Falta da coluna `sync_status`)

> [!CAUTION]
> **O Sintoma:** Ao tentar usar o aplicativo off-line, ele congelava e as inserções falhavam misteriosamente.
> 
> **A Causa:** Houve uma atualização no banco de dados local do celular (SQLite). Foi adicionada a necessidade de todas as tabelas terem uma coluna `sync_status` para saber o que já tinha sido enviado para a nuvem. Porém, a tabela `usuarios` não recebeu essa coluna no script de migração.
> 
> **A Solução e o Aprendizado:** Recriamos a tabela SQLite injetando a coluna ausente. **A Lição:** Todas as alterações estruturais precisam ser feitas e testadas em um "Script de Migração" central antes do aplicativo ser compilado.

## 3. O "Crash" Invisível no Login (ReferenceError: cleanedEmail is not defined)

> [!IMPORTANT]
> **O Sintoma:** Mesmo usando o E-mail e PIN perfeitamente corretos e validados no Supabase, a tela dava um solavanco e exibia a mensagem de erro padrão: *"Ocorreu um erro ao processar sua solicitação"*.
> 
> **A Causa:** Ao introduzir suporte para login com números de telefone celular, a variável `cleanedEmail` foi renomeada para `cleanedIdentifier`. Porém, uma única linha no fim da verificação de sessão (linha 137) ainda estava tentando usar a palavra velha `cleanedEmail`. O aplicativo dava tela azul nos bastidores porque a variável não existia mais.
> 
> **A Prevenção (O Escudo Atual):** Para garantir que algo tão primário nunca mais aconteça, instalamos um "Porteiro" no projeto: o **Husky e o ESLint**. A partir de agora, o projeto recusa ser salvo se o ESLint detectar que o programador esqueceu de atualizar o nome de uma variável, blindando completamente o código contra esquecimentos.

## 4. O "Encolhimento" da Tela Branca (Falta do `flex: 1`)

> [!NOTE]
> **O Sintoma:** A tela de login abria com uma gigantesca folha em branco, empurrando todo o aplicativo para o teto.
> 
> **A Causa:** Durante uma melhora estética no filtro de imagem do plano de fundo (adicionando a cor Pôr do Sol), a propriedade CSS `container: { flex: 1 }` foi acidentalmente engolida pela quebra de linha. O `flex: 1` é o responsável por mandar o formulário ocupar 100% da tela.
> 
> **A Prevenção:** O uso do TypeScript (que já rodamos no Painel Web e começaremos a adotar no Mobile) junto com os inspetores de tela do React Native impedem que propriedades essenciais sejam descartadas sem aviso.

## Bug #011: "Unable to resolve module" (Quebra de Compilação no CI/CD)

> [!WARNING]
> **O Sintoma:** O build da versão final "Fábrica de APK - AgroGB" via GitHub Actions falhava durante a etapa de `createBundleReleaseJsAndAssets` (Geração do pacote JS do React Native).
> 
> **A Causa:** Houve uma consolidação de serviços locais (`AreaLibraryService` e `ProductLibraryService`) num arquivo mestre `LibraryServices.js`. A tela `ColheitaScreen.js` ainda tentava importar os arquivos individuais apagados, gerando o erro de *Module Not Found* apenas em tempo de compilação remota, derrubando o gradle.
> 
> **A Solução:** Invocamos uma IA secundária (Browser Subagent) para ler a página privada de log do GitHub. Com a linha exata da falha extraída, alteramos a importação da `ColheitaScreen` para desestruturar os serviços do novo arquivo consolidado: `import { TalhaoLibraryService as AreaLibraryService } from '../services/LibraryServices'`.

## Bug #012: "Cannot read property 'create' of undefined" (A Armadilha do Auto-Import)

> [!CAUTION]
> **O Sintoma:** O build passava 100% no GitHub Actions (pois o erro não era de sintaxe nativa), mas ao abrir o aplicativo no celular, o Hermes engine dava tela de crash instantâneo com `TypeError: Cannot read property 'create' of undefined`.
> 
> **A Causa:** O auto-complete (IntelliSense) da IDE enganou o desenvolvedor no arquivo `globalStyles.js`, fazendo-o aceitar `import { StyleSheet } from 'react';` em vez de `react-native`. Como a biblioteca `react` não exporta `StyleSheet`, a variável virou `undefined` silenciosamente. Ao tentar rodar `StyleSheet.create(...)`, o sistema colapsou.
> 
> **A Solução e Aprendizado:** Alteramos o import para `react-native`. **A Lição de Ouro:** O Bundler local (Metro/Expo) só verifica se o arquivo importado *existe*, mas o Runtime do Javascript (Hermes) só descobre que a variável de dentro está vazia *ao tentar rodar no celular*. Auto-imports para bibliotecas-core devem ser sempre revisados à mão.

## Bug #013: "crypto.getRandomValues() not supported" (A Farsa do react-native-uuid)

> [!WARNING]
> **O Sintoma:** Durante a esteira de CI/CD ou compilação local via `npx expo export`, o Metro Bundler parava a compilação abruptamente informando que não conseguia resolver módulos criptográficos ou que `crypto` estava faltando.
> 
> **A Causa:** O uso do pacote `react-native-uuid` (acreditando-se ser a versão otimizada para mobile) na verdade tentava puxar bibliotecas internas do Node.js (`crypto` polyfills) que o Expo recente abandonou por padrão por questões de segurança e performance.
> 
> **A Solução:** Desinstalar o `react-native-uuid` e instalar apenas `uuid`. O import canônico blindado passa a ser `import { v4 as uuidv4 } from 'uuid';`. Essa biblioteca sim possui o fallback interno que o React Native entende nativamente sem quebrar o bundler JS.

---
**Conclusão:** Cada erro enfrentado deixou o aplicativo e o ecossistema mais resiliente. O nível de blindagem do projeto AgroGB subiu para o nível Enterprise.
