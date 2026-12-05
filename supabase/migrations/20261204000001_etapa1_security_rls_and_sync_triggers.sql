-- ==============================================================================
-- AGROGB — ETAPA 1: BLINDAGEM RLS + TRIGGERS SERVER-AUTHORITATIVE + ÍNDICES SYNC
-- Aplicada no projeto Supabase uklygrvibmiknwarzqap via MCP (100% aditiva).
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.agrogb_set_last_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.last_updated := clock_timestamp();
    RETURN NEW;
END;
$$;

ALTER FUNCTION public.is_admin() SET search_path = public;

DO $$
DECLARE
    tbl RECORD;
    trig_name TEXT;
BEGIN
    FOR tbl IN
        SELECT c.table_name
        FROM information_schema.columns c
        JOIN information_schema.tables t
          ON t.table_schema = c.table_schema
         AND t.table_name = c.table_name
        WHERE c.table_schema = 'public'
          AND t.table_type = 'BASE TABLE'
          AND c.column_name = 'last_updated'
          AND c.data_type IN ('timestamp with time zone', 'timestamp without time zone')
    LOOP
        trig_name := 'trg_agrogb_last_updated_' || tbl.table_name;
        IF NOT EXISTS (
            SELECT 1 FROM pg_trigger tr
            JOIN pg_class cl ON cl.oid = tr.tgrelid
            JOIN pg_namespace ns ON ns.oid = cl.relnamespace
            WHERE ns.nspname = 'public'
              AND cl.relname = tbl.table_name
              AND tr.tgname = trig_name
        ) THEN
            EXECUTE format(
                'CREATE TRIGGER %I BEFORE INSERT OR UPDATE ON public.%I
                 FOR EACH ROW EXECUTE FUNCTION public.agrogb_set_last_updated()',
                trig_name,
                tbl.table_name
            );
        END IF;
    END LOOP;
END $$;

DO $$
DECLARE
    tbl RECORD;
    idx_name TEXT;
BEGIN
    FOR tbl IN
        SELECT c1.table_name
        FROM information_schema.columns c1
        JOIN information_schema.columns c2
          ON c1.table_schema = c2.table_schema AND c1.table_name = c2.table_name
        JOIN information_schema.tables t
          ON t.table_schema = c1.table_schema AND t.table_name = c1.table_name
        WHERE c1.table_schema = 'public' AND t.table_type = 'BASE TABLE'
          AND c1.column_name = 'user_id' AND c2.column_name = 'last_updated'
    LOOP
        idx_name := left('idx_' || tbl.table_name || '_user_last_upd', 63);
        EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (user_id, last_updated DESC)', idx_name, tbl.table_name);
    END LOOP;

    FOR tbl IN
        SELECT c1.table_name
        FROM information_schema.columns c1
        JOIN information_schema.columns c2
          ON c1.table_schema = c2.table_schema AND c1.table_name = c2.table_name
        JOIN information_schema.tables t
          ON t.table_schema = c1.table_schema AND t.table_name = c1.table_name
        WHERE c1.table_schema = 'public' AND t.table_type = 'BASE TABLE'
          AND c1.column_name = 'usuario_id' AND c2.column_name = 'last_updated'
    LOOP
        idx_name := left('idx_' || tbl.table_name || '_usuario_last_upd', 63);
        EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (usuario_id, last_updated DESC)', idx_name, tbl.table_name);
    END LOOP;

    FOR tbl IN
        SELECT c1.table_name
        FROM information_schema.columns c1
        JOIN information_schema.columns c2
          ON c1.table_schema = c2.table_schema AND c1.table_name = c2.table_name
        JOIN information_schema.tables t
          ON t.table_schema = c1.table_schema AND t.table_name = c1.table_name
        WHERE c1.table_schema = 'public' AND t.table_type = 'BASE TABLE'
          AND c1.column_name = 'organization_id' AND c2.column_name = 'last_updated'
    LOOP
        idx_name := left('idx_' || tbl.table_name || '_org_last_upd', 63);
        EXECUTE format('CREATE INDEX IF NOT EXISTS %I ON public.%I (organization_id, last_updated DESC)', idx_name, tbl.table_name);
    END LOOP;
END $$;

DO $$
DECLARE
    t TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['roles', 'permissions', 'role_permissions'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t) THEN
            EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)', 'Authenticated read ' || t, t);
        END IF;
    END LOOP;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'user_roles') THEN
        CREATE POLICY "Own user read user_roles" ON public.user_roles
        FOR SELECT TO authenticated
        USING ((SELECT auth.uid()) = user_id);
    END IF;

    FOREACH t IN ARRAY ARRAY['v2_culturas', 'v2_fichas_tecnicas', 'v2_notifications'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t) THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                 USING ((SELECT auth.uid()) = user_id)
                 WITH CHECK ((SELECT auth.uid()) = user_id)',
                'Owner access ' || t, t
            );
        END IF;
    END LOOP;

    FOREACH t IN ARRAY ARRAY['v2_talhoes', 'v2_plantios'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t) THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                 USING ((SELECT auth.uid()) = user_id OR (SELECT auth.uid()) = usuario_id)
                 WITH CHECK ((SELECT auth.uid()) = user_id OR (SELECT auth.uid()) = usuario_id)',
                'Owner access ' || t, t
            );
        END IF;
    END LOOP;

    FOREACH t IN ARRAY ARRAY['v2_estoque_atual', 'v2_estoque_movimentacoes', 'v2_analise_solo', 'v2_fazendas', 'v2_recomendacoes_tecnicas'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t) THEN
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                 USING ((SELECT auth.uid()) = usuario_id)
                 WITH CHECK ((SELECT auth.uid()) = usuario_id)',
                'Owner access ' || t, t
            );
        END IF;
    END LOOP;

    IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'analises_laboratoriais') THEN
        CREATE POLICY "Agronomist and client access analises_laboratoriais"
        ON public.analises_laboratoriais
        FOR ALL TO authenticated
        USING ((SELECT auth.uid()) = agronomist_id OR (SELECT auth.uid()) = cliente_id)
        WITH CHECK ((SELECT auth.uid()) = agronomist_id OR (SELECT auth.uid()) = cliente_id);
    END IF;

    FOREACH t IN ARRAY ARRAY['biblioteca_pragas', 'biblioteca_doencas', 'biblioteca_deficiencias', 'biblioteca_compatibilidade', 'biblioteca_artigos'] LOOP
        IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = t) THEN
            EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO authenticated USING (true)', 'Authenticated read ' || t, t);
            EXECUTE format(
                'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                 USING (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND UPPER(p.role::text) IN (''ADMIN'', ''AGRONOMO'')))
                 WITH CHECK (EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = (SELECT auth.uid()) AND UPPER(p.role::text) IN (''ADMIN'', ''AGRONOMO'')))',
                'Technical staff write ' || t, t
            );
        END IF;
    END LOOP;
END $$;
