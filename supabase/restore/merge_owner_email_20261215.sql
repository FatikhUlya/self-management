-- ============================================================
-- One-off, 15 Dec 2026: move the owner's sign-in to fatikhulya@gmail.com.
--
-- All data lives under the old account default-user@lifeos.local
-- (9e3e7ea8-…). A second account fatikhulya@gmail.com (e54cabca-…) holds
-- only test rows from July 2026; the owner chose to discard them.
-- This script:
--   1. copies both accounts' rows (auth.users, auth.identities, public.users)
--      into schema backup_20261215;
--   2. copies every row the new account owns (any table with user_id) into
--      backup_20261215.new_account_rows, and whole copies of the child tables
--      without user_id, then deletes the new account's rows;
--   3. deletes the new account;
--   4. gives the old account the email fatikhulya@gmail.com.
-- No data row is moved: the user id stays the same, so every table, the
-- finance sources, Shortcut token and Google connection keep working.
-- The password stays the same. Run it once in Supabase › SQL Editor.
-- Everything runs in one transaction: any error undoes all of it.
--
-- Undo: restore the three rows from backup_20261215 (see the end of this file).
-- ============================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS backup_20261215;
REVOKE ALL ON SCHEMA backup_20261215 FROM PUBLIC;

CREATE TABLE IF NOT EXISTS backup_20261215.auth_users AS
  SELECT * FROM auth.users
  WHERE id IN ('9e3e7ea8-6d1f-43ba-9d92-d051abeb29c9', 'e54cabca-5f84-426e-b6f3-1e90549ca04c');
CREATE TABLE IF NOT EXISTS backup_20261215.auth_identities AS
  SELECT * FROM auth.identities
  WHERE user_id IN ('9e3e7ea8-6d1f-43ba-9d92-d051abeb29c9', 'e54cabca-5f84-426e-b6f3-1e90549ca04c');
CREATE TABLE IF NOT EXISTS backup_20261215.public_users AS
  SELECT * FROM public.users
  WHERE id IN ('9e3e7ea8-6d1f-43ba-9d92-d051abeb29c9', 'e54cabca-5f84-426e-b6f3-1e90549ca04c');

DO $$
DECLARE
  v_old CONSTANT uuid := '9e3e7ea8-6d1f-43ba-9d92-d051abeb29c9';
  v_new CONSTANT uuid := 'e54cabca-5f84-426e-b6f3-1e90549ca04c';
  v_email CONSTANT text := 'fatikhulya@gmail.com';
  t record;
  n bigint;
  owned text := '';
BEGIN
  IF NOT EXISTS (SELECT 1 FROM auth.users WHERE id = v_old) THEN
    RAISE EXCEPTION 'Old account % not found; nothing changed.', v_old;
  END IF;

  -- Back up every row the new account owns.
  CREATE TABLE IF NOT EXISTS backup_20261215.new_account_rows (table_name text, row_data jsonb);
  FOR t IN
    SELECT DISTINCT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb
      ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name AND tb.table_type = 'BASE TABLE'
    WHERE c.table_schema = 'public' AND c.column_name = 'user_id'
  LOOP
    EXECUTE format('INSERT INTO backup_20261215.new_account_rows
                    SELECT %L, to_jsonb(x) FROM public.%I x WHERE x.user_id = $1', t.table_name, t.table_name)
      USING v_new;
  END LOOP;

  -- Child tables without user_id may lose rows by cascade: copy them whole.
  FOR t IN
    SELECT tb.table_name FROM information_schema.tables tb
    WHERE tb.table_schema = 'public' AND tb.table_type = 'BASE TABLE' AND tb.table_name <> 'users'
      AND NOT EXISTS (SELECT 1 FROM information_schema.columns c
                      WHERE c.table_schema = 'public' AND c.table_name = tb.table_name AND c.column_name = 'user_id')
  LOOP
    EXECUTE format('CREATE TABLE IF NOT EXISTS backup_20261215.%I AS TABLE public.%I',
                   'child_' || t.table_name, t.table_name);
  END LOOP;

  -- Delete the new account's rows. Tables refer to each other, so repeat
  -- until every table is empty for this account; a table still referenced
  -- by another of its rows waits for the next pass.
  FOR pass IN 1..20 LOOP
    owned := '';
    FOR t IN
      SELECT DISTINCT c.table_name FROM information_schema.columns c
      JOIN information_schema.tables tb
        ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name AND tb.table_type = 'BASE TABLE'
      WHERE c.table_schema = 'public' AND c.column_name = 'user_id' AND c.table_name <> 'users'
    LOOP
      EXECUTE format('SELECT count(*) FROM public.%I WHERE user_id = $1', t.table_name) INTO n USING v_new;
      CONTINUE WHEN n = 0;
      BEGIN
        EXECUTE format('DELETE FROM public.%I WHERE user_id = $1', t.table_name) USING v_new;
      EXCEPTION WHEN foreign_key_violation THEN
        owned := owned || format('%s (%s) ', t.table_name, n);
      END;
    END LOOP;
    EXIT WHEN owned = '';
  END LOOP;
  IF owned <> '' THEN
    RAISE EXCEPTION 'Could not delete the rows of account %: %. Nothing changed.', v_new, owned;
  END IF;

  -- Delete the new account (its identities follow by cascade).
  DELETE FROM auth.users WHERE id = v_new;
  DELETE FROM public.users WHERE id = v_new;

  -- Give the old account the real email.
  UPDATE auth.users
     SET email = v_email,
         email_confirmed_at = COALESCE(email_confirmed_at, now()),
         email_change = '',
         email_change_token_new = '',
         updated_at = now()
   WHERE id = v_old;
  UPDATE auth.identities
     SET identity_data = identity_data || jsonb_build_object('email', v_email),
         updated_at = now()
   WHERE user_id = v_old AND provider = 'email';
  UPDATE public.users SET email = v_email WHERE id = v_old;

  RAISE NOTICE 'Done: % now signs in as %.', v_old, v_email;
END $$;

COMMIT;

-- Check (read only): one account, with the new email.
SELECT u.id, u.email, i.identity_data->>'email' AS identity_email, p.email AS profile_email
FROM auth.users u
LEFT JOIN auth.identities i ON i.user_id = u.id AND i.provider = 'email'
LEFT JOIN public.users p ON p.id = u.id;

-- Undo (only if needed, run by hand):
--   UPDATE auth.users u SET email = b.email FROM backup_20261215.auth_users b WHERE u.id = b.id;
--   UPDATE auth.identities i SET identity_data = b.identity_data FROM backup_20261215.auth_identities b WHERE i.id = b.id;
--   UPDATE public.users u SET email = b.email FROM backup_20261215.public_users b WHERE u.id = b.id;
--   (the deleted empty account is in the backup tables and can be re-created from them)
