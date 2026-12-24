-- =============================================================================
-- Migration: 20261224000002_fatia5_kb_rls_unique_scientific_name.sql
-- Fatia 5 do Validador / Pré-Seed da Biblioteca Global AgroGB (escopo Item 1)
--
-- 100% idempotente e SEM comandos destrutivos (sem DROP POLICY / DROP TRIGGER / DELETE).
-- Nota (adendo ao vivo 23/12/2026): produção já possui 136/136 tabelas em public
-- com RLS ativo; este ENABLE RLS elimina o drift nas migrations do Git para que
-- bancos novos reproduzam o mesmo estado seguro.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Garantir RLS habilitado em todas as 27 tabelas kb_*, v2_produtos e global_library_submissions
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tbl TEXT;
    v_tables TEXT[] := ARRAY[
        'kb_analysis_templates',
        'kb_articles',
        'kb_combinations',
        'kb_crop_varieties',
        'kb_crops',
        'kb_decisions',
        'kb_deficiencies',
        'kb_diseases',
        'kb_experiences',
        'kb_favorites',
        'kb_fertigation_protocols',
        'kb_foliar_protocols',
        'kb_images',
        'kb_indicators',
        'kb_item_tags',
        'kb_nutrients',
        'kb_outcomes',
        'kb_pests',
        'kb_phenological_phases',
        'kb_product_nutrients',
        'kb_products',
        'kb_protocol_steps',
        'kb_protocols',
        'kb_recipes',
        'kb_relationships',
        'kb_symptoms',
        'kb_tags',
        'v2_produtos',
        'global_library_submissions'
    ];
BEGIN
    FOREACH v_tbl IN ARRAY v_tables LOOP
        IF to_regclass(format('public.%I', v_tbl)) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', v_tbl);
        END IF;
    END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 2. GRANT EXECUTE em can_read_kb (revogado de PUBLIC em 28_agrogb_security_fixes)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF to_regprocedure('public.can_read_kb(public.kb_scope,uuid)') IS NOT NULL THEN
        GRANT EXECUTE ON FUNCTION public.can_read_kb(public.kb_scope, uuid) TO authenticated, service_role;
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Colunas faltantes (scientific_name em kb_crops + metadados oficiais em kb_products)
-- -----------------------------------------------------------------------------
ALTER TABLE public.kb_crops
    ADD COLUMN IF NOT EXISTS scientific_name TEXT;

ALTER TABLE public.kb_products
    ADD COLUMN IF NOT EXISTS nr_registro TEXT,
    ADD COLUMN IF NOT EXISTS principio_ativo TEXT,
    ADD COLUMN IF NOT EXISTS status_verificacao TEXT DEFAULT 'PENDENTE',
    ADD COLUMN IF NOT EXISTS fonte TEXT,
    ADD COLUMN IF NOT EXISTS atualizado_em TIMESTAMPTZ DEFAULT NOW();

-- -----------------------------------------------------------------------------
-- 4. Índices UNIQUE naturais para permitir ON CONFLICT idempotente na Fatia 8 (seed)
-- -----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_crops_global_name_unique
    ON public.kb_crops (LOWER(TRIM(name)))
    WHERE scope = 'GLOBAL';

CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_crop_varieties_crop_name_unique
    ON public.kb_crop_varieties (crop_id, LOWER(TRIM(name)));

CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_pests_global_common_name_unique
    ON public.kb_pests (LOWER(TRIM(common_name)))
    WHERE scope = 'GLOBAL';

CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_diseases_global_name_unique
    ON public.kb_diseases (LOWER(TRIM(name)))
    WHERE scope = 'GLOBAL';

CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_deficiencies_global_name_unique
    ON public.kb_deficiencies (LOWER(TRIM(name)))
    WHERE scope = 'GLOBAL';

CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_products_global_name_unique
    ON public.kb_products (LOWER(TRIM(name)))
    WHERE scope = 'GLOBAL';

CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_products_global_nr_registro_unique
    ON public.kb_products (LOWER(TRIM(nr_registro)))
    WHERE scope = 'GLOBAL'
      AND nr_registro IS NOT NULL
      AND TRIM(nr_registro) <> '';

-- -----------------------------------------------------------------------------
-- 5. Endurecimento RLS idempotente nas tabelas kb_*
--    - Tabelas com scope: leitura via can_read_kb(scope, owner_id); escrita GLOBAL só is_admin()
--    - Tabelas globais/filhas sem scope: escrita só is_admin()
--    - kb_favorites: leitura e escrita apenas pelo próprio dono (ou admin)
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tbl TEXT;
    v_scoped_tables TEXT[] := ARRAY[
        'kb_analysis_templates',
        'kb_articles',
        'kb_combinations',
        'kb_crops',
        'kb_decisions',
        'kb_deficiencies',
        'kb_diseases',
        'kb_experiences',
        'kb_fertigation_protocols',
        'kb_foliar_protocols',
        'kb_images',
        'kb_indicators',
        'kb_outcomes',
        'kb_pests',
        'kb_products',
        'kb_protocols',
        'kb_recipes',
        'kb_symptoms'
    ];
    v_admin_only_tables TEXT[] := ARRAY[
        'kb_crop_varieties',
        'kb_nutrients',
        'kb_product_nutrients',
        'kb_relationships',
        'kb_protocol_steps',
        'kb_tags',
        'kb_item_tags',
        'kb_phenological_phases'
    ];
    v_read_pol TEXT;
    v_write_pol TEXT;
BEGIN
    FOREACH v_tbl IN ARRAY v_scoped_tables LOOP
        v_read_pol := 'Authenticated read ' || v_tbl;
        v_write_pol := 'Technical staff write ' || v_tbl;

        IF EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = v_tbl AND policyname = v_read_pol
        ) THEN
            EXECUTE format($sql$
                ALTER POLICY %I ON public.%I
                TO authenticated
                USING (public.can_read_kb(scope, owner_id))
            $sql$, v_read_pol, v_tbl);
        END IF;

        IF EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = v_tbl AND policyname = v_write_pol
        ) THEN
            EXECUTE format($sql$
                ALTER POLICY %I ON public.%I
                TO authenticated
                USING (
                    public.is_admin()
                    OR (scope IN ('AGRONOMO', 'EMPRESA') AND owner_id = (SELECT auth.uid()))
                )
                WITH CHECK (
                    public.is_admin()
                    OR (
                        scope IN ('AGRONOMO', 'EMPRESA')
                        AND owner_id = (SELECT auth.uid())
                        AND EXISTS (
                            SELECT 1 FROM public.profiles p
                            WHERE p.id = (SELECT auth.uid())
                              AND p.is_agronomist = TRUE
                              AND p.crea_status IN ('SELF_DECLARED', 'VERIFIED')
                        )
                    )
                )
            $sql$, v_write_pol, v_tbl);
        END IF;
    END LOOP;

    FOREACH v_tbl IN ARRAY v_admin_only_tables LOOP
        v_write_pol := 'Technical staff write ' || v_tbl;
        IF EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public' AND tablename = v_tbl AND policyname = v_write_pol
        ) THEN
            EXECUTE format($sql$
                ALTER POLICY %I ON public.%I
                TO authenticated
                USING (public.is_admin())
                WITH CHECK (public.is_admin())
            $sql$, v_write_pol, v_tbl);
        END IF;
    END LOOP;

    -- kb_favorites: cada usuário lê e gerencia somente seus próprios favoritos
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'kb_favorites' AND policyname = 'Authenticated read kb_favorites'
    ) THEN
        ALTER POLICY "Authenticated read kb_favorites" ON public.kb_favorites
        TO authenticated
        USING (user_id = (SELECT auth.uid()) OR public.is_admin());
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'kb_favorites' AND policyname = 'Technical staff write kb_favorites'
    ) THEN
        ALTER POLICY "Technical staff write kb_favorites" ON public.kb_favorites
        TO authenticated
        USING (user_id = (SELECT auth.uid()) OR public.is_admin())
        WITH CHECK (user_id = (SELECT auth.uid()) OR public.is_admin());
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 6. Endurecimento RLS idempotente em v2_produtos (bloqueia is_global=true por não-admin)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtos'
          AND policyname = 'Usuários podem ver seus produtos e os globais'
    ) THEN
        ALTER POLICY "Usuários podem ver seus produtos e os globais" ON public.v2_produtos
        TO authenticated
        USING ((SELECT auth.uid()) = user_id OR COALESCE(is_global, FALSE) = TRUE OR public.is_admin());
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtos'
          AND policyname = 'Usuários podem criar produtos'
    ) THEN
        ALTER POLICY "Usuários podem criar produtos" ON public.v2_produtos
        TO authenticated
        WITH CHECK (
            public.is_admin()
            OR (
                (SELECT auth.uid()) = user_id
                AND COALESCE(is_global, FALSE) = FALSE
                AND COALESCE(status_aprovacao, 'LOCAL') IN ('LOCAL', 'PENDENTE_GLOBAL')
            )
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtos'
          AND policyname = 'Usuários podem atualizar seus próprios produtos locais'
    ) THEN
        ALTER POLICY "Usuários podem atualizar seus próprios produtos locais" ON public.v2_produtos
        TO authenticated
        USING (
            public.is_admin()
            OR ((SELECT auth.uid()) = user_id AND COALESCE(is_global, FALSE) = FALSE)
        )
        WITH CHECK (
            public.is_admin()
            OR (
                (SELECT auth.uid()) = user_id
                AND COALESCE(is_global, FALSE) = FALSE
                AND COALESCE(status_aprovacao, 'LOCAL') IN ('LOCAL', 'PENDENTE_GLOBAL')
            )
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtos'
          AND policyname = 'Usuários podem deletar seus próprios produtos locais'
    ) THEN
        ALTER POLICY "Usuários podem deletar seus próprios produtos locais" ON public.v2_produtos
        TO authenticated
        USING (
            public.is_admin()
            OR ((SELECT auth.uid()) = user_id AND COALESCE(is_global, FALSE) = FALSE)
        );
    END IF;

    -- Caso um banco novo criado a partir das migrations do Git também tenha as policies de 17_a:
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtos' AND policyname = 'Escrita_v2_produtos'
    ) THEN
        ALTER POLICY "Escrita_v2_produtos" ON public.v2_produtos
        TO authenticated
        WITH CHECK (
            public.is_admin()
            OR (
                (SELECT auth.uid()) = user_id
                AND COALESCE(is_global, FALSE) = FALSE
                AND COALESCE(status_aprovacao, 'LOCAL') IN ('LOCAL', 'PENDENTE_GLOBAL')
            )
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtos' AND policyname = 'Atualizacao_v2_produtos'
    ) THEN
        ALTER POLICY "Atualizacao_v2_produtos" ON public.v2_produtos
        TO authenticated
        USING (
            public.is_admin()
            OR ((SELECT auth.uid()) = user_id AND COALESCE(is_global, FALSE) = FALSE)
        )
        WITH CHECK (
            public.is_admin()
            OR (
                (SELECT auth.uid()) = user_id
                AND COALESCE(is_global, FALSE) = FALSE
                AND COALESCE(status_aprovacao, 'LOCAL') IN ('LOCAL', 'PENDENTE_GLOBAL')
            )
        );
    END IF;

    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'v2_produtos' AND policyname = 'Exclusao_v2_produtos'
    ) THEN
        ALTER POLICY "Exclusao_v2_produtos" ON public.v2_produtos
        TO authenticated
        USING (
            public.is_admin()
            OR ((SELECT auth.uid()) = user_id AND COALESCE(is_global, FALSE) = FALSE)
        );
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 7. Endurecimento RLS idempotente em global_library_submissions
--    - Fecha brecha residual "Atualizacao_Submissions" (dono não pode aprovar própria submissão)
--    - Cria policies seguras se a tabela estiver em default-deny (caso AgroGB-Teste/prod atual)
-- -----------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'global_library_submissions'
          AND policyname = 'Atualizacao_Submissions'
    ) THEN
        ALTER POLICY "Atualizacao_Submissions" ON public.global_library_submissions
        TO authenticated
        USING (public.is_admin())
        WITH CHECK (public.is_admin());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'global_library_submissions'
          AND policyname = 'global_library_submissions_select_own_or_admin'
    ) THEN
        CREATE POLICY global_library_submissions_select_own_or_admin
            ON public.global_library_submissions
            FOR SELECT TO authenticated
            USING (user_id = (SELECT auth.uid()) OR public.is_admin());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'global_library_submissions'
          AND policyname = 'global_library_submissions_insert_own'
    ) THEN
        CREATE POLICY global_library_submissions_insert_own
            ON public.global_library_submissions
            FOR INSERT TO authenticated
            WITH CHECK (
                user_id = (SELECT auth.uid())
                AND COALESCE(status, 'PENDENTE_GLOBAL') = 'PENDENTE_GLOBAL'
                AND reviewed_by IS NULL
                AND review_date IS NULL
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'global_library_submissions'
          AND policyname = 'global_library_submissions_admin_update'
    ) THEN
        CREATE POLICY global_library_submissions_admin_update
            ON public.global_library_submissions
            FOR UPDATE TO authenticated
            USING (public.is_admin())
            WITH CHECK (public.is_admin());
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'global_library_submissions'
          AND policyname = 'global_library_submissions_admin_delete'
    ) THEN
        CREATE POLICY global_library_submissions_admin_delete
            ON public.global_library_submissions
            FOR DELETE TO authenticated
            USING (public.is_admin());
    END IF;
END $$;
