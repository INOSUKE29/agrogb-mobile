-- ==============================================================================
-- Migration: Campo, Contratos e Suporte Técnico (Onda 4 Mobile)
-- Arquivo: supabase/migrations/20261227000006_campo_contratos_suporte.sql
-- Idempotente: pode ser executada com segurança mais de uma vez.
-- ==============================================================================

-- 1. Checklists de pré-colheita (operacional, zero R$)
CREATE TABLE IF NOT EXISTS public.checklists_pre_colheita (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    talhao_nome TEXT NOT NULL,
    cultura TEXT NOT NULL,
    data_vistoria DATE NOT NULL DEFAULT CURRENT_DATE,
    carencia_ok BOOLEAN NOT NULL DEFAULT FALSE,
    brix_ok BOOLEAN NOT NULL DEFAULT FALSE,
    brix_medido NUMERIC(6, 2),
    higiene_ok BOOLEAN NOT NULL DEFAULT FALSE,
    etiquetas_ok BOOLEAN NOT NULL DEFAULT FALSE,
    lote_referencia TEXT,
    status TEXT NOT NULL DEFAULT 'EM_INSPECAO'
        CHECK (status IN ('EM_INSPECAO', 'LIBERADO', 'BLOQUEADO')),
    observacao TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_checklists_pre_colheita_user_data
    ON public.checklists_pre_colheita (user_id, data_vistoria DESC);

ALTER TABLE public.checklists_pre_colheita ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own user access checklists_pre_colheita" ON public.checklists_pre_colheita;
CREATE POLICY "Own user access checklists_pre_colheita"
    ON public.checklists_pre_colheita
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 2. Controle de pragas e armadilhas (operacional, zero R$)
CREATE TABLE IF NOT EXISTS public.pragas_armadilhas (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    codigo_armadilha TEXT NOT NULL,
    tipo_armadilha TEXT NOT NULL DEFAULT 'AMARELA'
        CHECK (tipo_armadilha IN ('AMARELA', 'AZUL', 'FEROMONIO', 'LUMINOSA', 'MANUAL')),
    talhao_nome TEXT NOT NULL,
    praga_alvo TEXT NOT NULL,
    contagem INTEGER NOT NULL DEFAULT 0,
    limite_acao INTEGER NOT NULL DEFAULT 10,
    data_coleta DATE NOT NULL DEFAULT CURRENT_DATE,
    hora_coleta TEXT,
    observacao TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_pragas_armadilhas_user_data
    ON public.pragas_armadilhas (user_id, data_coleta DESC);

ALTER TABLE public.pragas_armadilhas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own user access pragas_armadilhas" ON public.pragas_armadilhas;
CREATE POLICY "Own user access pragas_armadilhas"
    ON public.pragas_armadilhas
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 3. Planejamento de safra anual (operacional, zero R$)
CREATE TABLE IF NOT EXISTS public.planejamento_safra (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    safra_label TEXT NOT NULL DEFAULT '2026/27',
    talhao_nome TEXT NOT NULL,
    cultura TEXT NOT NULL,
    cultivar TEXT,
    area_ha NUMERIC(10, 2) NOT NULL DEFAULT 0,
    data_inicio DATE,
    data_fim_prevista DATE,
    proxima_rotacao TEXT,
    status TEXT NOT NULL DEFAULT 'PLANEJADO'
        CHECK (status IN ('PLANEJADO', 'EM_CURSO', 'FLORACAO', 'COLHEITA', 'CONCLUIDO')),
    observacao TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_planejamento_safra_user_data
    ON public.planejamento_safra (user_id, data_inicio DESC);

ALTER TABLE public.planejamento_safra ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own user access planejamento_safra" ON public.planejamento_safra;
CREATE POLICY "Own user access planejamento_safra"
    ON public.planejamento_safra
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- 4. Contratos de fornecedores e compradores (RLS estrita: bloqueia AGRONOMO)
CREATE TABLE IF NOT EXISTS public.contratos_fornecedores (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    contraparte_nome TEXT NOT NULL,
    tipo_contrato TEXT NOT NULL DEFAULT 'COMPRA_INSUMOS'
        CHECK (tipo_contrato IN ('COMPRA_INSUMOS', 'VENDA_SAFRA', 'SERVICO')),
    produto_escopo TEXT,
    volume_acordado TEXT,
    valor_unitario NUMERIC(14, 2) NOT NULL DEFAULT 0,
    unidade_preco TEXT NOT NULL DEFAULT 'kg',
    prazo_pagamento TEXT,
    data_vigencia DATE,
    status TEXT NOT NULL DEFAULT 'ATIVO'
        CHECK (status IN ('ATIVO', 'RENOVACAO', 'ENCERRADO')),
    observacao TEXT,
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contratos_fornecedores_user_vigencia
    ON public.contratos_fornecedores (user_id, data_vigencia ASC);

ALTER TABLE public.contratos_fornecedores ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Financial strict producer access contratos_fornecedores" ON public.contratos_fornecedores;
CREATE POLICY "Financial strict producer access contratos_fornecedores"
    ON public.contratos_fornecedores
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

-- 5. Chamados de suporte técnico (operacional, zero R$)
CREATE TABLE IF NOT EXISTS public.suporte_chamados (
    uuid UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
    assunto TEXT NOT NULL,
    categoria TEXT NOT NULL DEFAULT 'OUTRO'
        CHECK (categoria IN ('SINCRONIZACAO', 'ACESSO', 'CAMPO', 'FINANCEIRO', 'OUTRO')),
    descricao TEXT NOT NULL,
    app_versao TEXT,
    perfil_usuario TEXT,
    status TEXT NOT NULL DEFAULT 'ABERTO'
        CHECK (status IN ('ABERTO', 'EM_ATENDIMENTO', 'RESOLVIDO')),
    is_deleted INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    last_updated TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_suporte_chamados_user_data
    ON public.suporte_chamados (user_id, created_at DESC);

ALTER TABLE public.suporte_chamados ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Own user access suporte_chamados" ON public.suporte_chamados;
CREATE POLICY "Own user access suporte_chamados"
    ON public.suporte_chamados
    FOR ALL
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);
