-- ==============================================================================
-- AGROGB — FASE 1: BLINDAGEM DE SEGURANÇA DE BANCO E RLS (SUPABASE)
-- Objetivo:
--   1. Bloquear auto-promoção para ADMIN no signUp (handle_new_user) e em
--      operações de INSERT/UPDATE na tabela public.profiles.
--   2. Restringir sigilo financeiro nas tabelas v2_custos, v2_vendas,
--      v2_cotacoes, v2_categorias_despesa, v2_custos_agricolas e v2_fornecedores
--      exclusivamente ao produtor proprietário (e public.is_admin()), removendo
--      acesso FOR ALL de AGRONOMO/STAFF.
--   3. Exigir status = 'ACTIVE' em agronomist_client_links para leitura de PII
--      em public.profiles.
--   4. Revogar EXECUTE de public.is_admin() para PUBLIC e anon.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. BLOQUEIO DE AUTO-PROMOÇÃO PARA ADMIN EM public.profiles
-- ------------------------------------------------------------------------------

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

-- 1.1 Garantir que 'PRODUTOR' também seja aceito na constraint de roles
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
    CHECK (
        UPPER(role) IN (
            'ADMIN',
            'AGRONOMO',
            'AGRICULTOR',
            'PRODUTOR',
            'CLIENTE',
            'STAFF',
            'PENDENTE',
            'PENDENTE_AGRONOMO'
        )
    );

-- 1.2 Atualizar handle_new_user() para rejeitar 'ADMIN' (e qualquer papel não
--     permitido) vindo de raw_user_meta_data->>'role' no signUp.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_role TEXT;
    v_name TEXT;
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

    v_role := UPPER(
        TRIM(
            COALESCE(
                NEW.raw_user_meta_data->>'role',
                NEW.raw_user_meta_data->>'nivel',
                'PENDENTE'
            )
        )
    );

    -- Allowlist estrita para auto-cadastro: 'ADMIN', 'ADM', 'ADMINISTRADOR',
    -- 'STAFF' ou qualquer valor fora da lista são rejeitados e caem para 'PENDENTE'.
    IF v_role NOT IN (
        'PRODUTOR',
        'AGRICULTOR',
        'CLIENTE',
        'AGRONOMO',
        'PENDENTE_AGRONOMO'
    ) THEN
        v_role := 'PENDENTE';
    END IF;

    INSERT INTO public.profiles (
        id,
        email,
        nome_completo,
        full_name,
        role
    )
    VALUES (
        NEW.id,
        LOWER(TRIM(NEW.email)),
        v_name,
        v_name,
        v_role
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

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 1.3 Trigger BEFORE INSERT OR UPDATE em public.profiles para impedir definição
--     ou alteração de role (ou is_admin, caso exista) por usuários que não sejam
--     service_role ou public.is_admin() já autenticados.
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = public, pg_temp
AS $$
DECLARE
    v_jwt_role TEXT;
    v_is_privileged_change BOOLEAN := FALSE;
BEGIN
    IF TG_OP = 'INSERT' THEN
        v_is_privileged_change :=
            UPPER(COALESCE(NEW.role, 'PENDENTE')) NOT IN (
                'PRODUTOR',
                'AGRICULTOR',
                'CLIENTE',
                'AGRONOMO',
                'PENDENTE',
                'PENDENTE_AGRONOMO'
            )
            OR LOWER(COALESCE(to_jsonb(NEW)->>'is_admin', 'false')) IN ('true', 't', '1');
    ELSE
        v_is_privileged_change :=
            (UPPER(COALESCE(NEW.role, '')) IS DISTINCT FROM UPPER(COALESCE(OLD.role, '')))
            OR ((to_jsonb(NEW)->>'is_admin') IS DISTINCT FROM (to_jsonb(OLD)->>'is_admin'));
    END IF;

    IF v_is_privileged_change THEN
        v_jwt_role := COALESCE(
            (SELECT auth.jwt())->>'role',
            current_setting('request.jwt.claim.role', true),
            ''
        );

        IF NOT (
            v_jwt_role = 'service_role'
            OR current_user IN ('postgres', 'supabase_admin', 'service_role')
            OR public.is_admin()
        ) THEN
            RAISE EXCEPTION 'Permissão negada: alteração de papel ou privilégio administrativo não autorizada.'
                USING ERRCODE = '42501';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.prevent_profile_privilege_escalation() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_profiles_prevent_privilege_escalation ON public.profiles;
CREATE TRIGGER trg_profiles_prevent_privilege_escalation
    BEFORE INSERT OR UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- 1.4 Limpar políticas legadas de SELECT/INSERT/ALL em public.profiles para
--     evitar bypass por políticas permissivas residuais e recriar versões blindadas.
DO $$
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN (
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'profiles'
          AND cmd IN ('SELECT', 'INSERT', 'ALL')
    ) LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', pol.policyname);
    END LOOP;
END $$;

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
            'AGRONOMO',
            'PENDENTE',
            'PENDENTE_AGRONOMO'
        )
    )
);

-- ------------------------------------------------------------------------------
-- 2. RESTRIÇÃO DE SIGILO FINANCEIRO E PII
-- ------------------------------------------------------------------------------

-- 2.1 Remover acesso FOR ALL de AGRONOMO nas tabelas financeiras e garantir
--     isolamento estrito ao produtor proprietário (e public.is_admin()).
DO $$
DECLARE
    t TEXT;
    pol RECORD;
BEGIN
    FOREACH t IN ARRAY ARRAY[
        'v2_custos',
        'v2_vendas',
        'v2_cotacoes',
        'v2_categorias_despesa',
        'v2_custos_agricolas',
        'v2_fornecedores'
    ]
    LOOP
        IF to_regclass('public.' || t) IS NOT NULL THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

            -- Remove todas as políticas anteriores (incluindo bypass de AGRONOMO)
            FOR pol IN (
                SELECT policyname
                FROM pg_policies
                WHERE schemaname = 'public'
                  AND tablename = t
            ) LOOP
                EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
            END LOOP;

            -- Política estrita (fail-closed): somente o produtor proprietário ou ADMIN
            EXECUTE format(
                'CREATE POLICY "financial_producer_owner_or_admin"
                 ON public.%I
                 FOR ALL
                 TO authenticated
                 USING (
                     (SELECT public.is_admin())
                     OR (
                         (SELECT auth.uid()) = user_id
                         AND EXISTS (
                             SELECT 1
                             FROM public.profiles p
                             WHERE p.id = (SELECT auth.uid())
                               AND UPPER(p.role::text) IN (''PRODUTOR'', ''AGRICULTOR'', ''CLIENTE'')
                         )
                     )
                 )
                 WITH CHECK (
                     (SELECT public.is_admin())
                     OR (
                         (SELECT auth.uid()) = user_id
                         AND EXISTS (
                             SELECT 1
                             FROM public.profiles p
                             WHERE p.id = (SELECT auth.uid())
                               AND UPPER(p.role::text) IN (''PRODUTOR'', ''AGRICULTOR'', ''CLIENTE'')
                         )
                     )
                 )',
                t
            );
        END IF;
    END LOOP;
END $$;

-- 2.2 Recriar policy de leitura de profiles vinculados exigindo
--     obrigatoriamente status = 'ACTIVE' em agronomist_client_links.
CREATE POLICY "profiles_select_own_linked_or_admin"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = id
    OR (SELECT public.is_admin())
    OR EXISTS (
        SELECT 1
        FROM public.agronomist_client_links l
        WHERE l.status = 'ACTIVE'
          AND (
              (l.agronomist_id = (SELECT auth.uid()) AND l.client_id = profiles.id)
              OR (l.client_id = (SELECT auth.uid()) AND l.agronomist_id = profiles.id)
          )
    )
);

-- 2.3 Revogar EXECUTE de public.is_admin() para o papel anon (e PUBLIC)
REVOKE EXECUTE ON FUNCTION public.is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

-- Recarregar cache de schema do PostgREST
NOTIFY pgrst, 'reload schema';
