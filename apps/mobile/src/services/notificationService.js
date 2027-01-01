import * as Notifications from 'expo-notifications';
import { v4 as uuidv4 } from 'uuid';
import { executeQuery } from '../database/database';
import { SyncWorker } from './SyncWorker';
import { getSupabase } from './supabase';

if (Notifications && typeof Notifications.setNotificationHandler === 'function') {
    Notifications.setNotificationHandler({
        handleNotification: async () => ({
            shouldShowAlert: true,
            shouldPlaySound: true,
            shouldSetBadge: false,
        }),
    });
}

const isValidExpoPushToken = (token) => {
    const clean = String(token || '').trim();
    return clean.startsWith('ExponentPushToken[') || clean.startsWith('ExpoPushToken[');
};

const formatReceiptDateTimeBR = (raw) => {
    if (!raw) return '';
    try {
        const d = new Date(raw);
        if (Number.isNaN(d.getTime())) return String(raw).slice(0, 16);
        const day = String(d.getDate()).padStart(2, '0');
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const hour = String(d.getHours()).padStart(2, '0');
        const min = String(d.getMinutes()).padStart(2, '0');
        return `${day}/${month} • ${hour}:${min}`;
    } catch {
        return '';
    }
};

/**
 * Formata o recibo de leitura (modelo KrishiVoice) para exibição uniforme.
 */
export function formatReadReceipt(item) {
    const isRead = Boolean(item?.is_read) && Number(item?.is_read) !== 0;
    if (isRead) {
        const dt = formatReceiptDateTimeBR(item?.read_at);
        return {
            read: true,
            label: dt ? `Lido em ${dt}` : 'Lido pelo destinatário',
        };
    }
    return {
        read: false,
        label: 'Enviado • Aguardando leitura',
    };
}

/**
 * Envia push remoto via Expo Push API gratuita (best-effort, nunca lança erro offline).
 */
export async function sendPushNotification(expoPushToken, title, body, data = {}) {
    if (!isValidExpoPushToken(expoPushToken) || typeof fetch !== 'function') {
        return false;
    }
    try {
        const response = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST',
            headers: {
                Accept: 'application/json',
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                to: expoPushToken,
                sound: 'default',
                title: String(title || 'AgroGB'),
                body: String(body || ''),
                data,
            }),
        });
        return Boolean(response?.ok);
    } catch {
        return false;
    }
}

export const NotificationService = {
    sendPushNotification,
    formatReadReceipt,

    requestPermissions: async () => {
        try {
            if (!Notifications || typeof Notifications.requestPermissionsAsync !== 'function') {
                return false;
            }
            const { status } = await Notifications.requestPermissionsAsync();
            return status === 'granted';
        } catch {
            return false;
        }
    },

    presentLocalNotification: async (title, body, data = {}) => {
        try {
            if (!Notifications || typeof Notifications.scheduleNotificationAsync !== 'function') {
                return false;
            }
            await Notifications.scheduleNotificationAsync({
                content: {
                    title: String(title || 'AgroGB'),
                    body: String(body || ''),
                    data,
                },
                trigger: null,
            });
            return true;
        } catch {
            return false;
        }
    },

    registerExpoPushToken: async (userId) => {
        if (!userId) return null;
        try {
            const granted = await NotificationService.requestPermissions();
            if (!granted || typeof Notifications?.getExpoPushTokenAsync !== 'function') {
                return null;
            }
            const tokenRes = await Notifications.getExpoPushTokenAsync();
            const tokenData = tokenRes?.data || null;
            if (!tokenData) return null;

            const supabase = getSupabase();
            if (supabase) {
                await supabase
                    .from('profiles')
                    .update({ expo_push_token: tokenData })
                    .eq('id', userId);
            }
            return tokenData;
        } catch {
            return null;
        }
    },

    /**
     * Escritor canônico de v2_notifications (offline-first SQLite + outbox + Supabase + Push).
     */
    createAndSendNotification: async ({
        recipientId,
        senderId = null,
        title,
        message = '',
        type = 'info',
        category = 'MESSAGE',
        referenceId = null,
        link = null,
    }) => {
        if (!recipientId || !title) {
            return { success: false, error: 'Destinatário e título são obrigatórios.' };
        }

        const id = uuidv4();
        const nowIso = new Date().toISOString();
        const cleanTitle = String(title).trim();
        const cleanMessage = String(message || '').trim();

        const remotePayload = {
            id,
            user_id: recipientId,
            sender_id: senderId || null,
            title: cleanTitle,
            message: cleanMessage,
            type: type || 'info',
            category: category || 'MESSAGE',
            reference_id: referenceId || null,
            is_read: false,
            read_at: null,
            link: link || null,
            created_at: nowIso,
            is_deleted: 0,
        };

        try {
            await executeQuery(
                `INSERT OR REPLACE INTO v2_notifications (
                    id, uuid, user_id, sender_id, title, message, type, category,
                    reference_id, is_read, read_at, link, created_at, last_updated, sync_status, is_deleted
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, NULL, ?, ?, ?, 0, 0)`,
                [
                    id,
                    id,
                    recipientId,
                    senderId || null,
                    cleanTitle,
                    cleanMessage,
                    remotePayload.type,
                    remotePayload.category,
                    remotePayload.reference_id,
                    remotePayload.link,
                    nowIso,
                    nowIso,
                ],
                { skipAudit: true }
            );
        } catch {
            // Não bloqueia caso tabela local não exista em ambiente de teste
        }

        try {
            await SyncWorker.enqueue('v2_notifications', 'INSERT', id, remotePayload);
        } catch {
            // Mantém fluxo best-effort
        }

        let syncedOnline = false;
        try {
            const supabase = getSupabase();
            if (supabase) {
                const { error } = await supabase
                    .from('v2_notifications')
                    .insert([remotePayload]);

                if (!error) {
                    syncedOnline = true;
                    try {
                        await executeQuery(
                            'UPDATE v2_notifications SET sync_status = 1 WHERE id = ?',
                            [id],
                            { skipAudit: true }
                        );
                    } catch {
                        // Ignora
                    }

                    // Push remoto para o destinatário (best-effort)
                    try {
                        const { data: recProfile } = await supabase
                            .from('profiles')
                            .select('expo_push_token')
                            .eq('id', recipientId)
                            .maybeSingle();
                        if (recProfile?.expo_push_token) {
                            await sendPushNotification(
                                recProfile.expo_push_token,
                                cleanTitle,
                                cleanMessage,
                                { notificationId: id, category: remotePayload.category, referenceId, screen: link }
                            );
                        }
                    } catch {
                        // Push opcional
                    }
                }
            }
        } catch {
            // Offline — outbox sincronizará quando houver conexão
        }

        return { success: true, id, syncedOnline };
    },

    sendRecommendationNotification: async ({
        recipientId,
        senderId = null,
        title = 'Nova Recomendação Técnica',
        message = '',
        referenceId = null,
        link = 'RecommendationsList',
    }) => {
        return NotificationService.createAndSendNotification({
            recipientId,
            senderId,
            title,
            message,
            type: 'info',
            category: 'RECOMMENDATION',
            referenceId,
            link,
        });
    },

    markNotificationAsRead: async (notificationId) => {
        if (!notificationId) return { success: false };
        const nowIso = new Date().toISOString();

        try {
            await executeQuery(
                'UPDATE v2_notifications SET is_read = 1, read_at = ?, last_updated = ?, sync_status = 0 WHERE id = ?',
                [nowIso, nowIso, notificationId],
                { skipAudit: true }
            );
        } catch {
            // Ignora
        }

        try {
            await SyncWorker.enqueue('v2_notifications', 'UPDATE', notificationId, {
                id: notificationId,
                is_read: true,
                read_at: nowIso,
            });
        } catch {
            // Ignora
        }

        try {
            const supabase = getSupabase();
            if (supabase) {
                const { error } = await supabase
                    .from('v2_notifications')
                    .update({ is_read: true, read_at: nowIso })
                    .eq('id', notificationId);
                if (error) {
                    const fallback = await supabase
                        .from('v2_notifications')
                        .update({ is_read: true })
                        .eq('id', notificationId);
                    if (fallback.error) throw fallback.error;
                }
                try {
                    await executeQuery(
                        'UPDATE v2_notifications SET sync_status = 1 WHERE id = ?',
                        [notificationId],
                        { skipAudit: true }
                    );
                } catch {
                    // Ignora
                }
            }
        } catch {
            // Offline — outbox sincronizará o recibo read_at
        }

        return { success: true, read_at: nowIso };
    },

    markAllNotificationsAsRead: async (userId) => {
        if (!userId) return { success: false };
        const nowIso = new Date().toISOString();

        try {
            await executeQuery(
                'UPDATE v2_notifications SET is_read = 1, read_at = ?, last_updated = ?, sync_status = 0 WHERE user_id = ? AND (is_read = 0 OR is_read IS NULL)',
                [nowIso, nowIso, userId],
                { skipAudit: true }
            );
        } catch {
            // Ignora
        }

        try {
            const supabase = getSupabase();
            if (supabase) {
                const { error } = await supabase
                    .from('v2_notifications')
                    .update({ is_read: true, read_at: nowIso })
                    .eq('user_id', userId)
                    .eq('is_read', false);
                if (error) {
                    const fallback = await supabase
                        .from('v2_notifications')
                        .update({ is_read: true })
                        .eq('user_id', userId)
                        .eq('is_read', false);
                    if (fallback.error) throw fallback.error;
                }
            }
        } catch {
            // Offline — reconcilia no próximo refresh
        }

        return { success: true, read_at: nowIso };
    },

    /**
     * Lista notificações enviadas pelo remetente com recibo de leitura (offline + online).
     */
    getSentNotificationsWithReceipts: async (senderId) => {
        if (!senderId) return [];
        const byId = new Map();

        try {
            const res = await executeQuery(
                `SELECT * FROM v2_notifications
                 WHERE sender_id = ? AND (is_deleted = 0 OR is_deleted IS NULL)
                 ORDER BY created_at DESC LIMIT 60`,
                [senderId],
                { skipAudit: true }
            );
            for (let i = 0; i < (res?.rows?.length || 0); i++) {
                const row = res.rows.item(i);
                if (row?.id) byId.set(String(row.id), row);
            }
        } catch {
            // Ignora caso tabela não exista
        }

        try {
            const supabase = getSupabase();
            if (supabase) {
                const { data, error } = await supabase
                    .from('v2_notifications')
                    .select('id, user_id, sender_id, title, message, type, category, reference_id, is_read, read_at, link, created_at')
                    .eq('sender_id', senderId)
                    .order('created_at', { ascending: false })
                    .limit(60);

                if (!error && Array.isArray(data)) {
                    for (const remote of data) {
                        if (!remote?.id) continue;
                        byId.set(String(remote.id), {
                            ...remote,
                            is_read: remote.is_read ? 1 : 0,
                        });
                        try {
                            await executeQuery(
                                `INSERT OR REPLACE INTO v2_notifications (
                                    id, uuid, user_id, sender_id, title, message, type, category,
                                    reference_id, is_read, read_at, link, created_at, last_updated, sync_status, is_deleted
                                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 0)`,
                                [
                                    remote.id,
                                    remote.id,
                                    remote.user_id,
                                    remote.sender_id,
                                    remote.title || 'Notificação',
                                    remote.message || '',
                                    remote.type || 'info',
                                    remote.category || 'SYSTEM',
                                    remote.reference_id || null,
                                    remote.is_read ? 1 : 0,
                                    remote.read_at || null,
                                    remote.link || null,
                                    remote.created_at || null,
                                    remote.read_at || remote.created_at || new Date().toISOString(),
                                ],
                                { skipAudit: true }
                            );
                        } catch {
                            // Cache opcional
                        }
                    }
                }
            }
        } catch {
            // Offline — mantém registros do SQLite local
        }

        return Array.from(byId.values()).sort(
            (a, b) => new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime()
        );
    },

    scheduleHarvestAlert: async (cultura, data) => {
        try {
            const trigger = new Date(data);
            trigger.setHours(8, 0, 0);

            await Notifications.scheduleNotificationAsync({
                content: {
                    title: '🌱 Hora de Colher!',
                    body: `A colheita de ${cultura} está estimada para hoje. Prepare a equipe!`,
                    data: { screen: 'Colheita' },
                },
                trigger,
            });
        } catch {
            // Silencioso em ambientes sem suporte nativo
        }
    },

    scheduleCarenciaAlert: async (produto, talhao, dataLib) => {
        try {
            const trigger = new Date(dataLib);
            trigger.setHours(7, 0, 0);

            await Notifications.scheduleNotificationAsync({
                content: {
                    title: '⚠️ Carência Finalizada',
                    body: `O talhão ${talhao} está livre de carência (Produto: ${produto}).`,
                    data: { screen: 'Monitoramento' },
                },
                trigger,
            });
        } catch {
            // Silencioso em ambientes sem suporte nativo
        }
    },
};

export default NotificationService;
