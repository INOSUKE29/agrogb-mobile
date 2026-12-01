-- Migration 2: Fazendas, Talhões e Plantios
CREATE TABLE IF NOT EXISTS public.farms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    city TEXT,
    state TEXT,
    area_total NUMERIC,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

CREATE TABLE IF NOT EXISTS public.fields (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    farm_id UUID NOT NULL REFERENCES public.farms(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    area NUMERIC,
    plant_count INTEGER,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);

-- Compatibilidade com Mobile Sync
ALTER TABLE IF EXISTS public.farms ADD COLUMN IF NOT EXISTS uuid UUID UNIQUE DEFAULT gen_random_uuid();
ALTER TABLE IF EXISTS public.farms ADD COLUMN IF NOT EXISTS nome TEXT;
ALTER TABLE IF EXISTS public.farms ADD COLUMN IF NOT EXISTS is_deleted INT DEFAULT 0;

ALTER TABLE IF EXISTS public.fields ADD COLUMN IF NOT EXISTS uuid UUID UNIQUE DEFAULT gen_random_uuid();
ALTER TABLE IF EXISTS public.fields ADD COLUMN IF NOT EXISTS nome TEXT;
ALTER TABLE IF EXISTS public.fields ADD COLUMN IF NOT EXISTS farm_uuid UUID REFERENCES public.farms(uuid) ON DELETE CASCADE;
ALTER TABLE IF EXISTS public.fields ADD COLUMN IF NOT EXISTS is_deleted INT DEFAULT 0;

CREATE TABLE IF NOT EXISTS public.plantings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    field_id UUID NOT NULL REFERENCES public.fields(id) ON DELETE CASCADE,
    crop_name TEXT NOT NULL,
    variety_name TEXT,
    planting_date DATE,
    expected_yield NUMERIC,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT timezone('utc'::text, now())
);
