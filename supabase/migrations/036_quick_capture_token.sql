-- 036: quick capture from the iPhone.
--
-- A second personal token lets an Apple Shortcut add one note to the Inbox
-- (table ideas), without signing in. It is separate from the habit token of
-- 031, because that one can read habit names. This one reads nothing: the
-- function answers only "saved" or "duplicate". Only its SHA-256 hash is
-- stored; the token itself is shown once when it is made.
--
-- Additive only: one new table and two functions. No existing table, column
-- or row is changed.
--
-- To undo (notes already captured stay in the Inbox):
--   DROP FUNCTION IF EXISTS public.capture_note(TEXT, TEXT);
--   DROP FUNCTION IF EXISTS public.create_capture_token();
--   DROP TABLE IF EXISTS public.capture_tokens;

CREATE TABLE IF NOT EXISTS public.capture_tokens (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_used_at TIMESTAMPTZ,
  -- The last day's captures as {"h": hash of the text, "t": seconds}, for the
  -- limits and to recognize a request that was sent twice. Never the text.
  recent JSONB NOT NULL DEFAULT '[]'::jsonb
);

ALTER TABLE public.capture_tokens ENABLE ROW LEVEL SECURITY;
-- The owner may see when the token was made and last used, and revoke it.
-- There is no insert or update policy: tokens are made by create_capture_token().
DROP POLICY IF EXISTS "capture_tokens_read_own" ON public.capture_tokens;
CREATE POLICY "capture_tokens_read_own" ON public.capture_tokens
  FOR SELECT USING (user_id = auth.uid());
DROP POLICY IF EXISTS "capture_tokens_delete_own" ON public.capture_tokens;
CREATE POLICY "capture_tokens_delete_own" ON public.capture_tokens
  FOR DELETE USING (user_id = auth.uid());

-- Makes (or replaces) the signed-in user's token and returns it once.
CREATE OR REPLACE FUNCTION public.create_capture_token()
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
  v_token := 'loc_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.capture_tokens (user_id, token_hash)
  VALUES (v_user, encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  ON CONFLICT (user_id) DO UPDATE
    SET token_hash = EXCLUDED.token_hash, created_at = now(), last_used_at = NULL;
  RETURN v_token;
END;
$$;

-- Adds one Inbox note for the token's owner. The first line is the title, the
-- rest the notes. Returns 'saved', or 'duplicate' when the same text came in
-- during the last 10 minutes (nothing is added then).
-- Limits: 2,000 characters, 10 notes a minute, 200 a day.
CREATE OR REPLACE FUNCTION public.capture_note(p_token TEXT, p_text TEXT)
RETURNS TEXT
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_text TEXT := btrim(replace(coalesce(p_text, ''), E'\r', ''), E' \t\n');
  v_now NUMERIC := extract(epoch FROM now());
  v_user UUID;
  v_recent JSONB;
  v_hash TEXT;
  v_title TEXT;
  v_notes TEXT;
BEGIN
  IF p_token IS NULL OR length(p_token) NOT BETWEEN 20 AND 128 THEN
    RAISE EXCEPTION 'invalid_token' USING ERRCODE = '22023';
  END IF;
  -- The row lock makes simultaneous requests wait for each other, so two
  -- copies of one request cannot both be added.
  SELECT c.user_id, c.recent INTO v_user, v_recent
    FROM public.capture_tokens c
   WHERE c.token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex')
     FOR UPDATE;
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'invalid_token' USING ERRCODE = '22023';
  END IF;
  IF v_text = '' THEN
    RAISE EXCEPTION 'empty_text' USING ERRCODE = '22023';
  END IF;
  IF length(v_text) > 2000 THEN
    RAISE EXCEPTION 'too_long' USING ERRCODE = '22023';
  END IF;

  SELECT coalesce(jsonb_agg(e), '[]'::jsonb) INTO v_recent
    FROM jsonb_array_elements(v_recent) e
   WHERE (e->>'t')::numeric > v_now - 86400;
  v_hash := encode(sha256(convert_to(v_text, 'UTF8')), 'hex');

  IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_recent) e
              WHERE e->>'h' = v_hash AND (e->>'t')::numeric > v_now - 600) THEN
    UPDATE public.capture_tokens SET last_used_at = now() WHERE user_id = v_user;
    RETURN 'duplicate';
  END IF;
  IF jsonb_array_length(v_recent) >= 200
     OR (SELECT count(*) FROM jsonb_array_elements(v_recent) e WHERE (e->>'t')::numeric > v_now - 60) >= 10 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = '22023';
  END IF;

  v_title := btrim(split_part(v_text, E'\n', 1));
  IF length(v_title) > 200 THEN
    -- One long dictated line: a short title, and the whole text in the notes.
    v_title := left(v_title, 199) || '…';
    v_notes := v_text;
  ELSE
    v_notes := btrim(substr(v_text, length(split_part(v_text, E'\n', 1)) + 1), E' \t\n');
  END IF;

  INSERT INTO public.ideas (user_id, title, notes) VALUES (v_user, v_title, v_notes);
  UPDATE public.capture_tokens
     SET last_used_at = now(),
         recent = v_recent || jsonb_build_array(jsonb_build_object('h', v_hash, 't', v_now))
   WHERE user_id = v_user;
  RETURN 'saved';
END;
$$;

-- Supabase gives new tables and functions to every role by default: take that
-- back first, then allow only what is needed. The hash cannot be read at all.
REVOKE ALL ON public.capture_tokens FROM PUBLIC, anon, authenticated;
GRANT SELECT (user_id, created_at, last_used_at), DELETE ON public.capture_tokens TO authenticated;
REVOKE ALL ON FUNCTION public.create_capture_token() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.capture_note(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_capture_token() TO authenticated;
GRANT EXECUTE ON FUNCTION public.capture_note(TEXT, TEXT) TO anon, authenticated;
