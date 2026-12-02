-- ============================================================
-- 028 — Full copy of every table before the v2 data migration
--
-- Run this FIRST, after downloading a backup from Settings › Data.
-- Copies each table in `public` into schema `backup_20261202`.
-- Safe to run again: once the copy exists it is never changed, so it
-- always holds the data as it was before migrations 029 and 030.
--
-- To restore everything from this copy, run
--   supabase/restore/restore_20261202.sql
-- ============================================================

CREATE SCHEMA IF NOT EXISTS backup_20261202;

-- The backup schema is not exposed to the API; only the database owner can read it.
REVOKE ALL ON SCHEMA backup_20261202 FROM PUBLIC;

-- Copies only on the first run. Once the copy exists it is never touched,
-- so tables added later by 029 never end up in it.
DO $$
DECLARE
  t record;
BEGIN
  IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'backup_20261202') THEN
    RAISE NOTICE 'backup_20261202 already holds a copy; nothing copied.';
    RETURN;
  END IF;
  FOR t IN
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename
  LOOP
    EXECUTE format('CREATE TABLE backup_20261202.%I AS TABLE public.%I', t.tablename, t.tablename);
  END LOOP;
END $$;

-- Row counts of the copy next to the live tables:
--   SELECT * FROM backup_20261202.row_counts();
CREATE OR REPLACE FUNCTION backup_20261202.row_counts()
RETURNS TABLE (table_name text, backup_rows bigint, live_rows bigint)
LANGUAGE plpgsql AS $$
DECLARE
  t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'backup_20261202' ORDER BY tablename LOOP
    table_name := t.tablename;
    EXECUTE format('SELECT count(*) FROM backup_20261202.%I', t.tablename) INTO backup_rows;
    IF EXISTS (SELECT 1 FROM pg_tables WHERE schemaname = 'public' AND tablename = t.tablename) THEN
      EXECUTE format('SELECT count(*) FROM public.%I', t.tablename) INTO live_rows;
    ELSE
      live_rows := NULL;
    END IF;
    RETURN NEXT;
  END LOOP;
END $$;
