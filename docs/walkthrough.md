# Resumo da Refatoração: Cadastro Expresso (Quick Add) e Atualização de Interface

Concluímos a tarefa de refatoração do fluxo de criação de itens e padronização da nomenclatura solicitada. A seguir está um resumo das alterações implementadas:

## Alterações de Nomenclatura (Catálogo -> Cadastro)
Todas as menções à palavra "Catálogo" foram alteradas para **Cadastro** para unificar o entendimento de que ali é a base central de cadastros (rural e produtos):
- Menu lateral: `Cadastro (Local)` e `Cadastro Global`
- Dashboard: Atalho rápido renomeado para `Cadastro`
- Tela principal: `CADASTRO RURAL`
- Placeholders em dezenas de modais: `PESQUISAR CADASTRO`, `RESTANTE DO CADASTRO`, etc.

## Inserção de Ação (UI)
Adicionamos o botão persistente e destacado `[+ NOVO CADASTRO]` diretamente no topo dos modais de seleção gerenciados pelo `EntitySelectorModal`. Esse botão permanece visível mesmo que a lista esteja vazia.

## Novo Fluxo Quick Add
Criamos o componente `QuickAddModal`.
- **Como funciona:** Ao clicar em `+ NOVO CADASTRO`, um pequeno modal flutuante é aberto, solicitando estritamente os campos vitais: `Nome` e `Categoria` (opcional). 
- O teclado já abre focado automaticamente.
- O botão se transforma visualmente durante o `SALVANDO...` e retorna o item recém-criado.

## Comunicação Local com o Banco
Ao salvar, o sistema intercepta e aciona as funções assíncronas do `LibraryServices` associado àquele campo. 
Isso garante a **inserção local imediata com `sync_status = 0`**, permitindo o uso offline contínuo. 
Imediatamente após a conclusão, o modal menor e o modal maior fecham, e o item criado já é selecionado automaticamente no formulário principal (Auto-select).

> [!TIP]
> Você pode abrir o aplicativo e simular o fluxo:
> 1. Vá na aba "Nova Encomenda", "Compras" ou "Adubação".
> 2. Clique para "Selecionar Produto" ou "Selecionar Cliente".
> 3. Pressione o botão `[+ NOVO CADASTRO]`, adicione um teste e veja como a UX está infinitamente mais rápida!
