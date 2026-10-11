# T-PLANT-001
**Tela:** Lista de Plantios (`AplicacoesScreen` - Plantio)

## 1. Objetivo Funcional
Exibir e registrar operações de plantio da propriedade, vinculando sementes/mudas ao talhão.

## 2. Permissões
- **Cliente:** Leitura/Escrita.
- **Agrônomo:** Leitura/Assistência (pode sugerir/registrar dependendo da config).
- **ADM:** Acesso total.

## 3. Comportamento e Ações
- **Gatilho:** Menu Lateral -> Plantio.
- **Ações Disponíveis:**
  - `[+] Novo Plantio`
  - Buscar plantios.
  - Filtrar por Safra/Talhão.
  - Abrir detalhes.
  - Arquivar/Excluir (se permitido).

## 4. Dados
**Tabelas Utilizadas (Leitura):**
- `fazendas`, `talhoes`, `cadastro` (Sementes), `safras`.

**Tabelas Modificadas (Escrita):**
- `caderno_campo`, `caderno_insumos`.

## 5. Matriz de Validação
Conforme padrão global (Blur/Submit):
- A quantidade de semente não pode ser `<= 0`.
- O Talhão é campo obrigatório.
- A Data não pode ser no futuro.

## 6. Consumidores
Esta tela gera um ID de operação (`caderno_campo.uuid`) que será consumido por:
- Telas de Manejo (Pulverização em cima do plantio).
- Telas de Colheita (Baixa do plantio).
- Dashboards de Produtividade e Custos.
