-- ==============================================================================
-- AGROGB — MIGRAÇÃO: CORREÇÃO DEFINITIVA DE RLS E CAMPOS DE CADASTRO EM PROFILES
-- Objetivo:
--   1. Corrigir políticas RLS na tabela public.profiles para permitir
--      INSERT e UPDATE pelo próprio usuário autenticado ((SELECT auth.uid()) = id)
--      ou por administrador (public.is_admin()), eliminando o erro:
--      "new row violates row-level security policy for table profiles".
--   2. Adicionar colunas padronizadas de cadastro (PRODUTOR e AGRÔNOMO):
--      CPF/CNPJ, Cidade e UF separados, CREA número e UF separados,
--      CEP, tipo de endereço (RURAL/URBANO) e campos condicionais.
--   3. Normalizar constraint de roles e trigger de criação de perfil.
-- ==============================================================================

-- 1. Garantir colunas padronizadas em public.profiles (100% aditivo e idempotente)
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS full_name TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS nome_completo TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS telefone TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cpf_cnpj TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cidade TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS uf TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS crea_numero TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS crea_uf TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS cep TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS tipo_endereco TEXT DEFAULT 'RURAL';
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS endereco TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS numero_endereco TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS complemento TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS bairro_comunidade TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS referencia_rural TEXT;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS propriedade_nome TEXT;

-- 2. Constraints de integridade para UF, CREA_UF, tipo_endereco e role
ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_uf_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_uf_check
    CHECK (uf IS NULL OR uf = '' OR uf ~ '^[A-Z]{2}$');

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_crea_uf_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_crea_uf_check
    CHECK (crea_uf IS NULL OR crea_uf = '' OR crea_uf ~ '^[A-Z]{2}$');

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_tipo_endereco_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_tipo_endereco_check
    CHECK (tipo_endereco IS NULL OR UPPER(tipo_endereco) IN ('RURAL', 'URBANO'));

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS profiles_role_check;
ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check
    CHECK (
        UPPER(role) IN (
            'ADMIN',
            'AGRONOMO',
            'AGRICULTOR',
            'CLIENTE',
            'STAFF',
            'PENDENTE',
            'PENDENTE_AGRONOMO'
        )
    );

-- 3. Habilitar RLS e remover todas as políticas legadas/conflitantes de public.profiles
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    pol RECORD;
BEGIN
    FOR pol IN (
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'profiles'
    ) LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.profiles', pol.policyname);
    END LOOP;
END $$;

-- 4. Políticas RLS seguras e otimizadas com (SELECT auth.uid()) (initPlan cache)
-- SELECT: próprio usuário, administrador ou vínculo ativo agrônomo <-> produtor
CREATE POLICY "profiles_select_own_linked_or_admin"
ON public.profiles
FOR SELECT
TO authenticated
USING (
    (SELECT auth.uid()) = id
    OR public.is_admin()
    OR EXISTS (
        SELECT 1
        FROM public.agronomist_client_links l
        WHERE (l.agronomist_id = (SELECT auth.uid()) AND l.client_id = profiles.id)
           OR (l.client_id = (SELECT auth.uid()) AND l.agronomist_id = profiles.id)
    )
);

-- INSERT: somente o próprio usuário autenticado (auth.uid() = id) ou ADMIN
CREATE POLICY "profiles_insert_own_or_admin"
ON public.profiles
FOR INSERT
TO authenticated
WITH CHECK (
    (SELECT auth.uid()) = id
    OR public.is_admin()
);

-- UPDATE: somente o próprio usuário autenticado (auth.uid() = id) ou ADMIN
CREATE POLICY "profiles_update_own_or_admin"
ON public.profiles
FOR UPDATE
TO authenticated
USING (
    (SELECT auth.uid()) = id
    OR public.is_admin()
)
WITH CHECK (
    (SELECT auth.uid()) = id
    OR public.is_admin()
);

-- DELETE: somente o próprio usuário autenticado (auth.uid() = id) ou ADMIN
CREATE POLICY "profiles_delete_own_or_admin"
ON public.profiles
FOR DELETE
TO authenticated
USING (
    (SELECT auth.uid()) = id
    OR public.is_admin()
);

-- 5. Garantir trigger handle_new_user() alinhada (UPPERCASE + nome_completo/full_name)
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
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

    IF v_role IN ('ADM', 'ADMINISTRADOR') THEN
        v_role := 'ADMIN';
    ELSIF v_role = 'CLIENTE' THEN
        v_role := 'AGRICULTOR';
    ELSIF v_role NOT IN ('ADMIN', 'AGRONOMO', 'AGRICULTOR', 'PENDENTE') THEN
        v_role := 'AGRICULTOR';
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
            role = COALESCE(NULLIF(EXCLUDED.role, ''), public.profiles.role),
            updated_at = NOW();

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 6. Sincronizar nome_completo <-> full_name nos registros existentes
UPDATE public.profiles
SET
    nome_completo = UPPER(REGEXP_REPLACE(TRIM(COALESCE(nome_completo, full_name, '')), '\s+', ' ', 'g')),
    full_name = UPPER(REGEXP_REPLACE(TRIM(COALESCE(full_name, nome_completo, '')), '\s+', ' ', 'g'))
WHERE nome_completo IS NOT NULL OR full_name IS NOT NULL;

NOTIFY pgrst, 'reload schema';
