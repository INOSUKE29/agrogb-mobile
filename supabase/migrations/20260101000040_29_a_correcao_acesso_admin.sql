-- ==============================================================================
-- AGROGB - MASTER SCRIPT 28: CORREÇÃO DE ACESSO À FUNÇÃO DE ADMIN
-- Garante que usuários autenticados possam executar is_admin() para
-- avaliação correta das políticas de RLS.
-- ==============================================================================

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.is_admin() TO service_role;
