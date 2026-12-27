-- 1. Align public.farms columns with mobile app (PropriedadesScreen) & 02_agrogb_entities_schema.sql
ALTER TABLE public.farms
    ADD COLUMN IF NOT EXISTS cidade TEXT,
    ADD COLUMN IF NOT EXISTS estado TEXT,
    ADD COLUMN IF NOT EXISTS source_platform TEXT DEFAULT 'mobile',
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

UPDATE public.farms SET cidade = city WHERE cidade IS NULL AND city IS NOT NULL;
UPDATE public.farms SET estado = state WHERE estado IS NULL AND state IS NOT NULL;

CREATE OR REPLACE FUNCTION public.sync_farms_mobile_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.cidade IS NULL AND NEW.city IS NOT NULL THEN
        NEW.cidade := NEW.city;
    ELSIF NEW.city IS NULL AND NEW.cidade IS NOT NULL THEN
        NEW.city := NEW.cidade;
    END IF;

    IF NEW.estado IS NULL AND NEW.state IS NOT NULL THEN
        NEW.estado := NEW.state;
    ELSIF NEW.state IS NULL AND NEW.estado IS NOT NULL THEN
        NEW.state := NEW.estado;
    END IF;

    IF NEW.uuid IS NULL AND NEW.id IS NOT NULL THEN
        NEW.uuid := NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_farms_mobile_fields ON public.farms;
CREATE TRIGGER trg_sync_farms_mobile_fields
    BEFORE INSERT OR UPDATE ON public.farms
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_farms_mobile_fields();

-- 2. Align public.fields columns & auto-resolve farm_id from farm_uuid
ALTER TABLE public.fields
    ADD COLUMN IF NOT EXISTS source_platform TEXT DEFAULT 'mobile',
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.sync_fields_mobile_refs()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    resolved_farm_id UUID;
BEGIN
    IF NEW.farm_id IS NULL AND NEW.farm_uuid IS NOT NULL THEN
        SELECT f.id INTO resolved_farm_id
        FROM public.farms f
        WHERE f.uuid = NEW.farm_uuid OR f.id = NEW.farm_uuid
        LIMIT 1;
        NEW.farm_id := COALESCE(resolved_farm_id, NEW.farm_uuid);
    ELSIF NEW.farm_uuid IS NULL AND NEW.farm_id IS NOT NULL THEN
        SELECT f.uuid INTO NEW.farm_uuid
        FROM public.farms f
        WHERE f.id = NEW.farm_id
        LIMIT 1;
        NEW.farm_uuid := COALESCE(NEW.farm_uuid, NEW.farm_id);
    END IF;

    IF NEW.uuid IS NULL AND NEW.id IS NOT NULL THEN
        NEW.uuid := NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_fields_mobile_refs ON public.fields;
CREATE TRIGGER trg_sync_fields_mobile_refs
    BEFORE INSERT OR UPDATE ON public.fields
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_fields_mobile_refs();

-- 3. Align public.plantings columns & auto-resolve field_id from field_uuid
ALTER TABLE public.plantings
    ADD COLUMN IF NOT EXISTS field_uuid UUID,
    ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS status TEXT DEFAULT 'ATIVO',
    ADD COLUMN IF NOT EXISTS source_platform TEXT DEFAULT 'mobile',
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS sync_status INT DEFAULT 1;

CREATE OR REPLACE FUNCTION public.sync_plantings_mobile_refs()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    resolved_field_id UUID;
BEGIN
    IF NEW.field_id IS NULL AND NEW.field_uuid IS NOT NULL THEN
        SELECT fld.id INTO resolved_field_id
        FROM public.fields fld
        WHERE fld.uuid = NEW.field_uuid OR fld.id = NEW.field_uuid
        LIMIT 1;
        NEW.field_id := COALESCE(resolved_field_id, NEW.field_uuid);
    ELSIF NEW.field_uuid IS NULL AND NEW.field_id IS NOT NULL THEN
        SELECT fld.uuid INTO NEW.field_uuid
        FROM public.fields fld
        WHERE fld.id = NEW.field_id
        LIMIT 1;
        NEW.field_uuid := COALESCE(NEW.field_uuid, NEW.field_id);
    END IF;

    IF NEW.uuid IS NULL AND NEW.id IS NOT NULL THEN
        NEW.uuid := NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_plantings_mobile_refs ON public.plantings;
CREATE TRIGGER trg_sync_plantings_mobile_refs
    BEFORE INSERT OR UPDATE ON public.plantings
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_plantings_mobile_refs();

-- 4. Align public.recommendations columns & auto-resolve farm_id/field_id/planting_id from *_uuid
ALTER TABLE public.recommendations
    ADD COLUMN IF NOT EXISTS farm_uuid UUID,
    ADD COLUMN IF NOT EXISTS field_uuid UUID,
    ADD COLUMN IF NOT EXISTS planting_uuid UUID,
    ADD COLUMN IF NOT EXISTS organization_id UUID REFERENCES public.organizations(id) ON DELETE CASCADE,
    ADD COLUMN IF NOT EXISTS recipe_type TEXT DEFAULT 'GOTEJO',
    ADD COLUMN IF NOT EXISTS recipe_data JSONB DEFAULT '{}'::jsonb,
    ADD COLUMN IF NOT EXISTS notes TEXT,
    ADD COLUMN IF NOT EXISTS source_platform TEXT DEFAULT 'mobile',
    ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL;

CREATE OR REPLACE FUNCTION public.sync_recommendations_mobile_refs()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    resolved_id UUID;
BEGIN
    IF NEW.farm_id IS NULL AND NEW.farm_uuid IS NOT NULL THEN
        SELECT f.id INTO resolved_id FROM public.farms f WHERE f.uuid = NEW.farm_uuid OR f.id = NEW.farm_uuid LIMIT 1;
        NEW.farm_id := COALESCE(resolved_id, NEW.farm_uuid);
    END IF;

    IF NEW.field_id IS NULL AND NEW.field_uuid IS NOT NULL THEN
        SELECT fld.id INTO resolved_id FROM public.fields fld WHERE fld.uuid = NEW.field_uuid OR fld.id = NEW.field_uuid LIMIT 1;
        NEW.field_id := COALESCE(resolved_id, NEW.field_uuid);
    END IF;

    IF NEW.planting_id IS NULL AND NEW.planting_uuid IS NOT NULL THEN
        SELECT p.id INTO resolved_id FROM public.plantings p WHERE p.uuid = NEW.planting_uuid OR p.id = NEW.planting_uuid LIMIT 1;
        NEW.planting_id := COALESCE(resolved_id, NEW.planting_uuid);
    END IF;

    IF NEW.uuid IS NULL AND NEW.id IS NOT NULL THEN
        NEW.uuid := NEW.id;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_recommendations_mobile_refs ON public.recommendations;
CREATE TRIGGER trg_sync_recommendations_mobile_refs
    BEFORE INSERT OR UPDATE ON public.recommendations
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_recommendations_mobile_refs();

-- Reload PostgREST schema cache so new columns are immediately visible
NOTIFY pgrst, 'reload schema';
