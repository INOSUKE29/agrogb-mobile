-- ==============================================================================
-- AGROGB — FATIA 1: PERFIS DUPLOS + BLINDAGEM CRÍTICA DE SEGURANÇA E RLS
-- Data: 2026-12-11
-- Referência: Auditoria Ponta a Ponta (DEC-01 a DEC-06)
--
-- Objetivos:
--   1. Preparar public.profiles para conta única com perfis duplos
--      (is_producer, is_agronomist, active_mode, especialidade, crea_status)
--      com backfill idempotente a partir de role.
--   2. Suportar atendimento à própria fazenda em agronomist_client_links
--      (link_type = 'CLIENT' | 'SELF') com constraint explícita.
--   3. Fechar brechas críticas de RLS:
--      - Remover políticas residuais "Acesso Autenticado" (USING auth.role() = 'authenticated').
--      - Bloquear auto-registro livre como AGRONOMO (forçar PENDENTE_AGRONOMO / PENDING).
--      - Proteger organization_id, plan_type, subscription_plan, status,
--        is_agronomist e crea_status no trigger de profiles.
--      - Isolar modos (PRODUTOR vs AGRONOMO) nas políticas RLS financeiras e operacionais.
--      - Corrigir políticas de Storage (avatars e documents).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SCHEMA DE PERFIS DUPLOS EM public.profiles
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS is_producer BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS is_agronomist BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS active_mode TEXT NOT NULL DEFAULT 'PRODUTOR',
    ADD COLUMN IF NOT EXISTS especialidade TEXT,
    ADD COLUMN IF NOT EXISTS crea_numero TEXT,
    ADD COLUMN IF NOT EXISTS crea_uf TEXT,
    ADD COLUMN IF NOT EXISTS crea_status TEXT NOT NULL DEFAULT 'PENDING';

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_active_mode_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_active_mode_check
    CHECK (active_mode IN ('PRODUTOR', 'AGRONOMO'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_crea_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_crea_status_check
    CHECK (crea_status IN ('PENDING', 'VERIFIED', 'REJECTED'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_crea_numero_format_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_crea_numero_format_check
    CHECK (
        crea_numero IS NULL
        OR TRIM(crea_numero) = ''
        OR (LENGTH(TRIM(crea_numero)) >= 4 AND TRIM(crea_numero) ~ '^[A-Za-z0-9./ -]+$')
    );

-- Backfill idempotente a partir da coluna legada role
UPDATE public.profiles
SET
    is_producer = CASE
        WHEN is_producer THEN TRUE
        WHEN UPPER(COALESCE(role, '')) IN ('AGRICULTOR', 'PRODUTOR', 'CLIENTE') THEN TRUE
        ELSE FALSE
    END,
    is_agronomist = CASE
        WHEN is_agronomist THEN TRUE
        WHEN UPPER(COALESCE(role, '')) = 'AGRONOMO' THEN TRUE
        ELSE FALSE
    END,
    crea_status = CASE
        WHEN UPPER(COALESCE(role, '')) = 'AGRONOMO' THEN 'VERIFIED'
        WHEN UPPER(COALESCE(role, '')) = 'PENDENTE_AGRONOMO' THEN 'PENDING'
        ELSE COALESCE(crea_status, 'PENDING')
    END,
    active_mode = CASE
        WHEN UPPER(COALESCE(role, '')) = 'AGRONOMO' AND NOT is_producer THEN 'AGRONOMO'
        ELSE COALESCE(active_mode, 'PRODUTOR')
    END;

-- ------------------------------------------------------------------------------
-- 2. HELPERS DE SEGURANÇA CIENTES DE MODO (SEM DEPENDÊNCIA FRÁGIL DE CLAIM JWT)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.current_user_is_producer()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.active_mode = 'PRODUTOR'
          AND (
              p.is_producer = TRUE
              OR UPPER(COALESCE(p.role::text, '')) IN ('PRODUTOR', 'AGRICULTOR', 'CLIENTE')
          )
    );
$$;

CREATE OR REPLACE FUNCTION public.current_user_is_verified_agronomist()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.profiles p
        WHERE p.id = (SELECT auth.uid())
          AND p.is_agronomist = TRUE
          AND p.crea_status = 'VERIFIED'
          AND p.active_mode = 'AGRONOMO'
    );
$$;

CREATE OR REPLACE FUNCTION public.can_access_client_as_agronomist(p_client_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
    SELECT
        p_client_id IS NOT NULL
        AND public.current_user_is_verified_agronomist()
        AND EXISTS (
            SELECT 1
            FROM public.agronomist_client_links l
            WHERE l.agronomist_id = (SELECT auth.uid())
              AND l.client_id = p_client_id
              AND l.status::text = 'ACTIVE'
        );
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_is_producer() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_producer() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.current_user_is_verified_agronomist() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_verified_agronomist() TO authenticated, service_role;

REVOKE EXECUTE ON FUNCTION public.can_access_client_as_agronomist(UUID) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_access_client_as_agronomist(UUID) TO authenticated, service_role;

-- ------------------------------------------------------------------------------
-- 3. VÍNCULO EXPLÍCITO DE PRÓPRIA FAZENDA (SELF) + RLS DE VÍNCULOS E CÓDIGOS
-- ------------------------------------------------------------------------------

DO $$
BEGIN
    IF to_regclass('public.agronomist_client_links') IS NOT NULL THEN
        ALTER TABLE public.agronomist_client_links
            ADD COLUMN IF NOT EXISTS link_type TEXT NOT NULL DEFAULT 'CLIENT';

        UPDATE public.agronomist_client_links
        SET link_type = CASE
            WHEN agronomist_id = client_id THEN 'SELF'
            ELSE 'CLIENT'
        END;

        ALTER TABLE public.agronomist_client_links
            DROP CONSTRAINT IF EXISTS agronomist_client_links_link_type_check;
        ALTER TABLE public.agronomist_client_links
            ADD CONSTRAINT agronomist_client_links_link_type_check
            CHECK (
                (link_type = 'SELF' AND agronomist_id = client_id)
                OR (link_type = 'CLIENT' AND agronomist_id <> client_id)
            );
    END IF;
END $$;

-- Remover TODAS as políticas legadas/permissivas de agronomist_client_links e agronomist_codes
DO $$
DECLARE
    t TEXT;
    pol RECORD;
BEGIN
    FOREACH t IN ARRAY ARRAY['agronomist_client_links', 'agronomist_codes']
    LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
            FOR pol IN (
                SELECT policyname
                FROM pg_policies
                WHERE schemaname = 'public'
                  AND tablename = t
            ) LOOP
                EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
            END LOOP;
        END IF;
    END LOOP;
END $$;

-- Políticas seguras para agronomist_client_links:
-- - SELECT: apenas partes do vínculo ou ADMIN.
-- - INSERT direto: apenas ADMIN ou vínculo SELF de conta verificada com ambos os perfis.
--   (Vínculos CLIENT devem ser criados via RPC accept_agronomist_invite ou ADMIN.)
-- - UPDATE/DELETE: apenas partes do vínculo (sem promover status arbitrariamente) ou ADMIN.
DO $$
BEGIN
    IF to_regclass('public.agronomist_client_links') IS NOT NULL THEN
        CREATE POLICY "links_select_participants_or_admin"
        ON public.agronomist_client_links
        FOR SELECT
        TO authenticated
        USING (
            (SELECT public.is_admin())
            OR agronomist_id = (SELECT auth.uid())
            OR client_id = (SELECT auth.uid())
        );

        CREATE POLICY "links_insert_self_or_admin"
        ON public.agronomist_client_links
        FOR INSERT
        TO authenticated
        WITH CHECK (
            (SELECT public.is_admin())
            OR (
                link_type = 'SELF'
                AND agronomist_id = (SELECT auth.uid())
                AND client_id = (SELECT auth.uid())
                AND EXISTS (
                    SELECT 1
                    FROM public.profiles p
                    WHERE p.id = (SELECT auth.uid())
                      AND p.is_producer = TRUE
                      AND p.is_agronomist = TRUE
                      AND p.crea_status = 'VERIFIED'
                )
            )
        );

        CREATE POLICY "links_update_participants_or_admin"
        ON public.agronomist_client_links
        FOR UPDATE
        TO authenticated
        USING (
            (SELECT public.is_admin())
            OR agronomist_id = (SELECT auth.uid())
            OR client_id = (SELECT auth.uid())
        )
        WITH CHECK (
            (SELECT public.is_admin())
            OR (
                (agronomist_id = (SELECT auth.uid()) OR client_id = (SELECT auth.uid()))
                AND status::text IN ('REVOKED', 'INACTIVE')
            )
        );

        CREATE POLICY "links_delete_admin_only"
        ON public.agronomist_client_links
        FOR DELETE
        TO authenticated
        USING ((SELECT public.is_admin()));
    END IF;
END $$;

-- Políticas seguras para agronomist_codes:
-- Apenas o agrônomo dono (verificado) ou ADMIN gerencia seus códigos.
DO $$
BEGIN
    IF to_regclass('public.agronomist_codes') IS NOT NULL THEN
        CREATE POLICY "codes_manage_own_agronomist_or_admin"
        ON public.agronomist_codes
        FOR ALL
        TO authenticated
        USING (
            (SELECT public.is_admin())
            OR agronomist_id = (SELECT auth.uid())
        )
        WITH CHECK (
            (SELECT public.is_admin())
            OR (
                agronomist_id = (SELECT auth.uid())
                AND EXISTS (
                    SELECT 1
                    FROM public.profiles p
                    WHERE p.id = (SELECT auth.uid())
                      AND p.is_agronomist = TRUE
                      AND p.crea_status = 'VERIFIED'
                )
            )
        );
    END IF;
END $$;

-- Atualizar accept_agronomist_invite() para aceitar produtores com perfil duplo (is_producer = TRUE)
-- e gravar link_type = 'CLIENT' de forma segura.
DROP FUNCTION IF EXISTS public.accept_agronomist_invite(TEXT);
CREATE OR REPLACE FUNCTION public.accept_agronomist_invite(p_code TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_is_producer BOOLEAN := FALSE;
    v_code_row RECORD;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Usuário não autenticado.' USING ERRCODE = '42501';
    END IF;

    SELECT (p.is_producer = TRUE OR UPPER(COALESCE(p.role::text, '')) IN ('PRODUTOR', 'AGRICULTOR', 'CLIENTE'))
    INTO v_is_producer
    FROM public.profiles p
    WHERE p.id = v_user_id;

    IF NOT COALESCE(v_is_producer, FALSE) THEN
        RAISE EXCEPTION 'Apenas contas com perfil Produtor/Agricultor podem aceitar convites de agrônomo.'
            USING ERRCODE = '42501';
    END IF;

    SELECT ac.*
    INTO v_code_row
    FROM public.agronomist_codes ac
    JOIN public.profiles ap ON ap.id = ac.agronomist_id
    WHERE UPPER(TRIM(ac.invite_code)) = UPPER(TRIM(p_code))
      AND COALESCE(ac.is_deleted, 0) = 0
      AND ap.is_agronomist = TRUE
      AND ap.crea_status = 'VERIFIED'
    LIMIT 1;

    IF v_code_row IS NULL THEN
        RAISE EXCEPTION 'Código de convite inválido, inativo ou de agrônomo não verificado.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_code_row.agronomist_id = v_user_id THEN
        RAISE EXCEPTION 'Use o vínculo de própria fazenda (SELF) para atender sua própria propriedade.'
            USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.agronomist_client_links (agronomist_id, client_id, status, link_type)
    VALUES (v_code_row.agronomist_id, v_user_id, 'ACTIVE', 'CLIENT')
    ON CONFLICT (agronomist_id, client_id) DO UPDATE
        SET status = 'ACTIVE',
            link_type = 'CLIENT';

    RETURN jsonb_build_object(
        'success', TRUE,
        'agronomist_id', v_code_row.agronomist_id,
        'client_id', v_user_id,
        'link_type', 'CLIENT'
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_agronomist_invite(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_agronomist_invite(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. BLINDAGEM DE AUTO-CADASTRO E TRIGGER ANTI-ESCALADA EM public.profiles
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_requested_role TEXT;
    v_role TEXT;
    v_name TEXT;
    v_is_producer BOOLEAN := FALSE;
    v_crea_status TEXT := 'PENDING';
BEGIN
    v_name := UPPER(
        REGEXP_REPLACE(
            TRIM(
                COALESCE(
                    NEW.raw_user_meta_data->>'nome_completo',
                    NEW.raw_user_meta_data->>'full_name',
                    'USUARIO AGROGB'
                )
            ),
            '\s+',
            ' ',
            'g'
        )
    );

    v_requested_role := UPPER(
        TRIM(
            COALESCE(
                NEW.raw_user_meta_data->>'role',
                NEW.raw_user_meta_data->>'nivel',
                'PENDENTE'
            )
        )
    );

    -- DEC-04: Auto-cadastro como AGRONOMO entra obrigatoriamente como PENDENTE_AGRONOMO
    -- até aprovação administrativa do CREA. ADMIN/STAFF são rejeitados -> PENDENTE.
    IF v_requested_role IN ('PRODUTOR', 'AGRICULTOR', 'CLIENTE') THEN
        v_role := 'PRODUTOR';
        v_is_producer := TRUE;
    ELSIF v_requested_role IN ('AGRONOMO', 'PENDENTE_AGRONOMO') THEN
        v_role := 'PENDENTE_AGRONOMO';
        v_is_producer := FALSE;
        v_crea_status := 'PENDING';
    ELSE
        v_role := 'PENDENTE';
        v_is_producer := FALSE;
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        nome_completo,
        full_name,
        role,
        is_producer,
        is_agronomist,
        active_mode,
        crea_status
    )
    VALUES (
        NEW.id,
        LOWER(TRIM(NEW.email)),
        v_name,
        v_name,
        v_role,
        v_is_producer,
        FALSE,
        'PRODUTOR',
        v_crea_status
    )
    ON CONFLICT (id) DO UPDATE
        SET email = EXCLUDED.email,
            nome_completo = COALESCE(NULLIF(EXCLUDED.nome_completo, ''), public.profiles.nome_completo),
            full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), public.profiles.full_name),
            updated_at = NOW();

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Trigger BEFORE INSERT OR UPDATE em public.profiles:
-- Bloqueia escalada de privilégio, auto-aprovação de agrônomo/CREA,
-- troca de organization_id/planos/status e troca para active_mode não possuído.
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_jwt_role TEXT;
    v_is_privileged_actor BOOLEAN := FALSE;
    v_is_privileged_change BOOLEAN := FALSE;
BEGIN
    v_jwt_role := COALESCE(
        (SELECT auth.jwt())->>'role',
        current_setting('request.jwt.claim.role', true),
        ''
    );

    v_is_privileged_actor := (
        v_jwt_role = 'service_role'
        OR current_user IN ('postgres', 'supabase_admin', 'service_role')
        OR public.is_admin()
    );

    IF NOT v_is_privileged_actor THEN
        IF TG_OP = 'INSERT' THEN
            v_is_privileged_change :=
                UPPER(COALESCE(NEW.role, 'PENDENTE')) NOT IN (
                    'PRODUTOR',
                    'AGRICULTOR',
                    'CLIENTE',
                    'PENDENTE',
                    'PENDENTE_AGRONOMO'
                )
                OR COALESCE(NEW.is_agronomist, FALSE) = TRUE
                OR COALESCE(NEW.crea_status, 'PENDING') <> 'PENDING'
                OR LOWER(COALESCE(to_jsonb(NEW)->>'is_admin', 'false')) IN ('true', 't', '1');
        ELSE
            v_is_privileged_change :=
                (UPPER(COALESCE(NEW.role, '')) IS DISTINCT FROM UPPER(COALESCE(OLD.role, '')))
                OR (COALESCE(NEW.is_agronomist, FALSE) IS DISTINCT FROM COALESCE(OLD.is_agronomist, FALSE))
                OR (COALESCE(NEW.crea_status, 'PENDING') IS DISTINCT FROM COALESCE(OLD.crea_status, 'PENDING'))
                OR ((to_jsonb(NEW)->>'is_admin') IS DISTINCT FROM (to_jsonb(OLD)->>'is_admin'))
                OR ((to_jsonb(NEW)->>'organization_id') IS DISTINCT FROM (to_jsonb(OLD)->>'organization_id'))
                OR ((to_jsonb(NEW)->>'plan_type') IS DISTINCT FROM (to_jsonb(OLD)->>'plan_type'))
                OR ((to_jsonb(NEW)->>'subscription_plan') IS DISTINCT FROM (to_jsonb(OLD)->>'subscription_plan'))
                OR ((to_jsonb(NEW)->>'status') IS DISTINCT FROM (to_jsonb(OLD)->>'status'));
        END IF;

        IF v_is_privileged_change THEN
            RAISE EXCEPTION 'Permissão negada: alteração de papel, organização, plano ou privilégio não autorizada.'
                USING ERRCODE = '42501';
        END IF;

        -- Validação de alternância de active_mode
        IF NEW.active_mode = 'AGRONOMO' AND NOT (COALESCE(NEW.is_agronomist, FALSE) = TRUE AND COALESCE(NEW.crea_status, 'PENDING') = 'VERIFIED') THEN
            RAISE EXCEPTION 'Permissão negada: modo AGRONOMO exige perfil agrônomo verificado.'
                USING ERRCODE = '42501';
        END IF;

        IF NEW.active_mode = 'PRODUTOR' AND TG_OP = 'UPDATE' AND OLD.active_mode <> 'PRODUTOR' AND NOT COALESCE(NEW.is_producer, FALSE) THEN
            RAISE EXCEPTION 'Permissão negada: modo PRODUTOR exige perfil produtor ativo.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;

-- Atualizar política INSERT de profiles (remover 'AGRONOMO' do auto-insert)
DROP POLICY IF EXISTS "profiles_insert_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_insert_own_or_admin"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT public.is_admin())
    OR (
        (SELECT auth.uid()) = id
        AND UPPER(COALESCE(role, 'PENDENTE')) IN (
            'PRODUTOR',
            'AGRICULTOR',
            'CLIENTE',
            'PENDENTE',
            'PENDENTE_AGRONOMO'
        )
        AND COALESCE(is_agronomist, FALSE) = FALSE
        AND COALESCE(crea_status, 'PENDING') = 'PENDING'
    )
);

-- Atualizar política SELECT de profiles (isolamento de modo: em modo PRODUTOR não lista clientes do agrônomo)
DROP POLICY IF EXISTS "profiles_select_own_linked_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_linked_or_admin"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = id
    OR (SELECT public.is_admin())
    OR public.can_access_client_as_agronomist(profiles.id)
    OR (
        public.current_user_is_producer()
        AND EXISTS (
            SELECT 1
            FROM public.agronomist_client_links l
            WHERE l.status = 'ACTIVE'
              AND l.client_id = (SELECT auth.uid())
              AND l.agronomist_id = profiles.id
        )
    )
);

-- ------------------------------------------------------------------------------
-- 5. REMOVER POLÍTICAS RESIDUAIS "Acesso Autenticado" EM TABELAS LEGADAS
-- ------------------------------------------------------------------------------

DO $$
DECLARE
    t TEXT;
    pol RECORD;
    has_user_id BOOLEAN;
    has_usuario_id BOOLEAN;
    owner_col TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'aplicacoes',
        'contas',
        'cost_categories',
        'costs',
        'descarte',
        'error_logs',
        'estoque',
        'fertilization_applications'
    ]
    LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

            -- Remove especificamente políticas permissivas abertas
            FOR pol IN (
                SELECT policyname
                FROM pg_policies
                WHERE schemaname = 'public'
                  AND tablename = t
                  AND (
                      policyname = 'Acesso Autenticado'
                      OR qual = '(auth.role() = ''authenticated''::text)'
                      OR qual = 'true'
                  )
            ) LOOP
                EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
            END LOOP;

            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'user_id'
            ) INTO has_user_id;

            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'usuario_id'
            ) INTO has_usuario_id;

            owner_col := CASE
                WHEN has_user_id THEN 'user_id'
                WHEN has_usuario_id THEN 'usuario_id'
                ELSE NULL
            END;

            IF owner_col IS NOT NULL THEN
                EXECUTE format('DROP POLICY IF EXISTS "fatia1_owner_or_admin_%s" ON public.%I', t, t);
                EXECUTE format(
                    'CREATE POLICY "fatia1_owner_or_admin_%s"
                     ON public.%I
                     FOR ALL
                     TO authenticated
                     USING (
                         (SELECT public.is_admin())
                         OR (%I = (SELECT auth.uid()) AND public.current_user_is_producer())
                     )
                     WITH CHECK (
                         (SELECT public.is_admin())
                         OR (%I = (SELECT auth.uid()) AND public.current_user_is_producer())
                     )',
                    t, t, owner_col, owner_col
                );
            END IF;
        END IF;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 6. RLS FINANCEIRA CIENTE DE MODO (SUPORTA PRODUTOR-AGRÔNOMO NA PRÓPRIA FAZENDA)
-- ------------------------------------------------------------------------------

DO $$
DECLARE
    t TEXT;
    pol RECORD;
    has_user_id BOOLEAN;
    has_usuario_id BOOLEAN;
    owner_col TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'v2_custos',
        'v2_vendas',
        'v2_cotacoes',
        'v2_categorias_despesa',
        'v2_custos_agricolas',
        'v2_fornecedores',
        'financial_accounts',
        'financial_installments',
        'financeiro_transacoes',
        'vendas',
        'custos',
        'compras'
    ]
    LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'user_id'
            ) INTO has_user_id;

            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'usuario_id'
            ) INTO has_usuario_id;

            owner_col := CASE
                WHEN has_user_id THEN 'user_id'
                WHEN has_usuario_id THEN 'usuario_id'
                ELSE NULL
            END;

            IF owner_col IS NOT NULL THEN
                EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

                FOR pol IN (
                    SELECT policyname
                    FROM pg_policies
                    WHERE schemaname = 'public'
                      AND tablename = t
                ) LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
                END LOOP;

                -- Produtor (inclusive conta dupla quando em active_mode = 'PRODUTOR') acessa
                -- exclusivamente seus próprios registros financeiros. Modo AGRONOMO nunca acessa.
                EXECUTE format(
                    'CREATE POLICY "financial_producer_mode_owner_or_admin"
                     ON public.%I
                     FOR ALL
                     TO authenticated
                     USING (
                         (SELECT public.is_admin())
                         OR (%I = (SELECT auth.uid()) AND public.current_user_is_producer())
                     )
                     WITH CHECK (
                         (SELECT public.is_admin())
                         OR (%I = (SELECT auth.uid()) AND public.current_user_is_producer())
                     )',
                    t, owner_col, owner_col
                );
            END IF;
        END IF;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 7. RLS OPERACIONAL V2 CIENTE DE MODO (PRODUTOR NÃO VÊ CLIENTES; AGRÔNOMO SÓ VÊ VÍNCULOS)
-- ------------------------------------------------------------------------------

DO $$
DECLARE
    t TEXT;
    pol RECORD;
    has_user_id BOOLEAN;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'v2_fazendas',
        'v2_talhoes',
        'v2_plantios',
        'v2_analise_solo',
        'v2_estoque_produtos',
        'v2_estoque_movimentacoes',
        'v2_recomendacoes_tecnicas',
        'v2_fichas_tecnicas',
        'v2_maquinas',
        'v2_tarefas'
    ]
    LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'user_id'
            ) INTO has_user_id;

            IF has_user_id THEN
                EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

                FOR pol IN (
                    SELECT policyname
                    FROM pg_policies
                    WHERE schemaname = 'public'
                      AND tablename = t
                ) LOOP
                    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
                END LOOP;

                EXECUTE format(
                    'CREATE POLICY "v2_mode_isolated_access"
                     ON public.%I
                     FOR ALL
                     TO authenticated
                     USING (
                         (SELECT public.is_admin())
                         OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
                         OR public.can_access_client_as_agronomist(user_id)
                     )
                     WITH CHECK (
                         (SELECT public.is_admin())
                         OR (user_id = (SELECT auth.uid()) AND public.current_user_is_producer())
                         OR public.can_access_client_as_agronomist(user_id)
                     )',
                    t
                );
            END IF;
        END IF;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 8. BLINDAGEM DE STORAGE (AVATARS E DOCUMENTS)
-- ------------------------------------------------------------------------------

DROP POLICY IF EXISTS "Anyone can upload an avatar." ON storage.objects;
DROP POLICY IF EXISTS "Documents viewable by auth users" ON storage.objects;
DROP POLICY IF EXISTS "Documents uploadable by auth users" ON storage.objects;

DROP POLICY IF EXISTS "avatars_authenticated_owner_insert" ON storage.objects;
CREATE POLICY "avatars_authenticated_owner_insert"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "avatars_authenticated_owner_update" ON storage.objects;
CREATE POLICY "avatars_authenticated_owner_update"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
)
WITH CHECK (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "avatars_authenticated_owner_delete" ON storage.objects;
CREATE POLICY "avatars_authenticated_owner_delete"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'avatars'
    AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
);

DROP POLICY IF EXISTS "documents_owner_or_linked_agronomist_select" ON storage.objects;
CREATE POLICY "documents_owner_or_linked_agronomist_select"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'documents'
    AND (
        (SELECT public.is_admin())
        OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
        OR CASE
            WHEN (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            THEN public.can_access_client_as_agronomist(((storage.foldername(name))[1])::uuid)
            ELSE FALSE
        END
    )
);

DROP POLICY IF EXISTS "documents_owner_or_linked_agronomist_write" ON storage.objects;
CREATE POLICY "documents_owner_or_linked_agronomist_write"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'documents'
    AND (
        (SELECT public.is_admin())
        OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
        OR CASE
            WHEN (storage.foldername(name))[1] ~ '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
            THEN public.can_access_client_as_agronomist(((storage.foldername(name))[1])::uuid)
            ELSE FALSE
        END
    )
);

-- Recarregar cache de schema do PostgREST
NOTIFY pgrst, 'reload schema';
