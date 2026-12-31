import { SyncWorker } from '../src/services/SyncWorker';
import { executeQuery } from '../src/database/database';
import { supabase } from '../src/services/supabaseClient';
import * as FileSystem from 'expo-file-system';

jest.mock('../src/database/database', () => ({
  executeQuery: jest.fn(),
}));

jest.mock('expo-file-system', () => ({
  EncodingType: { Base64: 'base64' },
  readAsStringAsync: jest.fn(),
  deleteAsync: jest.fn(),
}));

const mockUpsert = jest.fn();
const mockUpdateEq = jest.fn();
const mockUpdate = jest.fn(() => ({ eq: mockUpdateEq }));
const mockStorageUpload = jest.fn();
const mockStorageGetPublicUrl = jest.fn();

jest.mock('../src/services/supabaseClient', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(),
    },
    from: jest.fn(() => ({
      upsert: (...args) => mockUpsert(...args),
      update: (...args) => mockUpdate(...args),
    })),
    storage: {
      from: jest.fn(() => ({
        upload: (...args) => mockStorageUpload(...args),
        getPublicUrl: (...args) => mockStorageGetPublicUrl(...args),
      })),
    },
  },
}));

function createOutboxRows(items) {
  return {
    rows: {
      length: items.length,
      item: (index) => items[index],
    },
  };
}

describe('SyncWorker Real Connector', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    SyncWorker.isSyncing = false;
    supabase.auth.getSession.mockResolvedValue({
      data: {
        session: {
          user: {
            id: 'user-123',
            user_metadata: { role: 'CLIENTE' },
          },
        },
      },
      error: null,
    });
    mockUpsert.mockResolvedValue({ error: null });
    mockUpdateEq.mockResolvedValue({ error: null });
    mockStorageUpload.mockResolvedValue({ error: null });
    mockStorageGetPublicUrl.mockReturnValue({
      data: {
        publicUrl: 'https://example.supabase.co/storage/v1/object/public/midias_monitoramento/user-123/midia-1.jpg',
      },
    });
    FileSystem.readAsStringAsync.mockResolvedValue('SGVsbG8=');
    FileSystem.deleteAsync.mockResolvedValue(undefined);
  });

  it('deve interromper o ciclo sem consumir a fila quando não houver sessão autenticada', async () => {
    supabase.auth.getSession.mockResolvedValue({ data: { session: null }, error: null });

    await SyncWorker.processSyncQueue();

    expect(executeQuery).not.toHaveBeenCalled();
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('deve sincronizar INSERT/UPDATE via upsert idempotente por UUID e concluir item na fila', async () => {
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-1',
          tabela: 'farms',
          acao: 'INSERT',
          registro_uuid: 'farm-uuid-1',
          payload_json: JSON.stringify({ nome: 'Fazenda Boa Vista' }),
        },
      ])
    );
    executeQuery.mockResolvedValue({ rows: { length: 0 } });

    await SyncWorker.processSyncQueue();

    expect(supabase.from).toHaveBeenCalledWith('farms');
    expect(mockUpsert).toHaveBeenCalledWith(
      { nome: 'Fazenda Boa Vista', uuid: 'farm-uuid-1' },
      { onConflict: 'uuid' }
    );
    expect(executeQuery).toHaveBeenCalledWith(
      'UPDATE farms SET sync_status = 1 WHERE uuid = ?',
      ['farm-uuid-1'],
      { skipAudit: true }
    );
    expect(executeQuery).toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
      ['outbox-1'],
      { skipAudit: true }
    );
  });

  it('deve enviar SOFT_DELETE via update com is_deleted = 1', async () => {
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-2',
          tabela: 'fields',
          acao: 'SOFT_DELETE',
          registro_uuid: 'field-uuid-1',
          payload_json: JSON.stringify({ nome: 'Talhão 1' }),
        },
      ])
    );
    executeQuery.mockResolvedValue({ rows: { length: 0 } });

    await SyncWorker.processSyncQueue();

    expect(supabase.from).toHaveBeenCalledWith('fields');
    expect(mockUpdate).toHaveBeenCalledWith({
      nome: 'Talhão 1',
      uuid: 'field-uuid-1',
      is_deleted: 1,
    });
    expect(mockUpdateEq).toHaveBeenCalledWith('uuid', 'field-uuid-1');
    expect(executeQuery).toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
      ['outbox-2'],
      { skipAudit: true }
    );
  });

  it('deve enviar SOFT_DELETE/DELETE com is_deleted = true (booleano) para financial_accounts e financial_installments', async () => {
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-fin-acc',
          tabela: 'financial_accounts',
          acao: 'SOFT_DELETE',
          registro_uuid: 'fin-acc-uuid-1',
          payload_json: JSON.stringify({ description: 'Conta Energia' }),
        },
        {
          uuid: 'outbox-fin-inst',
          tabela: 'financial_installments',
          acao: 'DELETE',
          registro_uuid: 'fin-inst-uuid-1',
          payload_json: JSON.stringify({ installment_number: 2 }),
        },
      ])
    );
    executeQuery.mockResolvedValue({ rows: { length: 0 } });

    await SyncWorker.processSyncQueue();

    expect(supabase.from).toHaveBeenNthCalledWith(1, 'financial_accounts');
    expect(mockUpdate).toHaveBeenNthCalledWith(1, {
      description: 'Conta Energia',
      id: 'fin-acc-uuid-1',
      is_deleted: true,
    });
    expect(mockUpdateEq).toHaveBeenNthCalledWith(1, 'id', 'fin-acc-uuid-1');

    expect(supabase.from).toHaveBeenNthCalledWith(2, 'financial_installments');
    expect(mockUpdate).toHaveBeenNthCalledWith(2, {
      installment_number: 2,
      id: 'fin-inst-uuid-1',
      is_deleted: true,
    });
    expect(mockUpdateEq).toHaveBeenNthCalledWith(2, 'id', 'fin-inst-uuid-1');
  });

  it('deve manter item PENDENTE na sync_outbox em caso de falha de rede ou Supabase', async () => {
    mockUpsert.mockResolvedValueOnce({ error: { message: 'Network request failed' } });
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-err',
          tabela: 'farms',
          acao: 'UPDATE',
          registro_uuid: 'farm-uuid-2',
          payload_json: JSON.stringify({ nome: 'Fazenda Offline' }),
        },
      ])
    );

    await SyncWorker.processSyncQueue();

    expect(executeQuery).not.toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL WHERE uuid = ?",
      ['outbox-err']
    );
  });

  it('deve fazer upload real de mídia para midias_monitoramento e só apagar arquivo local após sucesso', async () => {
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-media-1',
          tabela: 'v2_monitoramentos_midia',
          acao: 'INSERT',
          registro_uuid: 'midia-1',
          payload_json: JSON.stringify({
            uuid: 'midia-1',
            tipo: 'IMAGEM',
            caminho_arquivo: 'file:///cache/foto.jpg',
          }),
        },
      ])
    );
    executeQuery.mockResolvedValue({ rows: { length: 0 } });

    await SyncWorker.processSyncQueue();

    expect(supabase.storage.from).toHaveBeenCalledWith('midias_monitoramento');
    expect(mockStorageUpload).toHaveBeenCalledWith(
      'user-123/midia-1.jpg',
      expect.any(FormData),
      { contentType: 'image/jpeg', upsert: true }
    );
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        uuid: 'midia-1',
        caminho_arquivo: 'storage://midias_monitoramento/user-123/midia-1.jpg',
      }),
      { onConflict: 'uuid' }
    );
    expect(FileSystem.deleteAsync).toHaveBeenCalledWith('file:///cache/foto.jpg', {
      idempotent: true,
    });
  });

  it('não deve apagar arquivo local nem concluir fila se o upload de mídia falhar', async () => {
    mockStorageUpload.mockResolvedValueOnce({ error: { message: 'Storage unavailable' } });
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-media-err',
          tabela: 'v2_monitoramentos_midia',
          acao: 'INSERT',
          registro_uuid: 'midia-2',
          payload_json: JSON.stringify({
            uuid: 'midia-2',
            tipo: 'IMAGEM',
            caminho_arquivo: 'file:///cache/foto2.jpg',
          }),
        },
      ])
    );

    await SyncWorker.processSyncQueue();

    expect(FileSystem.deleteAsync).not.toHaveBeenCalled();
    expect(executeQuery).not.toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL WHERE uuid = ?",
      ['outbox-media-err']
    );
  });

  it('deve bloquear sincronização de tabelas financeiras para perfil AGRONOMO', async () => {
    supabase.auth.getSession.mockResolvedValueOnce({
      data: {
        session: {
          user: {
            id: 'agro-1',
            user_metadata: { role: 'AGRONOMO' },
          },
        },
      },
      error: null,
    });

    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-fin-1',
          tabela: 'vendas',
          acao: 'INSERT',
          registro_uuid: 'venda-1',
          payload_json: JSON.stringify({ valor: 50000 }),
        },
      ])
    );

    await SyncWorker.processSyncQueue();

    expect(supabase.from).not.toHaveBeenCalled();
    expect(executeQuery).not.toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL WHERE uuid = ?",
      ['outbox-fin-1']
    );
  });

  it('deve respeitar active_mode=AGRONOMO mesmo quando JWT for CLIENTE', async () => {
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    const spy = jest.spyOn(AsyncStorage, 'getItem').mockResolvedValueOnce(
      JSON.stringify({ id: 'dual-1', active_mode: 'AGRONOMO', role: 'AGRONOMO' })
    );
    supabase.auth.getSession.mockResolvedValueOnce({
      data: {
        session: {
          user: {
            id: 'dual-1',
            app_metadata: { role: 'CLIENTE' },
          },
        },
      },
      error: null,
    });
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-dual-agro',
          tabela: 'vendas',
          acao: 'INSERT',
          registro_uuid: 'venda-dual-1',
          payload_json: JSON.stringify({ valor: 100 }),
        },
      ])
    );

    await SyncWorker.processSyncQueue();
    spy.mockRestore();

    expect(supabase.from).not.toHaveBeenCalled();
    expect(executeQuery).not.toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL WHERE uuid = ?",
      ['outbox-dual-agro']
    );
  });

  it('deve permitir tabelas financeiras quando active_mode=PRODUTOR mesmo com JWT AGRONOMO', async () => {
    const AsyncStorage = require('@react-native-async-storage/async-storage');
    const spy = jest.spyOn(AsyncStorage, 'getItem').mockResolvedValueOnce(
      JSON.stringify({ id: 'dual-2', active_mode: 'PRODUTOR', role: 'AGRICULTOR' })
    );
    supabase.auth.getSession.mockResolvedValueOnce({
      data: {
        session: {
          user: {
            id: 'dual-2',
            app_metadata: { role: 'AGRONOMO' },
          },
        },
      },
      error: null,
    });

    const ctx = await SyncWorker.getAuthenticatedContext();
    spy.mockRestore();

    expect(ctx).toEqual(
      expect.objectContaining({
        userId: 'dual-2',
        role: 'PRODUTOR',
        activeMode: 'PRODUTOR',
      })
    );
  });

  it('deve enfileirar evento na sync_outbox ao chamar SyncWorker.enqueue()', async () => {
    executeQuery.mockResolvedValueOnce({ rows: { length: 0 } });

    const outboxId = await SyncWorker.enqueue('aplicacoes', 'INSERT', 'app-uuid-1', {
      produto_nome: 'BIOESTIMULANTE X',
    });

    expect(typeof outboxId).toBe('string');
    expect(executeQuery).toHaveBeenCalledWith(
      "INSERT INTO sync_outbox (uuid, tabela, acao, registro_uuid, payload_json, status, tentativas, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, ?)",
      expect.arrayContaining([
        outboxId,
        'aplicacoes',
        'INSERT',
        'app-uuid-1',
        JSON.stringify({ produto_nome: 'BIOESTIMULANTE X', uuid: 'app-uuid-1' }),
      ]),
      { skipAudit: true }
    );
  });

  it('deve hidratar payload stub {"uuid":"..."} de colheitas e sincronizar via v2_monitoramentos', async () => {
    executeQuery
      .mockResolvedValueOnce(
        createOutboxRows([
          {
            uuid: 'outbox-stub-1',
            tabela: 'colheitas',
            acao: 'INSERT',
            registro_uuid: 'colheita-uuid-1',
            payload_json: JSON.stringify({ uuid: 'colheita-uuid-1' }),
          },
        ])
      )
      .mockResolvedValueOnce({
        rows: {
          length: 1,
          item: () => ({
            id: 42,
            uuid: 'colheita-uuid-1',
            cultura: 'MORANGO',
            produto: 'CAIXA MORANGO',
            quantidade: 120,
            data: '2026-12-11',
            sync_status: 0,
          }),
        },
      })
      .mockResolvedValue({ rows: { length: 0 } });

    await SyncWorker.processSyncQueue();

    expect(executeQuery).toHaveBeenCalledWith(
      'SELECT * FROM colheitas WHERE uuid = ? LIMIT 1',
      ['colheita-uuid-1'],
      { skipAudit: true }
    );
    expect(supabase.from).toHaveBeenCalledWith('v2_monitoramentos');
    expect(mockUpsert).toHaveBeenCalledWith(
      expect.objectContaining({
        uuid: 'colheita-uuid-1',
        user_id: 'user-123',
        usuario_id: 'user-123',
        status: 'COLHEITA',
        nivel_confianca: 'VALIDADO',
        is_deleted: 0,
        observacao_usuario: JSON.stringify({
          cultura: 'MORANGO',
          produto: 'CAIXA MORANGO',
          quantidade: 120,
          congelado: 0,
          descarte: 0,
          observacao: '',
          data: '2026-12-11',
        }),
      }),
      { onConflict: 'uuid' }
    );
  });

  it('deve concluir stub local da tabela usuarios sem tentar upsert em tabela inexistente', async () => {
    executeQuery
      .mockResolvedValueOnce(
        createOutboxRows([
          {
            uuid: 'outbox-user-1',
            tabela: 'usuarios',
            acao: 'INSERT',
            registro_uuid: 'user-123',
            payload_json: JSON.stringify({ uuid: 'user-123' }),
          },
        ])
      )
      .mockResolvedValue({ rows: { length: 0 } });

    await SyncWorker.processSyncQueue();

    expect(supabase.from).not.toHaveBeenCalledWith('usuarios');
    expect(executeQuery).toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
      ['outbox-user-1'],
      { skipAudit: true }
    );
  });

  it('deve respeitar next_retry_at futuro sem reprocessar item em janela de backoff (Fatia 2)', async () => {
    const futureIso = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    executeQuery.mockResolvedValueOnce(
      createOutboxRows([
        {
          uuid: 'outbox-backoff-1',
          tabela: 'farms',
          acao: 'INSERT',
          registro_uuid: 'farm-backoff-1',
          tentativas: 2,
          next_retry_at: futureIso,
          payload_json: JSON.stringify({ nome: 'Fazenda Backoff' }),
        },
      ])
    );

    const summary = await SyncWorker.processSyncQueue();

    expect(summary.skipped).toBe(1);
    expect(summary.processed).toBe(0);
    expect(supabase.from).not.toHaveBeenCalled();
  });

  it('deve injetar user_id autenticado no upsert de v2_clientes quando ausente no payload (BUG-R163-01)', async () => {
    executeQuery
      .mockResolvedValueOnce(
        createOutboxRows([
          {
            uuid: 'outbox-cliente-1',
            tabela: 'v2_clientes',
            acao: 'INSERT',
            registro_uuid: 'cliente-uuid-1',
            payload_json: JSON.stringify({
              uuid: 'cliente-uuid-1',
              nome: 'BRUNO PRODUTOR QA',
              telefone: '11999998888',
            }),
          },
        ])
      )
      .mockResolvedValue({ rows: { length: 0 } });

    const summary = await SyncWorker.processSyncQueue();

    expect(summary.succeeded).toBe(1);
    expect(summary.failed).toBe(0);
    expect(supabase.from).toHaveBeenCalledWith('v2_clientes');
    expect(mockUpsert).toHaveBeenCalledWith(
      {
        uuid: 'cliente-uuid-1',
        nome: 'BRUNO PRODUTOR QA',
        telefone: '11999998888',
        user_id: 'user-123',
      },
      { onConflict: 'uuid' }
    );
  });

  it('deve limpar next_retry_at de itens PENDENTE quando includePendingBackoff=true em retryFailedItems (BUG-R173-03)', async () => {
    executeQuery.mockResolvedValue({ rows: { length: 0 } });

    const ok = await SyncWorker.retryFailedItems({ includePendingBackoff: true });

    expect(ok).toBe(true);
    expect(executeQuery).toHaveBeenCalledWith(
      "UPDATE sync_outbox SET status = 'PENDENTE', tentativas = 0, last_error = NULL, next_retry_at = NULL WHERE status = 'FAILED'",
      [],
      { skipAudit: true }
    );
    expect(executeQuery).toHaveBeenCalledWith(
      "UPDATE sync_outbox SET next_retry_at = NULL WHERE status = 'PENDENTE' AND next_retry_at IS NOT NULL",
      [],
      { skipAudit: true }
    );
  });
});
