# 🥇 REGRAS DE OURO E PADRÕES DE UX/UI DO AGROGB

Este documento centraliza as diretrizes absolutas de design, experiência do usuário (UX) e validação técnica que TODOS os desenvolvedores e IA devem seguir ao modificar o código do AgroGB.

---

## 1. ESTILO E CORES GERAIS

- **Padrão de Cor Base:** O app possui modo Dark e Light suportados via `ThemeContext` (`theme.colors.background`, `theme.colors.surface`, etc.).
- **Proibido Hardcoding:** NÃO use cores hexadecimais fixas (`#FFFFFF`, `#000000`) para textos ou fundos, a menos que seja uma exceção forçada justificada. Use os tokens do tema.

---

## 2. MODAIS E BOTTOM SHEETS (Regra Absoluta)

- **Nada de Modais Tela Cheia Básicos:** As telas de busca, seleção de clientes/insumos e `SmartAutocomplete` DEVEM usar o padrão de **BottomSheet (Gaveta inferior)** animado.
- **Interatividade:** O BottomSheet deve permitir gesto de rolagem para puxar/fechar (`swipe down`).

---

## 3. VALIDAÇÃO E ENTRADA DE DADOS (Matriz de Regras)

Para qualquer input de texto no sistema (ex: Vendas, Compras, Login), aplique estas 4 regras de validação imutáveis:

1. **Gatilho Temporal (Trigger):** A validação pesada ou alerta NUNCA deve ocorrer durante a digitação (`onChangeText`). A validação de negócio ocorre no **Blur** (quando sai do campo) ou no **Submit** (botão salvar).
2. **Sanitização (Segurança):** Entradas de texto sempre sofrem `.trim()`. Valores monetários substituem vírgula por ponto ANTES de parsear.
3. **Erros Acionáveis:** NUNCA use "Erro ao salvar". Diga o problema e a solução. (Ex: "A quantidade de insumo não pode ser zero. Ajuste o valor.").
4. **Campos de Busca Visíveis (Problema de Contraste):** Em Modais abertos por cima de fundo escuro (como o modo Dark), os `<TextInput>` de Busca DEVEM possuir obrigatoriamente:
   - Fundo claro (ex: `#F3F4F6` ou `#FFFFFF` puro).
   - Texto escuro (`color: #1C1C1E`).
   - Placeholder com contraste adequado (`#6B7280`).
   - *(Esta regra previne a invisibilidade do texto digitado no modo escuro).*

---

## 4. BOTÕES DE AÇÃO E FEEDBACK

- Botões principais de "Salvar", "Lançar" e "Adicionar Novo" DEVEM utilizar gradientes padronizados e ícones indicativos.
- O aplicativo nunca deve parecer "travado" durante `async/await`. O estado de `loading` (ActivityIndicator) deve bloquear duplos cliques no submit.
- **Ações Rápidas (Gatilhos de Cópia):** Não remova os botões secundários das telas ("Novo Cliente", "Novo Insumo"). A falta deles quebra o fluxo de trabalho acelerado da fazenda.
