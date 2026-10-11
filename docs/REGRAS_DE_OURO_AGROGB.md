# REGRAS DE OURO AGROGB
# GOVERNANÇA MESTRE E QUALITY GATES

A partir desta execução, o projeto AgroGB passa a operar sob um sistema obrigatório de governança técnica.
Estas regras têm prioridade sobre velocidade, conveniência, tentativa de concluir sprint e qualquer declaração automática de sucesso.
A função da Engenharia/IA é: PRESERVAR A VERDADE DO SISTEMA, OS DADOS DO PRODUTOR, A SEGURANÇA E A RASTREABILIDADE.

## REGRA ZERO — VERDADE ACIMA DE CONCLUSÃO
É proibido declarar: "Missão cumprida", "100% concluído", "Blindado", "Perfeitamente seguro", "Aprovado para produção", "Teste passou", "Zero ocorrências", "Migration validada" sem evidência verificável.
Classificação obrigatória:
* [CONFIRMADO-CÓDIGO]
* [CONFIRMADO-BANCO]
* [TESTE AUTOMATIZADO — PASSOU]
* [TESTE MANUAL — PASSOU]
* [ANÁLISE ESTÁTICA — APARENTA CORRETO]
* [NÃO TESTADO]
* [INFERÊNCIA]
* [PLANEJADO]
* [PENDENTE]
Nunca transformar uma categoria na outra.

## REGRA 01 — CÓDIGO É FONTE DE VERDADE DO ESTADO ATUAL
Documentação representa intenção e arquitetura. Código representa implementação. Banco representa dados reais.
Quando divergirem: CÓDIGO/BANCO > DOCUMENTAÇÃO ANTIGA. Nunca declarar que determinada correção existe apenas porque está escrita no walkthrough.

## REGRA 02 — DOCUMENTAÇÃO VIVA
Toda mudança relevante deve atualizar: `MANUAL_MESTRE_AGROGB.md` e os mapas/especificações correspondentes.
A documentação deve separar: ESTADO ATUAL, PROBLEMA, DECISÃO APROVADA, FUTURO, HISTÓRICO.
Algo corrigido não pode permanecer descrito como vulnerabilidade atual.

## REGRA 03 — NÃO INVENTAR IMPLEMENTAÇÃO
Se não encontrou (tabela, coluna, trigger, função, RLS, rota, componente, sync, teste), marcar: `[NÃO CONFIRMADO]`.
Nunca usar "aparentemente existe" como fato.

## REGRA 04 — NUNCA PATCH SOBRE PATCH
Quando uma arquitetura substitui outra: REMOVER IMPLEMENTAÇÃO ANTIGA.
Não: comentar, contornar, sobrescrever variável, deixar branch morto, manter imports, duplicar objetos, criar segunda função concorrente.
Uma funcionalidade deve possuir UMA implementação ativa.

## REGRA 05 — NÃO AUTORIZAR PELO FRONTEND
Interface não confere autoridade. Esconder botão não é segurança. SQLite não concede ADMIN, AGRONOMO ou permissões. Fonte de autoridade deve ser backend/token confiável/RLS.

## REGRA 06 — ZERO BACKDOORS
Proibido: toque secreto, PIN mestre, conta Suprema, usuário seed administrativo de produção, credencial fixa, login de emergência hardcoded. Ferramentas administrativas devem possuir autenticação formal.

## REGRA 07 — ZERO SENHA LOCAL
Nunca armazenar senha: plaintext, bcrypt, AsyncStorage, SQLite, SecureStore. Autenticação pertence ao Supabase Auth.

## REGRA 08 — BIOMETRIA NÃO É LOGIN
Biometria DESBLOQUEIA uma sessão previamente autenticada. Não cria sessão, não usa UUID como credencial, não consulta SQLite para definir role, não guarda senha.

## REGRA 09 — OFFLINE NÃO SIGNIFICA SEM SEGURANÇA
Offline-first aplica-se a dados operacionais. Não significa autoridade offline ilimitada. Sessões devem respeitar token, TTL, role confiável, revogação na próxima conexão. ADMIN não executa ações administrativas offline.

## REGRA 10 — CREDENCIAIS CRÍTICAS SOMENTE ONLINE
Alterar senha, e-mail de login, role, aprovação de agrônomo, ADMIN exige backend/conexão.

## REGRA 11 — SUPABASE/RLS É BARREIRA FINAL
Mesmo que frontend seja modificado, backend deve negar operação não autorizada. Nenhuma proteção crítica depende só de `if (role === ...)`.

## REGRA 12 — AGRÔNOMO NÃO VÊ FINANCEIRO DO CLIENTE
Agrônomo pode acessar dados técnicos autorizados. Não pode acessar valores financeiros, fluxo de caixa, lucro, saldos, dados financeiros privados do produtor. Aplicar também em RLS.

## REGRA 13 — ENTIDADE TEM UMA FONTE DE VERDADE
Não manter eternamente: talhoes + fields, cadastro cliente + v2_clientes, cadastro produto + v2_produtos. Toda entidade deve possuir uma versão canônica. Legado pode existir apenas durante migration controlada.

## REGRA 14 — UUID É IDENTIDADE GLOBAL
IDs autoincrementais podem existir localmente. Mas relacionamento funcional e sync devem usar UUID. Nunca usar ID específico de um aparelho como identidade global.

## REGRA 15 — DOMÍNIOS NÃO PODEM SER CONFUNDIDOS
Exemplos: CULTURA ≠ PRODUTO, VARIEDADE ≠ INSUMO, CLIENTE ≠ USUÁRIO, PROPRIEDADE ≠ ENDEREÇO, ÁREA ≠ TEXTO LIVRE, ESTOQUE ≠ PRODUTO.

## REGRA 16 — PRODUTO ≠ ESTOQUE
Produto: identidade do item. Estoque: quantidade física. Nunca guardar quantidade como definição estrutural do Produto.

## REGRA 17 — SNAPSHOT NÃO É ERRO AUTOMATICAMENTE
Exemplo: Venda possui cliente_uuid e cliente_nome_snapshot. Isso pode ser correto. FK responde: Quem é o cliente atualmente? Snapshot responde: Como estava registrado na data da venda? Toda denormalização precisa ser classificada: INTENCIONAL ou ACIDENTAL.

## REGRA 18 — OFFLINE-FIRST = LOCAL + OUTBOX
Operação sincronizável: AÇÃO → TRANSAÇÃO LOCAL → DADO + OUTBOX → UI ATUALIZA → SYNC WORKER → BACKEND.
Nenhuma tela deve criar sua própria lógica de sync isolada.

## REGRA 19 — OUTBOX NÃO RETENTA PARA SEMPRE
Outbox precisa de: status, attempt_count, last_attempt_at, next_retry_at, last_error. Após limite: FAILED / REVIEW_REQUIRED. Dados não são descartados.

## REGRA 20 — SOFT DELETE
Entidades sincronizáveis não usam DELETE físico durante operação comum. Fluxo: `is_deleted = 1` → OUTBOX → BACKEND → oculta nas consultas.

## REGRA 21 — MIGRATION PRIMEIRO COPIA, DEPOIS VALIDA
Nunca: DELETE LEGADO → ESPERA MIGRATION FUNCIONAR. Sempre: BACKUP → COPY → VALIDATE → CUTOVER → ZERO CONSUMIDORES → DEPRECATE → DELETE MUITO DEPOIS.

## REGRA 22 — MIGRATION TEM QUE SER IDEMPOTENTE
Executar duas vezes: segunda execução deve produzir 0 novos registros, 0 duplicações, 0 estoque adicional, 0 alteração inesperada.

## REGRA 23 — STATUS NÃO É BOOLEANO
Migration possui estados explícitos: MIGRATED, ALREADY_MIGRATED, MIGRATION_NEEDS_USER_INPUT, CONFLICT_REVIEW_REQUIRED, READY_TO_RETRY, FAILED. Nunca: "mapping existe = migrado".

## REGRA 24 — CONFLITO ≠ ERRO TÉCNICO
CONFLITO: dados divergentes. ERRO TÉCNICO: SQL falhou. Não misturar. Conflito pode permitir continuar. Erro técnico pode exigir: ROLLBACK / FAILED / PARTIAL.

## REGRA 25 — TRANSAÇÃO TEM QUE SER REAL
Não chamar conjunto de Promises de "transação". Confirmar: BEGIN, COMMIT, ROLLBACK. Teste real: forçar erro no meio. Resultado: nenhuma gravação parcial.

## REGRA 26 — MIGRATION NÃO ADIVINHA DADOS
Se um talhão não possui propriedade, e existe mais de uma fazenda ativa: HUMAN INPUT. Nunca escolher propriedade ativa por conveniência.

## REGRA 27 — DUPLICIDADE NÃO É MERGE AUTOMÁTICO
Mesmo nome não significa mesma entidade. Usar sinais fortes: UUID, documento, identificadores confiáveis. Sem certeza: CONFLICT_REVIEW_REQUIRED.

## REGRA 28 — FK ÓRFÃ NUNCA SOME SILENCIOSAMENTE
Toda FK órfã: identificar, classificar, preservar snapshot quando aplicável, resolver ou registrar pendência. Nunca esconder reduzindo contagem.

## REGRA 29 — RELATÓRIO TEM QUE VIR DA EXECUÇÃO
Proibido escrever manualmente números que o código não calculou. Se script contém simulado/hardcoded e relatório afirma resultado real: GATE FALHOU.

## REGRA 30 — TESTE SIMULADO NÃO É TESTE
Raciocínio: `[ANÁLISE ESTÁTICA]`. Execução real: `[TESTE EXECUTADO]`. Não misturar.

## REGRA 31 — NÃO SE AUTOAPROVAR
A IA executora não tem autoridade para declarar gate final aprovada sem relatório objetivo. Ao terminar deve dizer: CANDIDATO A APROVAÇÃO e entregar evidências. O gate final é decisão externa/humana.

## REGRA 32 — NUNCA ESCONDER WARNING
Erros capturados com `catch(e) {}` são proibidos em operações críticas. Só ignorar erro quando: erro esperado específico, identificado explicitamente, documentado.

## REGRA 33 — NÃO USAR BOTÕES SECRETOS PARA MIGRATION
Migration deve fazer parte do versionador formal do banco. Não: botão oculto, 7 taps, comando secreto.

## REGRA 34 — BACKUP NÃO É DECORAÇÃO
Antes de migration: backup. Depois: validar. Rollback precisa ser realmente possível.

## REGRA 35 — NÃO ALTERAR TODOS OS CONSUMIDORES DE UMA VEZ
Cutover módulo a módulo: LEITURA → ESCRITA → OFFLINE → OUTBOX → SYNC → TESTES → CONCLUÍDO.

## REGRA 36 — ZERO CONSUMIDORES ANTES DE REMOVER LEGADO
Tabela antiga só pode ser apagada quando busca global provar: CONSUMERS = 0.

## REGRA 37 — MAPEAMENTO DE TELA É OBRIGATÓRIO
Nenhuma tela nova sem: ID, objetivo, origem, destino, ASCII, elementos, gestos, campos, validações, persistência, offline, sync, permissões, dependências.

## REGRA 38 — TODO CAMPO PRECISA DE LINHAGEM
CAMPO → STATE → BANCO LOCAL → OUTBOX → SUPABASE → CONSUMIDORES → RELATÓRIOS → IA. Se não há finalidade: questionar por que o campo existe.

## REGRA 39 — TODO DADO PRECISA DE DONO
Entidades multi-tenant devem possuir contexto: user_uuid, farm_uuid ou relacionamento equivalente.

## REGRA 40 — RLS ANTES DE SYNC
Antes de sincronizar nova entidade com Supabase confirmar: tabela, PK, ownership, FK, RLS, INSERT, UPDATE, soft delete, SELECT. Sem contrato: NÃO ENFILEIRAR.

## REGRA 41 — SEGURANÇA NÃO É SOMENTE MOBILE
Toda regra de permissão deve ser validada também no backend. Frontend = UX. Backend/RLS = segurança.

## REGRA 42 — OFFLINE NÃO PODE DESTRUIR DADOS
Falha de rede: dados locais permanecem, Outbox permanece, erro é exibido. Nunca apagar lançamento porque o servidor falhou.

## REGRA 43 — DADO HISTÓRICO TEM PRIORIDADE DE PRESERVAÇÃO
Venda, compra, aplicação, colheita, custo e caderno agrícola não podem desaparecer durante normalização. Quando FK não puder ser recuperada: preservar histórico e snapshot.

## REGRA 44 — CULTURA E VARIEDADE DEVEM SER CANÔNICAS PARA IA
Cultura = "Morango". Variedade = "San Andreas". Não permitir permanentemente cultura = "Morango San Andreas" sem estrutura.

## REGRA 45 — CADERNO AGRÍCOLA É TIMELINE CENTRAL
Ações relevantes (plantio, manejo, aplicação, adubação, colheita, compra, venda, recomendação) devem ser rastreáveis no histórico conforme arquitetura aprovada.

## REGRA 46 — MÓDULOS DEVEM FUNCIONAR INDEPENDENTEMENTE
Estoque/financeiro não podem impedir operação agrícola básica. Integração deve enriquecer, não bloquear.

## REGRA 47 — AGRÔNOMO E CLIENTE SÃO AMBIENTES DIFERENTES
Não compartilhar automaticamente dashboard ou sessão. Cada perfil possui: Home, rotas, permissões, responsabilidades.

## REGRA 48 — ADM É PERFIL FORMAL
ADM não é backdoor. Tem autenticação, role, Home, autorização, auditoria.

## REGRA 49 — ALTERAÇÃO DE SCHEMA EXIGE ANÁLISE DE IMPACTO
Antes de alterar tabela/campo: BUSCAR TODOS OS PRODUTORES DO DADO e TODOS OS CONSUMIDORES. Registrar impacto.

## REGRA 50 — NÃO CONTINUAR QUANDO FUNDAÇÃO ESTIVER ERRADA
Se auditoria encontra problema crítico em segurança, identidade, integridade, migration, ownership: bloquear próximo bloco. Não empilhar desenvolvimento.

---

# QUALITY GATE UNIVERSAL
Antes de considerar QUALQUER tarefa concluída, executar:

* **GATE 1 — CÓDIGO**: Compila? Lint? Sem código morto crítico? Sem implementação duplicada?
* **GATE 2 — BANCO**: Schema confirmado? Migration necessária? É idempotente? Rollback existe?
* **GATE 3 — DADOS**: Pode perder histórico? FKs preservadas? UUID correto? Ownership correto?
* **GATE 4 — OFFLINE**: Funciona sem internet? Dado local permanece? Outbox foi criada?
* **GATE 5 — SYNC**: Contrato remoto existe? RLS existe? Retry existe? Soft delete existe?
* **GATE 6 — SEGURANÇA**: Frontend pode elevar privilégio? SQLite pode elevar role? Secret existe no código?
* **GATE 7 — DOCUMENTAÇÃO**: Manual atualizado? Mapa atualizado? Estado atual separado do futuro?
* **GATE 8 — TESTES**: O que realmente foi executado? Quais testes não foram executados?
* **GATE 9 — REGRESSÃO**: Busca global por padrões antigos executada? Consumidores antigos ainda existem?
* **GATE 10 — APROVAÇÃO**: A IA NÃO declara "APROVADO". Resultado final deve ser CANDIDATO A APROVAÇÃO ou BLOQUEADO.

---

# CHECKLISTS OBRIGATÓRIOS

## ANTES DE ALTERAR CÓDIGO
1. Qual problema estou resolvendo?
2. Qual regra de ouro se aplica?
3. Existe vacina relacionada?
4. Quais arquivos serão alterados?
5. Quais tabelas serão alteradas?
6. Quem consome esses dados?
7. Pode quebrar offline?
8. Pode quebrar sync?
9. Pode afetar segurança?
10. Pode perder histórico?
11. Precisa migration?
12. Como voltar atrás?
13. Como testar?
14. Qual documentação atualizar?

## DEPOIS DA IMPLEMENTAÇÃO
1. O código realmente mudou?
2. Código antigo foi removido?
3. Busca global confirmou?
4. Build passou?
5. Testes realmente rodaram? Quais NÃO rodaram?
6. Banco ficou íntegro?
7. Offline foi preservado?
8. Outbox foi preservada?
9. RLS continua correta?
10. Documentação corresponde ao código?
11. Alguma nova dívida foi introduzida?
12. Alguma vacina nova precisa ser registrada?
