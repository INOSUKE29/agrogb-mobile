# Especificação — Dossiê de Rastreabilidade por Talhão (PDF/XLSX + Selo SHA-256)

**Serviço:** `apps/mobile/src/services/TraceabilityDossierService.js`  
**Ponto de Entrada na UI:** `apps/mobile/src/components/FieldTimelineModal.js` (botões aditivos **"PDF"** e **"Planilha (XLSX)"**)  
**Dependências Nativas:** `expo-crypto`, `expo-print`, `expo-file-system`, `expo-sharing` e `xlsx` (já instaladas no projeto)  
**Tema Obrigatório:** `SolarLightTheme` via `ThemeContext` (zero hex hardcoded)

---

## 1. Objetivo
Permitir ao produtor gerar e compartilhar, **100% offline**, um Dossiê de Rastreabilidade em PDF contendo o histórico cronológico completo do talhão (plantios, monitoramentos, colheitas com quantidades/unidades padronizadas e alertas) assinado com um **Selo de Integridade SHA-256** para certificações, cooperativas e compradores.

## 2. Conteúdo do Dossiê (Alinhado a `dataModel.Agrifood`)
- Identificação da parcela (`AgriParcel`: nome do talhão, UUID, área em ha, nº de plantas).
- Data/hora de emissão e total de eventos rastreados.
- Tabela cronológica de operações (`AgriParcelOperation`: data, tipo, descrição, quantidade/unidade e status).
- **Selo de Integridade Criptográfica (SHA-256):** hash calculado localmente sobre o payload canônico da parcela + eventos.

## 3. Comportamento e Acessibilidade
- Botão **"Exportar Dossiê (PDF)"** com `minHeight >= 48dp`, fonte `>= 16px`, bloqueado com `ActivityIndicator` durante a geração.
- Mensagem de erro acionável em linguagem simples caso falhe a geração/compartilhamento.
