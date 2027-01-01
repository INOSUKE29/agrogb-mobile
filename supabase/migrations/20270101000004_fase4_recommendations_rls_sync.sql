-- ==============================================================================
-- AGROGB - FASE 4: PLANO NO DESKTOP + VISÃO NO MOBILE (RLS + SYNC BIDIRECIONAL)
-- Data: 2027-01-01
-- 100% idempotente e não-destrutiva. NÃO aplicar em produção sem confirmação do Bruno.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. Permite prescrição mesmo quando produtor recém-vinculado ainda não tem farm_id
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    BEGIN
        ALTER TABLE public.recommendations ALTER COLUMN farm_id DROP NOT NULL;
    EXCEPTION WHEN undefined_column THEN
        NULL;
    END;
END
$$;

-- ------------------------------------------------------------------------------
-- 2. RLS em public.recommendations (produtor vê e responde; agrônomo vinculado gerencia)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'recommendations'
          AND policyname = 'Producer can read own recommendations'
    ) THEN
        CREATE POLICY "Producer can read own recommendations"
            ON public.recommendations
            FOR SELECT
            TO authenticated
            USING (client_id = auth.uid());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'recommendations'
          AND policyname = 'Producer can respond to own recommendations'
    ) THEN
        CREATE POLICY "Producer can respond to own recommendations"
            ON public.recommendations
            FOR UPDATE
            TO authenticated
            USING (client_id = auth.uid())
            WITH CHECK (client_id = auth.uid());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'recommendations'
          AND policyname = 'Linked agronomist can manage client recommendations'
    ) THEN
        CREATE POLICY "Linked agronomist can manage client recommendations"
            ON public.recommendations
            FOR ALL
            TO authenticated
            USING (
                agronomist_id = auth.uid()
                AND (
                    client_id = auth.uid()
                    OR EXISTS (
                        SELECT 1 FROM public.agronomist_client_links l
                        WHERE l.agronomist_id = auth.uid()
                          AND l.client_id = recommendations.client_id
                          AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                    )
                )
            )
            WITH CHECK (
                agronomist_id = auth.uid()
                AND (
                    client_id = auth.uid()
                    OR EXISTS (
                        SELECT 1 FROM public.agronomist_client_links l
                        WHERE l.agronomist_id = auth.uid()
                          AND l.client_id = recommendations.client_id
                          AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                    )
                )
            );
    END IF;
END
$$;

-- ------------------------------------------------------------------------------
-- 3. RLS compatível em public.receitas_adubacao e public.receita_insumos
--    (garante leitura/resposta do produtor e gestão do agrônomo autor, inclusive SELF)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'receitas_adubacao'
          AND policyname = 'Linked agronomist can manage own receitas_adubacao'
    ) THEN
        CREATE POLICY "Linked agronomist can manage own receitas_adubacao"
            ON public.receitas_adubacao
            FOR ALL
            TO authenticated
            USING (agronomist_id = auth.uid())
            WITH CHECK (agronomist_id = auth.uid());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'receitas_adubacao'
          AND policyname = 'Producer can read own receitas_adubacao'
    ) THEN
        CREATE POLICY "Producer can read own receitas_adubacao"
            ON public.receitas_adubacao
            FOR SELECT
            TO authenticated
            USING (cliente_id = auth.uid());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'receitas_adubacao'
          AND policyname = 'Producer can update own receitas_adubacao'
    ) THEN
        CREATE POLICY "Producer can update own receitas_adubacao"
            ON public.receitas_adubacao
            FOR UPDATE
            TO authenticated
            USING (cliente_id = auth.uid())
            WITH CHECK (cliente_id = auth.uid());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'receita_insumos'
          AND policyname = 'Linked agronomist can manage own receita_insumos'
    ) THEN
        CREATE POLICY "Linked agronomist can manage own receita_insumos"
            ON public.receita_insumos
            FOR ALL
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.receitas_adubacao r
                    WHERE r.id = receita_insumos.receita_id
                      AND r.agronomist_id = auth.uid()
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.receitas_adubacao r
                    WHERE r.id = receita_insumos.receita_id
                      AND r.agronomist_id = auth.uid()
                )
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'receita_insumos'
          AND policyname = 'Producer can read own receita_insumos'
    ) THEN
        CREATE POLICY "Producer can read own receita_insumos"
            ON public.receita_insumos
            FOR SELECT
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.receitas_adubacao r
                    WHERE r.id = receita_insumos.receita_id
                      AND r.cliente_id = auth.uid()
                )
            );
    END IF;
END
$$;
