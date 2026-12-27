-- ==============================================================================
-- Migration: Alinhamento financeiro_transacoes (categoria + origem_uuid)
-- Arquivo: supabase/migrations/20261227000007_financeiro_transacoes_categoria_origem.sql
-- Idempotente e retrocompatível: habilita vínculo rastreável de Diárias,
-- Manutenção de Frota e Combustível no Financeiro (Desktop + Mobile).
-- ==============================================================================

ALTER TABLE IF EXISTS public.financeiro_transacoes
    ADD COLUMN IF NOT EXISTS categoria TEXT;

ALTER TABLE IF EXISTS public.financeiro_transacoes
    ADD COLUMN IF NOT EXISTS origem_uuid UUID;

CREATE INDEX IF NOT EXISTS idx_financeiro_transacoes_origem_uuid
    ON public.financeiro_transacoes (origem_uuid);
