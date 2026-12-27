# Especificação — Silos & Rastreabilidade (Mobile) e Manutenção de Máquinas & Combustível (Desktop + Mobile)

**Data:** 27/12/2026  
**Referências Stitch:**
- `pacote-mobile/gestao-silos-armazenagem/GestaoSilosArmazenagem.html`
- `pacote-mobile/rastreabilidade-qr-lotes/RastreabilidadeQrLotes.html`
- `pacote-mobile/manutencao-maquinas/ManutencaoMaquinas.html`
- `pacote-mobile/controle-combustivel/ControleCombustivel.html`

**Decisão de Escopo:** A tela de NF-e permanece adiada conforme decisão do usuário (emissão será mantida no portal da SEFAZ/NFF). Este lote entrega as 4 telas operacionais abaixo.

---

## 1. Telas Entregues

| Tela | Plataforma | Rota | Perfil / RBAC | Tabelas |
| :--- | :--- | :--- | :--- | :--- |
| `SilosRastreabilidadeScreen.js` | Mobile | `SilosRastreabilidade` | Compartilhada (zero `R$`) | `silos_armazenagem`, `lotes_rastreabilidade` |
| `ManutencaoCombustivelScreen.tsx` | Desktop | `/dashboard/cliente/frota/controle` | Produtor/Admin (`blockFinancialForAgronomo`) | `manutencao_frota`, `frota_abastecimentos`, `financeiro_transacoes` |
| `ManutencaoMaquinasScreen.js` | Mobile | `ManutencaoMaquinas` | Restrita a Produtor/Admin (`isProducerRouteAllowed`) | `manutencao_frota`, SQLite `maquinas` |
| `ControleCombustivelScreen.js` | Mobile | `ControleCombustivel` | Restrita a Produtor/Admin (`isProducerRouteAllowed`) | `frota_abastecimentos`, SQLite `maquinas` |

---

## 2. Regras de Negócio e Integridade

### 2.1 Silos & Rastreabilidade (Mobile)
- Espelha as mesmas tabelas Supabase do Desktop (`silos_armazenagem` e `lotes_rastreabilidade`), com filtro `is_deleted = 0`.
- **Selo Criptográfico Real:** Ao cadastrar ou editar um lote, calcula o `hash_sha256` via `expo-crypto` (`SHA256`) sobre o mesmo JSON canônico utilizado no Desktop (`codigo_lote`, `cultura`, `origem_talhao`, `data_colheita`, `quantidade`, `unidade`, `user_id`).
- **Etiqueta PDF Compartilhável:** Gera PDF via `expo-print` (`printToFileAsync`) contendo código, cultura, origem, data (`DD/MM/AAAA`), quantidade, unidade de armazenagem e hash SHA-256 completo, abrindo compartilhamento nativo via `expo-sharing`.
- **KPIs Reais:** Temperatura/umidade da unidade principal ativa e percentual de ocupação calculado (`qtd armazenada / capacidade total`).
- **Sigilo Financeiro:** Nenhum valor monetário (`R$`) é exibido ou consultado.
- **Modo Offline / Migration Pendente:** Exibe aviso transparente se estiver sem sessão, offline ou com tabela ausente (`42P01` / `PGRST205`).

### 2.2 Manutenção de Máquinas & Controle de Combustível
- **Migration:** `supabase/migrations/20261227000005_frota_manutencao_combustivel.sql`.
  - Estende `public.manutencao_frota` de forma retrocompatível (`ADD COLUMN IF NOT EXISTS`): `maquina_nome`, `tipo_manutencao`, `horimetro_registro`, `proxima_revisao_h`, `fornecedor_oficina`, `status`, `financeiro_lancado`, `observacao`.
  - Cria `public.frota_abastecimentos` com cálculo de `litros`, `valor_litro`, `valor_total`, `horimetro_atual`, `operador_nome`, `posto_origem`, `tipo_combustivel` e `financeiro_lancado`.
  - Aplica RLS estrita bloqueando explicitamente o perfil `AGRONOMO` em ambas as tabelas (`USING` e `WITH CHECK`).
- **Integração Financeira (Desktop):** Botão **Lançar no Financeiro** gera despesa `PAGO` em `financeiro_transacoes` (`categoria`: `MANUTENÇÃO FROTA` ou `COMBUSTÍVEL`, `origem_uuid`: `uuid` do registro) e marca `financeiro_lancado = true` para evitar duplicidade.
- **Soft Delete:** Exclusões atualizam `is_deleted = 1` e `last_updated`.
- **Mobile UI & Contraste:** Campos de entrada seguem `INPUT_HIGH_CONTRAST_LOCK` (`#FFFFFF` fundo, `#0F172A` texto, `#64748B` placeholder, fonte ≥ 16px, toque ≥ 48x48dp).
- **Datas e Moeda:** Exibição `DD/MM/AAAA` (parse sem bug de fuso) e `R$ 1.234,56` com `tabular-nums` no Desktop.

---

## 3. Pontos de Acesso na Navegação
- **Desktop:** Item **Manutenção e Combustível** no grupo `Logística e Suprimentos` da sidebar (`DashboardLayout.tsx`).
- **Mobile:**
  - `FrotaScreen.js`: atalhos rápidos no topo para **Manutenção** e **Combustível**.
  - `EstoqueScreen.js`: atalho rápido no topo para **Silos e Rastreabilidade**.
