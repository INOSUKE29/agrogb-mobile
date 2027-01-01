-- ==============================================================================
-- AGROGB - FASE 1: BASE ALINHADA (MOBILE + DESKTOP)
-- Data: 2027-01-01
-- Decisão Bruno (01/01 ~09:45): recommendations x receitas_adubacao = DUAS TABELAS LIGADAS
-- 100% idempotente. NÃO aplicar em produção sem confirmação explícita do Bruno.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. VÍNCULO BIDIRECIONAL: recommendations (mobile) <-> receitas_adubacao (desktop)
-- ------------------------------------------------------------------------------
ALTER TABLE public.receitas_adubacao
    ADD COLUMN IF NOT EXISTS recommendation_id UUID REFERENCES public.recommendations(id) ON DELETE SET NULL;

ALTER TABLE public.recommendations
    ADD COLUMN IF NOT EXISTS receita_adubacao_id UUID REFERENCES public.receitas_adubacao(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_receitas_adubacao_recommendation_id
    ON public.receitas_adubacao(recommendation_id)
    WHERE recommendation_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_recommendations_receita_adubacao_id
    ON public.recommendations(receita_adubacao_id)
    WHERE receita_adubacao_id IS NOT NULL;

-- Helpers puros de conversão de status entre os dois contratos
CREATE OR REPLACE FUNCTION public.agrogb_map_receita_status_to_rec(p_status TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_norm TEXT := lower(trim(COALESCE(p_status, '')));
BEGIN
    IF v_norm IN ('concluida', 'aprovada', 'applied', 'approved') THEN
        RETURN 'APPLIED';
    ELSIF v_norm IN ('cancelada', 'rejeitada', 'cancelled') THEN
        RETURN 'CANCELLED';
    ELSE
        RETURN 'PENDING';
    END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.agrogb_map_rec_status_to_receita(p_status TEXT)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
    v_norm TEXT := upper(trim(COALESCE(p_status, '')));
BEGIN
    IF v_norm = 'APPLIED' THEN
        RETURN 'concluida';
    ELSIF v_norm = 'CANCELLED' THEN
        RETURN 'cancelada';
    ELSIF v_norm = 'DRAFT' THEN
        RETURN 'rascunho';
    ELSE
        RETURN 'enviada';
    END IF;
END;
$$;

-- Trigger: receitas_adubacao -> recommendations (com guarda contra loop)
CREATE OR REPLACE FUNCTION public.agrogb_sync_receita_to_recommendation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_rec_status TEXT;
BEGIN
    IF pg_trigger_depth() > 1 THEN
        RETURN NEW;
    END IF;

    IF NEW.recommendation_id IS NULL THEN
        RETURN NEW;
    END IF;

    v_rec_status := public.agrogb_map_receita_status_to_rec(NEW.status);

    UPDATE public.recommendations
    SET
        status = v_rec_status,
        notes = COALESCE(NEW.instrucoes, notes),
        receita_adubacao_id = COALESCE(receita_adubacao_id, NEW.id),
        last_updated = NOW()
    WHERE id = NEW.recommendation_id
      AND (
          status IS DISTINCT FROM v_rec_status
          OR receita_adubacao_id IS DISTINCT FROM NEW.id
      );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_receita_to_recommendation ON public.receitas_adubacao;
CREATE TRIGGER trg_sync_receita_to_recommendation
    AFTER INSERT OR UPDATE OF status, instrucoes, recommendation_id
    ON public.receitas_adubacao
    FOR EACH ROW
    EXECUTE FUNCTION public.agrogb_sync_receita_to_recommendation();

-- Trigger: recommendations -> receitas_adubacao (com guarda contra loop)
CREATE OR REPLACE FUNCTION public.agrogb_sync_recommendation_to_receita()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_receita_status TEXT;
BEGIN
    IF pg_trigger_depth() > 1 THEN
        RETURN NEW;
    END IF;

    IF NEW.receita_adubacao_id IS NULL THEN
        RETURN NEW;
    END IF;

    v_receita_status := public.agrogb_map_rec_status_to_receita(NEW.status);

    UPDATE public.receitas_adubacao
    SET
        status = v_receita_status,
        recommendation_id = COALESCE(recommendation_id, NEW.id),
        updated_at = NOW()
    WHERE id = NEW.receita_adubacao_id
      AND (
          status IS DISTINCT FROM v_receita_status
          OR recommendation_id IS DISTINCT FROM NEW.id
      );

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_recommendation_to_receita ON public.recommendations;
CREATE TRIGGER trg_sync_recommendation_to_receita
    AFTER INSERT OR UPDATE OF status, receita_adubacao_id
    ON public.recommendations
    FOR EACH ROW
    EXECUTE FUNCTION public.agrogb_sync_recommendation_to_receita();

-- ------------------------------------------------------------------------------
-- 2. RLS DE LEITURA PARA AGRÔNOMO VINCULADO: farms & fields (Item 3)
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'farms') THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = 'farms'
              AND policyname = 'Agronomist can view linked client farms'
        ) THEN
            CREATE POLICY "Agronomist can view linked client farms"
                ON public.farms
                FOR SELECT
                TO authenticated
                USING (
                    EXISTS (
                        SELECT 1 FROM public.agronomist_client_links l
                        WHERE l.agronomist_id = auth.uid()
                          AND l.client_id = farms.owner_id
                          AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                    )
                );
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'fields') THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = 'fields'
              AND policyname = 'Agronomist can view linked client fields'
        ) THEN
            CREATE POLICY "Agronomist can view linked client fields"
                ON public.fields
                FOR SELECT
                TO authenticated
                USING (
                    EXISTS (
                        SELECT 1 FROM public.farms f
                        JOIN public.agronomist_client_links l
                          ON l.client_id = f.owner_id
                        WHERE f.id = fields.farm_id
                          AND l.agronomist_id = auth.uid()
                          AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                    )
                );
        END IF;
    END IF;
END
$$;

-- ------------------------------------------------------------------------------
-- 3. CONTRATO UNIFICADO DE v2_notifications (Item 4)
-- ------------------------------------------------------------------------------
ALTER TABLE public.v2_notifications
    ADD COLUMN IF NOT EXISTS sender_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.v2_notifications
    ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'SYSTEM';
ALTER TABLE public.v2_notifications
    ADD COLUMN IF NOT EXISTS reference_id UUID;
ALTER TABLE public.v2_notifications
    ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ;
ALTER TABLE public.v2_notifications
    ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_v2_notifications_sender_id
    ON public.v2_notifications(sender_id)
    WHERE sender_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_v2_notifications_reference_id
    ON public.v2_notifications(reference_id)
    WHERE reference_id IS NOT NULL;

DO $$
BEGIN
    -- Remetente pode ler para recibo de leitura (ex.: agrônomo vê se produtor leu)
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'v2_notifications'
          AND policyname = 'Sender can view sent notifications receipt'
    ) THEN
        CREATE POLICY "Sender can view sent notifications receipt"
            ON public.v2_notifications
            FOR SELECT
            TO authenticated
            USING (sender_id = auth.uid());
    END IF;

    -- Agrônomo ou produtor com vínculo ACTIVE pode enviar notificação ao parceiro vinculado
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'v2_notifications'
          AND policyname = 'Linked users can send notifications'
    ) THEN
        CREATE POLICY "Linked users can send notifications"
            ON public.v2_notifications
            FOR INSERT
            TO authenticated
            WITH CHECK (
                user_id = auth.uid()
                OR (
                    sender_id = auth.uid()
                    AND EXISTS (
                        SELECT 1 FROM public.agronomist_client_links l
                        WHERE UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                          AND (
                              (l.agronomist_id = auth.uid() AND l.client_id = v2_notifications.user_id)
                              OR (l.client_id = auth.uid() AND l.agronomist_id = v2_notifications.user_id)
                          )
                    )
                )
            );
    END IF;
END
$$;

-- ------------------------------------------------------------------------------
-- 4. RLS SOMENTE LEITURA DE ESTOQUE/PRODUTOS PARA AGRÔNOMO VINCULADO (Item 6)
--    Zero acesso financeiro — apenas produtos e quantidades para recomendar.
-- ------------------------------------------------------------------------------
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'v2_estoque_atual') THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = 'v2_estoque_atual'
              AND policyname = 'Agronomist can read linked client stock'
        ) THEN
            CREATE POLICY "Agronomist can read linked client stock"
                ON public.v2_estoque_atual
                FOR SELECT
                TO authenticated
                USING (
                    EXISTS (
                        SELECT 1 FROM public.agronomist_client_links l
                        WHERE l.agronomist_id = auth.uid()
                          AND l.client_id = v2_estoque_atual.usuario_id
                          AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                    )
                );
        END IF;
    END IF;

    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema = 'public' AND table_name = 'v2_produtos') THEN
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies
            WHERE schemaname = 'public'
              AND tablename = 'v2_produtos'
              AND policyname = 'Agronomist can read linked client products'
        ) THEN
            CREATE POLICY "Agronomist can read linked client products"
                ON public.v2_produtos
                FOR SELECT
                TO authenticated
                USING (
                    COALESCE(v2_produtos.is_global, FALSE) = TRUE
                    OR EXISTS (
                        SELECT 1 FROM public.agronomist_client_links l
                        WHERE l.agronomist_id = auth.uid()
                          AND l.client_id = v2_produtos.user_id
                          AND UPPER(COALESCE(l.status::text, '')) = 'ACTIVE'
                    )
                );
        END IF;
    END IF;
END
$$;
