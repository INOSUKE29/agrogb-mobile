# Especificação de Componente — FieldTimelineModal (Linha do Tempo do Talhão)

**Caminho:** `apps/mobile/src/components/FieldTimelineModal.js`  
**Serviço Associado:** `apps/mobile/src/services/FieldTimelineService.js`  
**Fontes de Leitura (Somente Leitura / SQLite Local):** `plantings`, `v2_monitoramentos`, `colheitas` e `alertas_pendencias` (sem alterar tabelas nem rotas)  
**Tema Obrigatório:** `SolarLightTheme` via `ThemeContext` (zero hex hardcoded)

---

## 1. Objetivo
Exibir em ordem cronológica (mais recente primeiro) todo o histórico operacional de um talhão/área — plantios, monitoramentos, colheitas (com quantidade/unidade padronizada) e alertas — funcionando 100% offline.

## 2. Filtros e Estrutura de Evento
- **Chips de filtro rápido (`minHeight >= 48dp`):** `Todos`, `Plantios`, `Monitoramento`, `Colheitas`.
- **Cada item da linha do tempo exibe:** ícone por tipo, data formatada (`DD/MM/AAAA`), título principal (`>= 16px`), detalhe/observação, badge de quantidade+unidade (ex.: `120 kg`) quando aplicável e status amigável.

## 3. Estados Obrigatórios
- **Loading:** `ActivityIndicator` de alto contraste.
- **Success:** Lista cronológica com marcador lateral de linha do tempo.
- **Empty:** Mensagem clara informando que ainda não há registros para o talhão/filtro.
- **Error Acionável:** Mensagem amigável + botão **"Tentar novamente"** (`minHeight >= 48dp`).
- **Offline:** Leitura integral do SQLite local sem depender de internet.
