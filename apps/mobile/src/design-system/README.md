# AgroGB Design System (`apps/mobile/src/design-system/`)

Esta pasta é a **fábrica visual isolada** do aplicativo Mobile, construída a partir dos 5 modelos aprovados em:
`apps/mobile/mockups_design/mockups-Telas/telas-aprovadas/`

## Como atualizar o visual das +40 telas no futuro (sem mexer na lógica)
- **Cores, bordas, fontes e tamanhos (Mobile + Desktop):** edite `packages/ui/index.js`.
- **Cabeçalho com onda SVG:** edite `components/AgroHeader.js`.
- **Botões (primário, secundário, perigo, ghost):** edite `components/AgroButton.js`.
- **Inputs de alto contraste sob sol forte:** edite `components/AgroInput.js`.
- **Cards (padrão, verde, alerta amber, perigo):** edite `components/AgroCard.js`.
- **Atalhos 64x64 (círculo da Home / tile de Serviços):** edite `components/AgroServiceTile.js`.
- **Molde padrão de tela interna + 5 estados:** edite `templates/BaseInternalScreen.js`.

## Exemplo de uso em qualquer uma das +40 telas

```jsx
import { BaseInternalScreen, AgroCard, AgroInput, AgroButton } from '../design-system';

export default function ExemploScreen({ navigation }) {
  return (
    <BaseInternalScreen
      title="Estoque"
      roleLabel="Produtor"
      onBack={() => navigation.goBack()}
    >
      <AgroCard title="Resumo" subtitle="Itens disponíveis na fazenda" variant="accent" />
      <AgroInput label="Produto" placeholder="Ex: Ureia" icon="cube-outline" />
      <AgroButton title="Salvar Movimento" icon="checkmark-circle-outline" onPress={() => {}} />
    </BaseInternalScreen>
  );
}
```

## Progresso de Adoção nas +40 Telas

- **Pilotos concluídos (Referência Viva):** `PendenciasScreen.js`, `EquipesScreen.js`, `SyncScreen.js` (e `LoginScreen.js` já alinhada ao `01-login`).
- **Lote A (Cadastros Base) — ✅ CONCLUÍDO:** `PropriedadesScreen`, `AreasScreen`, `TalhoesScreen`, `CulturasScreen`, `ClientesScreen`, `FornecedoresScreen`, `CadastroScreen`, `FrotaScreen`.
- **Lote B (Operacional de Campo) — ✅ CONCLUÍDO:** `PlantioScreen`, `ColheitaScreen`, `AplicacoesScreen`, `MonitoramentoScreen`, `IrrigacaoScreen`, `FertirrigacaoScreen`, `TasksScreen`, `CadernoCampoScreen`.
- **Lote C (Comercial & Financeiro) — ✅ CONCLUÍDO:** `VendasScreen`, `ComprasScreen`, `EstoqueScreen`, `EncomendasScreen`, `CustosScreen`, `CentroCustosScreen`, `FinanceiroScreen`, `FinancialAccountsScreen`.
- **Lote D (Agrônomo & Relatórios) — ✅ CONCLUÍDO:** `RecommendationsListScreen`, `AnalisesSoloScreen`, `DiagnosticosScreen`, `RelatoriosScreen`.
- **Lote E (Formulários & Conta) — ✅ CONCLUÍDO:** `MaquinaFormScreen`, `TaskFormScreen`, `NovaEncomendaScreen`, `CreateRecommendationScreen`, `ProfileScreen`, `SettingsScreen`.
