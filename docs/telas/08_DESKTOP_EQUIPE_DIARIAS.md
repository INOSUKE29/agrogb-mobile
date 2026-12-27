# 08 — Especificação: Onda 2 Desktop (Gestão de Equipe e Diárias)

> **Status:** Implementação Onda 2 — Desktop (`01_PRODUCAO/apps/desktop`)
> **Origem Visual:** Exportação Google Stitch (`pacote-desktop/desktop-equipe-diarias/DesktopEquipeDiarias.html`)
> **Persistência:** Supabase (`public.equipes` + `public.equipe_diarias` + integração de fechamento com `public.financeiro_transacoes`)
> **Migration:** `supabase/migrations/20261227000003_equipe_diarias.sql`

---

## 1. Rota e Controle de Acesso (RBAC)

- **Rota:** `/dashboard/cliente/equipe`
- **Proteção:** `<ProtectedRoute allowedRoles={['CLIENTE', 'AGRICULTOR', 'PRODUTOR']} blockFinancialForAgronomo>`
- **Sigilo financeiro:** Como o módulo exibe folha, valores de diárias e horas extras (`R$`), o perfil **Agrônomo** é bloqueado tanto na rota Desktop quanto na policy RLS de `public.equipe_diarias`.

---

## 2. Matriz de Campos

### 2.1 Cadastro de Colaborador (`public.equipes`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| Nome completo | Usuário | `equipes.nome` | `TEXT` (MAIÚSCULAS) | Obrigatório; mín. 3 letras | Identificação do colaborador |
| Cargo / Função | Usuário | `equipes.cargo` | `TEXT` | Obrigatório (`OPERADOR`, `COLHEITA`, `IRRIGAÇÃO`, `CAPATAZ`, `GERENTE`, `DIARISTA`) | Classificação operacional |
| CPF ou CNPJ | Usuário | `equipes.documento` | `TEXT` (máscara) | Opcional; `isValidCpfCnpj` se preenchido | Documento fiscal |
| Setor / Talhão padrão | Usuário | `equipes.setor_talhao` *(migration)* | `TEXT` | Opcional | Alocação padrão no lançamento |
| Valor diária padrão | Usuário | `equipes.valor_diaria_padrao` *(migration)* | `NUMERIC(12,2)` | Opcional; `>= 0` | Preenchimento automático da diária |
| Status | Sistema/Usuário | `equipes.status` | `TEXT` | `'ATIVO'` / `'INATIVO'` | Controle de equipe ativa |

### 2.2 Registro de Ponto e Diária (`public.equipe_diarias`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| Colaborador | Select real (`equipes`) | `equipe_uuid`, `colaborador_nome` | `UUID` / `TEXT` | Obrigatório | Vínculo com o colaborador |
| Setor / Talhão | Usuário / padrão de `equipes` | `setor_talhao` | `TEXT` | Opcional | Apropriação por frente de trabalho |
| Data de trabalho | Usuário | `data_trabalho` | `DATE` | Obrigatório | Competência mensal e KPI diário |
| Hora de entrada | Usuário | `hora_entrada` | `TEXT` (`HH:MM`) | Opcional | Controle de ponto |
| Status | Usuário | `status` | `TEXT` | `'PRESENTE' \| 'MEIA_DIARIA' \| 'FALTA' \| 'PAGO'` | Cálculo automático e fechamento |
| Valor diária | Usuário / padrão de `equipes` | `valor_diaria` | `NUMERIC(12,2)` | `>= 0` | Base do valor total |
| Horas extras | Usuário | `horas_extras` | `NUMERIC(6,2)` | `>= 0` | KPI e acompanhamento |
| Valor horas extras | Usuário | `valor_horas_extras` | `NUMERIC(12,2)` | `>= 0` | Soma ao valor total |
| Valor total | Calculado | `valor_total` | `NUMERIC(12,2)` | `FALTA => 0`; `MEIA_DIARIA => diária/2 + extras`; demais `=> diária + extras` | Folha mensal e lançamento financeiro |
| Observação | Usuário | `observacao` | `TEXT` | Opcional | Detalhes do turno |

### 2.3 Integração com Financeiro (`public.financeiro_transacoes`)
Acionada manualmente pelo produtor no botão **Pagar e lançar no Financeiro** de uma diária:
- Atualiza `equipe_diarias`: `status = 'PAGO'`, `financeiro_lancado = true`, `last_updated = now()`.
- Insere em `financeiro_transacoes`: `tipo = 'DESPESA'`, `categoria = 'MÃO DE OBRA'`, `descricao = 'DIÁRIA - <COLABORADOR> (<DD/MM/AAAA>)'`, `valor = diaria.valor_total`, `vencimento = diaria.data_trabalho`, `data_pagamento = hoje`, `status = 'PAGO'`, `origem_uuid = diaria.uuid`, `entidade_nome = diaria.colaborador_nome`.
- Evita duplicidade verificando `financeiro_lancado === true`.

---

## 3. Compatibilidade Retroativa

Caso `20261227000003_equipe_diarias.sql` ainda não tenha sido aplicada no Supabase remoto:
- A tela exibe banner informativo transparente citando o arquivo da migration.
- A aba **Equipe Cadastrada** (`public.equipes`) continua 100% funcional, fazendo fallback automático caso as colunas novas `valor_diaria_padrao` / `setor_talhao` ainda não existam no banco remoto.
