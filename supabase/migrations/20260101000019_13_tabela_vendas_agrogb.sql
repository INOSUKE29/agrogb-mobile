-- ============================================================================
-- SCRIPT: 13_tabela_vendas_agrogb.sql
-- OBJETIVO: Criar a tabela de Vendas e Faturamento para o módulo comercial.
-- ============================================================================

-- 0. TABELA DE CLIENTES V2 (Canônica para CRM, Vendas e Propriedades)
CREATE TABLE IF NOT EXISTS public.v2_clientes (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    uuid UUID UNIQUE DEFAULT uuid_generate_v4(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    telefone TEXT,
    cpf_cnpj TEXT,
    email TEXT,
    endereco TEXT,
    observacao TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    last_updated TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    sync_status INT DEFAULT 1,
    is_deleted INT DEFAULT 0
);

ALTER TABLE public.v2_clientes ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'v2_clientes' AND policyname = 'Acesso próprio ou total v2_clientes'
    ) THEN
        CREATE POLICY "Acesso próprio ou total v2_clientes" ON public.v2_clientes
            FOR ALL USING (auth.uid() = user_id OR auth.uid() IS NULL);
    END IF;
END $$;

CREATE TABLE IF NOT EXISTS public.v2_vendas (
    id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
    cliente_id UUID REFERENCES public.v2_clientes(id) ON DELETE SET NULL,
    cliente_nome TEXT,
    produto_id UUID REFERENCES public.v2_estoque_atual(id) ON DELETE SET NULL,
    produto_nome TEXT,
    quantidade DECIMAL NOT NULL,
    valor_unitario DECIMAL NOT NULL,
    valor_total DECIMAL NOT NULL,
    data_venda DATE,
    observacao TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Permissões
ALTER TABLE public.v2_vendas ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Acesso total as vendas" ON public.v2_vendas
    FOR ALL USING (true) WITH CHECK (true);
