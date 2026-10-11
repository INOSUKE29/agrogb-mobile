# Mapa de Regras de Ouro e Vacinas (Mobile & Desktop)

## Vacinas Anti-Erros de UI/UX (Especialmente Mobile)

1. **Telas sem rolagem travando o app**
   - **Regra de Ouro**: Toda tela principal de formulário ou que contém listas expansíveis DEVE ter um `ScrollView` ou `KeyboardAwareScrollView` como contêiner principal para garantir que dispositivos menores não fiquem com o conteúdo cortado e impossível de acessar.
   - **Prevenção**: Sempre adicione `contentContainerStyle={{ flexGrow: 1, paddingBottom: X }}` nos ScrollViews.

2. **Modais de Seleção (BottomSheets e EntitySelectors)**
   - **Regra de Ouro**: Modais devem permitir fácil descarte (swipe down ou botão X claro).
   - O conteúdo interno do Modal DEVE ser rolável se tiver listas longas (usar `FlatList` com `paddingBottom` ou `ScrollView`). Modais não devem travar a tela impedindo a rolagem interna.

3. **Arquitetura Offline-First**
   - **Regra de Ouro**: Todas as inserções (como Quick Add e novos cadastros) devem gravar no SQLite local (`sync_status = 0` ou `pendente_local`) e refletir instantaneamente na UI, sem spinners travando a tela aguardando a rede (Supabase).
   - O `SyncWorker` será responsável por varrer o banco local e atualizar a nuvem em background.

4. **Nomenclatura Padrão**
   - A base de dados unificada agora é chamada de **Cadastro**, e não mais "Catálogo". Isso alinha a nomenclatura em todo o app (Cadastro Local, Cadastro Global, Novo Cadastro).
