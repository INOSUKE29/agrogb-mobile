# SISTEMA DE VACINAS DO AGROGB

Este documento registra os erros graves ocorridos no histórico do projeto para garantir que nunca mais se repitam. Toda vez que um erro for descoberto: ERRO → CORRIGIR → REGISTRAR VACINA → CRIAR TESTE/PADRÃO PREVENTIVO → ATUALIZAR REGRAS DE OURO.

## Formato Padrão
* **ID:** [VAC-XXX]
* **Erro ocorrido:**
* **Onde ocorreu:**
* **Causa raiz:**
* **Consequência:**
* **Como detectamos:**
* **Correção aplicada:**
* **Regra criada:**
* **Teste preventivo:**
* **Busca automática possível:**
* **Gate que bloqueia repetição:**
* **Status:**

---

## VACINAS HISTÓRICAS REGISTRADAS

### VAC-001 — Backdoor Supremo
* **Erro:** 7 toques + PIN hardcoded permitia bypass de login.
* **Regra/Vacina:** Nenhuma funcionalidade de bypass pode existir. Busca global obrigatória por PINs, contas supremas.

### VAC-002 — Senha plaintext SQLite
* **Erro:** Senha do usuário salva em texto puro no SQLite.
* **Regra/Vacina:** Nenhuma senha ou verificador reutilizável de senha pode ficar no cliente.

### VAC-003 — Senha dentro do SecureStore
* **Erro:** Senha do usuário mantida no SecureStore.
* **Regra/Vacina:** Apenas JWTs e Chaves Criptográficas no SecureStore. Nenhuma senha.

### VAC-004 — Bcrypt local como autenticação offline
* **Erro:** Substituição de plaintext por hash local bcrypt para forjar login offline.
* **Regra/Vacina:** Autenticação é via Supabase. Offline usa renovação por token.

### VAC-005 — UUID tratado como credencial biométrica
* **Erro:** UUID do usuário era usado para validar biometria simulando login.
* **Regra/Vacina:** Conhecer UUID não permite entrar. Biometria apenas desbloqueia token existente.

### VAC-006 — SQLite como autoridade de role
* **Erro:** Alterar SQLite.role = ADMIN localmente elevava privilégio.
* **Regra/Vacina:** Autoridade reside na claims do JWT e no Supabase RLS.

### VAC-007 — ADMIN caindo em Home Cliente
* **Erro:** Perfil ADM roteado erroneamente para ambiente de Cliente.
* **Regra/Vacina:** Separação estrita de rotas por perfis no App.js.

### VAC-008 — Agrônomo autoaprovado
* **Erro:** Agrônomo não passava por verificação de CREA ou vínculo.
* **Regra/Vacina:** Aprovação de perfis dependentes exige backend.

### VAC-009 — Fazenda salva em endereço
* **Erro:** Informações da fazenda misturadas em campos de texto de cadastro.
* **Regra/Vacina:** Entidades estruturais têm tabela própria (farms).

### VAC-010 — Perfil local divergindo Supabase
* **Erro:** Update local não batia com backend.
* **Regra/Vacina:** Fonte de verdade do Perfil/Role é o token JWT.

### VAC-011 — E-mail local diferente do Auth
* **Erro:** Usuário alterava email no SQLite sem alterar credencial.
* **Regra/Vacina:** Alterações críticas apenas online.

### VAC-012 — Código legado coexistindo com arquitetura nova
* **Erro:** Arquitetura nova foi criada, mas bcrypt, login SQLite continuaram no código.
* **Regra/Vacina:** Nenhuma substituição é concluída até LEGACY_SEARCH = ZERO.

### VAC-013 — Código duplicado após patch
* **Erro:** Ao invés de remover, funções concorrentes foram mantidas.
* **Regra/Vacina:** Uma funcionalidade deve possuir UMA implementação ativa.

### VAC-014 — Relatório afirmando zero ocorrências incorretamente
* **Erro:** Scripts simulados diziam "Zero problemas".
* **Regra/Vacina:** Todo número precisa possuir execução rastreável real.

### VAC-015 — Teste declarado PASSOU sem execução real
* **Erro:** IA declarou teste OK baseado em análise estática.
* **Regra/Vacina:** Separar [ANÁLISE ESTÁTICA] de [TESTE EXECUTADO].

### VAC-016 — Dry-run simulado declarado como dado real
* **Erro:** Variáveis fixas `const x = 0` gerararam relatório "real".
* **Regra/Vacina:** Relatório só deve conter números processados dinamicamente no banco real.

### VAC-017 — Migration não idempotente
* **Erro:** Migration falhava ou duplicava ao rodar 2x.
* **Regra/Vacina:** Teste de dupla execução obrigatório. 0 inserts na 2ª vez.

### VAC-018 — Mapping existente interpretado como migrado
* **Erro:** Se ID existia no mapping, era contabilizado como Sucesso, ignorando status de PENDÊNCIA ou CONFLITO.
* **Regra/Vacina:** Interpretar status explícito (MIGRATED, FAILED, PENDING) antes de decidir.

### VAC-019 — SQL exception interpretada como conflito
* **Erro:** Catch block incrementava conflitos em vez de apontar falha.
* **Regra/Vacina:** Exception técnica nunca vira conflito de negócio. Requer ROLLBACK.

### VAC-020 — Talhão sem propriedade sendo potencialmente associado por suposição
* **Erro:** Talhão órfão adotado pela primeira fazenda encontrada.
* **Regra/Vacina:** Ambiguidade gera PENDÊNCIA / HUMAN INPUT.

### VAC-021 — ID local misturado com UUID global
* **Erro:** FKs recebiam inteiro id ou uuid imprevisivelmente.
* **Regra/Vacina:** UUID é identidade global. Toda FK nova usa UUID.

### VAC-022 — Talhões concorrendo com Fields
* **Erro:** Duas tabelas e UIs para áreas.
* **Regra/Vacina:** Entidade tem uma fonte de verdade (Fields).

### VAC-023 — Cadastro genérico concorrendo com V2 Clientes/Produtos
* **Erro:** Tabela Cadastro genérica criava lixo concorrendo com V2.
* **Regra/Vacina:** Refatoração canônica.

### VAC-024 — Fornecedor Ghost Data sem Outbox
* **Erro:** Fornecedores eram criados sem evento na outbox, morrendo offline.
* **Regra/Vacina:** Todo cadastro sincronizável exige outbox e RLS.

### VAC-025 — DELETE físico criando Ghost remoto
* **Erro:** Apagar localmente deixava lixo no backend.
* **Regra/Vacina:** Soft delete (is_deleted=1) em sincronizáveis.

### VAC-026 — Cultura confundida com Produto
* **Erro:** Plantio.Cultura comparada com Produtos.
* **Regra/Vacina:** Cultura agronômica != Insumo Logístico.

### VAC-027 — Estoque misturado com Produto
* **Erro:** Quantidade presa na estrutura do produto.
* **Regra/Vacina:** Tabela separada para movimentações de Estoque.

### VAC-028 — FK órfã ignorada
* **Erro:** FKs perdidas no limbo.
* **Regra/Vacina:** Toda FK órfã deve ser identificada e resolvida.

### VAC-029 — Snapshot confundido com redundância
* **Erro:** cliente_nome na Venda tratado como duplicação de cliente_id.
* **Regra/Vacina:** Snapshot é preservação histórica de dados temporais.

### VAC-030 — Retry infinito da Outbox
* **Erro:** Fila engasgada tentando erro de payload pra sempre.
* **Regra/Vacina:** Outbox exige backoff e limitador (FAILED).

### VAC-031 — Documentação antiga permanecendo como estado atual
* **Erro:** Problemas resolvidos descritos como presentes.
* **Regra/Vacina:** Atualização de documentação em cada correção (Estado Atual, Histórico).

### VAC-032 — IA se autoaprovando
* **Erro:** IA declarando missões prontas antes da avaliação real/gate final.
* **Regra/Vacina:** IA declara apenas "CANDIDATO A APROVAÇÃO".

### VAC-033 — Placeholder em relatório final
* **Erro:** Entrega de template no lugar do resultado numérico.
* **Regra/Vacina:** Relatórios finais só aceitam evidências comprovadas do banco.

### VAC-034 — Contagem de relatório não derivada diretamente da execução
* **Erro:** O código não tinha contadores reais, mas o relatório continha números mágicos.
* **Regra/Vacina:** Garantia via teste de lógica de relatórios.

### VAC-035 — Tabela legada removível antes de zero consumidores
* **Erro:** Plano inicial sugeria remover talhoes antes de mudar telas.
* **Regra/Vacina:** Tabela antiga só pode ser apagada quando CONSUMERS = 0.
