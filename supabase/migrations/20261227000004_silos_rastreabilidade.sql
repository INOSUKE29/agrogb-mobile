-- ==============================================================================
-- Migration: Silos, Câmaras Frias e Rastreabilidade (Onda 3 Desktop)
-- Arquivo: supabase/migrations/20261227000004_silos_rastreabilidade.sql
-- Idempotente: pode ser executada com segurança mais de uma vez.
-- ==============================================================================

-- 1. Unidades de armazenagem (Silos, Câmaras Frias, Galpões, Climatizados)
CREATE TABLE IF NOT EXISTS public.silos_armazenagem (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL DEFAULT 'CAMARA_FRIA'
        CHECK (tipo IN ('CAMARA_FRIA', 'SILO', 'GALPAO', 'CLIMATIZADO')),
    capacidade_maxima NUMERIC(12, 2) NOT NULL DEFAULT 0,
    unidade TEXT NOT NULL DEFAULT 'cx',
    temperatura_c NUMERIC(6, 2),
    umidade_pct NUMERIC(5, 2),
    status TEXT NOT NULL DEFAULT 'ATIVO'
        CHECK (status IN ('ATIVO', 'MANUTENCAO', 'INATIVO')),
    observacao TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Lotes rastreáveis com selo SHA-256
CREATE TABLE IF NOT EXISTS public.lotes_rastreabilidade (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    silo_uuid UUID REFERENCES public.silos_armazenagem(uuid) ON DELETE SET NULL,
    codigo_lote TEXT NOT NULL,
    cultura TEXT NOT NULL,
    origem_talhao TEXT NOT NULL,
    data_colheita DATE NOT NULL DEFAULT CURRENT_DATE,
    quantidade NUMERIC(12, 2) NOT NULL DEFAULT 0,
    unidade TEXT NOT NULL DEFAULT 'cx',
    status TEXT NOT NULL DEFAULT 'REFRIGERADO'
        CHECK (status IN ('REFRIGERADO', 'CLIMATIZADO', 'ARMAZENADO', 'EXPEDIDO', 'ENTREGUE', 'BLOQUEADO')),
    destino_comprador TEXT,
    hash_sha256 TEXT,
    observacao TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Índices e unicidade parcial
CREATE INDEX IF NOT EXISTS idx_lotes_rastreabilidade_user_data
    ON public.lotes_rastreabilidade (user_id, data_colheita DESC);

CREATE INDEX IF NOT EXISTS idx_lotes_rastreabilidade_silo_uuid
    ON public.lotes_rastreabilidade (silo_uuid);

CREATE UNIQUE INDEX IF NOT EXISTS idx_lotes_codigo_unico_ativo
    ON public.lotes_rastreabilidade (user_id, codigo_lote)
    WHERE is_deleted = 0;

-- 4. RLS operacional (isolamento por usuário)
ALTER TABLE public.silos_armazenagem ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own user access silos_armazenagem" ON public.silos_armazenagem;
CREATE POLICY "Own user access silos_armazenagem"
    ON public.silos_armazenagem
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

ALTER TABLE public.lotes_rastreabilidade ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own user access lotes_rastreabilidade" ON public.lotes_rastreabilidade;
CREATE POLICY "Own user access lotes_rastreabilidade"
    ON public.lotes_rastreabilidade
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
