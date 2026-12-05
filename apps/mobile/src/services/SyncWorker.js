import { executeQuery } from '../database/database';
import * as FileSystem from 'expo-file-system';
import { supabase } from './supabaseClient';
import {
    BOOLEAN_IS_DELETED_TABLES as SHARED_BOOLEAN_IS_DELETED_TABLES,
    isFinancialTable,
} from '@agrogb/types';

const STORAGE_BUCKET_MIDIAS = 'midias_monitoramento';

// Tabelas no Supabase cuja coluna is_deleted é BOOLEAN em vez de INTEGER (0/1)
const BOOLEAN_IS_DELETED_TABLES = new Set(SHARED_BOOLEAN_IS_DELETED_TABLES);

export { isFinancialTable };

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

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64ToUint8Array(base64) {
    const clean = (base64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
    const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
    const byteLength = Math.max(0, Math.floor((clean.length * 3) / 4) - padding);
    const bytes = new Uint8Array(byteLength);

    let byteIndex = 0;
    for (let i = 0; i < clean.length; i += 4) {
        const c1 = BASE64_CHARS.indexOf(clean[i]);
        const c2 = BASE64_CHARS.indexOf(clean[i + 1]);
        const c3 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
        const c4 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

        const triplet = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;

        if (byteIndex < byteLength) bytes[byteIndex++] = (triplet >> 16) & 0xff;
        if (byteIndex < byteLength) bytes[byteIndex++] = (triplet >> 8) & 0xff;
        if (byteIndex < byteLength) bytes[byteIndex++] = triplet & 0xff;
    }

    return bytes;
}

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

    async enqueue(tabela, acao = 'INSERT', registroUuid = null, payload = {}) {
        if (!tabela || typeof tabela !== 'string') {
            console.warn('[SyncWorker] enqueue ignorado: tabela inválida.');
            return null;
        }

        const action = String(acao || 'INSERT').toUpperCase();
        const recordUuid = registroUuid || payload?.uuid || null;
        const outboxUuid = `outbox_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
        const payloadJson =
            typeof payload === 'string'
                ? payload
                : JSON.stringify(recordUuid ? { ...payload, uuid: recordUuid } : payload || {});
        const nowIso = new Date().toISOString();

        await executeQuery(
            "INSERT INTO sync_outbox (uuid, tabela, acao, registro_uuid, payload_json, status, criado_em) VALUES (?, ?, ?, ?, ?, 'PENDENTE', ?)",
            [outboxUuid, tabela, action, recordUuid, payloadJson, nowIso]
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
        const rawRole =
            session.user.user_metadata?.role ||
            session.user.app_metadata?.role ||
            '';
        return {
            userId: session.user.id,
            role: String(rawRole).toUpperCase(),
        };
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
            const encoding = FileSystem.EncodingType?.Base64 || 'base64';
            const base64Data = await FileSystem.readAsStringAsync(payload.caminho_arquivo, {
                encoding,
            });
            const fileBytes = decodeBase64ToUint8Array(base64Data);
            const ext = getFileExtension(payload.caminho_arquivo, payload.tipo);
            const contentType = MIME_BY_EXTENSION[ext] || 'application/octet-stream';
            const storagePath = `${userId}/${mediaUuid}.${ext}`;

            const { error: uploadError } = await supabase.storage
                .from(STORAGE_BUCKET_MIDIAS)
                .upload(storagePath, fileBytes, {
                    contentType,
                    upsert: true,
                });

            if (uploadError) {
                throw new Error(`Erro no upload de mídia para Storage: ${uploadError.message}`);
            }

            const { data: publicUrlData } = supabase.storage
                .from(STORAGE_BUCKET_MIDIAS)
                .getPublicUrl(storagePath);

            if (!publicUrlData?.publicUrl) {
                throw new Error('Não foi possível obter a URL pública da mídia após upload.');
            }

            cloudUrl = publicUrlData.publicUrl;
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
            [cloudUrl, mediaUuid]
        );

        await executeQuery(
            "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL WHERE uuid = ?",
            [item.uuid]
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
        const recordUuid = item.registro_uuid || payload.uuid || payload.id;

        if (normalizedTable === 'profiles') {
            const profileId = payload.id || recordUuid || authContext?.userId;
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
                    [profileId]
                );
            } catch (tableErr) {
                console.warn(
                    '[SyncWorker] Aviso ao atualizar sync_status em usuarios:',
                    tableErr?.message || tableErr
                );
            }

            await executeQuery(
                "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL WHERE uuid = ?",
                [item.uuid]
            );
            return;
        }

        const recordPayload = recordUuid ? { ...payload, uuid: recordUuid } : { ...payload };

        if (action === 'SOFT_DELETE' || action === 'DELETE') {
            if (!recordUuid) {
                throw new Error(`SOFT_DELETE sem registro_uuid para tabela ${item.tabela}.`);
            }
            const isDeletedValue = BOOLEAN_IS_DELETED_TABLES.has(normalizedTable) ? true : 1;
            const { error } = await supabase
                .from(item.tabela)
                .update({ ...recordPayload, is_deleted: isDeletedValue })
                .eq('uuid', recordUuid);

            if (error) {
                throw new Error(`Erro no SOFT_DELETE (${item.tabela}): ${error.message}`);
            }
        } else {
            const { error } = await supabase
                .from(item.tabela)
                .upsert(recordPayload, { onConflict: 'uuid' });

            if (error) {
                throw new Error(`Erro no ${action} (${item.tabela}): ${error.message}`);
            }
        }

        try {
            if (recordUuid) {
                await executeQuery(
                    `UPDATE ${item.tabela} SET sync_status = 1 WHERE uuid = ?`,
                    [recordUuid]
                );
            }
        } catch (tableErr) {
            console.warn(
                `[SyncWorker] Aviso: tabela ${item.tabela} sem coluna sync_status ou registro ausente:`,
                tableErr?.message || tableErr
            );
        }

        await executeQuery(
            "UPDATE sync_outbox SET status = 'CONCLUIDO', payload_json = NULL WHERE uuid = ?",
            [item.uuid]
        );
    }

    async processSyncQueue() {
        if (this.isSyncing) return;
        this.isSyncing = true;

        try {
            const authContext = await this.getAuthenticatedContext();
            if (!authContext) {
                console.warn('[SyncWorker] Sessão Supabase ausente. Fila mantida pendente para retry.');
                return;
            }

            const res = await executeQuery(
                "SELECT * FROM sync_outbox WHERE status = 'PENDENTE' ORDER BY criado_em ASC"
            );

            if (!res?.rows || res.rows.length === 0) {
                return;
            }

            for (let i = 0; i < res.rows.length; i++) {
                const item = res.rows.item(i);

                // Proteção de sigilo financeiro do perfil AGRONOMO
                if (authContext.role === 'AGRONOMO' && isFinancialTable(item.tabela)) {
                    console.warn(
                        `[SyncWorker] Bloqueio de sigilo financeiro: perfil AGRONOMO não pode sincronizar tabela "${item.tabela}" (item ${item.uuid}).`
                    );
                    continue;
                }

                try {
                    const payload =
                        typeof item.payload_json === 'string'
                            ? JSON.parse(item.payload_json)
                            : item.payload_json || {};

                    const action = String(item.acao || 'INSERT').toUpperCase();
                    if (
                        item.tabela === 'v2_monitoramentos_midia' &&
                        action !== 'SOFT_DELETE' &&
                        action !== 'DELETE'
                    ) {
                        await this.syncMediaItem(item, payload, authContext.userId);
                    } else {
                        await this.syncDataItem(item, payload, authContext);
                    }
                } catch (itemError) {
                    // Mantém item como PENDENTE na sync_outbox para retry seguro
                    console.error(
                        `[SyncWorker] Falha ao sincronizar item ${item.uuid} (${item.tabela}). Mantido PENDENTE:`,
                        itemError?.message || itemError
                    );
                }
            }
        } catch (error) {
            console.error('[SyncWorker] Erro durante a sincronização:', error?.message || error);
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
