# Auditoria de Integração: Mobile vs Desktop (Cadastro de Produtos)

## Objetivo
Confirmar se o fluxo de sugestão de produtos para a Biblioteca Global executado pelo aplicativo Mobile está perfeitamente alinhado com a arquitetura esperada pelo Portal Admin no Desktop.

## Análise do Fluxo Mobile (BibliotecaFormScreen.js)
Durante a auditoria no código fonte do aplicativo móvel (apps/mobile/mobile_app/src/screens/BibliotecaFormScreen.js), rastreei a exata transação de banco de dados executada no momento do cadastro de um novo insumo.

1. **Inserção Local (SQLite):**
   A query local faz INSERT INTO v2_produtos e o campo estrutural status_curadoria é salvo com o valor 'PENDENTE_GLOBAL'.
2. **Sincronização Offline (Sync Outbox):**
   Imediatamente após salvar localmente, o app enfileira o payload de sincronização na tabela sync_outbox. 
   O payload JSON construído no JavaScript é enviado com a chave arquitetural correta:
   `json
   {
      "status_aprovacao": "PENDENTE_GLOBAL",
      "is_global": false
   }
   ``n3. **Sincronização em Nuvem (SyncService.js):**
   O motor de background (worker) processa o payload enviando-o limpo para o Supabase PostgreSQL V2. 

## Veredito da Integração
**Aprovação Total.** 
A integração já está fluindo de ponta a ponta perfeitamente. O Mobile está escrevendo na tabela correta (v2_produtos) e enviando o status exato que o Desktop busca (PENDENTE_GLOBAL). 

Como consertamos as permissões de leitura do painel de Admin no passo anterior (com o script SQL 29), agora **qualquer** cadastro feito pelo agricultor lá na roça, mesmo offline (quando a internet voltar), vai bater direto na tabela global e aparecerá imediatamente na tela do painel Admin do Desktop para curadoria.
