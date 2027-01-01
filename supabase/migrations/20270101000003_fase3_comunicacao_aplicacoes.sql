-- ==============================================================================
-- AGROGB - FASE 3: COMUNICAÇÃO (P0-3b APLICAÇÕES + RECIBO v2_notifications)
-- Data: 2027-01-01
-- 100% idempotente e não-destrutiva. NÃO aplicar em produção sem confirmação do Bruno.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. P0-3b: ALINHAMENTO DE public.aplicacoes (Mobile <-> Desktop)
--    Permite que a agrônoma veja aplicações reais e flags FORA DO PLANO
--    dos clientes vinculados ativos (zero dados financeiros / R$).
-- ------------------------------------------------------------------------------
ALTER TABLE public.aplicacoes
    ADD COLUMN IF NOT EXISTS recommendation_uuid TEXT;
ALTER TABLE public.aplicacoes
    ADD COLUMN IF NOT EXISTS fora_do_plano INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.aplicacoes
    ADD COLUMN IF NOT EXISTS notificado_agronomo INTEGER NOT NULL DEFAULT 0;
ALTER TABLE public.aplicacoes
    ADD COLUMN IF NOT EXISTS agronomist_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.aplicacoes
    ADD COLUMN IF NOT EXISTS cultura TEXT;
ALTER TABLE public.aplicacoes
    ADD COLUMN IF NOT EXISTS talhao_nome TEXT;

-- Torna colunas legadas anuláveis para não bloquear sincronização offline-first do Mobile
DO $$
BEGIN
    BEGIN
        ALTER TABLE public.aplicacoes ALTER COLUMN cultura_id DROP NOT NULL;
    EXCEPTION WHEN undefined_column THEN
        NULL;
    END;

    BEGIN
        ALTER TABLE public.aplicacoes ALTER COLUMN produto DROP NOT NULL;
    EXCEPTION WHEN undefined_column THEN
        NULL;
    END;
END
$$;

CREATE INDEX IF NOT EXISTS idx_aplicacoes_user_id
    ON public.aplicacoes(user_id)
    WHERE user_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_aplicacoes_agronomist_id
    ON public.aplicacoes(agronomist_id)
    WHERE agronomist_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_aplicacoes_recommendation_uuid
    ON public.aplicacoes(recommendation_uuid)
    WHERE recommendation_uuid IS NOT NULL;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'aplicacoes'
          AND policyname = 'Agronomist can view linked client aplicacoes'
    ) THEN
        CREATE POLICY "Agronomist can view linked client aplicacoes"
            ON public.aplicacoes
            FOR SELECT
            TO authenticated
            USING (
                agronomist_id = auth.uid()
                OR EXISTS (
                    SELECT 1 FROM public.agronomist_client_links l
                    WHERE l.agronomist_id = auth.uid()
                      AND l.client_id = aplicacoes.user_id
                      AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                )
            );
    END IF;
END
$$;

-- ------------------------------------------------------------------------------
-- 2. v2_notifications: COLUNA last_updated + TRIGGER PARA RECIBO INCREMENTAL
--    Permite que o pull incremental do Mobile receba atualizações de leitura
--    (is_read / read_at) em tempo real e offline-first.
-- ------------------------------------------------------------------------------
ALTER TABLE public.v2_notifications
    ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT NOW();

UPDATE public.v2_notifications
SET last_updated = COALESCE(read_at, created_at, NOW())
WHERE last_updated IS NULL;

CREATE OR REPLACE FUNCTION public.agrogb_touch_v2_notifications_last_updated()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.last_updated = NOW();
    RETURN NEW;
END;
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'trg_v2_notifications_touch_last_updated'
    ) THEN
        CREATE TRIGGER trg_v2_notifications_touch_last_updated
            BEFORE UPDATE ON public.v2_notifications
            FOR EACH ROW
            EXECUTE FUNCTION public.agrogb_touch_v2_notifications_last_updated();
    END IF;
END
$$;
