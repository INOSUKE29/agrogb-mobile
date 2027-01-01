import React, { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import { supabase } from '../services/supabase';
import { useAuth } from './AuthContext';
import toast from 'react-hot-toast';
import {
    sendNotification as writeNotification,
    fetchSentNotificationsWithReceipts,
    type NotificationPayload,
    type SentNotificationReceipt,
} from '../services/NotificationWriterService';

export interface AppNotification {
    id: string;
    user_id?: string;
    sender_id?: string | null;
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

interface NotificationContextData {
    notifications: AppNotification[];
    sentNotifications: SentNotificationReceipt[];
    unreadCount: number;
    markAsRead: (id: string) => Promise<void>;
    markAllAsRead: () => Promise<void>;
    refreshNotifications: () => Promise<void>;
    sendNotification: (payload: Omit<NotificationPayload, 'senderId'> & { senderId?: string | null }) => Promise<{ success: boolean; id?: string; error?: string }>;
}

const NotificationContext = createContext<NotificationContextData>({} as NotificationContextData);

export const NotificationProvider = ({ children }: { children: ReactNode }) => {
    const { user } = useAuth();
    const [notifications, setNotifications] = useState<AppNotification[]>([]);
    const [sentNotifications, setSentNotifications] = useState<SentNotificationReceipt[]>([]);

    const unreadCount = notifications.filter(n => !n.is_read).length;

    const refreshNotifications = useCallback(async () => {
        if (!user?.id) return;
        const [inboxRes, sentRows] = await Promise.all([
            supabase
                .from('v2_notifications')
                .select('*')
                .eq('user_id', user.id)
                .order('created_at', { ascending: false })
                .limit(60),
            fetchSentNotificationsWithReceipts(user.id),
        ]);

        if (!inboxRes.error && inboxRes.data) {
            setNotifications(inboxRes.data as AppNotification[]);
        }
        setSentNotifications(sentRows);
    }, [user?.id]);

    useEffect(() => {
        if (!user?.id) return;

        refreshNotifications();

        // Assina recebidas (user_id) e recibos de leitura das enviadas (sender_id)
        const subscription = supabase
            .channel(`public:v2_notifications:${user.id}`)
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'v2_notifications',
                    filter: `user_id=eq.${user.id}`,
                },
                (payload) => {
                    if (payload.eventType === 'INSERT') {
                        const newNotif = payload.new as AppNotification;
                        setNotifications(prev => [newNotif, ...prev.filter(n => n.id !== newNotif.id)]);
                        toast(newNotif.title, {
                            icon: newNotif.type === 'success' ? '✅' : newNotif.type === 'error' ? '❌' : newNotif.type === 'warning' ? '⚠️' : 'ℹ️',
                        });
                    } else if (payload.eventType === 'UPDATE') {
                        const updatedNotif = payload.new as AppNotification;
                        setNotifications(prev => prev.map(n => n.id === updatedNotif.id ? updatedNotif : n));
                    } else if (payload.eventType === 'DELETE') {
                        setNotifications(prev => prev.filter(n => n.id !== payload.old.id));
                    }
                }
            )
            .on(
                'postgres_changes',
                {
                    event: '*',
                    schema: 'public',
                    table: 'v2_notifications',
                    filter: `sender_id=eq.${user.id}`,
                },
                () => {
                    fetchSentNotificationsWithReceipts(user.id).then(setSentNotifications);
                }
            )
            .subscribe();

        return () => {
            supabase.removeChannel(subscription);
        };
    }, [user?.id, refreshNotifications]);

    const markAsRead = async (id: string) => {
        const nowIso = new Date().toISOString();
        setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true, read_at: nowIso } : n));
        const { error } = await supabase.from('v2_notifications').update({ is_read: true, read_at: nowIso }).eq('id', id);
        if (error) {
            await supabase.from('v2_notifications').update({ is_read: true }).eq('id', id);
        }
    };

    const markAllAsRead = async () => {
        const unreadIds = notifications.filter(n => !n.is_read).map(n => n.id);
        if (unreadIds.length === 0) return;
        const nowIso = new Date().toISOString();

        setNotifications(prev => prev.map(n => ({ ...n, is_read: true, read_at: nowIso })));
        const { error } = await supabase.from('v2_notifications').update({ is_read: true, read_at: nowIso }).in('id', unreadIds);
        if (error) {
            await supabase.from('v2_notifications').update({ is_read: true }).in('id', unreadIds);
        }
    };

    const sendNotification = useCallback(async (payload: Omit<NotificationPayload, 'senderId'> & { senderId?: string | null }) => {
        const res = await writeNotification({
            ...payload,
            senderId: payload.senderId ?? user?.id ?? null,
        });
        if (res.success && user?.id) {
            const refreshed = await fetchSentNotificationsWithReceipts(user.id);
            setSentNotifications(refreshed);
        }
        return res;
    }, [user?.id]);

    return (
        <NotificationContext.Provider
            value={{
                notifications,
                sentNotifications,
                unreadCount,
                markAsRead,
                markAllAsRead,
                refreshNotifications,
                sendNotification,
            }}
        >
            {children}
        </NotificationContext.Provider>
    );
};

// eslint-disable-next-line react-refresh/only-export-components
export const useNotifications = () => {
    return useContext(NotificationContext);
};
