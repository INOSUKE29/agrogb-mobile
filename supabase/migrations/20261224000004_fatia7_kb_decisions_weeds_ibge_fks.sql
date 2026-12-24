-- =============================================================================
-- Migration: 20261224000004_fatia7_kb_decisions_weeds_ibge_fks.sql
-- Fatia 7 — Implementação das decisões aprovadas da Fatia 4 (#1, #3, #6)
--            + índice UNIQUE idempotente em kb_relationships para seed (Fatia 8)
--
-- 100% idempotente e SEM comandos destrutivos (sem DROP POLICY / DROP TRIGGER / DELETE).
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Decisão #1: ligar v2_produtos (caderno local) -> kb_products (GLOBAL canônica)
-- -----------------------------------------------------------------------------
ALTER TABLE public.v2_produtos
    ADD COLUMN IF NOT EXISTS kb_product_id UUID REFERENCES public.kb_products(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_v2_produtos_kb_product_id
    ON public.v2_produtos (kb_product_id);

-- -----------------------------------------------------------------------------
-- 2. Decisão #3: tabela kb_weeds (+ RLS e índice UNIQUE), sem dados no seed inicial
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.kb_weeds (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    scope public.kb_scope NOT NULL DEFAULT 'GLOBAL',
    owner_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
    common_name TEXT NOT NULL,
    scientific_name TEXT,
    habit_type TEXT,
    competition_notes TEXT,
    control_methods TEXT,
    photos_urls TEXT[],
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.kb_weeds ENABLE ROW LEVEL SECURITY;

CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_weeds_global_common_name_unique
    ON public.kb_weeds (LOWER(TRIM(common_name)))
    WHERE scope = 'GLOBAL';

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'kb_weeds' AND policyname = 'Authenticated read kb_weeds'
    ) THEN
        CREATE POLICY "Authenticated read kb_weeds" ON public.kb_weeds
            FOR SELECT
            TO authenticated
            USING (public.can_read_kb(scope, owner_id));
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public' AND tablename = 'kb_weeds' AND policyname = 'Technical staff write kb_weeds'
    ) THEN
        CREATE POLICY "Technical staff write kb_weeds" ON public.kb_weeds
            FOR ALL
            TO authenticated
            USING (
                public.is_admin()
                OR (
                    scope IN ('AGRONOMO', 'EMPRESA')
                    AND owner_id = (SELECT auth.uid())
                    AND public.current_user_is_verified_agronomist()
                )
            )
            WITH CHECK (
                public.is_admin()
                OR (
                    scope IN ('AGRONOMO', 'EMPRESA')
                    AND owner_id = (SELECT auth.uid())
                    AND public.current_user_is_verified_agronomist()
                )
            );
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 3. Decisão #6: codigo_ibge CHAR(7) em propriedades/fazendas/profiles
-- -----------------------------------------------------------------------------
DO $$
DECLARE
    v_tbl TEXT;
    v_con TEXT;
BEGIN
    FOREACH v_tbl IN ARRAY ARRAY['farms', 'v2_fazendas', 'propriedades', 'profiles'] LOOP
        IF to_regclass(format('public.%I', v_tbl)) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS codigo_ibge CHAR(7);', v_tbl);
            v_con := v_tbl || '_codigo_ibge_format_chk';
            IF NOT EXISTS (
                SELECT 1 FROM pg_constraint
                WHERE conname = v_con AND conrelid = to_regclass(format('public.%I', v_tbl))
            ) THEN
                EXECUTE format(
                    'ALTER TABLE public.%I ADD CONSTRAINT %I CHECK (codigo_ibge IS NULL OR codigo_ibge ~ ''^[0-9]{7}$'');',
                    v_tbl, v_con
                );
            END IF;
            EXECUTE format(
                'CREATE INDEX IF NOT EXISTS %I ON public.%I (codigo_ibge);',
                'idx_' || v_tbl || '_codigo_ibge', v_tbl
            );
        END IF;
    END LOOP;
END $$;

-- -----------------------------------------------------------------------------
-- 4. Decisão #6: FKs em kb_outcomes (evitando FK polimórfica em problem_id)
-- -----------------------------------------------------------------------------
ALTER TABLE public.kb_outcomes
    ADD COLUMN IF NOT EXISTS problem_pest_id UUID REFERENCES public.kb_pests(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS problem_disease_id UUID REFERENCES public.kb_diseases(id) ON DELETE SET NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'kb_outcomes_treatment_id_fkey'
          AND conrelid = to_regclass('public.kb_outcomes')
    ) THEN
        ALTER TABLE public.kb_outcomes
            ADD CONSTRAINT kb_outcomes_treatment_id_fkey
            FOREIGN KEY (treatment_id) REFERENCES public.kb_products(id) ON DELETE SET NULL;
    END IF;
END $$;

-- -----------------------------------------------------------------------------
-- 5. Índice UNIQUE natural em kb_relationships para seed idempotente (Fatia 8)
-- -----------------------------------------------------------------------------
CREATE UNIQUE INDEX IF NOT EXISTS idx_kb_relationships_unique
    ON public.kb_relationships (source_entity, source_id, target_entity, target_id, relation_type);
