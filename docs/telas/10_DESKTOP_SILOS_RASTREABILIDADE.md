# 10 — Especificação: Onda 3 Desktop (Silos, Câmaras Frias e Rastreabilidade)

> **Status:** Implementação Onda 3 — Desktop (`01_PRODUCAO/apps/desktop`)
> **Origem Visual:** Exportação Google Stitch (`pacote-desktop/desktop-silos-rastreabilidade/DesktopSilosRastreabilidade.html`)
> **Persistência:** Supabase (`public.silos_armazenagem` + `public.lotes_rastreabilidade`)
> **Migration:** `supabase/migrations/20261227000004_silos_rastreabilidade.sql`
> **Padrão de Selo:** SHA-256 local via Web Crypto API (alinhado a `SERVICO_DOSSIE_RASTREABILIDADE.md`) + Etiqueta/Dossiê PDF via `jsPDF` (100% local, sem envio a terceiros)

---

## 1. Rota e Controle de Acesso (RBAC)

- **Rota:** `/dashboard/cliente/silos`
- **Proteção:** `<ProtectedRoute allowedRoles={['CLIENTE', 'AGRICULTOR', 'PRODUTOR']}>`
- **Conteúdo:** Tela operacional/logística — **zero valores `R$`**.

---

## 2. Matriz de Campos

### 2.1 Unidades de Armazenagem (`public.silos_armazenagem`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| Nome da unidade | Usuário | `silos_armazenagem.nome` | `TEXT` (MAIÚSCULAS) | Obrigatório; mín. 2 letras | Identificação (ex.: `CÂMARA FRIA 01`) |
| Tipo | Usuário | `silos_armazenagem.tipo` | `TEXT` | `'CAMARA_FRIA' \| 'SILO' \| 'GALPAO' \| 'CLIMATIZADO'` | Classificação |
| Capacidade máxima | Usuário | `silos_armazenagem.capacidade_maxima` | `NUMERIC(12,2)` | `>= 0` | Cálculo de ocupação (%) |
| Unidade | Usuário | `silos_armazenagem.unidade` | `TEXT` | `'cx' \| 'kg' \| 'sc' \| 't'` | Padronização |
| Temperatura (°C) | Usuário | `silos_armazenagem.temperatura_c` | `NUMERIC(6,2)` | Opcional | Monitoramento térmico |
| Umidade (% UR) | Usuário | `silos_armazenagem.umidade_pct` | `NUMERIC(5,2)` | Opcional; `0..100` | Controle de conservação |
| Status | Usuário | `silos_armazenagem.status` | `TEXT` | `'ATIVO' \| 'MANUTENCAO' \| 'INATIVO'` | Disponibilidade |
| Observação | Usuário | `silos_armazenagem.observacao` | `TEXT` | Opcional | Notas operacionais |

### 2.2 Lotes Rastreáveis (`public.lotes_rastreabilidade`)
| Campo | Origem | Destino | Tipo | Validação (`onBlur` / `onSubmit`) | Finalidade |
|---|---|---|---|---|---|
| Código do lote | Gerado (`AGB-AAAA-XXX`) / Usuário | `codigo_lote` | `TEXT` (MAIÚSCULAS) | Obrigatório; único por usuário ativo | Rastreabilidade externa |
| Cultura | Usuário | `cultura` | `TEXT` | Obrigatório | Identificação do produto |
| Origem / Talhão | Usuário | `origem_talhao` | `TEXT` | Obrigatório | Origem certificada |
| Data de colheita | Usuário | `data_colheita` | `DATE` | Obrigatório | Linha do tempo |
| Quantidade / Unidade | Usuário | `quantidade`, `unidade` | `NUMERIC(12,2)` / `TEXT` | `quantidade > 0` | Ocupação e expedição |
| Unidade de armazenagem | Select real (`silos_armazenagem`) | `silo_uuid` | `UUID` | Opcional | Vínculo com câmara/silo |
| Status | Usuário | `status` | `TEXT` | `'REFRIGERADO' \| 'CLIMATIZADO' \| 'ARMAZENADO' \| 'EXPEDIDO' \| 'ENTREGUE' \| 'BLOQUEADO'` | Fluxo logístico |
| Destino / Comprador | Usuário | `destino_comprador` | `TEXT` | Opcional | Expedição |
| Selo SHA-256 | Calculado localmente | `hash_sha256` | `TEXT` | SHA-256 sobre payload canônico do lote | Integridade/auditoria |
| Observação | Usuário | `observacao` | `TEXT` | Opcional | Notas |
