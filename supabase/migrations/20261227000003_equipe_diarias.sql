-- ==============================================================================
-- Migration: Gestão de Equipe e Diárias (Onda 2 Desktop)
-- Arquivo: supabase/migrations/20261227000003_equipe_diarias.sql
-- Idempotente: pode ser executada com segurança mais de uma vez.
-- ==============================================================================

-- 1. Extensão retrocompatível de public.equipes
ALTER TABLE IF EXISTS public.equipes
    ADD COLUMN IF NOT EXISTS valor_diaria_padrao NUMERIC(12, 2) DEFAULT 0;

ALTER TABLE IF EXISTS public.equipes
    ADD COLUMN IF NOT EXISTS setor_talhao TEXT;

-- 2. Nova tabela public.equipe_diarias
CREATE TABLE IF NOT EXISTS public.equipe_diarias (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    equipe_uuid UUID NOT NULL REFERENCES public.equipes(uuid) ON DELETE CASCADE,
    colaborador_nome TEXT NOT NULL,
    setor_talhao TEXT,
    data_trabalho DATE NOT NULL DEFAULT CURRENT_DATE,
    hora_entrada TEXT,
    horas_extras NUMERIC(6, 2) NOT NULL DEFAULT 0,
    valor_diaria NUMERIC(12, 2) NOT NULL DEFAULT 0,
    valor_horas_extras NUMERIC(12, 2) NOT NULL DEFAULT 0,
    valor_total NUMERIC(12, 2) NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'PRESENTE' CHECK (status IN ('PRESENTE', 'MEIA_DIARIA', 'FALTA', 'PAGO')),
    financeiro_lancado BOOLEAN NOT NULL DEFAULT FALSE,
    observacao TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Índices de consulta operacional e competência
CREATE INDEX IF NOT EXISTS idx_equipe_diarias_user_data
    ON public.equipe_diarias (user_id, data_trabalho DESC);

CREATE INDEX IF NOT EXISTS idx_equipe_diarias_equipe_uuid
    ON public.equipe_diarias (equipe_uuid);

-- 4. RLS estrito com sigilo financeiro RBAC (bloqueia perfil AGRONOMO)
ALTER TABLE public.equipe_diarias ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Financial strict producer access equipe_diarias" ON public.equipe_diarias;

CREATE POLICY "Financial strict producer access equipe_diarias"
ON public.equipe_diarias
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
