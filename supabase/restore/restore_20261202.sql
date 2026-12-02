-- ============================================================
-- Restore every table to the copy made by migration 028
-- (schema backup_20261202), i.e. the data as it was before 030.
--
-- Use only if something went wrong after 030. It REPLACES the rows of
-- every copied table with the copy: anything entered after 028 ran is
-- removed, so download a backup in Settings › Data first.
-- New columns from 029 stay (empty); the old app ignores them.
-- Runs in one transaction: it either completes or changes nothing.
-- ============================================================

BEGIN;

DO $$
DECLARE
  t record;
  cols text;
  pending text[];
  still text[];
  name text;
  progress boolean;
  col record;
  con record;
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'backup_20261202') THEN
    RAISE EXCEPTION 'Backup schema backup_20261202 not found: migration 028 was never run.';
  END IF;

  -- Empty every copied table in one statement (foreign keys between them are fine).
  SELECT array_agg(b.tablename ORDER BY b.tablename) INTO pending
    FROM pg_tables b
   WHERE b.schemaname = 'backup_20261202'
     AND EXISTS (SELECT 1 FROM pg_tables p WHERE p.schemaname = 'public' AND p.tablename = b.tablename);
  EXECUTE 'TRUNCATE ' || (SELECT string_agg(format('public.%I', x), ', ') FROM unnest(pending) x) || ' CASCADE';

  -- Bookkeeping of 030, so it can run again from the start.
  TRUNCATE public.legacy_id_map, public.legacy_rows;
  DELETE FROM public.app_migrations WHERE id = '030_migrate_data_v2';
  -- 030 made rule check-ins one per day; the copy may hold several.
  DROP INDEX IF EXISTS public.uq_rule_compliance_day;

  -- 029 changed a few column types (goal_targets.task_id: text → uuid).
  -- Such columns go back to their old type, so every old value fits again;
  -- running 029 once more converts them again.
  FOR col IN
    SELECT p.attrelid, c.relname, p.attname, format_type(b.atttypid, b.atttypmod) AS old_type
      FROM pg_attribute p
      JOIN pg_class c ON c.oid = p.attrelid AND c.relnamespace = 'public'::regnamespace
      JOIN pg_class bc ON bc.relname = c.relname AND bc.relnamespace = 'backup_20261202'::regnamespace
      JOIN pg_attribute b ON b.attrelid = bc.oid AND b.attname = p.attname AND b.attnum > 0 AND NOT b.attisdropped
     WHERE p.attnum > 0 AND NOT p.attisdropped AND b.atttypid <> p.atttypid
  LOOP
    FOR con IN SELECT conname FROM pg_constraint
                WHERE conrelid = col.attrelid AND contype = 'f'
                  AND (SELECT attnum FROM pg_attribute WHERE attrelid = col.attrelid AND attname = col.attname) = ANY (conkey)
    LOOP
      EXECUTE format('ALTER TABLE public.%I DROP CONSTRAINT %I', col.relname, con.conname);
    END LOOP;
    EXECUTE format('ALTER TABLE public.%I ALTER COLUMN %I TYPE %s USING %I::text::%s',
                   col.relname, col.attname, col.old_type, col.attname, col.old_type);
  END LOOP;

  -- Copy back. A table whose parent rows are not back yet fails on its
  -- foreign key; it is retried after the others until all are in.
  LOOP
    still := '{}';
    progress := false;
    FOREACH name IN ARRAY pending LOOP
      SELECT string_agg(format('%I', column_name), ', ' ORDER BY ordinal_position) INTO cols
        FROM information_schema.columns WHERE table_schema = 'backup_20261202' AND table_name = name;
      BEGIN
        EXECUTE format('INSERT INTO public.%I (%s) SELECT %s FROM backup_20261202.%I', name, cols, cols, name);
        progress := true;
      EXCEPTION WHEN foreign_key_violation THEN
        still := still || name;
      END;
    END LOOP;
    EXIT WHEN cardinality(still) = 0;
    IF NOT progress THEN
      RAISE EXCEPTION 'Could not restore: %', still;
    END IF;
    pending := still;
  END LOOP;
END $$;

-- Check: backup_rows and live_rows should match for every table.
SELECT * FROM backup_20261202.row_counts() WHERE backup_rows IS DISTINCT FROM live_rows;

COMMIT;
