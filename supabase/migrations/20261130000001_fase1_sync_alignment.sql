-- ==============================================================================
-- AGROGB - BLOCO 1D.2: ALINHAMENTO FASE 1 / OFFLINE-FIRST SYNC & RLS FINANCEIRO
-- Migration: 20261130000001_fase1_sync_alignment.sql
--
-- Objetivos (100% idempotente):
--   1. Criar/completar todas as tabelas ausentes da Fase 1 e SyncWorker.js.
--   2. Padronizar uuid (UNIQUE para onConflict: 'uuid') e is_deleted (INTEGER 0/1)
--      em todas as tabelas sincronizáveis (preservando BOOLEAN em financial_accounts
--      e financial_installments).
--   3. Criar o bucket 'midias_monitoramento' e suas políticas RLS em storage.objects.
--   4. Ativar RLS nas novas tabelas operacionais.
--   5. Bloquear explicitamente o perfil AGRONOMO em TODAS as tabelas financeiras.
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. TABELAS AUSENTES OU INCOMPLETAS DA FASE 1 E SYNCWORKER
-- ==============================================================================

-- 1.1 v2_produtos (Catálogo / Insumos)
CREATE TABLE IF NOT EXISTS public.v2_produtos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT 'INSUMO',
    unidade_medida TEXT DEFAULT 'UN',
    fabricante TEXT,
    modo_aplicacao TEXT,
    composicao_npk TEXT,
    principio_ativo TEXT,
    dose_recomendada TEXT,
    dose_padrao TEXT,
    preco_base NUMERIC(15, 2),
    observacao TEXT,
    is_global BOOLEAN DEFAULT FALSE,
    fator_conversao NUMERIC DEFAULT 1,
    status_aprovacao TEXT DEFAULT 'LOCAL',
    status_curadoria TEXT DEFAULT 'APROVADO',
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS fabricante TEXT;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS modo_aplicacao TEXT;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS composicao_npk TEXT;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS principio_ativo TEXT;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS dose_recomendada TEXT;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS dose_padrao TEXT;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS preco_base NUMERIC(15, 2);
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS observacao TEXT;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS is_global BOOLEAN DEFAULT FALSE;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS fator_conversao NUMERIC DEFAULT 1;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS status_aprovacao TEXT DEFAULT 'LOCAL';
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS status_curadoria TEXT DEFAULT 'APROVADO';
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.v2_produtos ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

-- 1.2 v2_clientes
CREATE TABLE IF NOT EXISTS public.v2_clientes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    tipo_cliente TEXT,
    cpf_cnpj TEXT,
    telefone TEXT,
    telefone_secundario TEXT,
    email TEXT,
    cidade TEXT,
    estado TEXT,
    endereco TEXT,
    observacao TEXT,
    observacao_interna TEXT,
    ativo INTEGER DEFAULT 1,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS tipo_cliente TEXT;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS telefone_secundario TEXT;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS cidade TEXT;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS estado TEXT;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS observacao_interna TEXT;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS ativo INTEGER DEFAULT 1;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.v2_clientes ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

-- 1.3 v2_culturas
CREATE TABLE IF NOT EXISTS public.v2_culturas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    variedade TEXT,
    ciclo_dias INTEGER,
    quantidade NUMERIC,
    unidade_medida TEXT,
    area_ha NUMERIC(10, 3) DEFAULT 0,
    data_plantio TEXT,
    status TEXT DEFAULT 'PREPARO DE SOLO',
    producao_total_kg NUMERIC(10, 3) DEFAULT 0,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS ciclo_dias INTEGER;
ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS quantidade NUMERIC;
ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS unidade_medida TEXT;
ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.v2_culturas ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

-- 1.4 v2_vendas
CREATE TABLE IF NOT EXISTS public.v2_vendas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    cliente_id UUID,
    cliente_nome TEXT,
    produto_id UUID,
    produto_nome TEXT,
    quantidade NUMERIC DEFAULT 0,
    valor_unitario NUMERIC DEFAULT 0,
    valor_total NUMERIC DEFAULT 0,
    data_venda TEXT,
    status TEXT DEFAULT 'Pendente',
    observacao TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.v2_vendas ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.v2_vendas ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.v2_vendas ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'Pendente';
ALTER TABLE public.v2_vendas ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.v2_vendas ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.v2_vendas ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

-- 1.5 v2_custos
CREATE TABLE IF NOT EXISTS public.v2_custos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    categoria_id TEXT,
    categoria_nome TEXT,
    quantidade NUMERIC DEFAULT 0,
    valor_unitario NUMERIC DEFAULT 0,
    valor_total NUMERIC DEFAULT 0,
    observacao TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.v2_custos ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.v2_custos ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.v2_custos ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.v2_custos ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ DEFAULT now();
ALTER TABLE public.v2_custos ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

-- 1.6 v2_encomendas
CREATE TABLE IF NOT EXISTS public.v2_encomendas (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    cliente_id TEXT,
    cliente_nome TEXT,
    produto_id TEXT,
    produto_nome TEXT,
    unidade TEXT,
    quantidade_total NUMERIC DEFAULT 0,
    quantidade_restante NUMERIC DEFAULT 0,
    valor_unitario NUMERIC DEFAULT 0,
    data_prevista TEXT,
    status TEXT DEFAULT 'PENDENTE',
    observacao TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.7 v2_monitoramentos
CREATE TABLE IF NOT EXISTS public.v2_monitoramentos (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    usuario_id TEXT,
    area_id TEXT,
    cultura_id TEXT,
    data TEXT NOT NULL,
    observacao_usuario TEXT,
    status TEXT DEFAULT 'RASCUNHO',
    nivel_confianca TEXT DEFAULT 'TÉCNICO',
    geoloc TEXT,
    criado_em TEXT,
    is_deleted INTEGER DEFAULT 0,
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.8 v2_monitoramentos_midia
CREATE TABLE IF NOT EXISTS public.v2_monitoramentos_midia (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    monitoramento_uuid UUID REFERENCES public.v2_monitoramentos(uuid) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    caminho_arquivo TEXT NOT NULL,
    criado_em TEXT,
    is_deleted INTEGER DEFAULT 0,
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.9 analise_ia
CREATE TABLE IF NOT EXISTS public.analise_ia (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    monitoramento_uuid UUID REFERENCES public.v2_monitoramentos(uuid) ON DELETE CASCADE,
    classificacao_principal TEXT,
    classificacoes_secundarias TEXT,
    sintomas TEXT,
    causa_provavel TEXT,
    tipo_problema TEXT,
    nutriente TEXT,
    sugestao_controle TEXT,
    produtos_citados TEXT,
    dosagem TEXT,
    forma_aplicacao TEXT,
    observacoes_tecnicas TEXT,
    fonte_informacao TEXT,
    criado_em TEXT,
    is_deleted INTEGER DEFAULT 0,
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.10 compras (complementa tabela base de 12_A para suportar sync mobile)
CREATE TABLE IF NOT EXISTS public.compras (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    item TEXT,
    quantidade NUMERIC DEFAULT 0,
    valor NUMERIC(15, 2) DEFAULT 0,
    cultura TEXT,
    data TEXT,
    observacao TEXT,
    fornecedor TEXT,
    fornecedor_uuid UUID,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS item TEXT;
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS quantidade NUMERIC DEFAULT 0;
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS cultura TEXT;
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS observacao TEXT;
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS fornecedor_uuid UUID;
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.compras ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'compras' AND column_name = 'cliente_id' AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.compras ALTER COLUMN cliente_id DROP NOT NULL;
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'compras' AND column_name = 'data' AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.compras ALTER COLUMN data DROP NOT NULL;
    END IF;
END $$;

-- 1.11 vendas (tabela V1 sincronizável usada em SyncWorker / database.js)
CREATE TABLE IF NOT EXISTS public.vendas (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    cliente TEXT,
    cliente_uuid UUID,
    cliente_nome TEXT,
    produto TEXT,
    produto_nome TEXT,
    quantidade NUMERIC DEFAULT 0,
    valor NUMERIC(15, 2) DEFAULT 0,
    valor_recebido NUMERIC(15, 2) DEFAULT 0,
    status_pagamento TEXT DEFAULT 'A_RECEBER',
    data TEXT,
    data_venda TIMESTAMPTZ DEFAULT now(),
    forma_pagamento TEXT,
    observacao TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.vendas ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.vendas ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.vendas ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.vendas ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

-- 1.12 custos (complementa tabela base de 12_A para suportar sync mobile)
CREATE TABLE IF NOT EXISTS public.custos (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    produto TEXT,
    tipo TEXT,
    categoria TEXT,
    quantidade NUMERIC DEFAULT 1,
    valor NUMERIC(15, 2) DEFAULT 0,
    valor_total NUMERIC(15, 2) DEFAULT 0,
    data TEXT,
    observacao TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS produto TEXT;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS tipo TEXT;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS quantidade NUMERIC DEFAULT 1;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS valor_total NUMERIC(15, 2) DEFAULT 0;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS data TEXT;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS observacao TEXT;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS is_deleted INTEGER DEFAULT 0;
ALTER TABLE public.custos ADD COLUMN IF NOT EXISTS last_updated TIMESTAMPTZ DEFAULT now();

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'custos' AND column_name = 'cultura_id' AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.custos ALTER COLUMN cultura_id DROP NOT NULL;
    END IF;
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public' AND table_name = 'custos' AND column_name = 'valor' AND is_nullable = 'NO'
    ) THEN
        ALTER TABLE public.custos ALTER COLUMN valor DROP NOT NULL;
    END IF;
END $$;

-- 1.13 descarte
CREATE TABLE IF NOT EXISTS public.descarte (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    produto TEXT NOT NULL,
    quantidade_kg NUMERIC DEFAULT 0,
    motivo TEXT,
    data TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.14 maquinas
CREATE TABLE IF NOT EXISTS public.maquinas (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    tipo TEXT NOT NULL,
    placa TEXT,
    horimetro_atual NUMERIC DEFAULT 0,
    intervalo_revisao NUMERIC DEFAULT 10000,
    status TEXT DEFAULT 'OK',
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.15 manutencao_frota
CREATE TABLE IF NOT EXISTS public.manutencao_frota (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    maquina_uuid UUID,
    data TEXT,
    descricao TEXT,
    valor NUMERIC(15, 2) DEFAULT 0,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.16 etapas_adubacao
CREATE TABLE IF NOT EXISTS public.etapas_adubacao (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    plano_uuid UUID,
    ordem INTEGER DEFAULT 1,
    descricao TEXT,
    status TEXT DEFAULT 'PENDENTE',
    data_prevista TEXT,
    data_realizada TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.17 equipes
CREATE TABLE IF NOT EXISTS public.equipes (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    nome TEXT NOT NULL,
    cargo TEXT NOT NULL,
    documento TEXT,
    status TEXT DEFAULT 'ATIVO',
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.18 financeiro_transacoes
CREATE TABLE IF NOT EXISTS public.financeiro_transacoes (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    tipo TEXT NOT NULL,
    descricao TEXT NOT NULL,
    valor NUMERIC(15, 2) DEFAULT 0,
    vencimento TEXT,
    data_pagamento TEXT,
    status TEXT DEFAULT 'PENDENTE',
    categoria TEXT,
    origem_uuid UUID,
    entidade_nome TEXT,
    is_deleted INTEGER DEFAULT 0,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now()
);

-- 1.19 financial_accounts e financial_installments (salvaguarda + uuid)
CREATE TABLE IF NOT EXISTS public.financial_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
    type TEXT CHECK (type IN ('PAGAR', 'RECEBER')),
    description TEXT NOT NULL,
    category TEXT,
    total_amount NUMERIC(15, 2) DEFAULT 0,
    due_date DATE,
    status TEXT DEFAULT 'pendente' CHECK (status IN ('pendente', 'pago', 'vencido')),
    payment_method TEXT,
    origin_uuid UUID,
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now(),
    is_deleted BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS public.financial_installments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    uuid UUID UNIQUE DEFAULT gen_random_uuid(),
    user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    account_id UUID REFERENCES public.financial_accounts(id) ON DELETE CASCADE,
    installment_number INT NOT NULL,
    value NUMERIC(15, 2) NOT NULL,
    due_date DATE NOT NULL,
    status TEXT DEFAULT 'pendente',
    created_at TIMESTAMPTZ DEFAULT now(),
    last_updated TIMESTAMPTZ DEFAULT now(),
    is_deleted BOOLEAN DEFAULT FALSE
);

ALTER TABLE public.financial_accounts ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.financial_installments ADD COLUMN IF NOT EXISTS uuid UUID DEFAULT gen_random_uuid();
ALTER TABLE public.financial_installments ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;

-- ==============================================================================
-- 2. PADRONIZAÇÃO UNIVERSAL PARA SYNCWORKER.JS (uuid UNIQUE + is_deleted INT)
-- ==============================================================================
-- Garante uuid UNIQUE (necessário para .upsert(..., { onConflict: 'uuid' })) e
-- is_deleted INTEGER DEFAULT 0 (para SOFT_DELETE { is_deleted: 1 }) em todas as
-- tabelas sincronizáveis existentes em public.
-- Nota: financial_accounts e financial_installments já possuem is_deleted BOOLEAN
-- e são preservadas sem alteração de tipo para evitar quebra retroativa.

DO $$
DECLARE
    t TEXT;
    has_id_uuid BOOLEAN;
    sync_tables TEXT[] := ARRAY[
        'farms', 'fields', 'plantings', 'recommendations',
        'agronomist_codes', 'agronomist_client_links', 'products',
        'clientes', 'culturas', 'compras', 'estoque', 'custos', 'vendas',
        'tarefas', 'v2_fornecedores', 'v2_cotacoes',
        'v2_produtos', 'v2_clientes', 'v2_culturas', 'v2_vendas', 'v2_custos',
        'v2_encomendas', 'v2_monitoramentos', 'v2_monitoramentos_midia', 'analise_ia',
        'descarte', 'maquinas', 'manutencao_frota', 'etapas_adubacao', 'equipes',
        'financeiro_transacoes', 'financial_accounts', 'financial_installments',
        'v2_plantios', 'v2_talhoes', 'v2_maquinas', 'v2_analise_solo',
        'v2_tarefas', 'v2_fichas_tecnicas'
    ];
BEGIN
    FOREACH t IN ARRAY sync_tables LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = t
        ) THEN
            -- 2.1 Garantir coluna uuid
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'uuid'
            ) THEN
                EXECUTE format('ALTER TABLE public.%I ADD COLUMN uuid UUID DEFAULT gen_random_uuid()', t);
            END IF;

            -- Backfill de linhas legadas com uuid nulo (aproveita id se for UUID)
            SELECT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t
                  AND column_name = 'id' AND udt_name = 'uuid'
            ) INTO has_id_uuid;

            IF has_id_uuid THEN
                EXECUTE format('UPDATE public.%I SET uuid = COALESCE(id, gen_random_uuid()) WHERE uuid IS NULL', t);
            ELSE
                EXECUTE format('UPDATE public.%I SET uuid = gen_random_uuid() WHERE uuid IS NULL', t);
            END IF;

            -- Garantir UNIQUE INDEX em uuid para onConflict: 'uuid'
            IF NOT EXISTS (
                SELECT 1 FROM pg_indexes
                WHERE schemaname = 'public' AND tablename = t
                  AND indexdef ~* 'UNIQUE.*\(\s*uuid\s*\)'
            ) THEN
                EXECUTE format('CREATE UNIQUE INDEX IF NOT EXISTS %I ON public.%I (uuid)', 'idx_' || t || '_uuid_unique', t);
            END IF;

            -- 2.2 Garantir is_deleted INTEGER DEFAULT 0 caso a coluna ainda não exista
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'is_deleted'
            ) THEN
                EXECUTE format('ALTER TABLE public.%I ADD COLUMN is_deleted INTEGER DEFAULT 0', t);
            END IF;

            -- 2.3 Garantir last_updated TIMESTAMPTZ DEFAULT now()
            IF NOT EXISTS (
                SELECT 1 FROM information_schema.columns
                WHERE table_schema = 'public' AND table_name = t AND column_name = 'last_updated'
            ) THEN
                EXECUTE format('ALTER TABLE public.%I ADD COLUMN last_updated TIMESTAMPTZ DEFAULT now()', t);
            END IF;
        END IF;
    END LOOP;
END $$;

-- ==============================================================================
-- 3. STORAGE BUCKET: midias_monitoramento + RLS EM storage.objects
-- ==============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES ('midias_monitoramento', 'midias_monitoramento', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

DROP POLICY IF EXISTS "midias_monitoramento_select_own" ON storage.objects;
CREATE POLICY "midias_monitoramento_select_own"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'midias_monitoramento'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "midias_monitoramento_insert_own" ON storage.objects;
CREATE POLICY "midias_monitoramento_insert_own"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'midias_monitoramento'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "midias_monitoramento_update_own" ON storage.objects;
CREATE POLICY "midias_monitoramento_update_own"
ON storage.objects
FOR UPDATE
TO authenticated
USING (
    bucket_id = 'midias_monitoramento'
    AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
    bucket_id = 'midias_monitoramento'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

DROP POLICY IF EXISTS "midias_monitoramento_delete_own" ON storage.objects;
CREATE POLICY "midias_monitoramento_delete_own"
ON storage.objects
FOR DELETE
TO authenticated
USING (
    bucket_id = 'midias_monitoramento'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

-- ==============================================================================
-- 3.5 GARANTIA DE COLUNA user_id ANTES DAS POLÍTICAS RLS (SEÇÕES 4 E 5)
-- ==============================================================================
-- Caso alguma tabela já exista no banco remoto sem a coluna user_id,
-- garante a criação idempotente antes de aplicar políticas com auth.uid() = user_id.

DO $$
DECLARE
    t TEXT;
    rls_tables TEXT[] := ARRAY[
        'v2_encomendas',
        'v2_monitoramentos',
        'v2_monitoramentos_midia',
        'analise_ia',
        'descarte',
        'maquinas',
        'manutencao_frota',
        'etapas_adubacao',
        'equipes',
        'financial_accounts',
        'financial_installments',
        'financeiro_transacoes',
        'vendas',
        'v2_vendas',
        'custos',
        'v2_custos',
        'compras',
        'v2_fornecedores',
        'v2_cotacoes'
    ];
BEGIN
    FOREACH t IN ARRAY rls_tables LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = t
        ) THEN
            EXECUTE format(
                'ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS user_id UUID DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE',
                t
            );
        END IF;
    END LOOP;
END $$;

-- ==============================================================================
-- 4. RLS NAS NOVAS TABELAS OPERACIONAIS (NÃO-FINANCEIRAS)
-- ==============================================================================

DO $$
DECLARE
    t TEXT;
    op_tables TEXT[] := ARRAY[
        'v2_encomendas',
        'v2_monitoramentos',
        'v2_monitoramentos_midia',
        'analise_ia',
        'descarte',
        'maquinas',
        'manutencao_frota',
        'etapas_adubacao',
        'equipes'
    ];
BEGIN
    FOREACH t IN ARRAY op_tables LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Own user access ' || t, t);
        EXECUTE format(
            'CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id)',
            'Own user access ' || t, t
        );
    END LOOP;
END $$;

-- ==============================================================================
-- 5. SIGILO FINANCEIRO (RLS): BLOQUEIO EXPLÍCITO DE AGRONOMO
-- ==============================================================================
-- Remove todas as políticas legadas (incluindo bypass de agrônomo de scripts
-- anteriores) nas 10 tabelas financeiras e impõe:
--   1) Propriedade do registro (auth.uid() = user_id)
--   2) Ausência de perfil AGRONOMO em public.profiles (USING e WITH CHECK)

DO $$
DECLARE
    t TEXT;
    pol RECORD;
    fin_tables TEXT[] := ARRAY[
        'financial_accounts',
        'financial_installments',
        'financeiro_transacoes',
        'vendas',
        'v2_vendas',
        'custos',
        'v2_custos',
        'compras',
        'v2_fornecedores',
        'v2_cotacoes'
    ];
BEGIN
    FOREACH t IN ARRAY fin_tables LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = t
        ) THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t);

            -- Limpa quaisquer policies antigas/permissivas nesta tabela
            FOR pol IN (
                SELECT policyname
                FROM pg_policies
                WHERE schemaname = 'public' AND tablename = t
            ) LOOP
                EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', pol.policyname, t);
            END LOOP;

            IF t = 'financial_installments' THEN
                CREATE POLICY "Financial strict producer access financial_installments"
                ON public.financial_installments
                FOR ALL
                TO authenticated
                USING (
                    (
                        auth.uid() = user_id
                        OR EXISTS (
                            SELECT 1 FROM public.financial_accounts fa
                            WHERE fa.id = financial_installments.account_id
                              AND fa.user_id = auth.uid()
                        )
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = auth.uid()
                          AND UPPER(p.role::text) = 'AGRONOMO'
                    )
                )
                WITH CHECK (
                    (
                        auth.uid() = user_id
                        OR EXISTS (
                            SELECT 1 FROM public.financial_accounts fa
                            WHERE fa.id = financial_installments.account_id
                              AND fa.user_id = auth.uid()
                        )
                    )
                    AND NOT EXISTS (
                        SELECT 1 FROM public.profiles p
                        WHERE p.id = auth.uid()
                          AND UPPER(p.role::text) = 'AGRONOMO'
                    )
                );
            ELSE
                EXECUTE format(
                    'CREATE POLICY %I ON public.%I FOR ALL TO authenticated
                     USING (
                         auth.uid() = user_id
                         AND NOT EXISTS (
                             SELECT 1 FROM public.profiles p
                             WHERE p.id = auth.uid()
                               AND UPPER(p.role::text) = ''AGRONOMO''
                         )
                     )
                     WITH CHECK (
                         auth.uid() = user_id
                         AND NOT EXISTS (
                             SELECT 1 FROM public.profiles p
                             WHERE p.id = auth.uid()
                               AND UPPER(p.role::text) = ''AGRONOMO''
                         )
                     )',
                    'Financial strict producer access ' || t, t
                );
            END IF;
        END IF;
    END LOOP;
END $$;
