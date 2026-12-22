-- ==============================================================================
-- AGROGB — PACOTE RETA FINAL DE PUBLICAÇÃO: SEGURANÇA (C2–C7), ONBOARDING,
--          CREA 100% AUTODECLARADO & LGPD / EXCLUSÃO DE CONTA (GOOGLE PLAY)
-- Local de prototipação (fora da fonte): 01_PROJETOS/AgroGB/02_LABORATORIO/
-- Data: 2026-12-20
--
-- Cobre integralmente (100% idempotente):
--   1. [C2] Restringe SELECT aberto (USING true) em sensor_data e partições.
--   2. [C3] Torna privado o bucket 'midias_monitoramento' + acesso por dono/agrônomo.
--   3. [C4] Corrige descasamento JWT x RLS em v2_estoque_atual, v2_produtores,
--           v2_sync_conflicts e tabelas legadas (usando auth.uid() e helpers seguros).
--   4. [C7] Modelo CREA 100% Autodeclarado ('SELF_DECLARED') com validação estrita
--           de formato (CREA-UF ou RNP 10 dígitos) + persistência do aceite legal.
--   5. [C5 + C5-Extra] Desbloqueia transição única de novo usuário no Onboarding
--           (PENDENTE -> PRODUTOR / AGRONOMO SELF_DECLARED, online e via SyncWorker)
--           e blinda ativação de segundo perfil via RPC + Trigger.
--   6. [C6] Persistência de consentimento LGPD (Termos + Política com versão/data)
--           em profiles + tabela user_consents + RPC delete_own_account('EXCLUIR')
--           exigida pela Google Play Store e Art. 18 da LGPD.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. [C6 & C7] NOVAS COLUNAS DE CONSENTIMENTO LGPD E TERMO CREA EM public.profiles
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS terms_accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS terms_version TEXT,
    ADD COLUMN IF NOT EXISTS privacy_accepted_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS privacy_version TEXT,
    ADD COLUMN IF NOT EXISTS crea_termo_aceito_em TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS crea_termo_versao TEXT,
    ADD COLUMN IF NOT EXISTS crea_verified_by UUID REFERENCES auth.users(id) ON DELETE SET NULL;

-- Atualizar CHECK de crea_status para suportar explicitamente 'SELF_DECLARED'
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_crea_status_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_crea_status_check
    CHECK (crea_status IN ('PENDING', 'SELF_DECLARED', 'VERIFIED', 'REJECTED'));

-- Atualizar CHECK de formato de crea_numero (Regional 3..12 dígitos + sufixo opcional D/P/V ou RNP 10 dígitos)
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_crea_numero_format_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_crea_numero_format_check
    CHECK (
        crea_numero IS NULL
        OR TRIM(crea_numero) = ''
        OR (
            LENGTH(TRIM(crea_numero)) BETWEEN 4 AND 20
            AND TRIM(crea_numero) ~ '^[A-Za-z0-9./ -]+$'
            AND LENGTH(REGEXP_REPLACE(TRIM(crea_numero), '\D', '', 'g')) BETWEEN 3 AND 12
        )
    );

-- [C7] Transparência jurídica: contas legadas que receberam 'VERIFIED' apenas por backfill
-- automático (sem verificador admin registrado) passam para 'SELF_DECLARED', evitando
-- exibir selo de conferência oficial onde houve apenas autodeclaração.
UPDATE public.profiles
SET crea_status = 'SELF_DECLARED'
WHERE is_agronomist = TRUE
  AND crea_status = 'VERIFIED'
  AND crea_verified_by IS NULL;

-- Ledger imutável de eventos de consentimento LGPD (inspirado em lgpd-consent-schema)
CREATE TABLE IF NOT EXISTS public.user_consents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    consent_type TEXT NOT NULL CHECK (consent_type IN ('TERMS_OF_USE', 'PRIVACY_POLICY', 'CREA_SELF_DECLARATION')),
    document_version TEXT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('GRANTED', 'REVOKED')),
    accepted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source_channel TEXT NOT NULL DEFAULT 'MOBILE_APP'
);

ALTER TABLE public.user_consents ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "user_consents_select_own_or_admin" ON public.user_consents;
CREATE POLICY "user_consents_select_own_or_admin"
ON public.user_consents
FOR SELECT
TO authenticated
USING ((SELECT public.is_admin()) OR user_id = (SELECT auth.uid()));

DROP POLICY IF EXISTS "user_consents_insert_own" ON public.user_consents;
CREATE POLICY "user_consents_insert_own"
ON public.user_consents
FOR INSERT
TO authenticated
WITH CHECK (user_id = (SELECT auth.uid()));

-- Log anônimo de auditoria de exclusão de conta (sem dados pessoais — Art. 16/18 LGPD)
CREATE TABLE IF NOT EXISTS public.account_deletion_tombstones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id_hash TEXT NOT NULL,
    deleted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reason TEXT NOT NULL DEFAULT 'USER_REQUESTED_SELF_DELETION'
);

ALTER TABLE public.account_deletion_tombstones ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "tombstones_admin_only" ON public.account_deletion_tombstones;
CREATE POLICY "tombstones_admin_only"
ON public.account_deletion_tombstones
FOR SELECT
TO authenticated
USING ((SELECT public.is_admin()));

-- ------------------------------------------------------------------------------
-- 2. [C7] HELPERS DE AGRÔNOMO ATIVO (ACEITA 'SELF_DECLARED' E 'VERIFIED')
-- ------------------------------------------------------------------------------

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
          AND p.crea_status IN ('SELF_DECLARED', 'VERIFIED')
          AND COALESCE(TRIM(p.crea_numero), '') <> ''
          AND COALESCE(TRIM(p.crea_uf), '') <> ''
          AND p.active_mode = 'AGRONOMO'
    );
$$;

REVOKE EXECUTE ON FUNCTION public.current_user_is_verified_agronomist() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_verified_agronomist() TO authenticated, service_role;

-- Atualizar policies de vínculo SELF e códigos de convite para aceitar 'SELF_DECLARED'
DO $$
BEGIN
    IF to_regclass('public.agronomist_client_links') IS NOT NULL THEN
        DROP POLICY IF EXISTS "links_insert_self_or_admin" ON public.agronomist_client_links;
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
                      AND p.crea_status IN ('SELF_DECLARED', 'VERIFIED')
                )
            )
        );
    END IF;

    IF to_regclass('public.agronomist_codes') IS NOT NULL THEN
        DROP POLICY IF EXISTS "codes_manage_own_agronomist_or_admin" ON public.agronomist_codes;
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
                      AND p.crea_status IN ('SELF_DECLARED', 'VERIFIED')
                )
            )
        );
    END IF;
END $$;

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
    v_crea_status TEXT;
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

    SELECT ac.*, ap.crea_status AS agronomist_crea_status
    INTO v_code_row
    FROM public.agronomist_codes ac
    JOIN public.profiles ap ON ap.id = ac.agronomist_id
    WHERE UPPER(TRIM(ac.invite_code)) = UPPER(TRIM(p_code))
      AND COALESCE(ac.is_deleted, 0) = 0
      AND ap.is_agronomist = TRUE
      AND ap.crea_status IN ('SELF_DECLARED', 'VERIFIED')
    LIMIT 1;

    IF v_code_row IS NULL THEN
        RAISE EXCEPTION 'Código de convite inválido ou inativo.'
            USING ERRCODE = 'P0002';
    END IF;

    IF v_code_row.agronomist_id = v_user_id THEN
        RAISE EXCEPTION 'Use o vínculo de própria fazenda (SELF) para atender sua própria propriedade.'
            USING ERRCODE = '22023';
    END IF;

    v_crea_status := v_code_row.agronomist_crea_status;

    INSERT INTO public.agronomist_client_links (agronomist_id, client_id, status, link_type)
    VALUES (v_code_row.agronomist_id, v_user_id, 'ACTIVE', 'CLIENT')
    ON CONFLICT (agronomist_id, client_id) DO UPDATE
        SET status = 'ACTIVE',
            link_type = 'CLIENT';

    RETURN jsonb_build_object(
        'success', TRUE,
        'agronomist_id', v_code_row.agronomist_id,
        'client_id', v_user_id,
        'link_type', 'CLIENT',
        'crea_status', v_crea_status,
        'crea_disclaimer', CASE
            WHEN v_crea_status = 'SELF_DECLARED' THEN 'CREA autodeclarado pelo profissional sob sua exclusiva responsabilidade.'
            ELSE 'CREA conferido administrativamente.'
        END
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.accept_agronomist_invite(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.accept_agronomist_invite(TEXT) TO authenticated;

-- ------------------------------------------------------------------------------
-- 3. [C5 + C5-Extra + C6] SIGNUP CONSENT, ONBOARDING DE NOVO USUÁRIO E TRIGGER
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
    v_terms_accepted_at TIMESTAMPTZ;
    v_terms_version TEXT;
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

    -- Persiste consentimento LGPD enviado no signUp (se presente)
    BEGIN
        IF NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'terms_accepted_at', '')), '') IS NOT NULL THEN
            v_terms_accepted_at := (NEW.raw_user_meta_data->>'terms_accepted_at')::TIMESTAMPTZ;
        END IF;
    EXCEPTION WHEN OTHERS THEN
        v_terms_accepted_at := NOW();
    END;
    v_terms_version := NULLIF(TRIM(COALESCE(NEW.raw_user_meta_data->>'terms_version', '')), '');

    IF v_requested_role IN ('PRODUTOR', 'AGRICULTOR', 'CLIENTE') THEN
        v_role := 'PRODUTOR';
        v_is_producer := TRUE;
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
        crea_status,
        terms_accepted_at,
        terms_version,
        privacy_accepted_at,
        privacy_version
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
        'PENDING',
        v_terms_accepted_at,
        v_terms_version,
        v_terms_accepted_at,
        v_terms_version
    )
    ON CONFLICT (id) DO UPDATE
        SET email = EXCLUDED.email,
            terms_accepted_at = COALESCE(public.profiles.terms_accepted_at, EXCLUDED.terms_accepted_at),
            terms_version = COALESCE(public.profiles.terms_version, EXCLUDED.terms_version),
            privacy_accepted_at = COALESCE(public.profiles.privacy_accepted_at, EXCLUDED.privacy_accepted_at),
            privacy_version = COALESCE(public.profiles.privacy_version, EXCLUDED.privacy_version),
            updated_at = NOW();

    IF v_terms_accepted_at IS NOT NULL AND v_terms_version IS NOT NULL THEN
        INSERT INTO public.user_consents (user_id, consent_type, document_version, action, accepted_at, source_channel)
        VALUES
            (NEW.id, 'TERMS_OF_USE', v_terms_version, 'GRANTED', v_terms_accepted_at, 'SIGNUP'),
            (NEW.id, 'PRIVACY_POLICY', v_terms_version, 'GRANTED', v_terms_accepted_at, 'SIGNUP');
    END IF;

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- Trigger anti-escalada atualizado:
-- 1. Continua bloqueando qualquer tentativa de virar ADMIN/STAFF ou forjar crea_status = 'VERIFIED'.
-- 2. Permite a transição legítima de Onboarding Inicial (OLD.role = 'PENDENTE' -> PRODUTOR/AGRICULTOR ou AGRONOMO com CREA autodeclarado),
--    tanto online quanto via replay offline do SyncWorker!
-- 3. Protege is_producer contra desativação indevida e valida autodeclaração completa ao ativar perfil AGRONOMO.
-- Remove policies legadas quebradas em public.profiles (alvo {public}, claim 'user_role')
DROP POLICY IF EXISTS "Profiles - Delete (somente o próprio ou ADMIN)" ON public.profiles;
DROP POLICY IF EXISTS "Profiles - Escrita (somente o próprio ou ADMIN)" ON public.profiles;

CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_jwt_role TEXT;
    v_is_privileged_actor BOOLEAN := FALSE;
    v_old_role TEXT;
    v_new_role TEXT;
    v_is_valid_initial_onboarding BOOLEAN := FALSE;
    v_is_valid_second_profile_agronomo BOOLEAN := FALSE;
    v_is_valid_second_profile_produtor BOOLEAN := FALSE;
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
        v_new_role := UPPER(TRIM(COALESCE(NEW.role, 'PENDENTE')));

        -- Jamais permitir auto-atribuição de ADMIN/STAFF ou crea_status = 'VERIFIED'
        IF v_new_role IN ('ADMIN', 'ADM', 'ADMINISTRADOR', 'STAFF') THEN
            RAISE EXCEPTION 'Permissão negada: papel administrativo restrito.' USING ERRCODE = '42501';
        END IF;

        IF TG_OP = 'INSERT' THEN
            IF COALESCE(NEW.crea_status, 'PENDING') = 'VERIFIED'
               OR LOWER(COALESCE(to_jsonb(NEW)->>'is_admin', 'false')) IN ('true', 't', '1') THEN
                RAISE EXCEPTION 'Permissão negada: privilégio não autorizado na criação do perfil.' USING ERRCODE = '42501';
            END IF;

            IF v_new_role = 'AGRONOMO' THEN
                IF COALESCE(TRIM(NEW.crea_numero), '') = '' OR COALESCE(TRIM(NEW.crea_uf), '') = '' THEN
                    RAISE EXCEPTION 'Cadastro de Agrônomo exige número de CREA e UF válidos.' USING ERRCODE = '22023';
                END IF;
                NEW.is_agronomist := TRUE;
                NEW.crea_status := 'SELF_DECLARED';
                NEW.crea_termo_aceito_em := COALESCE(NEW.crea_termo_aceito_em, NOW());
                NEW.active_mode := 'AGRONOMO';
            ELSIF v_new_role IN ('PRODUTOR', 'AGRICULTOR', 'CLIENTE') THEN
                NEW.is_producer := TRUE;
                NEW.active_mode := 'PRODUTOR';
            END IF;
        ELSE
            -- TG_OP = 'UPDATE'
            v_old_role := UPPER(TRIM(COALESCE(OLD.role, 'PENDENTE')));

            -- Bloqueio absoluto de campos administrativos/planos
            IF ((to_jsonb(NEW)->>'is_admin') IS DISTINCT FROM (to_jsonb(OLD)->>'is_admin'))
               OR ((to_jsonb(NEW)->>'organization_id') IS DISTINCT FROM (to_jsonb(OLD)->>'organization_id'))
               OR ((to_jsonb(NEW)->>'plan_type') IS DISTINCT FROM (to_jsonb(OLD)->>'plan_type'))
               OR ((to_jsonb(NEW)->>'subscription_plan') IS DISTINCT FROM (to_jsonb(OLD)->>'subscription_plan'))
               OR ((to_jsonb(NEW)->>'status') IS DISTINCT FROM (to_jsonb(OLD)->>'status'))
               OR ((to_jsonb(NEW)->>'crea_verified_by') IS DISTINCT FROM (to_jsonb(OLD)->>'crea_verified_by')) THEN
                RAISE EXCEPTION 'Permissão negada: alteração de plano, organização ou privilégio administrativo não autorizada.'
                    USING ERRCODE = '42501';
            END IF;

            -- Usuário comum nunca pode se marcar como 'VERIFIED' (somente 'SELF_DECLARED' ou 'PENDING')
            IF COALESCE(NEW.crea_status, 'PENDING') = 'VERIFIED' AND COALESCE(OLD.crea_status, 'PENDING') <> 'VERIFIED' THEN
                RAISE EXCEPTION 'Permissão negada: status VERIFIED é exclusivo de auditoria administrativa.'
                    USING ERRCODE = '42501';
            END IF;

            -- Caso A: Conclusão do Onboarding Inicial (OLD.role era PENDENTE ou PENDENTE_AGRONOMO)
            IF v_old_role IN ('PENDENTE', 'PENDENTE_AGRONOMO') THEN
                IF v_new_role IN ('PRODUTOR', 'AGRICULTOR', 'CLIENTE') THEN
                    v_is_valid_initial_onboarding := TRUE;
                    NEW.is_producer := TRUE;
                    NEW.active_mode := 'PRODUTOR';
                ELSIF v_new_role = 'AGRONOMO' THEN
                    IF COALESCE(TRIM(NEW.crea_numero), '') = '' OR COALESCE(TRIM(NEW.crea_uf), '') = '' THEN
                        RAISE EXCEPTION 'Onboarding de Agrônomo exige número de CREA e UF válidos.'
                            USING ERRCODE = '22023';
                    END IF;
                    v_is_valid_initial_onboarding := TRUE;
                    NEW.is_agronomist := TRUE;
                    NEW.crea_status := 'SELF_DECLARED';
                    NEW.crea_termo_aceito_em := COALESCE(NEW.crea_termo_aceito_em, NOW());
                    NEW.active_mode := 'AGRONOMO';
                END IF;
            END IF;

            -- Caso B: Ativação de Segundo Perfil (Produtor ativando Agrônomo autodeclarado)
            IF NOT v_is_valid_initial_onboarding
               AND COALESCE(OLD.is_agronomist, FALSE) = FALSE
               AND (COALESCE(NEW.is_agronomist, FALSE) = TRUE OR COALESCE(TRIM(NEW.crea_numero), '') <> '')
               AND COALESCE(OLD.is_producer, FALSE) = TRUE THEN
                IF COALESCE(TRIM(NEW.crea_numero), '') = '' OR COALESCE(TRIM(NEW.crea_uf), '') = '' THEN
                    RAISE EXCEPTION 'Ativação do perfil Agrônomo exige número de CREA e UF válidos.'
                        USING ERRCODE = '22023';
                END IF;
                v_is_valid_second_profile_agronomo := TRUE;
                NEW.is_agronomist := TRUE;
                NEW.crea_status := 'SELF_DECLARED';
                NEW.crea_termo_aceito_em := COALESCE(NEW.crea_termo_aceito_em, NOW());
            END IF;

            -- Caso C: Ativação de Segundo Perfil (Agrônomo ativo ativando Produtor)
            IF NOT v_is_valid_initial_onboarding
               AND COALESCE(OLD.is_producer, FALSE) = FALSE
               AND COALESCE(NEW.is_producer, FALSE) = TRUE
               AND COALESCE(OLD.is_agronomist, FALSE) = TRUE THEN
                v_is_valid_second_profile_produtor := TRUE;
            END IF;

            -- Bloqueia qualquer outra mudança de role, is_agronomist, is_producer ou crea_status fora dos fluxos A, B e C
            IF NOT (v_is_valid_initial_onboarding OR v_is_valid_second_profile_agronomo OR v_is_valid_second_profile_produtor) THEN
                IF (v_new_role IS DISTINCT FROM v_old_role)
                   OR (COALESCE(NEW.is_agronomist, FALSE) IS DISTINCT FROM COALESCE(OLD.is_agronomist, FALSE))
                   OR (COALESCE(NEW.is_producer, FALSE) IS DISTINCT FROM COALESCE(OLD.is_producer, FALSE))
                   OR (COALESCE(NEW.crea_status, 'PENDING') IS DISTINCT FROM COALESCE(OLD.crea_status, 'PENDING')) THEN
                    RAISE EXCEPTION 'Permissão negada: alteração direta de papel ou status profissional não autorizada.'
                        USING ERRCODE = '42501';
                END IF;
            END IF;
        END IF;

        -- Validação final de active_mode (aceita 'SELF_DECLARED' e 'VERIFIED')
        IF NEW.active_mode = 'AGRONOMO'
           AND NOT (COALESCE(NEW.is_agronomist, FALSE) = TRUE AND COALESCE(NEW.crea_status, 'PENDING') IN ('SELF_DECLARED', 'VERIFIED')) THEN
            RAISE EXCEPTION 'Permissão negada: modo AGRONOMO exige registro CREA autodeclarado ou verificado.'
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

-- ------------------------------------------------------------------------------
-- 4. [C2] FECHAR LEITURA PÚBLICA SEM LOGIN EM public.sensor_data
-- ------------------------------------------------------------------------------

DO $$
DECLARE
    tbl RECORD;
    pol RECORD;
BEGIN
    FOR tbl IN (
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND (tablename = 'sensor_data' OR tablename LIKE 'sensor_data_%')
    ) LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', tbl.tablename);
        FOR pol IN (
            SELECT policyname
            FROM pg_policies
            WHERE schemaname = 'public' AND tablename = tbl.tablename
        ) LOOP
            EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, tbl.tablename);
        END LOOP;
    END LOOP;

    IF to_regclass('public.sensor_data') IS NOT NULL THEN
        IF to_regclass('public.fields') IS NOT NULL AND to_regclass('public.farms') IS NOT NULL THEN
            CREATE POLICY "sensor_data_owner_agronomist_or_admin"
            ON public.sensor_data
            FOR SELECT
            TO authenticated
            USING (
                (SELECT public.is_admin())
                OR EXISTS (
                    SELECT 1
                    FROM public.fields fld
                    JOIN public.farms frm ON frm.id = fld.farm_id
                    WHERE fld.id = sensor_data.field_id
                      AND (
                          frm.owner_id = (SELECT auth.uid())
                          OR public.can_access_client_as_agronomist(frm.owner_id)
                      )
                )
            );
        ELSE
            CREATE POLICY "sensor_data_admin_only_fallback"
            ON public.sensor_data
            FOR SELECT
            TO authenticated
            USING ((SELECT public.is_admin()));
        END IF;
    END IF;
END $$;

-- ------------------------------------------------------------------------------
-- 5. [C3] TORNAR BUCKET 'midias_monitoramento' PRIVADO + ACESSO AUTENTICADO
-- ------------------------------------------------------------------------------

UPDATE storage.buckets
SET public = false
WHERE id = 'midias_monitoramento';

DROP POLICY IF EXISTS "midias_monitoramento_select_own" ON storage.objects;
DROP POLICY IF EXISTS "midias_monitoramento_select_own_or_linked_agronomist" ON storage.objects;

CREATE POLICY "midias_monitoramento_select_own_or_linked_agronomist"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'midias_monitoramento'
    AND (
        (SELECT public.is_admin())
        OR (storage.foldername(name))[1] = (SELECT auth.uid())::text
        OR (
            (storage.foldername(name))[1] ~ '^[0-9a-fA-F-]{36}$'
            AND public.can_access_client_as_agronomist(((storage.foldername(name))[1])::uuid)
        )
    )
);

-- ------------------------------------------------------------------------------
-- 6. [C4] CORRIGIR DESCASAMENTO JWT x RLS EM v2_estoque_atual, v2_produtores E v2_sync_conflicts
-- ------------------------------------------------------------------------------

-- Garante coluna user_id em v2_sync_conflicts para isolamento RLS por proprietário
ALTER TABLE IF EXISTS public.v2_sync_conflicts
    ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE;

DO $$
DECLARE
    t TEXT;
    pol RECORD;
    has_user_id BOOLEAN;
    has_usuario_id BOOLEAN;
    owner_expr TEXT;
BEGIN
    FOREACH t IN ARRAY ARRAY['v2_estoque_atual', 'v2_estoque_movimentacoes', 'v2_produtores', 'v2_sync_conflicts'] LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'user_id'
            ) INTO has_user_id;

            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'usuario_id'
            ) INTO has_usuario_id;

            -- Remove policies quebradas ("MultiTenant Isolation" e legadas)
            FOR pol IN (
                SELECT policyname
                FROM pg_policies
                WHERE schemaname = 'public' AND tablename = t
            ) LOOP
                EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
            END LOOP;

            IF has_user_id AND has_usuario_id THEN
                owner_expr := 'COALESCE(user_id, usuario_id)';
            ELSIF has_user_id THEN
                owner_expr := 'user_id';
            ELSIF has_usuario_id THEN
                owner_expr := 'usuario_id';
            ELSE
                owner_expr := NULL;
            END IF;

            IF owner_expr IS NOT NULL THEN
                EXECUTE format(
                    'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                     USING (
                         (SELECT public.is_admin())
                         OR %s = (SELECT auth.uid())
                         OR public.can_access_client_as_agronomist(%s)
                     )
                     WITH CHECK (
                         (SELECT public.is_admin())
                         OR %s = (SELECT auth.uid())
                         OR public.can_access_client_as_agronomist(%s)
                     )',
                    t || '_owner_agronomist_or_admin',
                    t,
                    owner_expr,
                    owner_expr,
                    owner_expr,
                    owner_expr
                );
            END IF;
        END IF;
    END LOOP;
END $$;

-- ------------------------------------------------------------------------------
-- 7. [C6] RPC DE EXCLUSÃO PRÓPRIA DE CONTA E DADOS (GOOGLE PLAY + ART. 18 LGPD)
-- ------------------------------------------------------------------------------

CREATE OR REPLACE FUNCTION public.delete_own_account(p_confirmation TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, storage, extensions, pg_temp
AS $$
DECLARE
    v_uid UUID := auth.uid();
    v_uid_hash TEXT;
BEGIN
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Sessão inválida. Faça login novamente antes de excluir a conta.'
            USING ERRCODE = '42501';
    END IF;

    IF UPPER(TRIM(COALESCE(p_confirmation, ''))) <> 'EXCLUIR' THEN
        RAISE EXCEPTION 'Confirmação inválida. Digite EXCLUIR para confirmar a remoção permanente da conta.'
            USING ERRCODE = '22023';
    END IF;

    v_uid_hash := encode(digest(v_uid::text, 'sha256'), 'hex');

    -- 1. Remove objetos privados do usuário no Supabase Storage
    DELETE FROM storage.objects
    WHERE bucket_id IN ('midias_monitoramento', 'documents', 'avatars')
      AND (storage.foldername(name))[1] = v_uid::text;

    -- 2. Registra tombstone anonimizado (sem dados pessoais) para conformidade de auditoria
    INSERT INTO public.account_deletion_tombstones (user_id_hash, deleted_at, reason)
    VALUES (v_uid_hash, NOW(), 'USER_REQUESTED_SELF_DELETION');

    -- 3. Libera FKs com ON DELETE NO ACTION antes de remover auth.users
    IF to_regclass('public.global_library_submissions') IS NOT NULL THEN
        UPDATE public.global_library_submissions SET reviewed_by = NULL WHERE reviewed_by = v_uid;
    END IF;
    IF to_regclass('public.receitas_adubacao') IS NOT NULL THEN
        UPDATE public.receitas_adubacao SET agronomist_id = NULL WHERE agronomist_id = v_uid;
    END IF;
    IF to_regclass('public.recomendacao_historico') IS NOT NULL THEN
        UPDATE public.recomendacao_historico SET alterado_por = NULL WHERE alterado_por = v_uid;
    END IF;
    IF to_regclass('public.analises_laboratoriais') IS NOT NULL THEN
        UPDATE public.analises_laboratoriais SET agronomist_id = NULL WHERE agronomist_id = v_uid;
        DELETE FROM public.analises_laboratoriais WHERE cliente_id = v_uid;
    END IF;
    IF to_regclass('public.fertilization_applications') IS NOT NULL THEN
        DELETE FROM public.fertilization_applications WHERE usuario_id = v_uid;
    END IF;
    IF to_regclass('public.fertilization_recipes') IS NOT NULL THEN
        DELETE FROM public.fertilization_recipes WHERE usuario_id = v_uid;
    END IF;
    IF to_regclass('public.movimentacoes_financeiras') IS NOT NULL THEN
        DELETE FROM public.movimentacoes_financeiras WHERE user_id = v_uid;
    END IF;
    IF to_regclass('public.tarefas') IS NOT NULL THEN
        DELETE FROM public.tarefas WHERE user_id = v_uid;
    END IF;
    IF to_regclass('public.v2_cotacoes') IS NOT NULL THEN
        DELETE FROM public.v2_cotacoes WHERE user_id = v_uid;
    END IF;
    IF to_regclass('public.v2_estoque_movimentacoes') IS NOT NULL THEN
        DELETE FROM public.v2_estoque_movimentacoes WHERE usuario_id = v_uid;
    END IF;
    IF to_regclass('public.v2_estoque_atual') IS NOT NULL THEN
        DELETE FROM public.v2_estoque_atual WHERE usuario_id = v_uid;
    END IF;
    IF to_regclass('public.v2_fornecedores') IS NOT NULL THEN
        DELETE FROM public.v2_fornecedores WHERE user_id = v_uid;
    END IF;

    -- 4. Remove conta de autenticação (dispara ON DELETE CASCADE em profiles e tabelas vinculadas)
    DELETE FROM auth.users
    WHERE id = v_uid;

    RETURN jsonb_build_object(
        'deleted', TRUE,
        'deleted_at', NOW()
    );
END;
$$;

REVOKE EXECUTE ON FUNCTION public.delete_own_account(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account(TEXT) TO authenticated;

NOTIFY pgrst, 'reload schema';
