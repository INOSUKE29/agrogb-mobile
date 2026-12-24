-- =============================================================================
-- Migration: 20261224000001_unify_producer_role_rls.sql
-- Objetivo: Unificar papéis de produtor ('AGRICULTOR', 'CLIENTE', 'PRODUTOR')
--           e alinhar leitura do papel/organização com app_metadata (custom_access_token_hook)
--           nas 6 policies RLS legadas, de forma 100% idempotente (sem DROP POLICY).
-- Preserva: separação entre ADMIN / AGRONOMO / lado produtor e isolamento por organization_id.
-- =============================================================================

DO $$
DECLARE
    v_farms_pol TEXT := 'Farms - Tenant isolation (todas operações)';
    v_fields_pol TEXT := 'Fields - Tenant isolation (todas operações)';
    v_plantings_pol TEXT := 'Plantings - Tenant isolation (todas operações)';
    v_products_pol TEXT := 'Products - Escrita (ADMIN ou AGRICULTOR + tenant via owner/crea';
    v_recs_pol TEXT := 'Recommendations - Leitura (ADMIN/AGRONOMO/AGRICULTOR + tenant)';
    v_visits_pol TEXT := 'Technical Visits - Leitura (ADMIN/AGRONOMO/AGRICULTOR/CLIENTE +';
BEGIN
    -- 1. farms (ALL: ADMIN, AGRONOMO, ou lado produtor)
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'farms' AND policyname = v_farms_pol
    ) THEN
        EXECUTE format($sql$
            ALTER POLICY %I ON public.farms
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.profiles p
                    WHERE p.id = farms.owner_id
                      AND p.organization_id = COALESCE(
                          NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                          NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                          (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                      )
                )
                AND UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.profiles p
                    WHERE p.id = farms.owner_id
                      AND p.organization_id = COALESCE(
                          NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                          NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                          (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                      )
                )
                AND UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
            )
        $sql$, v_farms_pol);
    END IF;

    -- 2. fields (ALL: ADMIN, AGRONOMO, ou lado produtor)
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'fields' AND policyname = v_fields_pol
    ) THEN
        EXECUTE format($sql$
            ALTER POLICY %I ON public.fields
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.farms f
                    JOIN public.profiles p ON p.id = f.owner_id
                    WHERE f.id = fields.farm_id
                      AND p.organization_id = COALESCE(
                          NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                          NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                          (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                      )
                )
                AND UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.farms f
                    JOIN public.profiles p ON p.id = f.owner_id
                    WHERE f.id = fields.farm_id
                      AND p.organization_id = COALESCE(
                          NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                          NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                          (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                      )
                )
                AND UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
            )
        $sql$, v_fields_pol);
    END IF;

    -- 3. plantings (ALL: ADMIN, AGRONOMO, ou lado produtor)
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'plantings' AND policyname = v_plantings_pol
    ) THEN
        EXECUTE format($sql$
            ALTER POLICY %I ON public.plantings
            TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.fields fi
                    JOIN public.farms f ON f.id = fi.farm_id
                    JOIN public.profiles p ON p.id = f.owner_id
                    WHERE fi.id = plantings.field_id
                      AND p.organization_id = COALESCE(
                          NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                          NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                          (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                      )
                )
                AND UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.fields fi
                    JOIN public.farms f ON f.id = fi.farm_id
                    JOIN public.profiles p ON p.id = f.owner_id
                    WHERE fi.id = plantings.field_id
                      AND p.organization_id = COALESCE(
                          NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                          NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                          (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                      )
                )
                AND UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
            )
        $sql$, v_plantings_pol);
    END IF;

    -- 4. products Escrita (ALL: ADMIN ou lado produtor — AGRONOMO continua bloqueado para escrita)
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'products' AND policyname = v_products_pol
    ) THEN
        EXECUTE format($sql$
            ALTER POLICY %I ON public.products
            TO authenticated
            USING (
                UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
                AND (
                    EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = products.owner_id
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                    OR EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = products.created_by
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                    OR EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = products.updated_by
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                )
            )
            WITH CHECK (
                UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
                AND (
                    EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = products.owner_id
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                    OR EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = products.created_by
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                    OR EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = products.updated_by
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                )
            )
        $sql$, v_products_pol);
    END IF;

    -- 5. recommendations Leitura (SELECT: ADMIN, AGRONOMO, ou lado produtor)
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'recommendations' AND policyname = v_recs_pol
    ) THEN
        EXECUTE format($sql$
            ALTER POLICY %I ON public.recommendations
            TO authenticated
            USING (
                UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
                AND (
                    EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = recommendations.client_id
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                    OR EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = recommendations.agronomist_id
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                    OR EXISTS (
                        SELECT 1 FROM public.farms f
                        JOIN public.profiles p ON p.id = f.owner_id
                        WHERE f.id = recommendations.farm_id
                          AND p.organization_id = COALESCE(
                              NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                              NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                              (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                          )
                    )
                )
            )
        $sql$, v_recs_pol);
    END IF;

    -- 6. technical_visits Leitura (SELECT: ADMIN, AGRONOMO, ou lado produtor)
    IF EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'technical_visits' AND policyname = v_visits_pol
    ) THEN
        EXECUTE format($sql$
            ALTER POLICY %I ON public.technical_visits
            TO authenticated
            USING (
                UPPER(COALESCE(
                    NULLIF(public.jwt_role(), ''),
                    NULLIF((SELECT auth.jwt())->>'user_role', ''),
                    (SELECT me.role FROM public.profiles me WHERE me.id = (SELECT auth.uid())),
                    ''
                )) = ANY (ARRAY['ADMIN'::text, 'AGRONOMO'::text, 'AGRICULTOR'::text, 'CLIENTE'::text, 'PRODUTOR'::text])
                AND (
                    organization_id = COALESCE(
                        NULLIF(((SELECT auth.jwt())->'app_metadata'->>'organization_id'), '')::uuid,
                        NULLIF(((SELECT auth.jwt())->>'organization_id'), '')::uuid,
                        (SELECT me.organization_id FROM public.profiles me WHERE me.id = (SELECT auth.uid()))
                    )
                    OR client_id = (SELECT auth.uid())
                    OR agronomist_id = (SELECT auth.uid())
                )
            )
        $sql$, v_visits_pol);
    END IF;
END $$;
