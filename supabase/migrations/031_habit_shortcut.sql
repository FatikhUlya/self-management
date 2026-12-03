-- 031: iPhone Shortcut for habits.
--
-- A personal secret token lets an Apple Shortcut list the day's habits and
-- check one off, without signing in. The token can do nothing else. Only its
-- SHA-256 hash is stored; the token itself is shown once when it is made.
--
-- Additive only: one new table and four functions. No existing table, column
-- or row is changed, so there is nothing to back up or move.

CREATE TABLE IF NOT EXISTS public.shortcut_tokens (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ
);

ALTER TABLE public.shortcut_tokens ENABLE ROW LEVEL SECURITY;
-- The owner may see when the token was made and last used, and revoke it.
-- There is no insert or update policy: tokens are made by create_shortcut_token().
DROP POLICY IF EXISTS "shortcut_tokens_read_own" ON public.shortcut_tokens;
CREATE POLICY "shortcut_tokens_read_own" ON public.shortcut_tokens
  FOR SELECT USING (user_id = auth.uid());
DROP POLICY IF EXISTS "shortcut_tokens_delete_own" ON public.shortcut_tokens;
CREATE POLICY "shortcut_tokens_delete_own" ON public.shortcut_tokens
  FOR DELETE USING (user_id = auth.uid());

-- Makes (or replaces) the signed-in user's token and returns it once.
CREATE OR REPLACE FUNCTION public.create_shortcut_token()
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_token TEXT;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;
  -- Two v4 UUIDs: 244 random bits from the server's strong random source.
  v_token := 'los_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.shortcut_tokens (user_id, token_hash)
  VALUES (v_user, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  ON CONFLICT (user_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash, created_at = now(), last_used_at = NULL;
  RETURN v_token;
END;
$$;

-- The owner of a token, or an error. Also checks the date the phone sent:
-- it must be within two days of the server's date (time zones differ).
CREATE OR REPLACE FUNCTION public.shortcut_owner(p_token TEXT, p_date DATE)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user UUID;
BEGIN
  IF p_token IS NULL OR length(p_token) NOT BETWEEN 20 AND 128 THEN
    RAISE EXCEPTION 'invalid_token' USING ERRCODE = '22023';
  END IF;
  UPDATE public.shortcut_tokens SET last_used_at = now()
   WHERE token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
  RETURNING user_id INTO v_user;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'invalid_token' USING ERRCODE = '22023';
  END IF;
  IF p_date IS NULL OR p_date NOT BETWEEN current_date - 2 AND current_date + 2 THEN
    RAISE EXCEPTION 'invalid_date' USING ERRCODE = '22023';
  END IF;
  RETURN v_user;
END;
$$;

-- The token owner's active habits, in the app's order, and whether each is
-- done on p_date.
CREATE OR REPLACE FUNCTION public.shortcut_habits(p_token TEXT, p_date DATE)
RETURNS TABLE (id UUID, name TEXT, done BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user UUID := public.shortcut_owner(p_token, p_date);
BEGIN
  RETURN QUERY
  SELECT h.id, h.name,
         EXISTS (SELECT 1 FROM public.habit_logs l WHERE l.habit_id = h.id AND l.user_id = v_user AND l.date = p_date)
    FROM public.habits h
   WHERE h.user_id = v_user AND h.archived_at IS NULL
   ORDER BY h.sort_order NULLS LAST, h.created_at, h.id;
END;
$$;

-- Checks a habit off for p_date, or clears it if it was already done.
-- Returns the habit's name and whether it is now done.
CREATE OR REPLACE FUNCTION public.shortcut_toggle_habit(p_token TEXT, p_habit_id UUID, p_date DATE)
RETURNS TABLE (name TEXT, done BOOLEAN)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user UUID := public.shortcut_owner(p_token, p_date);
  v_name TEXT;
BEGIN
  SELECT h.name INTO v_name FROM public.habits h
   WHERE h.id = p_habit_id AND h.user_id = v_user AND h.archived_at IS NULL;
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'unknown_habit' USING ERRCODE = '22023';
  END IF;
  DELETE FROM public.habit_logs l WHERE l.user_id = v_user AND l.habit_id = p_habit_id AND l.date = p_date;
  IF FOUND THEN
    RETURN QUERY SELECT v_name, false;
  ELSE
    INSERT INTO public.habit_logs (user_id, habit_id, date) VALUES (v_user, p_habit_id, p_date);
    RETURN QUERY SELECT v_name, true;
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.create_shortcut_token() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shortcut_owner(TEXT, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shortcut_habits(TEXT, DATE) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.shortcut_toggle_habit(TEXT, UUID, DATE) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_shortcut_token() TO authenticated;
GRANT EXECUTE ON FUNCTION public.shortcut_habits(TEXT, DATE) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.shortcut_toggle_habit(TEXT, UUID, DATE) TO anon, authenticated;
GRANT SELECT, DELETE ON public.shortcut_tokens TO authenticated;
