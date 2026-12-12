-- ==============================================================================
-- AGROGB — MIGRATION 30 (SANITIZADA NA FATIA 1 EM 2026-12-11)
-- ==============================================================================
-- Nota de auditoria: este arquivo continha anteriormente texto colado de uma
-- resposta em inglês sobre `ALTER EXTENSION pg_partman SET SCHEMA`, o que
-- quebrava o replay limpo de migrations (`supabase db reset`).
-- Mantido como no-op seguro para preservar a sequência histórica de migrations.
-- ==============================================================================

DO $$
BEGIN
    -- No-op intencional: pg_partman não suporta SET SCHEMA e não deve ser movido aqui.
    NULL;
END $$;
