# Especificação de Componente — QRScannerModal (Leitura de QR Code em Campo)

**Caminho:** `apps/mobile/src/components/QRScannerModal.js`  
**Parser Associado:** `apps/mobile/src/utils/qrFieldParser.js`  
**Dependência Nativa:** `expo-barcode-scanner` (já instalada no projeto, sem alterar build Android)  
**Tema Obrigatório:** `SolarLightTheme` via `ThemeContext` (zero hex hardcoded)

---

## 1. Objetivo
Permitir leitura rápida de QR Code ou código de barras em campo (lote de insumo no estoque, sacaria/caixa na colheita ou identificação de lote), sempre como **atalho opcional** mantendo a digitação manual 100% funcional.

## 2. Formatos Suportados (`qrFieldParser.js`)
1. **JSON estruturado:** `{"cultura":"MORANGO","produto":"CAIXA","lote":"L26-01","quantidade":12}`
2. **Pares chave-valor:** `CULTURA=MORANGO;PRODUTO=CAIXA;LOTE=L26-01`
3. **Texto livre / Código de barras:** código simples retornado em `code` / `lote` para busca no estoque ou observação de colheita.

## 3. Estados Obrigatórios e Acessibilidade
- **Solicitando permissão:** `ActivityIndicator` + mensagem amigável.
- **Permissão negada:** Explicação clara + botão **"Tentar novamente"** e botão **"Digitar manualmente"** (`minHeight >= 48dp`).
- **Câmera ativa:** Guia visual central de enquadramento, trava contra disparo duplo e botão **"Fechar"** (`minHeight >= 48dp`, fonte `>= 16px`).
- **Offline-First:** 100% local no aparelho, sem depender de internet.
