-- =============================================================================
-- Migration: 20261224000003_matriz_permissoes_rls_isolation.sql
-- Rodada dedicada de correções da matriz de permissões (Achados #3 e #12)
--
-- 100% idempotente e SEM comandos destrutivos (sem DROP POLICY / DROP TRIGGER / DELETE).
-- Requer: public.is_admin(), public.current_user_is_producer(),
--         public.current_user_is_verified_agronomist(), public.can_access_client_as_agronomist(uuid).
-- =============================================================================

DO $$
BEGIN
    -- -------------------------------------------------------------------------
    -- 1. aplicacoes e descarte — fechar bypass OR das policies legadas
    -- -------------------------------------------------------------------------
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'aplicacoes' AND policyname = 'Owner access aplicacoes'
    ) THEN
        ALTER POLICY "Owner access aplicacoes" ON public.aplicacoes
        TO authenticated
        USING (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        )
        WITH CHECK (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'descarte' AND policyname = 'Own user access descarte'
    ) THEN
        ALTER POLICY "Own user access descarte" ON public.descarte
        TO authenticated
        USING (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        )
        WITH CHECK (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        );
    END IF;

    -- -------------------------------------------------------------------------
    -- 2. v2_clientes — sigilo comercial do produtor (agrônomo NÃO acessa)
    -- -------------------------------------------------------------------------
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_clientes' AND policyname = 'v2_clientes_owner_or_admin'
    ) THEN
        ALTER POLICY "v2_clientes_owner_or_admin" ON public.v2_clientes
        TO authenticated
        USING (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        )
        WITH CHECK (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        );
    END IF;

    -- -------------------------------------------------------------------------
    -- 3. v2_estoque_atual, v2_estoque_movimentacoes, v2_produtores, v2_sync_conflicts
    --    Exigir current_user_is_producer() no ramo do dono (preserva can_access_client_as_agronomist)
    -- -------------------------------------------------------------------------
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_estoque_atual'
          AND policyname = 'v2_estoque_atual_owner_agronomist_or_admin'
    ) THEN
        ALTER POLICY "v2_estoque_atual_owner_agronomist_or_admin" ON public.v2_estoque_atual
        TO authenticated
        USING (
            public.is_admin()
            OR (usuario_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(usuario_id)
        )
        WITH CHECK (
            public.is_admin()
            OR (usuario_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(usuario_id)
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_estoque_movimentacoes'
          AND policyname = 'v2_estoque_movimentacoes_owner_agronomist_or_admin'
    ) THEN
        ALTER POLICY "v2_estoque_movimentacoes_owner_agronomist_or_admin" ON public.v2_estoque_movimentacoes
        TO authenticated
        USING (
            public.is_admin()
            OR (usuario_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(usuario_id)
        )
        WITH CHECK (
            public.is_admin()
            OR (usuario_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(usuario_id)
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtores'
          AND policyname = 'v2_produtores_owner_agronomist_or_admin'
    ) THEN
        ALTER POLICY "v2_produtores_owner_agronomist_or_admin" ON public.v2_produtores
        TO authenticated
        USING (
            public.is_admin()
            OR (usuario_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(usuario_id)
        )
        WITH CHECK (
            public.is_admin()
            OR (usuario_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(usuario_id)
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_sync_conflicts'
          AND policyname = 'v2_sync_conflicts_owner_agronomist_or_admin'
    ) THEN
        ALTER POLICY "v2_sync_conflicts_owner_agronomist_or_admin" ON public.v2_sync_conflicts
        TO authenticated
        USING (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(user_id)
        )
        WITH CHECK (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(user_id)
        );
    END IF;

    -- -------------------------------------------------------------------------
    -- 4. receitas_adubacao, receita_insumos e analises_laboratoriais
    --    Separar estritamente lado AGRONOMO (active_mode='AGRONOMO') e lado PRODUTOR (active_mode='PRODUTOR')
    -- -------------------------------------------------------------------------
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'receitas_adubacao'
          AND policyname = 'Receitas Adubacao - Agronomo e Admin'
    ) THEN
        ALTER POLICY "Receitas Adubacao - Agronomo e Admin" ON public.receitas_adubacao
        TO authenticated
        USING (
            public.is_admin()
            OR (agronomist_id = (SELECT auth.uid()) AND public.current_user_is_verified_agronomist())
        )
        WITH CHECK (
            public.is_admin()
            OR (agronomist_id = (SELECT auth.uid()) AND public.current_user_is_verified_agronomist())
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'receitas_adubacao'
          AND policyname = 'Receitas Adubacao - Cliente Leitura'
    ) THEN
        ALTER POLICY "Receitas Adubacao - Cliente Leitura" ON public.receitas_adubacao
        TO authenticated
        USING (
            cliente_id = (SELECT auth.uid()) AND public.current_user_is_producer()
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'receitas_adubacao'
          AND policyname = 'Receitas Adubacao - Cliente Update'
    ) THEN
        ALTER POLICY "Receitas Adubacao - Cliente Update" ON public.receitas_adubacao
        TO authenticated
        USING (
            cliente_id = (SELECT auth.uid()) AND public.current_user_is_producer()
        )
        WITH CHECK (
            cliente_id = (SELECT auth.uid()) AND public.current_user_is_producer()
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'receita_insumos'
          AND policyname = 'Receita Insumos - Agronomo e Admin'
    ) THEN
        ALTER POLICY "Receita Insumos - Agronomo e Admin" ON public.receita_insumos
        TO authenticated
        USING (
            EXISTS (
                SELECT 1 FROM public.receitas_adubacao r
                WHERE r.id = receita_insumos.receita_id
                  AND (
                      public.is_admin()
                      OR (r.agronomist_id = (SELECT auth.uid()) AND public.current_user_is_verified_agronomist())
                  )
            )
        )
        WITH CHECK (
            EXISTS (
                SELECT 1 FROM public.receitas_adubacao r
                WHERE r.id = receita_insumos.receita_id
                  AND (
                      public.is_admin()
                      OR (r.agronomist_id = (SELECT auth.uid()) AND public.current_user_is_verified_agronomist())
                  )
            )
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'receita_insumos'
          AND policyname = 'Receita Insumos - Cliente Leitura'
    ) THEN
        ALTER POLICY "Receita Insumos - Cliente Leitura" ON public.receita_insumos
        TO authenticated
        USING (
            EXISTS (
                SELECT 1 FROM public.receitas_adubacao r
                WHERE r.id = receita_insumos.receita_id
                  AND r.cliente_id = (SELECT auth.uid())
                  AND public.current_user_is_producer()
            )
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'analises_laboratoriais'
          AND policyname = 'Agronomist and client access analises_laboratoriais'
    ) THEN
        ALTER POLICY "Agronomist and client access analises_laboratoriais" ON public.analises_laboratoriais
        TO authenticated
        USING (
            public.is_admin()
            OR (agronomist_id = (SELECT auth.uid()) AND public.current_user_is_verified_agronomist())
            OR (cliente_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        )
        WITH CHECK (
            public.is_admin()
            OR (agronomist_id = (SELECT auth.uid()) AND public.current_user_is_verified_agronomist())
            OR (cliente_id = (SELECT auth.uid()) AND public.current_user_is_producer())
        );
    END IF;

    -- -------------------------------------------------------------------------
    -- 5. Achado #12 — v2_monitoramentos e v2_monitoramentos_midia:
    --    Liberar leitura/acesso para agrônomo vinculado (modo AGRONOMO) e isolar modo do dono
    -- -------------------------------------------------------------------------
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_monitoramentos'
          AND policyname = 'Own user access v2_monitoramentos'
    ) THEN
        ALTER POLICY "Own user access v2_monitoramentos" ON public.v2_monitoramentos
        TO authenticated
        USING (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(user_id)
        )
        WITH CHECK (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(user_id)
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_monitoramentos_midia'
          AND policyname = 'Own user access v2_monitoramentos_midia'
    ) THEN
        ALTER POLICY "Own user access v2_monitoramentos_midia" ON public.v2_monitoramentos_midia
        TO authenticated
        USING (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(user_id)
        )
        WITH CHECK (
            public.is_admin()
            OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
            OR public.can_access_client_as_agronomist(user_id)
        );
    END IF;
END $$;
