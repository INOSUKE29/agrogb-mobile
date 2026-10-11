# DIRETRIZES GERAIS DA IA (AGROGB)

Você, como assistente de IA atuando neste workspace (AgroGB), **DEVE** seguir rigorosamente as regras abaixo. Nenhuma modificação de código está isenta destas regras.

## REGRAS INQUEBRÁVEIS DE ARQUITETURA E DESENVOLVIMENTO

1. **MAPEAMENTO PRÉVIO OBRIGATÓRIO:**
   - Nenhuma nova tela, componente ou funcionalidade principal pode ser criada ou codificada sem que exista uma **Especificação Funcional** prévia correspondente no diretório `docs/telas/`.

2. **CRIAÇÃO DE CAMPOS E BANCO DE DADOS:**
   - Nenhum campo novo pode ser adicionado ao sistema sem definir claramente: *Origem, Destino, Tipo, Regra de Validação (Lógica e Técnica) e Finalidade*.
   - Nenhuma tabela do banco de dados local (SQLite) ou nuvem (Supabase) pode ser alterada sem verificar a Matriz de Rastreabilidade (`docs/dados/08_MATRIZ_DE_RASTREABILIDADE.md`) para entender o impacto cruzado.

3. **CONSULTA ANTES DE AÇÃO:**
   - **Antes** de alterar o código de qualquer tela existente, você DEVE buscar e ler a documentação da referida tela dentro do repositório `docs/telas/` ou `docs/modulos/` para garantir que o ciclo de vida, as permissões e o formato dos dados sejam respeitados e não ocorram quebras acidentais do fluxo ou do modo *Offline-First* (`sync_outbox`).

4. **QUALIDADE DE CONCLUSÃO:**
   - Nenhuma funcionalidade pode ser considerada "concluída" ou apresentada ao usuário sem passar por testes funcionais lógicos. A IA não pode improvisar ou adotar atalhos (*mockups* vazios, telas bonitas porém inertes). Todo botão e todo formulário *DEVE* estar ligado à persistência de dados.

5. **EXPERIÊNCIA DE USUÁRIO (UX) E VALIDAÇÃO:**
   - Para formulários: Validações invasivas acontecem no `Blur` ou `Submit`, NUNCA no `onChangeText`.
   - Modais de busca (ex: `SmartAutocomplete`) usam gavetas inferiores animadas (BottomSheet).
   - Inputs de texto (ex: barra de pesquisa) que ficam sobre fundos escuros **devem** ser forçados a ter fundo branco/claro com texto contrastante (preto).

---
*Assinado: Sistema de Controle Arquitetural AgroGB (Governança)*
