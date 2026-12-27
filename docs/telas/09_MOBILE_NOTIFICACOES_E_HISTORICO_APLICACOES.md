# 09 — Especificação: Onda 2 Mobile (Notificações e Alertas + Histórico de Aplicações)

> **Status:** Implementação Onda 2 — Mobile (`01_PRODUCAO/apps/mobile`)
> **Origem Visual:** Exportação Google Stitch (`notificacoes-alertas/NotificacoesAlertas.html` e `historico-aplicacoes/HistoricoAplicacoes.html`)
> **Persistência:** Supabase `public.v2_notifications` (Realtime + RLS) + SQLite local (`alertas`, `aplicacoes`, `talhoes`, `fertirrigacao` opcional)

---

## 1. Inventário de Telas e Rotas

| Tela Stitch | Componente React Native | Rota (`App.js` / `RootNavigator.js`) | Acesso |
|---|---|---|---|
| `NotificacoesAlertas` | `src/screens/NotificacoesAlertasScreen.js` | `NotificacoesAlertas` | Compartilhada (Produtor, Agrônomo, Admin) |
| `HistoricoAplicacoes` | `src/screens/HistoricoAplicacoesScreen.js` | `HistoricoAplicacoes` | Compartilhada (Produtor, Agrônomo, Admin — **zero `R$`**) |

---

## 2. Origem / Destino dos Dados

### 2.1 Notificações e Alertas (`NotificacoesAlertasScreen.js`)
- **Nuvem (Online):** `supabase.from('v2_notifications').select('*').eq('user_id', user.id).order('created_at', { ascending: false }).limit(60)` + subscrição Realtime `postgres_changes`.
- **Ações na nuvem:** marcar individualmente (`update({ is_read: true }).eq('id', item.id)`) ou todas (`update({ is_read: true }).eq('user_id', user.id).eq('is_read', false)`).
- **Offline-first (Local):** `getAlertasAtivos()` e `resolverAlerta(uuid)` em `src/database/database.js`.
- **Fallback:** se offline ou Supabase indisponível, exibe aviso discreto de Modo Offline mantendo a leitura e resolução de alertas locais.

### 2.2 Histórico Técnico de Aplicações (`HistoricoAplicacoesScreen.js`)
- **Talhões:** `SELECT uuid, nome FROM talhoes WHERE is_deleted = 0 ORDER BY nome ASC`.
- **Aplicações:** `SELECT a.*, t.nome as talhao_nome FROM aplicacoes a LEFT JOIN talhoes t ON a.talhao_uuid = t.uuid WHERE a.is_deleted = 0 ORDER BY a.data DESC`.
- **Fertirrigação (opcional, `try/catch` isolado):** exibida com tag `Fertirrigação` quando a tabela existir no SQLite local.
- **Sigilo financeiro (RBAC):** **zero exibição de valores monetários (`R$`)** em qualquer perfil.

---

## 3. Pontos de Acesso

- `AplicacoesScreen.js`: botão **Ver histórico completo** → `HistoricoAplicacoes`.
- `SettingsScreen.js`: item **Notificações e Alertas** → `NotificacoesAlertas` (preservando o botão da Home que navega para `Pendencias`).
