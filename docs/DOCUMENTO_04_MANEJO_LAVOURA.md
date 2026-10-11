# DOCUMENTO 04 – MANEJO DA LAVOURA

## 1. OBJETIVO E FILOSOFIA
O Manejo da Lavoura é o **centro operacional** do AgroGB, agrupando Adubação, Fertirrigação, Irrigação, Aplicações, Clima, Recomendações e Receitas em um único local com abas internas.
**A Filosofia Principal:** O operador planeja uma única vez. Uma atividade executada deve alimentar automaticamente todos os outros módulos.

---

## 2. CONCEITO DE PROGRAMAS E CRONOGRAMAS
Em vez de lançamentos isolados, o AgroGB opera via **Programas**:
*   *Exemplo:* Programa Nutricional Morango (F1, F2, F3... G1, G2, G3).
*   Cada sub-item (F1) contém: Produtos, Doses, Volume, Observações.
*   O Sistema gera automaticamente um **Calendário/Cronograma** distribuindo estas tarefas.

---

## 3. A REGRA OBRIGATÓRIA DA AUTOMAÇÃO (LANÇAMENTO ÚNICO)
Quando o cronograma alerta que hoje é dia de F1, o operador clica apenas em **"Executar"**. O sistema já carrega Área, Doses e Produtos. Ao confirmar, o AgroGB, em background, executa:

1.  Geração do Registro de Aplicação.
2.  Lançamento no Caderno de Campo.
3.  Atualização da Timeline do Talhão e Safra.
4.  Lançamento de Custos Operacionais.
5.  **Baixa Automática no Estoque** (Ex: Diminui 2L de Power Rootz do saldo).
6.  Atualização dos Relatórios.

**Nunca o operador registrará estoque ou custos de campo manualmente se isso adveio de um Programa.**

---

## 4. OUTRAS ABAS DO MANEJO
*   **Irrigação:** Programações de tempo, volume e frequência para cálculo automático de consumo e custo.
*   **Clima:** Tempo real, chuva, vento, alertas de geada e anomalias térmicas.
*   **Recomendações e Receitas:** Central de recebimento técnico. A confirmação de uma recomendação do Agrônomo pode disparar automaticamente as automações de campo citadas acima.
