# DOCUMENTO 08 – COMPRAS, CUSTOS, FINANCEIRO E INDICADORES

## 1. OBJETIVO E FILOSOFIA
Transformar a operação de campo em números financeiros absolutos. O sistema deve responder: "Quanto custou produzir 1 kg? Qual talhão é mais rentável?".
**Filosofia:** O usuário NÃO deve lançar custos manualmente se o sistema já os possui via integrações automatizadas.

---

## 2. A ENGRENAGEM FINANCEIRA AUTOMÁTICA
O AgroGB captura custos sem intervenção humana extra:
1.  **Compra de Insumo:** Entrada no Estoque (Ex: Zintrac a R$ 520).
2.  **Aplicação no Campo:** O operador executa a aplicação F1.
3.  **Baixa e Custeio:** O sistema retira 2L de Zintrac do estoque e debita o custo proporcional (Ex: R$ 52) diretamente no **Centro de Custos do Talhão e Safra**.

*(Apenas Custos Fixos como Frete, Energia, Mão de Obra e Combustível demandam lançamento manual).*

---

## 3. VENDAS E RECEITAS
O ciclo se encerra na Venda:
*   Colheita > Venda > Entrada no Financeiro (Contas a Receber).
*   **Cadastro da Venda:** Cliente, Produto (Morango), Quantidade (500kg), Preço (R$ 18/kg) = Receita gerada.

---

## 4. INDICADORES DE PERFORMANCE ECONÔMICA (KPIs)
O Dashboard Financeiro e Relatórios devem expor:
*   **Lucratividade Bruta:** Receita Total - Custo Total.
*   **Custos Granulares:** Resultado financeiro segmentado por Talhão, Cultura e Safra.
*   **Custo de Produção (CP):** Custo total / Volume produzido (Ex: R$ 5 / kg).

---

## 5. CONCLUSÃO DA BIBLIOTECA ARQUITETURAL
O cruzamento do Módulo Manejo (Doc 04) com o Financeiro (Doc 08) é o ápice do AgroGB. Ele converte esforço agronômico em inteligência financeira, permitindo que, ao final da safra, o produtor visualize exatamente o retorno de cada centavo investido.

---
> [!IMPORTANT]
> **REGRAS DE OURO FINALIZADAS**
> Os 8 Documentos Mestres do AgroGB estão agora formalmente redigidos, estruturados e blindados no nosso repositório de Artefatos. Eles atuarão como a Lei Suprema do sistema para evitar regressões.
