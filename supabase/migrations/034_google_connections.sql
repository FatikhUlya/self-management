-- 034: Google Calendar connection kept on the server.
--
-- The Google refresh token is stored here, encrypted with AES-256-GCM by the
-- API route (key GOOGLE_TOKEN_KEY, never in the database). Every device that
-- is signed in to Life OS gets a fresh one-hour access token from
-- /api/google/token, so Google Calendar stays connected without a popup.
--
-- Additive only: one new table. No existing table, column or row is changed,
-- so there is nothing to back up or move. The old per-browser token
-- (localStorage lifeos:gcal:*) keeps working until the owner connects again.

CREATE TABLE IF NOT EXISTS public.google_connections (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  refresh_token_enc TEXT NOT NULL CHECK (length(refresh_token_enc) BETWEEN 20 AND 4096),
  scope TEXT NOT NULL DEFAULT '' CHECK (length(scope) <= 2000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.google_connections ENABLE ROW LEVEL SECURITY;
-- Only the owner's own row. The value is ciphertext: without the server key
-- it cannot be used, even by the owner's browser.
DROP POLICY IF EXISTS "google_connections_select_own" ON public.google_connections;
CREATE POLICY "google_connections_select_own" ON public.google_connections
  FOR SELECT USING (user_id = auth.uid());
DROP POLICY IF EXISTS "google_connections_insert_own" ON public.google_connections;
CREATE POLICY "google_connections_insert_own" ON public.google_connections
  FOR INSERT WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "google_connections_update_own" ON public.google_connections;
CREATE POLICY "google_connections_update_own" ON public.google_connections
  FOR UPDATE USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "google_connections_delete_own" ON public.google_connections;
CREATE POLICY "google_connections_delete_own" ON public.google_connections
  FOR DELETE USING (user_id = auth.uid());

GRANT SELECT, INSERT, UPDATE, DELETE ON public.google_connections TO authenticated;
