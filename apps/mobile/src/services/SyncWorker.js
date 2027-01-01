import { executeQuery } from '../database/database';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as FileSystem from 'expo-file-system';
import { supabase } from './supabaseClient';
import {
    STORAGE_BUCKET_MIDIAS,
    buildPrivateMediaReference,
    extractPrivateMediaStoragePath,
    resolvePrivateMediaUri,
} from './privateMedia';
import {
    BOOLEAN_IS_DELETED_TABLES as SHARED_BOOLEAN_IS_DELETED_TABLES,
    SYNC_PULL_TABLES,
    TABLE_NAMES,
    isFinancialTable,
} from '@agrogb/types';

export { extractPrivateMediaStoragePath, resolvePrivateMediaUri };
const MAX_SYNC_ATTEMPTS = 5;
// Fatia 2: backoff exponencial em segundos (30s, 2m, 5m, 15m)
const RETRY_BACKOFF_SECONDS = [30, 120, 300, 900];

// Tabelas no Supabase cuja coluna is_deleted é BOOLEAN em vez de INTEGER (0/1)
const BOOLEAN_IS_DELETED_TABLES = new Set(SHARED_BOOLEAN_IS_DELETED_TABLES);

// Tabelas V2/Financeiras cuja chave primária no Supabase e no SQLite é `id` em vez de `uuid`
export const ID_PRIMARY_KEY_TABLES = new Set([
    'v2_produtos',
    'v2_notifications',
    'global_library_submissions',
    'v2_custos',
    'financial_accounts',
    'financial_installments',
]);

// Tabelas no Supabase cuja coluna de ownership para RLS é `user_id`
export const USER_ID_OWNER_TABLES = new Set([
    'v2_clientes',
    'v2_categorias_despesa',
    'v2_cotacoes',
    'v2_culturas',
    'v2_custos',
    'v2_custos_agricolas',
    'v2_encomendas',
    'v2_fichas_tecnicas',
    'v2_fornecedores',
    'v2_maquinas',
    'v2_monitoramentos',
    'v2_monitoramentos_midia',
    'v2_notifications',
    'v2_plantios',
    'v2_produtos',
    'global_library_submissions',
    'v2_talhoes',
    'v2_vendas',
    'vendas',
    'compras',
    'custos',
]);

// Perfis sem permissão de envio/leitura de tabelas financeiras
export const FINANCIAL_BLOCKED_ROLES = new Set(['AGRONOMO', 'AGRÔNOMO', 'STAFF']);

// Allowlist explícita de tabelas sincronizáveis (impede SQL injection em queries locais)
export const ALLOWED_SYNC_TABLES = new Set([
    ...Object.values(TABLE_NAMES),
    ...SYNC_PULL_TABLES,
    'usuarios',
    'colheitas',
    'plantio',
    'culturas',
    'planos_adubacao',
    'caderno_notas',
    'alertas_pendencias',
    'products',
    'v2_categorias_despesa',
    'v2_custos_agricolas',
    'v2_analise_solo',
    'v2_notifications',
    'v2_maquinas',
    'technical_visits',
]);

export { isFinancialTable };

export const isAllowedSyncTable = (tableName) => {
    if (!tableName || typeof tableName !== 'string') return false;
    return ALLOWED_SYNC_TABLES.has(tableName.trim().toLowerCase());
};

export const getPrimaryKeyColumn = (tableName) => {
    const normalized = String(tableName || '').trim().toLowerCase();
    return ID_PRIMARY_KEY_TABLES.has(normalized) ? 'id' : 'uuid';
};

const toBooleanFlag = (val) => {
    if (typeof val === 'boolean') return val;
    if (typeof val === 'number') return val !== 0;
    if (typeof val === 'string') {
        const lower = val.trim().toLowerCase();
        return lower === '1' || lower === 'true' || lower === 't';
    }
    return false;
};

const MIME_BY_EXTENSION = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
    m4a: 'audio/mp4',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    mp4: 'video/mp4',
    mov: 'video/quicktime',
};

function getFileExtension(filePath, tipo) {
    if (filePath && typeof filePath === 'string') {
        const cleanPath = filePath.split('?')[0];
        const parts = cleanPath.split('.');
        if (parts.length > 1) {
            const ext = parts[parts.length - 1].toLowerCase();
            if (MIME_BY_EXTENSION[ext]) return ext;
        }
    }
    if (tipo === 'AUDIO') return 'm4a';
    if (tipo === 'VIDEO') return 'mp4';
    return 'jpg';
}

class SyncWorkerService {
    constructor() {
        this.isSyncing = false;
    }

    isAllowedSyncTable(tableName) {
        return isAllowedSyncTable(tableName);
    }

    async enqueue(tabela, acao = 'INSERT', registroUuid = null, payload = {}) {
        if (!isAllowedSyncTable(tabela)) {
            console.warn(`[SyncWorker] enqueue ignorado: tabela inválida ou não permitida (${tabela}).`);
            return null;
        }

        const safeTable = tabela.trim().toLowerCase();
        const action = String(acao || 'INSERT').toUpperCase();
        const pkCol = getPrimaryKeyColumn(safeTable);
        const recordKey = registroUuid || payload?.[pkCol] || payload?.uuid || payload?.id || null;
        const outboxUuid = `outbox_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const payloadObj =
            typeof payload === 'string'
                ? payload
                : JSON.stringify(
                    recordKey
                        ? { ...payload, [pkCol]: recordKey }
                        : payload || {}
                );
        const nowIso = new Date().toISOString();

        // Remove eventuais stubs mínimos gerados por trigger para evitar duplicidade na fila
        if (recordKey) {
            const cleanId = String(recordKey).replace(/"/g, '');
            const stubUuidJson = `{"uuid":"${cleanId}"}`;
            const stubIdJson = `{"id":"${cleanId}"}`;
            try {
                await executeQuery(
                    "DELETE FROM sync_outbox WHERE tabela = ? AND registro_uuid = ? AND status = 'PENDENTE' AND (payload_json IS NULL OR payload_json = ? OR payload_json = ?)",
                    [safeTable, recordKey, stubUuidJson, stubIdJson],
                    { skipAudit: true }
                );
            } catch (_) {
                // Melhor esforço: prossegue com enfileiramento completo
            }
        }

        await executeQuery(
            "INSERT INTO sync_outbox (uuid, tabela, acao, registro_uuid, payload_json, status, tentativas, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', 0, ?)",
            [outboxUuid, safeTable, action, recordKey, payloadObj, nowIso],
            { skipAudit: true }
        );

        return outboxUuid;
    }

    async getAuthenticatedContext() {
        const { data, error } = await supabase.auth.getSession();
        if (error) {
            throw new Error(`Falha de autenticação ao sincronizar: ${error.message}`);
        }
        const session = data?.session;
        if (!session?.user?.id) {
            return null;
        }
        // Prioriza app_metadata.role (fonte autoritativa do servidor) sobre user_metadata.role
        const jwtRole = String(
            session.user.app_metadata?.role ||
            session.user.user_metadata?.role ||
            ''
        ).trim().toUpperCase();

        // Respeita profiles.active_mode em contas duplas (evita bloqueio/vazamento baseado apenas no JWT)
        let activeMode = '';
        let profileRole = '';
        try {
            if (typeof AsyncStorage?.getItem === 'function') {
                const rawCached = await AsyncStorage.getItem('user_session');
                if (rawCached) {
                    const cached = JSON.parse(rawCached);
                    if (!cached?.id || cached.id === session.user.id) {
                        activeMode = String(cached?.active_mode || '').trim().toUpperCase();
                    }
                }
            }
        } catch {
            // Ignora falha de leitura do cache local
        }

        if (!activeMode && !jwtRole && typeof supabase?.from === 'function') {
            try {
                const builder = supabase.from('profiles');
                if (typeof builder?.select === 'function') {
                    const { data: prof } = await builder
                        .select('role, active_mode')
                        .eq('id', session.user.id)
                        .maybeSingle();
                    if (prof) {
                        activeMode = String(prof.active_mode || '').trim().toUpperCase();
                        profileRole = String(prof.role || '').trim().toUpperCase();
                    }
                }
            } catch {
                // Degrada graciosamente quando offline ou em mocks sem select()
            }
        }

        let effectiveRole = profileRole || jwtRole;
        if (effectiveRole !== 'ADMIN' && jwtRole !== 'ADMIN') {
            if (activeMode === 'AGRONOMO') {
                effectiveRole = 'AGRONOMO';
            } else if (activeMode === 'PRODUTOR') {
                effectiveRole = 'PRODUTOR';
            }
        }

        return {
            userId: session.user.id,
            role: effectiveRole,
            activeMode: activeMode || (effectiveRole === 'AGRONOMO' ? 'AGRONOMO' : 'PRODUTOR'),
        };
    }

    async markOutboxFailedOrRetry(item, errorMessage) {
        const nextAttempts = (Number(item.tentativas) || 0) + 1;
        const nextStatus = nextAttempts >= MAX_SYNC_ATTEMPTS ? 'FAILED' : 'PENDENTE';
        const safeError = String(errorMessage || 'Erro desconhecido').slice(0, 500);
        const backoffSec = RETRY_BACKOFF_SECONDS[Math.min(nextAttempts - 1, RETRY_BACKOFF_SECONDS.length - 1)] || 30;
        const nextRetryIso = nextStatus === 'PENDENTE'
            ? new Date(Date.now() + backoffSec * 1000).toISOString()
            : null;

        try {
            await executeQuery(
                'UPDATE sync_outbox SET tentativas = ?, status = ?, last_error = ?, next_retry_at = ? WHERE uuid = ?',
                [nextAttempts, nextStatus, safeError, nextRetryIso, item.uuid],
                { skipAudit: true }
            );
        } catch (_) {
            try {
                await executeQuery(
                    'UPDATE sync_outbox SET tentativas = ?, status = ?, last_error = ? WHERE uuid = ?',
                    [nextAttempts, nextStatus, safeError, item.uuid],
                    { skipAudit: true }
                );
            } catch (__) {
                await executeQuery(
                    'UPDATE sync_outbox SET tentativas = ?, status = ? WHERE uuid = ?',
                    [nextAttempts, nextStatus, item.uuid],
                    { skipAudit: true }
                );
            }
        }

        if (nextStatus === 'FAILED') {
            console.error(
                `[SyncWorker] Item ${item.uuid} (${item.tabela}) atingiu ${nextAttempts} falhas e foi marcado como FAILED: ${safeError}`
            );
        }
    }

    async syncMediaItem(item, payload, userId) {
        const mediaUuid = payload.uuid || item.registro_uuid;
        if (!mediaUuid) {
            throw new Error('Mídia sem UUID válido para sincronização.');
        }

        let cloudUrl = payload.caminho_arquivo;
        const isLocalFile =
            typeof payload.caminho_arquivo === 'string' &&
            payload.caminho_arquivo.startsWith('file://');

        if (isLocalFile) {
            const ext = getFileExtension(payload.caminho_arquivo, payload.tipo);
            const contentType = MIME_BY_EXTENSION[ext] || 'application/octet-stream';
            const storagePath = `${userId}/${mediaUuid}.${ext}`;

            // Envio nativo via FormData/URI para evitar leitura Base64 integral na RAM (previne OOM no Android)
            const formData = new FormData();
            formData.append('file', {
                uri: payload.caminho_arquivo,
                name: `${mediaUuid}.${ext}`,
                type: contentType,
            });

            const { error: uploadError } = await supabase.storage
                .from(STORAGE_BUCKET_MIDIAS)
                .upload(storagePath, formData, {
                    contentType,
                    upsert: true,
                });

            if (uploadError) {
                throw new Error(`Erro no upload de mídia para Storage: ${uploadError.message}`);
            }

            // [C3] Armazena referência privada em vez de URL pública aberta; exibição usa createSignedUrl sob demanda
            cloudUrl = buildPrivateMediaReference(storagePath);
        }

        const mediaRecord = {
            ...payload,
            uuid: mediaUuid,
            caminho_arquivo: cloudUrl,
        };

        const { error: dbError } = await supabase
            .from('v2_monitoramentos_midia')
            .upsert(mediaRecord, { onConflict: 'uuid' });

        if (dbError) {
            throw new Error(`Erro ao registrar mídia no Supabase: ${dbError.message}`);
        }

        // Atualiza registro local e marca fila como concluída antes de remover arquivo físico
        await executeQuery(
            'UPDATE v2_monitoramentos_midia SET caminho_arquivo = ?, sync_status = 1 WHERE uuid = ?',
            [cloudUrl, mediaUuid],
            { skipAudit: true }
        );

        await executeQuery(
            "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
            [item.uuid],
            { skipAudit: true }
        );

        // Regra 12: Expurgar mídia local somente após confirmação real de sucesso
        if (isLocalFile) {
            try {
                await FileSystem.deleteAsync(payload.caminho_arquivo, { idempotent: true });
            } catch (fsErr) {
                console.error('[SyncWorker] Falha ao apagar arquivo local após sync:', fsErr);
            }
        }
    }

    async syncDataItem(item, payload, authContext = null) {
        const action = String(item.acao || 'INSERT').toUpperCase();
        const normalizedTable = String(item.tabela || '').trim().toLowerCase();

        if (!isAllowedSyncTable(normalizedTable)) {
            throw new Error(`Tabela não permitida para sincronização: ${item.tabela}`);
        }

        const pkCol = getPrimaryKeyColumn(normalizedTable);
        const recordKey =
            pkCol === 'id'
                ? (payload.id || item.registro_uuid || payload.uuid)
                : (item.registro_uuid || payload.uuid || payload.id);

        if (normalizedTable === 'usuarios') {
            // Tabela local `usuarios` é espelho de `profiles` no Supabase; stubs gerados por cache de login não devem falhar
            const profileId = payload.id || recordKey || authContext?.userId;
            const hasEditableFields = Boolean(payload?.nome_completo || payload?.telefone || payload?.endereco);
            if (hasEditableFields && profileId && (!authContext?.userId || profileId === authContext.userId)) {
                const profileRecord = {
                    id: profileId,
                    ...(payload.nome_completo ? { nome_completo: payload.nome_completo } : {}),
                    ...(payload.telefone ? { telefone: payload.telefone } : {}),
                    ...(payload.endereco ? { endereco: payload.endereco } : {}),
                    updated_at: payload.last_updated || new Date().toISOString(),
                };
                const { error } = await supabase
                    .from('profiles')
                    .upsert(profileRecord, { onConflict: 'id' });
                if (error) {
                    throw new Error(`Erro no ${action} (usuarios->profiles): ${error.message}`);
                }
            }
            if (profileId) {
                try {
                    await executeQuery(
                        'UPDATE usuarios SET sync_status = 1 WHERE uuid = ?',
                        [profileId],
                        { skipAudit: true }
                    );
                } catch (_) {
                    // Ignora caso registro local não exista mais
                }
            }
            await executeQuery(
                "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
                [item.uuid],
                { skipAudit: true }
            );
            return;
        }

        if (normalizedTable === 'colheitas') {
            if (!recordKey) {
                throw new Error('Colheita sem UUID válido para sincronização.');
            }
            const nowIso = new Date().toISOString();

            if (action === 'SOFT_DELETE' || action === 'DELETE') {
                const { error } = await supabase
                    .from('v2_monitoramentos')
                    .update({ is_deleted: 1, last_updated: nowIso })
                    .eq('uuid', recordKey);

                if (error) {
                    throw new Error(`Erro no SOFT_DELETE (colheitas->v2_monitoramentos): ${error.message}`);
                }
            } else {
                let source = { ...payload };
                // Se o item veio de stub mínimo do trigger SQLite, hidrata do banco local
                if ((!source.cultura || !source.produto) && recordKey) {
                    try {
                        const localRes = await executeQuery(
                            'SELECT * FROM colheitas WHERE uuid = ? LIMIT 1',
                            [recordKey],
                            { skipAudit: true }
                        );
                        if (localRes?.rows?.length > 0) {
                            source = { ...localRes.rows.item(0), ...source };
                        }
                    } catch (_) {
                        // Prossegue com payload disponível
                    }
                }

                const dateStr = String(source.data || nowIso).slice(0, 10);
                const harvestMeta = {
                    cultura: String(source.cultura || 'COLHEITA').toUpperCase(),
                    produto: String(source.produto || 'PRODUTO').toUpperCase(),
                    quantidade: Number(source.quantidade) || 0,
                    congelado: Number(source.congelado) || 0,
                    descarte: Number(source.descarte) || 0,
                    observacao: String(source.observacao || '').toUpperCase(),
                    data: dateStr,
                };

                const monitoramentoRecord = {
                    uuid: recordKey,
                    user_id: authContext?.userId || undefined,
                    usuario_id: authContext?.userId || '',
                    status: 'COLHEITA',
                    nivel_confianca: 'VALIDADO',
                    observacao_usuario: JSON.stringify(harvestMeta),
                    data: source.data || nowIso,
                    criado_em: source.last_updated || nowIso,
                    last_updated: source.last_updated || nowIso,
                    is_deleted: toBooleanFlag(source.is_deleted) ? 1 : 0,
                };

                const { error } = await supabase
                    .from('v2_monitoramentos')
                    .upsert(monitoramentoRecord, { onConflict: 'uuid' });

                if (error) {
                    throw new Error(`Erro no ${action} (colheitas->v2_monitoramentos): ${error.message}`);
                }
            }

            try {
                await executeQuery(
                    'UPDATE colheitas SET sync_status = 1 WHERE uuid = ?',
                    [recordKey],
                    { skipAudit: true }
                );
            } catch (tableErr) {
                console.warn(
                    '[SyncWorker] Aviso ao atualizar sync_status em colheitas:',
                    tableErr?.message || tableErr
                );
            }

            await executeQuery(
                "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
                [item.uuid],
                { skipAudit: true }
            );
            return;
        }

        if (normalizedTable === 'profiles') {
            const profileId = payload.id || recordKey || authContext?.userId;
            if (!profileId || (authContext?.userId && profileId !== authContext.userId)) {
                throw new Error('Sessão incompatível para sincronizar perfil do usuário.');
            }
            const { uuid: _ignoredUuid, ...cleanProfilePayload } = payload || {};
            const profileRecord = {
                ...cleanProfilePayload,
                id: profileId,
                updated_at: cleanProfilePayload.updated_at || new Date().toISOString(),
            };

            const { error } = await supabase
                .from('profiles')
                .upsert(profileRecord, { onConflict: 'id' });

            if (error) {
                throw new Error(`Erro no ${action} (profiles): ${error.message}`);
            }

            try {
                await executeQuery(
                    'UPDATE usuarios SET sync_status = 1 WHERE uuid = ?',
                    [profileId],
                    { skipAudit: true }
                );
            } catch (tableErr) {
                console.warn(
                    '[SyncWorker] Aviso ao atualizar sync_status em usuarios:',
                    tableErr?.message || tableErr
                );
            }

            await executeQuery(
                "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
                [item.uuid],
                { skipAudit: true }
            );
            return;
        }

        if (normalizedTable === 'v2_notifications') {
            const notifId = payload.id || recordKey || payload.uuid;
            if (!notifId) {
                throw new Error('Notificação sem ID válido para sincronização.');
            }
            const nowIso = new Date().toISOString();

            if (action === 'UPDATE') {
                const isReadBool = toBooleanFlag(payload.is_read);
                const readAtVal = payload.read_at || (isReadBool ? nowIso : null);
                const { error } = await supabase
                    .from('v2_notifications')
                    .update({ is_read: isReadBool, read_at: readAtVal })
                    .eq('id', notifId);
                if (error) {
                    const fallback = await supabase
                        .from('v2_notifications')
                        .update({ is_read: isReadBool })
                        .eq('id', notifId);
                    if (fallback.error) {
                        throw new Error(`Erro no UPDATE (v2_notifications): ${fallback.error.message}`);
                    }
                }
            } else if (action === 'SOFT_DELETE' || action === 'DELETE') {
                const { error } = await supabase
                    .from('v2_notifications')
                    .update({ is_deleted: 1 })
                    .eq('id', notifId);
                if (error) {
                    throw new Error(`Erro no SOFT_DELETE (v2_notifications): ${error.message}`);
                }
            } else {
                const recipientId = payload.user_id || authContext?.userId;
                const derivedSender =
                    payload.sender_id ||
                    (recipientId && authContext?.userId && recipientId !== authContext.userId
                        ? authContext.userId
                        : null);
                const notifRecord = {
                    id: notifId,
                    user_id: recipientId,
                    sender_id: derivedSender,
                    title: payload.title || 'Notificação',
                    message: payload.message || '',
                    type: payload.type || 'info',
                    category: payload.category || 'SYSTEM',
                    reference_id: payload.reference_id || null,
                    is_read: toBooleanFlag(payload.is_read),
                    read_at: payload.read_at || null,
                    link: payload.link || null,
                    created_at: payload.created_at || nowIso,
                    is_deleted: toBooleanFlag(payload.is_deleted) ? 1 : 0,
                };
                const { error } = await supabase
                    .from('v2_notifications')
                    .upsert(notifRecord, { onConflict: 'id' });
                if (error) {
                    throw new Error(`Erro no ${action} (v2_notifications): ${error.message}`);
                }
            }

            try {
                await executeQuery(
                    'UPDATE v2_notifications SET sync_status = 1 WHERE id = ?',
                    [notifId],
                    { skipAudit: true }
                );
            } catch (_) {
                // Tabela local pode ainda estar indisponível em mocks de teste
            }

            await executeQuery(
                "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
                [item.uuid],
                { skipAudit: true }
            );
            return;
        }

        let hydratedPayload = payload || {};
        const payloadKeys = Object.keys(hydratedPayload);
        const isStubPayload =
            payloadKeys.length === 0 ||
            payloadKeys.every((key) => key === 'uuid' || key === 'id');

        if (isStubPayload && recordKey && action !== 'SOFT_DELETE' && action !== 'DELETE') {
            try {
                const localRes = await executeQuery(
                    `SELECT * FROM ${normalizedTable} WHERE ${pkCol} = ? LIMIT 1`,
                    [recordKey],
                    { skipAudit: true }
                );
                if (localRes?.rows?.length > 0) {
                    const localRow = localRes.rows.item(0);
                    const { sync_status: _localSyncStatus, ...restRow } = localRow || {};
                    if (pkCol === 'uuid' && typeof restRow.id === 'number') {
                        delete restRow.id;
                    }
                    hydratedPayload = { ...restRow, ...hydratedPayload };
                }
            } catch (hydrateErr) {
                console.warn(
                    `[SyncWorker] Falha ao hidratar payload stub (${normalizedTable}/${recordKey}):`,
                    hydrateErr?.message || hydrateErr
                );
            }
        }

        const recordPayload = recordKey ? { ...hydratedPayload, [pkCol]: recordKey } : { ...hydratedPayload };

        // Garante ownership (`user_id`) em tabelas protegidas por RLS quando o payload local não incluiu
        if (
            action !== 'SOFT_DELETE' &&
            action !== 'DELETE' &&
            USER_ID_OWNER_TABLES.has(normalizedTable) &&
            authContext?.userId &&
            !recordPayload.user_id
        ) {
            recordPayload.user_id = authContext.userId;
        }

        // Converte is_deleted para booleano em tabelas tipadas como BOOLEAN (INSERT, UPDATE e SOFT_DELETE)
        if (BOOLEAN_IS_DELETED_TABLES.has(normalizedTable) && 'is_deleted' in recordPayload) {
            recordPayload.is_deleted = toBooleanFlag(recordPayload.is_deleted);
        }

        if (action === 'SOFT_DELETE' || action === 'DELETE') {
            if (!recordKey) {
                throw new Error(`SOFT_DELETE sem identificador (${pkCol}) para tabela ${normalizedTable}.`);
            }
            const isDeletedValue = BOOLEAN_IS_DELETED_TABLES.has(normalizedTable) ? true : 1;
            const { error } = await supabase
                .from(normalizedTable)
                .update({ ...recordPayload, is_deleted: isDeletedValue })
                .eq(pkCol, recordKey);

            if (error) {
                throw new Error(`Erro no SOFT_DELETE (${normalizedTable}): ${error.message}`);
            }
        } else {
            // [H7] Auditoria não-bloqueante de conflito: se o payload informar base_last_updated e o servidor
            // já possuir last_updated mais recente, registra evidência em v2_sync_conflicts antes do upsert.
            const baseLastUpdated = recordPayload.base_last_updated;
            if ('base_last_updated' in recordPayload) {
                delete recordPayload.base_last_updated;
            }
            if (baseLastUpdated && recordKey && normalizedTable !== 'v2_sync_conflicts') {
                try {
                    const { data: remoteRow } = await supabase
                        .from(normalizedTable)
                        .select('last_updated')
                        .eq(pkCol, recordKey)
                        .maybeSingle();
                    const remoteTs = remoteRow?.last_updated ? Date.parse(remoteRow.last_updated) : NaN;
                    const baseTs = Date.parse(baseLastUpdated);
                    if (Number.isFinite(remoteTs) && Number.isFinite(baseTs) && remoteTs > baseTs) {
                        await supabase.from('v2_sync_conflicts').insert({
                            user_id: authContext?.userId || recordPayload.user_id || null,
                            table_name: normalizedTable,
                            record_id: String(recordKey),
                            local_data: recordPayload,
                            remote_last_updated: remoteRow.last_updated,
                            resolved: false,
                        });
                    }
                } catch (_) {
                    // Nunca bloqueia o sync de campo caso a tabela de log de conflitos não possua colunas opcionais
                }
            }

            const { error } = await supabase
                .from(normalizedTable)
                .upsert(recordPayload, { onConflict: pkCol });

            if (error) {
                throw new Error(`Erro no ${action} (${normalizedTable}): ${error.message}`);
            }
        }

        try {
            if (recordKey) {
                await executeQuery(
                    `UPDATE ${normalizedTable} SET sync_status = 1 WHERE ${pkCol} = ?`,
                    [recordKey],
                    { skipAudit: true }
                );
            }
        } catch (tableErr) {
            console.warn(
                `[SyncWorker] Aviso: tabela ${normalizedTable} sem coluna sync_status ou registro ausente:`,
                tableErr?.message || tableErr
            );
        }

        await executeQuery(
            "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL, last_error = NULL WHERE uuid = ?",
            [item.uuid],
            { skipAudit: true }
        );
    }

    async getOutboxSummary() {
        try {
            const res = await executeQuery(
                `SELECT
                    SUM(CASE WHEN status = 'PENDENTE' THEN 1 ELSE 0 END) AS pending,
                    SUM(CASE WHEN status = 'FAILED' THEN 1 ELSE 0 END) AS failed
                 FROM sync_outbox`,
                [],
                { skipAudit: true }
            );
            const row = res?.rows?.length > 0 ? res.rows.item(0) : null;
            const pending = Number(row?.pending) || 0;
            const failed = Number(row?.failed) || 0;

            let lastError = null;
            if (failed > 0) {
                try {
                    const errRes = await executeQuery(
                        "SELECT last_error FROM sync_outbox WHERE status = 'FAILED' AND last_error IS NOT NULL ORDER BY criado_em DESC LIMIT 1",
                        [],
                        { skipAudit: true }
                    );
                    if (errRes?.rows?.length > 0) {
                        lastError = errRes.rows.item(0)?.last_error || null;
                    }
                } catch (_) {
                    // Compatibilidade com bancos antigos sem coluna last_error
                }
            }

            return {
                pending,
                failed,
                total: pending + failed,
                lastError,
            };
        } catch (error) {
            console.warn('[SyncWorker] Não foi possível consultar resumo da fila:', error?.message || error);
            return { pending: 0, failed: 0, total: 0, lastError: null };
        }
    }

    async retryFailedItems({ includePendingBackoff = false } = {}) {
        let resetOk = false;
        try {
            await executeQuery(
                "UPDATE sync_outbox SET status = 'PENDENTE', tentativas = 0, last_error = NULL, next_retry_at = NULL WHERE status = 'FAILED'",
                [],
                { skipAudit: true }
            );
            resetOk = true;
        } catch (_) {
            try {
                await executeQuery(
                    "UPDATE sync_outbox SET status = 'PENDENTE', tentativas = 0, last_error = NULL WHERE status = 'FAILED'",
                    [],
                    { skipAudit: true }
                );
                resetOk = true;
            } catch (__) {
                try {
                    await executeQuery(
                        "UPDATE sync_outbox SET status = 'PENDENTE', tentativas = 0 WHERE status = 'FAILED'",
                        [],
                        { skipAudit: true }
                    );
                    resetOk = true;
                } catch (error) {
                    console.error('[SyncWorker] Erro ao reabilitar itens FAILED:', error?.message || error);
                    return false;
                }
            }
        }

        if (includePendingBackoff) {
            try {
                await executeQuery(
                    "UPDATE sync_outbox SET next_retry_at = NULL WHERE status = 'PENDENTE' AND next_retry_at IS NOT NULL",
                    [],
                    { skipAudit: true }
                );
            } catch (_) {
                // Compatibilidade com bancos antigos sem coluna next_retry_at
            }
        }

        return resetOk;
    }

    async processSyncQueue() {
        if (this.isSyncing) {
            return { processed: 0, succeeded: 0, failed: 0, skipped: 0, busy: true };
        }
        this.isSyncing = true;
        const summary = { processed: 0, succeeded: 0, failed: 0, skipped: 0, busy: false, lastError: null };

        try {
            const authContext = await this.getAuthenticatedContext();
            if (!authContext) {
                console.warn('[SyncWorker] Sessão Supabase ausente. Fila mantida pendente para retry.');
                return summary;
            }

            const res = await executeQuery(
                "SELECT * FROM sync_outbox WHERE status = 'PENDENTE' ORDER BY criado_em ASC",
                [],
                { skipAudit: true }
            );

            if (!res?.rows || res.rows.length === 0) {
                return summary;
            }

            const nowIso = new Date().toISOString();
            for (let i = 0; i < res.rows.length; i++) {
                const item = res.rows.item(i);
                const normalizedTable = String(item.tabela || '').trim().toLowerCase();

                // Fatia 2: respeita janela de backoff (next_retry_at) antes de reprocessar item
                if (item.next_retry_at && String(item.next_retry_at) > nowIso) {
                    summary.skipped++;
                    continue;
                }

                // Validação contra allowlist antes de qualquer operação remota ou SQL local
                if (!isAllowedSyncTable(normalizedTable)) {
                    const msg = `Tabela não permitida na allowlist de sync: ${item.tabela}`;
                    await this.markOutboxFailedOrRetry(
                        { ...item, tentativas: MAX_SYNC_ATTEMPTS },
                        msg
                    );
                    summary.processed++;
                    summary.failed++;
                    summary.lastError = msg;
                    continue;
                }

                // Proteção de sigilo financeiro para perfis AGRONOMO, AGRÔNOMO e STAFF
                if (FINANCIAL_BLOCKED_ROLES.has(authContext.role) && isFinancialTable(normalizedTable)) {
                    console.warn(
                        `[SyncWorker] Bloqueio de sigilo financeiro: perfil ${authContext.role} não pode sincronizar tabela "${normalizedTable}" (item ${item.uuid}).`
                    );
                    summary.skipped++;
                    continue;
                }

                summary.processed++;
                try {
                    const payload =
                        typeof item.payload_json === 'string'
                            ? JSON.parse(item.payload_json)
                            : item.payload_json || {};

                    const action = String(item.acao || 'INSERT').toUpperCase();
                    if (
                        normalizedTable === 'v2_monitoramentos_midia' &&
                        action !== 'SOFT_DELETE' &&
                        action !== 'DELETE'
                    ) {
                        await this.syncMediaItem(item, payload, authContext.userId);
                    } else {
                        await this.syncDataItem(item, payload, authContext);
                    }
                    summary.succeeded++;
                } catch (itemError) {
                    const errMsg = itemError?.message || String(itemError);
                    console.error(
                        `[SyncWorker] Falha ao sincronizar item ${item.uuid} (${normalizedTable}):`,
                        errMsg
                    );
                    await this.markOutboxFailedOrRetry(item, errMsg);
                    summary.failed++;
                    summary.lastError = errMsg;
                }
            }
            return summary;
        } catch (error) {
            const errMsg = error?.message || String(error);
            console.error('[SyncWorker] Erro durante a sincronização:', errMsg);
            summary.lastError = errMsg;
            return summary;
        } finally {
            this.isSyncing = false;
        }
    }

    async run() {
        return this.processSyncQueue();
    }
}

export const SyncWorker = new SyncWorkerService();
export default SyncWorker;
