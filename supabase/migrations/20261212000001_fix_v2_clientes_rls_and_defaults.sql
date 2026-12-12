-- ==============================================================================
-- AGROGB — FIX QA r163 (BUG-R163-01): RLS DE v2_clientes + DEFAULT auth.uid()
-- Data: 2026-12-12
--
-- Causa raiz identificada no QA r163:
--   1. public.v2_clientes.user_id tinha DEFAULT NULL e o SyncWorker/insertCliente
--      enviava payload sem user_id, violando a policy RLS no INSERT.
--   2. A policy antiga "Acesso próprio ou total v2_clientes" estava em {public}
--      com OR (auth.uid() IS NULL), abrindo acesso para anon.
--   3. Outras tabelas v2_* também possuíam user_id / usuario_id (UUID) sem DEFAULT.
-- ==============================================================================

-- 1. Garantir DEFAULT auth.uid() em todas as tabelas v2_* com coluna user_id / usuario_id UUID
DO $$
DECLARE
    col_rec RECORD;
BEGIN
    FOR col_rec IN (
        SELECT table_name, column_name
        FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name LIKE 'v2_%'
          AND column_name IN ('user_id', 'usuario_id')
          AND data_type = 'uuid'
          AND column_default IS NULL
    ) LOOP
        EXECUTE format(
            'ALTER TABLE public.%I ALTER COLUMN %I SET DEFAULT auth.uid()',
            col_rec.table_name,
            col_rec.column_name
        );
    END LOOP;
END $$;

-- 2. Endurecer e corrigir RLS de public.v2_clientes
DO $$
DECLARE
    pol RECORD;
BEGIN
    IF to_regclass('public.v2_clientes') IS NOT NULL THEN
        ALTER TABLE public.v2_clientes ENABLE ROW LEVEL SECURITY;

        FOR pol IN (
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = 'v2_clientes'
        ) LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.v2_clientes', pol.policyname);
        END LOOP;

        CREATE POLICY "v2_clientes_owner_or_admin"
        ON public.v2_clientes
        FOR ALL
        TO authenticated
        USING (
            (SELECT public.is_admin())
            OR user_id = (SELECT auth.uid())
            OR public.can_access_client_as_agronomist(user_id)
        )
        WITH CHECK (
            (SELECT public.is_admin())
            OR user_id = (SELECT auth.uid())
            OR public.can_access_client_as_agronomist(user_id)
        );
    END IF;
END $$;

-- Recarregar cache de schema do PostgREST
NOTIFY pgrst, 'reload schema';
