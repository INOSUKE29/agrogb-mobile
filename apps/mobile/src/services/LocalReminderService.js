import * as Notifications from 'expo-notifications';
import { inserirAlerta } from '../database/database';
import SyncService from './SyncService';

export const REMINDER_CATEGORIES = [
    { id: 'MANEJO', label: 'Manejo', icon: 'leaf-outline' },
    { id: 'PULVERIZACAO', label: 'Pulverização', icon: 'water-outline' },
    { id: 'IRRIGACAO', label: 'Irrigação', icon: 'rainy-outline' },
    { id: 'CARENCIA', label: 'Carência', icon: 'shield-checkmark-outline' },
    { id: 'FINANCEIRO', label: 'Financeiro', icon: 'wallet-outline' },
];

export const REMINDER_DELAY_PRESETS = [
    { id: '1h', label: 'Em 1 hora', seconds: 3600 },
    { id: '24h', label: 'Amanhã (24h)', seconds: 86400 },
    { id: '3d', label: 'Em 3 dias', seconds: 259200 },
    { id: '7d', label: 'Em 7 dias', seconds: 604800 },
];

export function getReminderCategoryMeta(tipo) {
    const normalized = String(tipo || '').trim().toUpperCase();
    return REMINDER_CATEGORIES.find((cat) => cat.id === normalized) || null;
}

export async function ensureNotificationPermission() {
    try {
        const existing = await Notifications.getPermissionsAsync();
        if (existing?.status === 'granted') {
            return true;
        }
        const requested = await Notifications.requestPermissionsAsync();
        return requested?.status === 'granted';
    } catch (err) {
        console.warn('[LocalReminderService] Falha ao verificar permissão de notificação:', err?.message || err);
        return false;
    }
}

/**
 * Agenda uma notificação local 100% offline no dispositivo e grava o lembrete
 * na tabela existente alertas_pendencias (sincronizável via sync_outbox).
 */
export async function scheduleOfflineReminder({
    category = 'MANEJO',
    message = '',
    delaySeconds = 86400,
    delayLabel = 'Amanhã (24h)',
}) {
    const cleanMessage = String(message || '').trim();
    if (!cleanMessage) {
        return { ok: false, error: 'Descreva o lembrete antes de agendar.' };
    }

    const safeCategory = getReminderCategoryMeta(category)?.id || 'MANEJO';
    const categoryLabel = getReminderCategoryMeta(safeCategory)?.label || 'Manejo';
    const safeSeconds = Math.max(60, Number(delaySeconds) || 86400);

    let notificationId = null;
    let notificationScheduled = false;

    const granted = await ensureNotificationPermission();
    if (granted && typeof Notifications.scheduleNotificationAsync === 'function') {
        try {
            notificationId = await Notifications.scheduleNotificationAsync({
                content: {
                    title: `Lembrete AgroGB • ${categoryLabel}`,
                    body: cleanMessage,
                    data: { category: safeCategory },
                },
                trigger: {
                    seconds: safeSeconds,
                },
            });
            notificationScheduled = Boolean(notificationId);
        } catch (err) {
            console.warn('[LocalReminderService] Falha ao agendar notificação local:', err?.message || err);
        }
    }

    const persistedMessage = `${cleanMessage} (${delayLabel})`;
    const alertUuid = await inserirAlerta(safeCategory, persistedMessage);
    await SyncService.refreshOutboxCount().catch(() => {});

    return {
        ok: true,
        alertUuid,
        notificationId,
        notificationScheduled,
    };
}

export async function cancelOfflineReminder(notificationId) {
    if (!notificationId || typeof Notifications.cancelScheduledNotificationAsync !== 'function') {
        return false;
    }
    try {
        await Notifications.cancelScheduledNotificationAsync(notificationId);
        return true;
    } catch (_) {
        return false;
    }
}
