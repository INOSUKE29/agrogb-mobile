-- 1. Restore EXECUTE grant on JWT helper functions referenced by RLS policies (farms, fields, plantings, recommendations)
GRANT EXECUTE ON FUNCTION public.jwt_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.jwt_org() TO authenticated;

-- 2. Align public.v2_custos schema with SyncWorker (ID_PRIMARY_KEY_TABLES) and mobile SQLite V2 schema
ALTER TABLE public.v2_custos
    ADD COLUMN IF NOT EXISTS id UUID DEFAULT gen_random_uuid(),
    ADD COLUMN IF NOT EXISTS categoria_id TEXT,
    ADD COLUMN IF NOT EXISTS categoria_nome TEXT,
    ADD COLUMN IF NOT EXISTS quantidade NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS valor_unitario NUMERIC DEFAULT 0,
    ADD COLUMN IF NOT EXISTS observacao TEXT;

UPDATE public.v2_custos
SET id = uuid
WHERE id IS NULL AND uuid IS NOT NULL;

UPDATE public.v2_custos
SET id = gen_random_uuid()
WHERE id IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS v2_custos_id_key ON public.v2_custos (id);

-- Keep id and uuid synchronized across legacy uuid-based and V2 id-based writes
CREATE OR REPLACE FUNCTION public.sync_v2_custos_id_uuid()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.uuid IS NULL AND NEW.id IS NULL THEN
        NEW.uuid := gen_random_uuid();
        NEW.id := NEW.uuid;
    ELSIF NEW.uuid IS NULL THEN
        NEW.uuid := NEW.id;
    ELSIF NEW.id IS NULL THEN
        NEW.id := NEW.uuid;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_sync_v2_custos_id_uuid ON public.v2_custos;
CREATE TRIGGER trg_sync_v2_custos_id_uuid
    BEFORE INSERT OR UPDATE ON public.v2_custos
    FOR EACH ROW
    EXECUTE FUNCTION public.sync_v2_custos_id_uuid();
