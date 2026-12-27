-- ==============================================================================
-- Migration: Manutenção de Máquinas e Controle de Combustível (Desktop + Mobile)
-- Arquivo: supabase/migrations/20261227000005_frota_manutencao_combustivel.sql
-- Idempotente: pode ser executada com segurança mais de uma vez.
-- ==============================================================================

-- 1. Extensão retrocompatível de public.manutencao_frota
ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS maquina_nome TEXT;

ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS tipo_manutencao TEXT NOT NULL DEFAULT 'PREVENTIVA'
        CHECK (tipo_manutencao IN ('PREVENTIVA', 'CORRETIVA', 'REVISAO'));

ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS horimetro_registro NUMERIC(12, 2);

ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS proxima_revisao_h NUMERIC(12, 2);

ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS fornecedor_oficina TEXT;

ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'CONCLUIDA'
        CHECK (status IN ('AGENDADA', 'EM_ANDAMENTO', 'CONCLUIDA'));

ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS financeiro_lancado BOOLEAN NOT NULL DEFAULT FALSE;

ALTER TABLE IF EXISTS public.manutencao_frota
    ADD COLUMN IF NOT EXISTS observacao TEXT;

CREATE INDEX IF NOT EXISTS idx_manutencao_frota_user_data
    ON public.manutencao_frota (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_manutencao_frota_maquina_uuid
    ON public.manutencao_frota (maquina_uuid);

-- 2. RLS estrito com sigilo financeiro RBAC em public.manutencao_frota (bloqueia AGRONOMO)
ALTER TABLE public.manutencao_frota ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Own user access manutencao_frota" ON public.manutencao_frota;
DROP POLICY IF EXISTS "Users can manage own manutencao_frota" ON public.manutencao_frota;
DROP POLICY IF EXISTS "Enable all access for users based on user_id" ON public.manutencao_frota;
DROP POLICY IF EXISTS "Financial strict producer access manutencao_frota" ON public.manutencao_frota;

CREATE POLICY "Financial strict producer access manutencao_frota"
    ON public.manutencao_frota
    FOR ALL
    TO authenticated
    USING (
        auth.uid() = user_id
        AND NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND UPPER(p.role::text) = 'AGRONOMO'
        )
    )
    WITH CHECK (
        auth.uid() = user_id
        AND NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND UPPER(p.role::text) = 'AGRONOMO'
        )
    );

-- 3. Nova tabela public.frota_abastecimentos
CREATE TABLE IF NOT EXISTS public.frota_abastecimentos (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    maquina_uuid UUID,
    maquina_nome TEXT NOT NULL,
    data_abastecimento DATE NOT NULL DEFAULT CURRENT_DATE,
    tipo_combustivel TEXT NOT NULL DEFAULT 'DIESEL_S10'
        CHECK (tipo_combustivel IN ('DIESEL_S10', 'DIESEL_S500', 'GASOLINA', 'ETANOL', 'ARLA_32')),
    litros NUMERIC(12, 2) NOT NULL DEFAULT 0,
    valor_litro NUMERIC(12, 4) NOT NULL DEFAULT 0,
    valor_total NUMERIC(14, 2) NOT NULL DEFAULT 0,
    horimetro_atual NUMERIC(12, 2),
    operador_nome TEXT,
    posto_origem TEXT,
    observacao TEXT,
    financeiro_lancado BOOLEAN NOT NULL DEFAULT FALSE,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_frota_abastecimentos_user_data
    ON public.frota_abastecimentos (user_id, data_abastecimento DESC);

CREATE INDEX IF NOT EXISTS idx_frota_abastecimentos_maquina_uuid
    ON public.frota_abastecimentos (maquina_uuid);

-- 4. RLS estrito com sigilo financeiro RBAC em public.frota_abastecimentos (bloqueia AGRONOMO)
ALTER TABLE public.frota_abastecimentos ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Financial strict producer access frota_abastecimentos" ON public.frota_abastecimentos;

CREATE POLICY "Financial strict producer access frota_abastecimentos"
    ON public.frota_abastecimentos
    FOR ALL
    TO authenticated
    USING (
        auth.uid() = user_id
        AND NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND UPPER(p.role::text) = 'AGRONOMO'
        )
    )
    WITH CHECK (
        auth.uid() = user_id
        AND NOT EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = auth.uid()
              AND UPPER(p.role::text) = 'AGRONOMO'
        )
    );
