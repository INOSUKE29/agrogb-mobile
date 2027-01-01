import { supabase } from './supabase';

export interface NotificationPayload {
    recipientId: string;
    senderId?: string | null;
    title: string;
    message: string;
    type?: 'success' | 'error' | 'warning' | 'info' | 'alert' | 'recommendation' | 'application';
    category?: string;
    referenceId?: string | null;
    link?: string | null;
}

export interface SentNotificationReceipt {
    id: string;
    user_id: string;
    sender_id?: string | null;
    recipient_name?: string;
    title: string;
    message: string;
    type: 'success' | 'error' | 'warning' | 'info' | 'alert' | 'recommendation' | 'application';
    category?: string;
    reference_id?: string | null;
    is_read: boolean;
    read_at?: string | null;
    link?: string;
    created_at: string;
}

export function formatReadReceiptDesktop(isRead: boolean, readAt?: string | null): { read: boolean; label: string } {
    if (isRead) {
        if (readAt) {
            try {
                const d = new Date(readAt);
                if (!Number.isNaN(d.getTime())) {
                    const day = String(d.getDate()).padStart(2, '0');
                    const month = String(d.getMonth() + 1).padStart(2, '0');
                    const hour = String(d.getHours()).padStart(2, '0');
                    const min = String(d.getMinutes()).padStart(2, '0');
                    return { read: true, label: `Lido em ${day}/${month} ${hour}:${min}` };
                }
            } catch {
                // Usa rótulo simples abaixo
            }
        }
        return { read: true, label: 'Lido pelo destinatário' };
    }
    return { read: false, label: 'Aguardando leitura' };
}

export async function sendNotification(payload: NotificationPayload): Promise<{ success: boolean; id?: string; error?: string }> {
    const recipientId = payload.recipientId?.trim();
    const title = payload.title?.trim();
    if (!recipientId || !title) {
        return { success: false, error: 'Destinatário e título são obrigatórios.' };
    }

    const id = crypto.randomUUID();
    const nowIso = new Date().toISOString();
    const record = {
        id,
        user_id: recipientId,
        sender_id: payload.senderId || null,
        title,
        message: payload.message?.trim() || '',
        type: payload.type || 'info',
        category: payload.category || 'MESSAGE',
        reference_id: payload.referenceId || null,
        is_read: false,
        read_at: null,
        link: payload.link || null,
        created_at: nowIso,
        is_deleted: 0,
    };

    try {
        const { error } = await supabase.from('v2_notifications').insert([record]);
        if (error) {
            // Fallback compatível caso alguma coluna opcional não esteja aplicada ainda
            const fallback = await supabase.from('v2_notifications').insert([{
                id,
                user_id: recipientId,
                title,
                message: record.message,
                type: record.type,
                is_read: false,
                link: record.link,
                created_at: nowIso,
            }]);
            if (fallback.error) {
                return { success: false, error: fallback.error.message };
            }
        }
        return { success: true, id };
    } catch (err: unknown) {
        const message = err instanceof Error ? err.message : 'Erro ao enviar notificação.';
        return { success: false, error: message };
    }
}

export async function fetchSentNotificationsWithReceipts(senderId: string): Promise<SentNotificationReceipt[]> {
    if (!senderId) return [];
    try {
        const { data, error } = await supabase
            .from('v2_notifications')
            .select('id, user_id, sender_id, title, message, type, category, reference_id, is_read, read_at, link, created_at')
            .eq('sender_id', senderId)
            .order('created_at', { ascending: false })
            .limit(60);

        if (error || !Array.isArray(data)) return [];
        const rows = data as SentNotificationReceipt[];
        const recipientIds = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean)));

        const nameMap = new Map<string, string>();
        if (recipientIds.length > 0) {
            const { data: profs } = await supabase
                .from('profiles')
                .select('id, nome_completo, full_name')
                .in('id', recipientIds);
            if (Array.isArray(profs)) {
                (profs as Array<{ id: string; nome_completo?: string; full_name?: string }>).forEach((p) => {
                    nameMap.set(String(p.id), p.nome_completo || p.full_name || 'Produtor vinculado');
                });
            }
        }

        return rows.map((r) => ({
            ...r,
            is_read: Boolean(r.is_read),
            recipient_name: nameMap.get(String(r.user_id)) || 'Destinatário vinculado',
        }));
    } catch {
        return [];
    }
}
