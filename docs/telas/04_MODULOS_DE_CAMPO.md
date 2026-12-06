# 04 — Módulos de Campo (Morango/Flores, Monitoramento, Biblioteca e Recomendações)

## 1. Objetivo e Escopo
Especificação unificada das telas operacionais de campo do **AgroGB Mobile**, com foco inicial em cultivos de **morango e flores** e preservação integral dos três domínios canônicos do catálogo (`@agrogb/types` -> `DOMAIN_MODULES`):
- `BIOESTIMULANTES`
- `NUTRICAO_MINERAL`
- `SAUDE_ANIMAL`

## 2. Telas Cobertas (Rotas Preservadas)
| Tela | Rota (`RootNavigator`) | Persistência Offline-First | Acesso RBAC |
| :--- | :--- | :--- | :--- |
| `PlantioScreen` | `Plantio` | SQLite (`plantio` / `v2_plantios`) + `sync_outbox` | `AGRICULTOR`, `STAFF`, `ADMIN` |
| `CulturasScreen` | `Culturas` | SQLite (`culturas` / `v2_culturas`) + `sync_outbox` | `AGRICULTOR`, `ADMIN` |
| `MonitoramentoScreen` | `Monitoramento` | SQLite (`v2_monitoramentos`, `v2_monitoramentos_midia`) + `sync_outbox` | `AGRICULTOR`, `AGRONOMO`, `STAFF`, `ADMIN` |
| `CadernoCampoScreen` | `CadernoCampo` | SQLite (`caderno_campo` / `aplicacoes`) + `sync_outbox` | `AGRICULTOR`, `AGRONOMO`, `ADMIN` |
| `AplicacoesScreen` | `Aplicacoes` | SQLite (`aplicacoes`) + `sync_outbox` | `AGRICULTOR`, `STAFF`, `ADMIN` |
| `BibliotecaGlobalScreen` | `BibliotecaGlobal` | Cache SQLite (`v2_produtos`) + mesclagem `kb_products` | Todos autenticados |
| `RecommendationsListScreen` | `RecommendationsList` | `RecommendationService` (SQLite + `sync_outbox`) | `AGRICULTOR`, `AGRONOMO`, `STAFF`, `ADMIN` |
| `CreateRecommendationScreen` | `CreateRecommendation` | `RecommendationService` (SQLite + `sync_outbox`) | `AGRONOMO`, `ADMIN` |

## 3. Regras de Domínio e Segurança
1. **Offline-First Obrigatório:** toda escrita grava primeiro no SQLite local e enfileira em `sync_outbox` (`status = 'PENDENTE'`) quando offline.
2. **Sigilo Financeiro (`AGRONOMO`):** telas técnicas nunca consultam nem sincronizam tabelas financeiras (`vendas`, `compras`, `custos`, `financeiro_*`).
3. **RBAC:**
   - `AGRONOMO` acessa `Monitoramento`, `CadernoNotas`, `BaseConhecimento`, `CreateRecommendation` e `RecommendationsList`.
   - `AGRICULTOR` (`CLIENTE`) visualiza e confirma/recusa recomendações (`RecommendationsList`), mas não cria prescrições técnicas (`CreateRecommendation` bloqueado).
4. **Biblioteca Global:** deduplicação por nome normalizado (sem acento/case-insensitive), envio com status `PENDENTE_GLOBAL` para aprovação do Admin e fallback completo no cache SQLite offline.
5. **UI sob Sol Forte (`SolarLightTheme`):** inputs brancos (`#FFFFFF`), texto `#0F172A`, placeholder `#64748B`, fonte `>= 16px`, áreas de toque `>= 48x48dp` e os 5 estados (Loading, Success, Empty, Error acionável, Offline).
