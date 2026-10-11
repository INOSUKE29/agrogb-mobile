# MÓDULO 07 - MECANISMO DE SINCRONIZAÇÃO (OFFLINE-FIRST)

Este documento detalha o funcionamento do mecanismo de sincronização *offline-first* do AgroGB, essencial para garantir que o aplicativo funcione sem internet na fazenda e sincronize os dados posteriormente quando houver conexão.

## 1. A ARQUITETURA OFFLINE-FIRST

O AgroGB utiliza a arquitetura baseada em **caixa de saída (Outbox Pattern)**.
Em vez de tentar enviar os dados diretamente para a nuvem ao salvar, o app salva localmente e delega o upload para um processo em segundo plano (o `SyncWorker`).

### Princípios:
- O banco de dados local (`SQLite`) é a **fonte da verdade imediata** para o usuário.
- A aplicação **nunca bloqueia a interface (UI)** aguardando a rede.
- Operações de `INSERT`, `UPDATE` e deleção lógica (`is_deleted = 1`) geram um registro paralelo na tabela de fila.

---

## 2. A TABELA `sync_outbox`
**Função:** Atua como fila (queue) de operações pendentes.
**Estrutura Principal:**
- `uuid` (String): ID único do registro na fila.
- `tabela` (String): Qual tabela sofreu a alteração (ex: `v2_monitoramentos`, `v2_encomendas`).
- `registro_uuid` (String): O ID do registro alterado (FK virtual).
- `acao` (String): Tipo de operação (`INSERT`, `UPDATE`, `DELETE`).
- `payload_json` (Text): Cópia serializada dos dados que precisam ser enviados para a nuvem.
- `status` (String): Estado da sincronização (`PENDENTE`, `CONCLUIDO`, `ERRO`).
- `tentativas` (Integer): Número de vezes que o sistema tentou enviar e falhou.

**Regras Lógicas e Sanitização de Sync:**
| Campo de Input Interno | Tipo | Regra de Negócio (Lógica) | Requisito Técnico (Sanitização e Formato) | Gatilho (Trigger) |
| :--- | :--- | :--- | :--- | :--- |
| **payload_json** | String(JSON) | O payload **deve** conter estritamente a versão mais recente dos dados no momento da alteração. | Fazer `JSON.stringify` removendo referências circulares. | No evento de Persistência Local (`database.js`). |
| **status** | Enum | **Apenas se** a rede responder com sucesso absoluto (HTTP 2xx), o status muda para `CONCLUIDO`. | Regex contra enum (`PENDENTE`, `ERRO`, `CONCLUIDO`). | No Callback do `SyncWorker`. |

---

## 3. O SERVIÇO: `SyncWorker.js`
**Função:** Serviço (Singleton) responsável por esvaziar a `sync_outbox` e enviar os dados à nuvem (Supabase).

**Fluxo de Execução (`processSyncQueue`):**
1. **Verificação de Estado:** Impede execuções simultâneas verificando a flag `isSyncing`.
2. **Busca na Fila:** Puxa os registros (`SELECT * FROM sync_outbox WHERE status = 'PENDENTE' ORDER BY criado_em ASC`).
3. **Iteração e Envio:**
   - Para cada item, o serviço deve parsear o `payload_json`.
   - **Mídia:** Se a tabela for `v2_monitoramentos_midia`, existe uma lógica especial (Regra 12) que faz o upload da imagem para o *Storage* do Supabase. Após o upload bem-sucedido, a URL local (`file://`) é atualizada para a URL da nuvem (`https://...`), e o arquivo físico local é apagado para **economizar armazenamento (Storage) do aparelho**.
   - **JSON Padrão:** Para os outros registros, fará uma chamada API (Supabase) enviando os dados.
4. **Atualização de Status:**
   - Se o upload for bem-sucedido: Marca o registro do SQLite original com `sync_status = 1`.
   - Na tabela `sync_outbox`: Define o status como `CONCLUIDO` e limpa o `payload_json` para economizar memória (ou deleta o registro).

---

## 4. INTEGRAÇÃO NO FLUXO (Exemplo Prático)

**Cenário: Agrônomo tira foto de uma praga no campo (Sem Internet)**
1. Agrônomo abre `MonitoramentoScreen.js`.
2. Salva o monitoramento com a foto.
3. O app insere no SQLite (`v2_monitoramentos` e `v2_monitoramentos_midia`).
4. Ao mesmo tempo, insere na `sync_outbox` o status `PENDENTE`.
5. O Agrônomo vê a praga salva na tela (imediato, sem load).
6. Mais tarde, ele chega na sede da fazenda (com Wi-Fi).
7. O app aciona o `SyncWorker.processSyncQueue()`.
8. O Worker lê a fila, envia a foto e os dados para o Supabase, apaga a foto do cache do celular e atualiza o SQLite (`sync_status = 1`).
