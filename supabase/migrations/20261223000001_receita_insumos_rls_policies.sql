-- Migration: RLS policies para public.receita_insumos
-- Alinhamento do fluxo de recomendações (RecomendacaoWizard -> receitas_adubacao + receita_insumos)

ALTER TABLE public.receita_insumos ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'receita_insumos'
      AND policyname = 'Receita Insumos - Agronomo e Admin'
  ) THEN
    CREATE POLICY "Receita Insumos - Agronomo e Admin"
    ON public.receita_insumos
    AS PERMISSIVE FOR ALL TO authenticated
    USING (
      EXISTS (
        SELECT 1 FROM public.receitas_adubacao r
        WHERE r.id = receita_insumos.receita_id
          AND (r.agronomist_id = (SELECT auth.uid()) OR public.is_admin())
      )
    )
    WITH CHECK (
      EXISTS (
        SELECT 1 FROM public.receitas_adubacao r
        WHERE r.id = receita_insumos.receita_id
          AND (r.agronomist_id = (SELECT auth.uid()) OR public.is_admin())
      )
    );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'receita_insumos'
      AND policyname = 'Receita Insumos - Cliente Leitura'
  ) THEN
    CREATE POLICY "Receita Insumos - Cliente Leitura"
    ON public.receita_insumos
    AS PERMISSIVE FOR SELECT TO authenticated
    USING (
      EXISTS (
        SELECT 1 FROM public.receitas_adubacao r
        WHERE r.id = receita_insumos.receita_id
          AND r.cliente_id = (SELECT auth.uid())
      )
    );
  END IF;
END $$;

NOTIFY pgrst, 'reload schema';
