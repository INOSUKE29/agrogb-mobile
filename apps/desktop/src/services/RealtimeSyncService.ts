import type { RealtimeChannel } from '@supabase/supabase-js';
import { TABLE_NAMES, isAgronomoRole, isFinancialTable } from '@agrogb/types';
import { supabase } from './supabase';

export type RealtimeSyncEvent = {
  table: string;
  eventType: string;
  timestamp: string;
};

export const REALTIME_EVENT_NAME = 'agrogb:realtime-sync';

const DEFAULT_REALTIME_TABLES: string[] = [
  TABLE_NAMES.APLICACOES,
  TABLE_NAMES.V2_MONITORAMENTOS,
  TABLE_NAMES.V2_ENCOMENDAS,
  TABLE_NAMES.V2_ESTOQUE_MOVIMENTACOES,
  TABLE_NAMES.V2_VENDAS,
  TABLE_NAMES.VENDAS,
  TABLE_NAMES.COMPRAS,
  TABLE_NAMES.FINANCEIRO_TRANSACOES,
  TABLE_NAMES.RECOMMENDATIONS,
  TABLE_NAMES.V2_TALHOES,
];

/**
 * Inscreve o Desktop nos eventos Realtime das tabelas compartilhadas com o Mobile.
 * Respeita o sigilo financeiro: perfil AGRONOMO nunca assina tabelas financeiras.
 */
export function subscribeDesktopRealtime(
  userRole: string | null | undefined,
  onSyncEvent?: (evt: RealtimeSyncEvent) => void,
  tables: string[] = DEFAULT_REALTIME_TABLES
): () => void {
  const isAgronomo = isAgronomoRole(userRole);
  const allowedTables = tables.filter((t) => !(isAgronomo && isFinancialTable(t)));

  let channel: RealtimeChannel = supabase.channel(`agrogb-desktop-realtime-${Date.now()}`);

  for (const table of allowedTables) {
    channel = channel.on(
      'postgres_changes',
      { event: '*', schema: 'public', table },
      (payload) => {
        const evt: RealtimeSyncEvent = {
          table,
          eventType: payload.eventType,
          timestamp: new Date().toISOString(),
        };

        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent(REALTIME_EVENT_NAME, { detail: evt }));
        }
        if (onSyncEvent) {
          onSyncEvent(evt);
        }
      }
    );
  }

  channel.subscribe();

  return () => {
    supabase.removeChannel(channel);
  };
}
