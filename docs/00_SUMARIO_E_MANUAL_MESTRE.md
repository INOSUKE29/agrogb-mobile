# MANUAL DO DESENVOLVEDOR E ESPECIFICAÇÃO FUNCIONAL - AGROGB

Este é o documento mestre (Planta Baixa) do AgroGB. Toda a arquitetura do aplicativo foi mapeada com rastreabilidade completa (ação -> dado -> banco -> resultado).

## ÍNDICE DE MÓDULOS
1. [01_MODULO_ENTRADA_E_IDENTIDADE](01_MODULO_ENTRADA_E_IDENTIDADE.md)
2. [02_MODULO_NAVEGACAO_E_DASHBOARD](02_MODULO_NAVEGACAO_E_DASHBOARD.md)
3. [03_MODULO_CADASTROS_BASE](03_MODULO_CADASTROS_BASE.md)
4. [04_MODULO_OPERACAO_AGRICOLA](04_MODULO_OPERACAO_AGRICOLA.md)
5. [05_MODULO_GESTAO_E_ESTOQUE](05_MODULO_GESTAO_E_ESTOQUE.md)
6. [06_MODULO_FINANCEIRO_E_CUSTOS](06_MODULO_FINANCEIRO_E_CUSTOS.md)
7. [07_MODULO_OFFLINE_FIRST_SYNC](07_MODULO_OFFLINE_FIRST_SYNC.md)
8. [08_MATRIZ_DE_RASTREABILIDADE](08_MATRIZ_DE_RASTREABILIDADE.md)
9. [REGRAS_DE_OURO_E_ESTILOS](REGRAS_DE_OURO_E_ESTILOS.md)

## ESPECIFICAÇÕES FUNCIONAIS DE TELAS (`docs/telas/`)
- [01_LOGIN — Login Alto Contraste Campo](telas/01_LOGIN.md)
- [02_HOME_PRODUTOR — Home do Produtor (Estilo App de Banco)](telas/02_HOME_PRODUTOR.md)
- [03_MENU_CONFIGURACOES — Menu Lateral Esquerdo (Conta e Configurações)](telas/03_MENU_CONFIGURACOES.md)
- [T-PLANT-001 — Lista de Plantios](telas/T-PLANT-001.md)

## COMO LER ESTE MANUAL
Cada módulo descreve as telas seguindo uma estrutura auditável de 5 passos:
1. **Objetivo e Permissões**
2. **Comportamento e Gestos**
3. **Dados de Entrada**
4. **Ciclo de Vida e Persistência**
5. **Rastreabilidade de Resultados**
