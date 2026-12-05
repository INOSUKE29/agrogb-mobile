import { useEffect } from 'react';
import {
  REALTIME_EVENT_NAME,
  subscribeDesktopRealtime,
  type RealtimeSyncEvent,
} from '../services/RealtimeSyncService';

/**
 * Hook global (usado no DashboardLayout) para manter a assinatura Supabase Realtime ativa.
 */
export function useGlobalRealtimeSync(
  enabled: boolean,
  userRole: string | null | undefined,
  onSyncEvent?: (evt: RealtimeSyncEvent) => void
) {
  useEffect(() => {
    if (!enabled) return undefined;
    const unsubscribe = subscribeDesktopRealtime(userRole, onSyncEvent);
    return unsubscribe;
  }, [enabled, userRole, onSyncEvent]);
}

/**
 * Hook leve para qualquer tela do Desktop recarregar dados quando o Mobile sincronizar tabelas específicas.
 */
export function useRealtimeTableListener(
  tables: string[],
  onChange: (evt: RealtimeSyncEvent) => void
) {
  useEffect(() => {
    const tableSet = new Set(tables.map((t) => t.toLowerCase()));
    const handler = (event: Event) => {
      const custom = event as CustomEvent<RealtimeSyncEvent>;
      const detail = custom.detail;
      if (detail && (tableSet.size === 0 || tableSet.has(detail.table.toLowerCase()))) {
        onChange(detail);
      }
    };

    window.addEventListener(REALTIME_EVENT_NAME, handler);
    return () => window.removeEventListener(REALTIME_EVENT_NAME, handler);
  }, [tables, onChange]);
}
