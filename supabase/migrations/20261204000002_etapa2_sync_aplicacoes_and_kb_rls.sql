-- ==============================================================================
-- AGROGB — ETAPA 2: ALINHAMENTO DE public.aplicacoes + RLS EM kb_* E OPERACIONAIS
-- Aplicada no projeto Supabase uklygrvibmiknwarzqap via MCP (100% aditiva).
-- ==============================================================================

ALTER TABLE public.aplicacoes
    ADD COLUMN IF NOT EXISTS uuid TEXT,
    ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid(),
    ADD COLUMN IF NOT EXISTS talhao_uuid TEXT,
    ADD COLUMN IF NOT EXISTS produto_nome TEXT,
    ADD COLUMN IF NOT EXISTS praga_alvo TEXT,
    ADD COLUMN IF NOT EXISTS dose_ha NUMERIC,
    ADD COLUMN IF NOT EXISTS volume_calda_l NUMERIC,
    ADD COLUMN IF NOT EXISTS data DATE,
    ADD COLUMN IF NOT EXISTS carencia_dias INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS data_liberacao DATE,
    ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0,
    ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT clock_timestamp();

CREATE UNIQUE INDEX IF NOT EXISTS idx_aplicacoes_uuid_unique ON public.aplicacoes (uuid);
CREATE INDEX IF NOT EXISTS idx_aplicacoes_user_last_upd ON public.aplicacoes (user_id, last_updated DESC);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger tr
        JOIN pg_class cl ON cl.oid = tr.tgrelid
        JOIN pg_namespace ns ON ns.oid = cl.relnamespace
        WHERE ns.nspname = 'public'
          AND cl.relname = 'aplicacoes'
          AND tr.tgname = 'trg_agrogb_last_updated_aplicacoes'
    ) THEN
        CREATE TRIGGER trg_agrogb_last_updated_aplicacoes
        BEFORE INSERT OR UPDATE ON public.aplicacoes
        FOR EACH ROW EXECUTE FUNCTION public.agrogb_set_last_updated();
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'aplicacoes'
    ) THEN
        CREATE POLICY "Owner access aplicacoes"
        ON public.aplicacoes
        FOR ALL TO authenticated
        USING ((SELECT auth.uid()) = user_id)
        WITH CHECK ((SELECT auth.uid()) = user_id);
    END IF;
END $$;

DO $$
DECLARE
    tbl RECORD;
BEGIN
    FOR tbl IN
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
          AND table_type = 'BASE TABLE'
          AND table_name LIKE 'kb_%'
    LOOP
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl.table_name
        ) THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)',
                'Authenticated read ' || tbl.table_name,
                tbl.table_name
            );
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                 USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND UPPER(p.role::text) IN (''ADMIN'', ''AGRONOMO'')))
                 WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND UPPER(p.role::text) IN (''ADMIN'', ''AGRONOMO'')))',
                'Technical staff write ' || tbl.table_name,
                tbl.table_name
            );
        END IF;
    END LOOP;
END $$;

DO $$
DECLARE
    t TEXT;
    has_user_id BOOLEAN;
    has_usuario_id BOOLEAN;
BEGIN
    FOREACH t IN ARRAY ARRAY['clientes', 'culturas', 'estoque', 'tarefas', 'v2_tarefas'] LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = t
        ) AND NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t
        ) THEN
            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = t AND column_name = 'user_id'
            ) INTO has_user_id;

            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' AND table_name = t AND column_name = 'usuario_id'
            ) INTO has_usuario_id;

            IF has_user_id THEN
                EXECUTE format(
                    'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                     USING ((SELECT auth.uid()) = user_id)
                     WITH CHECK ((SELECT auth.uid()) = user_id)',
                    'Owner access ' || t, t
                );
            ELSIF has_usuario_id THEN
                EXECUTE format(
                    'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                     USING ((SELECT auth.uid()) = usuario_id)
                     WITH CHECK ((SELECT auth.uid()) = usuario_id)',
                    'Owner access ' || t, t
                );
            END IF;
        END IF;
    END LOOP;
END $$;
