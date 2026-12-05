-- ==============================================================================
-- AGROGB — ETAPA 5: PUBLICAÇÃO SUPABASE REALTIME (MOBILE <-> DESKTOP AO VIVO)
-- Aplicada no projeto Supabase uklygrvibmiknwarzqap via MCP (100% idempotente).
-- ==============================================================================

DO $$
DECLARE
    t TEXT;
    realtime_tables TEXT[] := ARRAY[
        'aplicacoes',
        'v2_monitoramentos',
        'v2_monitoramentos_midia',
        'v2_encomendas',
        'v2_estoque_movimentacoes',
        'v2_estoque_atual',
        'v2_vendas',
        'vendas',
        'compras',
        'financeiro_transacoes',
        'recommendations',
        'farms',
        'fields',
        'v2_talhoes'
    ];
BEGIN
    IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        FOREACH t IN ARRAY realtime_tables LOOP
            IF EXISTS (
                SELECT 1 FROM information_schema.tables
                WHERE table_schema = 'public' AND table_name = t
            ) AND NOT EXISTS (
                SELECT 1 FROM pg_publication_tables
                WHERE pubname = 'supabase_realtime'
                  AND schemaname = 'public'
                  AND tablename = t
            ) THEN
                EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', t);
            END IF;
        END LOOP;
    END IF;
END $$;
