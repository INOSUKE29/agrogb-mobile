-- ==============================================================================
-- AGROGB - FASE 2: PAINEL + KIT DE VISITA (CADERNO COM FOTO + VISITAS)
-- Data: 2027-01-01
-- 100% idempotente. NÃO aplicar em produção sem confirmação explícita do Bruno.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. CADERNO DE VISITA PRIVADO POR FAZENDA / TALHÃO (com foto, tag e GPS)
-- ------------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.caderno_notas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid TEXT UNIQUE NOT NULL,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    agronomist_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    client_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    farm_id UUID REFERENCES public.farms(id) ON DELETE SET NULL,
    field_id UUID REFERENCES public.fields(id) ON DELETE SET NULL,
    talhao_nome TEXT,
    observacao TEXT NOT NULL,
    foto_uri TEXT,
    praga_doenca_tag TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    data TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    is_deleted INTEGER NOT NULL DEFAULT 0,
    sync_status INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_caderno_notas_client_id
    ON public.caderno_notas(client_id)
    WHERE client_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_caderno_notas_agronomist_id
    ON public.caderno_notas(agronomist_id)
    WHERE agronomist_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_caderno_notas_user_id
    ON public.caderno_notas(user_id)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_caderno_notas_data
    ON public.caderno_notas(data DESC);

ALTER TABLE public.caderno_notas ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    -- Leitura privada: dono, autor agrônomo, produtor da nota ou agrônomo vinculado ATIVO
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'caderno_notas'
          AND policyname = 'Private read caderno_notas'
    ) THEN
        CREATE POLICY "Private read caderno_notas"
            ON public.caderno_notas
            FOR SELECT
            TO authenticated
            USING (
                user_id = auth.uid()
                OR client_id = auth.uid()
                OR agronomist_id = auth.uid()
                OR EXISTS (
                    SELECT 1 FROM public.agronomist_client_links l
                    WHERE l.agronomist_id = auth.uid()
                      AND (l.client_id = caderno_notas.client_id OR l.client_id = caderno_notas.user_id)
                      AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                )
            );
    END IF;

    -- Inserção: próprio produtor ou agrônomo com vínculo ATIVO ao cliente
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'caderno_notas'
          AND policyname = 'Private insert caderno_notas'
    ) THEN
        CREATE POLICY "Private insert caderno_notas"
            ON public.caderno_notas
            FOR INSERT
            TO authenticated
            WITH CHECK (
                user_id = auth.uid()
                OR (
                    agronomist_id = auth.uid()
                    AND (
                        client_id IS NULL
                        OR client_id = auth.uid()
                        OR EXISTS (
                            SELECT 1 FROM public.agronomist_client_links l
                            WHERE l.agronomist_id = auth.uid()
                              AND l.client_id = caderno_notas.client_id
                              AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                        )
                    )
                )
            );
    END IF;

    -- Atualização / exclusão lógica: somente autor ou dono
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'caderno_notas'
          AND policyname = 'Private update caderno_notas'
    ) THEN
        CREATE POLICY "Private update caderno_notas"
            ON public.caderno_notas
            FOR UPDATE
            TO authenticated
            USING (user_id = auth.uid() OR agronomist_id = auth.uid())
            WITH CHECK (user_id = auth.uid() OR agronomist_id = auth.uid());
    END IF;
END
$$;

-- ------------------------------------------------------------------------------
-- 2. ALINHAMENTO DE technical_visits (Mobile <-> Desktop)
-- ------------------------------------------------------------------------------
ALTER TABLE public.technical_visits
    ADD COLUMN IF NOT EXISTS uuid TEXT;
ALTER TABLE public.technical_visits
    ADD COLUMN IF NOT EXISTS visit_time TEXT;
ALTER TABLE public.technical_visits
    ADD COLUMN IF NOT EXISTS client_name TEXT;
ALTER TABLE public.technical_visits
    ADD COLUMN IF NOT EXISTS farm_name TEXT;
ALTER TABLE public.technical_visits
    ADD COLUMN IF NOT EXISTS notes TEXT;
ALTER TABLE public.technical_visits
    ADD COLUMN IF NOT EXISTS is_deleted INTEGER NOT NULL DEFAULT 0;

CREATE UNIQUE INDEX IF NOT EXISTS idx_technical_visits_uuid
    ON public.technical_visits(uuid)
    WHERE uuid IS NOT NULL;
