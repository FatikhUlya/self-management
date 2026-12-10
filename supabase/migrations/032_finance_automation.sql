-- 032: Automatic transaction recording (Keuangan → Otomatis).
--
-- Bank emails (through an Apps Script in the owner's own Gmail) and phone
-- notifications (through MacroDroid) are sent to /api/finance/ingest with a
-- per-source secret token. The API parses the text deterministically and hands
-- the normalized events to finance_ingest(), which decides in one transaction:
-- replay, duplicate, transfer between own accounts, rule, record, or review.
--
-- Additive only: five new tables and their functions. No existing table,
-- column or row is changed (transactions written here are ordinary rows), so
-- there is nothing to back up or move. Only token hashes are stored.

-- ── Sources: one secret token per Gmail script or phone ──────────────
CREATE TABLE IF NOT EXISTS public.finance_sources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('gmail', 'android', 'webhook')),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 80),
  token_hash TEXT NOT NULL UNIQUE,
  last_seen_at TIMESTAMPTZ,
  last_error TEXT,
  last_error_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_finance_sources_user ON public.finance_sources(user_id);

-- ── Which app account a provider's messages belong to ────────────────
-- hint: last digits of the account number or a pocket name; '' = any.
CREATE TABLE IF NOT EXISTS public.finance_account_links (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  account_id UUID NOT NULL REFERENCES public.financial_accounts(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK (provider ~ '^[a-z0-9_]{2,30}$'),
  hint TEXT NOT NULL DEFAULT '' CHECK (length(hint) <= 40),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, provider, hint)
);

-- ── Rules: "text contains X" → category, transfer to an account, or ignore
CREATE TABLE IF NOT EXISTS public.finance_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  pattern TEXT NOT NULL CHECK (length(pattern) BETWEEN 2 AND 80),
  provider TEXT,
  action TEXT NOT NULL CHECK (action IN ('category', 'transfer', 'ignore')),
  category TEXT,
  to_account_id UUID REFERENCES public.financial_accounts(id) ON DELETE CASCADE,
  origin TEXT NOT NULL DEFAULT 'user' CHECK (origin IN ('user', 'learned')),
  hits INTEGER NOT NULL DEFAULT 0,
  last_hit_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (action <> 'category' OR category IS NOT NULL),
  CHECK (action <> 'transfer' OR to_account_id IS NOT NULL)
);
CREATE INDEX IF NOT EXISTS idx_finance_rules_user ON public.finance_rules(user_id);

-- ── Events: every message that arrived, and what became of it ────────
CREATE TABLE IF NOT EXISTS public.finance_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  source_id UUID REFERENCES public.finance_sources(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('email', 'notification', 'statement', 'webhook', 'manual')),
  -- Gmail message id, or a hash of the notification; unique per channel (idempotency key).
  source_event_id TEXT NOT NULL CHECK (length(source_event_id) BETWEEN 1 AND 200),
  provider TEXT NOT NULL DEFAULT 'unknown',
  parser TEXT,
  kind TEXT NOT NULL DEFAULT 'unknown' CHECK (kind IN (
    'income', 'expense', 'transfer_in', 'transfer_out', 'topup_in', 'topup_out', 'fee', 'refund', 'cashback', 'interest', 'adjustment', 'unknown')),
  status TEXT NOT NULL DEFAULT 'success' CHECK (status IN ('success', 'pending', 'failed', 'cancelled', 'reversal')),
  amount NUMERIC(14,2) CHECK (amount IS NULL OR amount >= 0),
  fee NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (fee >= 0),
  currency TEXT NOT NULL DEFAULT 'IDR',
  occurred_at TIMESTAMPTZ NOT NULL,
  local_date DATE NOT NULL,
  merchant TEXT,
  description TEXT,
  reference TEXT,
  account_hint TEXT,
  reported_balance NUMERIC(14,2),
  suggested_category TEXT,
  confidence NUMERIC(3,2) NOT NULL DEFAULT 0 CHECK (confidence BETWEEN 0 AND 1),
  state TEXT NOT NULL CHECK (state IN ('recorded', 'review', 'duplicate', 'ignored', 'pending_pair', 'failed')),
  reason TEXT,
  account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL,
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  linked_event_id UUID REFERENCES public.finance_events(id) ON DELETE SET NULL,
  -- Masked text for review; cleared after 30 days.
  excerpt TEXT CHECK (excerpt IS NULL OR length(excerpt) <= 600),
  pair_deadline TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (user_id, channel, source_event_id)
);
CREATE INDEX IF NOT EXISTS idx_finance_events_user_state ON public.finance_events(user_id, state);
CREATE INDEX IF NOT EXISTS idx_finance_events_user_time ON public.finance_events(user_id, occurred_at);
CREATE INDEX IF NOT EXISTS idx_finance_events_tx ON public.finance_events(transaction_id);

-- ── Sync history: one row per call from a source ─────────────────────
CREATE TABLE IF NOT EXISTS public.finance_sync_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  source_id UUID REFERENCES public.finance_sources(id) ON DELETE SET NULL,
  received INTEGER NOT NULL DEFAULT 0,
  recorded INTEGER NOT NULL DEFAULT 0,
  review INTEGER NOT NULL DEFAULT 0,
  duplicate INTEGER NOT NULL DEFAULT 0,
  ignored INTEGER NOT NULL DEFAULT 0,
  failed INTEGER NOT NULL DEFAULT 0,
  skipped INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_finance_sync_log_user ON public.finance_sync_log(user_id, created_at);

-- ── Row level security ───────────────────────────────────────────────
ALTER TABLE public.finance_sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_account_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.finance_sync_log ENABLE ROW LEVEL SECURITY;

-- Sources are made by create_finance_source(); the owner may read, rename and remove them.
DROP POLICY IF EXISTS "finance_sources_read_own" ON public.finance_sources;
CREATE POLICY "finance_sources_read_own" ON public.finance_sources FOR SELECT TO authenticated USING (user_id = auth.uid());
DROP POLICY IF EXISTS "finance_sources_update_own" ON public.finance_sources;
CREATE POLICY "finance_sources_update_own" ON public.finance_sources FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "finance_sources_delete_own" ON public.finance_sources;
CREATE POLICY "finance_sources_delete_own" ON public.finance_sources FOR DELETE TO authenticated USING (user_id = auth.uid());

DROP POLICY IF EXISTS "finance_account_links_own" ON public.finance_account_links;
CREATE POLICY "finance_account_links_own" ON public.finance_account_links FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "finance_rules_own" ON public.finance_rules;
CREATE POLICY "finance_rules_own" ON public.finance_rules FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "finance_events_own" ON public.finance_events;
CREATE POLICY "finance_events_own" ON public.finance_events FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "finance_sync_log_read_own" ON public.finance_sync_log;
CREATE POLICY "finance_sync_log_read_own" ON public.finance_sync_log FOR SELECT TO authenticated USING (user_id = auth.uid());

GRANT SELECT, UPDATE, DELETE ON public.finance_sources TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.finance_account_links, public.finance_rules, public.finance_events TO authenticated;
GRANT SELECT ON public.finance_sync_log TO authenticated;

-- ── Making a source token ────────────────────────────────────────────
-- Returns the token once; only its SHA-256 hash is kept.
CREATE OR REPLACE FUNCTION public.create_finance_source(p_kind TEXT, p_name TEXT)
RETURNS TABLE (id UUID, token TEXT)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_token TEXT;
  v_id UUID;
BEGIN
  IF v_user IS NULL THEN
    RAISE EXCEPTION 'not_signed_in' USING ERRCODE = '42501';
  END IF;
  IF p_kind NOT IN ('gmail', 'android', 'webhook') OR coalesce(length(trim(p_name)), 0) NOT BETWEEN 1 AND 80 THEN
    RAISE EXCEPTION 'bad_request' USING ERRCODE = '22023';
  END IF;
  IF (SELECT count(*) FROM public.finance_sources s WHERE s.user_id = v_user) >= 10 THEN
    RAISE EXCEPTION 'too_many_sources' USING ERRCODE = '22023';
  END IF;
  -- Two v4 UUIDs: 244 random bits.
  v_token := 'lfa_' || replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  INSERT INTO public.finance_sources (user_id, kind, name, token_hash)
  VALUES (v_user, p_kind, trim(p_name), encode(sha256(convert_to(v_token, 'UTF8')), 'hex'))
  RETURNING finance_sources.id INTO v_id;
  RETURN QUERY SELECT v_id, v_token;
END;
$$;

-- ── Engine helpers (not callable from outside) ───────────────────────
-- +1 money in, −1 money out, 0 unknown.
CREATE OR REPLACE FUNCTION public.finance_direction(p_kind TEXT)
RETURNS INTEGER LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN p_kind IN ('income', 'transfer_in', 'topup_in', 'refund', 'cashback', 'interest') THEN 1
    WHEN p_kind IN ('expense', 'transfer_out', 'topup_out', 'fee') THEN -1
    ELSE 0 END
$$;

CREATE OR REPLACE FUNCTION public.finance_is_transfer_kind(p_kind TEXT)
RETURNS BOOLEAN LANGUAGE sql IMMUTABLE AS $$
  SELECT p_kind IN ('transfer_in', 'transfer_out', 'topup_in', 'topup_out')
$$;

-- Writes one transaction row for the owner; returns its id.
CREATE OR REPLACE FUNCTION public.finance_write_tx(
  p_user UUID, p_type TEXT, p_amount NUMERIC, p_date DATE, p_title TEXT, p_category TEXT, p_account UUID, p_to_account UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_id UUID;
BEGIN
  INSERT INTO public.transactions (user_id, date, title, amount, type, category, account, account_id, to_account_id, is_recurring)
  VALUES (
    p_user, p_date, left(coalesce(nullif(trim(p_title), ''), 'Transaksi'), 200), p_amount, p_type,
    CASE WHEN p_type = 'transfer' THEN 'Transfer' ELSE coalesce(p_category, 'Lainnya') END,
    coalesce((SELECT a.name FROM public.financial_accounts a WHERE a.id = p_account), ''),
    p_account, CASE WHEN p_type = 'transfer' THEN p_to_account ELSE NULL END, false)
  RETURNING id INTO v_id;
  RETURN v_id;
END;
$$;

-- An event's account from the links: exact hint first, then the provider's catch-all.
CREATE OR REPLACE FUNCTION public.finance_resolve_account(p_user UUID, p_provider TEXT, p_hint TEXT)
RETURNS UUID
LANGUAGE sql STABLE
SET search_path = public, pg_catalog
AS $$
  SELECT l.account_id FROM public.finance_account_links l
   WHERE l.user_id = p_user AND l.provider = p_provider
     AND (l.hint = '' OR (p_hint IS NOT NULL AND lower(l.hint) = lower(p_hint)))
   ORDER BY (l.hint <> '') DESC
   LIMIT 1
$$;

-- What happens to one normalized event. Returns {id, outcome, reason}.
CREATE OR REPLACE FUNCTION public.finance_process_event(p_user UUID, p_source UUID, e JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  c_min_conf CONSTANT NUMERIC := 0.80;   -- below this an event waits in the inbox
  c_pair_window CONSTANT INTERVAL := '30 minutes';  -- both sides of a transfer happen close together
  c_dup_window CONSTANT INTERVAL := '15 minutes';   -- email and notification of the same transaction
  v_channel TEXT := e->>'channel';
  v_sid TEXT := e->>'source_event_id';
  v_ev public.finance_events;
  v_other public.finance_events;
  v_rule public.finance_rules;
  v_dir INTEGER;
  v_text TEXT;
  v_tx UUID;
  v_type TEXT;
  v_from UUID;
  v_to UUID;
  v_existing_type TEXT;
BEGIN
  SELECT * INTO v_ev FROM public.finance_events WHERE user_id = p_user AND channel = v_channel AND source_event_id = v_sid;
  IF FOUND THEN
    RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'replay', 'state', v_ev.state);
  END IF;

  INSERT INTO public.finance_events (
    user_id, source_id, channel, source_event_id, provider, parser, kind, status, amount, fee, currency,
    occurred_at, local_date, merchant, description, reference, account_hint, reported_balance,
    suggested_category, confidence, state, excerpt, account_id)
  VALUES (
    p_user, p_source, v_channel, v_sid, coalesce(nullif(e->>'provider', ''), 'unknown'), e->>'parser',
    coalesce(nullif(e->>'kind', ''), 'unknown'), coalesce(nullif(e->>'status', ''), 'success'),
    nullif(e->>'amount', '')::NUMERIC(14,2), coalesce(nullif(e->>'fee', '')::NUMERIC(14,2), 0), coalesce(nullif(e->>'currency', ''), 'IDR'),
    (e->>'occurred_at')::TIMESTAMPTZ, (e->>'local_date')::DATE,
    left(nullif(e->>'merchant', ''), 120), left(nullif(e->>'description', ''), 240), left(nullif(e->>'reference', ''), 80),
    left(nullif(e->>'account_hint', ''), 40), nullif(e->>'reported_balance', '')::NUMERIC(14,2),
    nullif(e->>'suggested_category', ''), least(1, greatest(0, coalesce((e->>'confidence')::NUMERIC, 0))),
    'review', left(nullif(e->>'excerpt', ''), 600),
    public.finance_resolve_account(p_user, coalesce(nullif(e->>'provider', ''), 'unknown'), nullif(e->>'account_hint', '')))
  RETURNING * INTO v_ev;

  v_dir := public.finance_direction(v_ev.kind);

  -- Not a finished transaction.
  IF v_ev.status IN ('failed', 'cancelled') THEN
    UPDATE public.finance_events SET state = 'ignored', reason = 'status_' || v_ev.status WHERE id = v_ev.id;
    RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'ignored', 'reason', 'status_' || v_ev.status);
  END IF;
  IF v_ev.status IN ('pending', 'reversal') OR v_ev.amount IS NULL OR v_ev.amount = 0 OR v_dir = 0 THEN
    UPDATE public.finance_events SET reason = CASE
      WHEN v_ev.status <> 'success' THEN 'status_' || v_ev.status
      WHEN v_ev.amount IS NULL OR v_ev.amount = 0 THEN 'no_amount'
      ELSE 'unknown_kind' END
     WHERE id = v_ev.id;
    RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'review');
  END IF;

  -- Duplicate: the same reference, or the same transaction from another channel.
  -- Two events from the same channel are never merged on amount alone.
  SELECT * INTO v_other FROM public.finance_events d
   WHERE d.user_id = p_user AND d.id <> v_ev.id AND d.state IN ('recorded', 'review', 'pending_pair')
     AND d.provider = v_ev.provider
     AND (
       -- same reference and same direction (both sides of one move share a reference)
       (v_ev.reference IS NOT NULL AND d.reference = v_ev.reference AND public.finance_direction(d.kind) = v_dir)
       OR (d.channel <> v_ev.channel AND d.amount = v_ev.amount
           AND public.finance_direction(d.kind) = v_dir
           AND abs(extract(epoch FROM d.occurred_at - v_ev.occurred_at)) <= extract(epoch FROM c_dup_window)
           AND (d.account_hint IS NULL OR v_ev.account_hint IS NULL OR lower(d.account_hint) = lower(v_ev.account_hint))
           -- an unclaimed sibling only: one email matches one notification
           AND NOT EXISTS (SELECT 1 FROM public.finance_events x WHERE x.linked_event_id = d.id AND x.state = 'duplicate' AND x.channel = v_ev.channel))
     )
   ORDER BY abs(extract(epoch FROM d.occurred_at - v_ev.occurred_at))
   LIMIT 1;
  IF FOUND THEN
    UPDATE public.finance_events SET state = 'duplicate', reason = CASE WHEN v_ev.reference IS NOT NULL AND v_other.reference = v_ev.reference THEN 'same_reference' ELSE 'other_channel' END,
           linked_event_id = v_other.id, transaction_id = v_other.transaction_id,
           account_id = coalesce(v_ev.account_id, v_other.account_id)
     WHERE id = v_ev.id;
    -- The email often knows more (reference, balance): keep it on the first event.
    UPDATE public.finance_events SET
      reference = coalesce(reference, v_ev.reference),
      reported_balance = coalesce(reported_balance, v_ev.reported_balance),
      merchant = coalesce(merchant, v_ev.merchant)
     WHERE id = v_other.id;
    RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'duplicate', 'of', v_other.id);
  END IF;

  -- The user's rules: longest matching pattern wins; user rules before learned ones.
  v_text := lower(coalesce(v_ev.merchant, '') || ' ' || coalesce(v_ev.description, ''));
  SELECT * INTO v_rule FROM public.finance_rules r
   WHERE r.user_id = p_user AND (r.provider IS NULL OR r.provider = v_ev.provider)
     AND position(lower(r.pattern) IN v_text) > 0
   ORDER BY (r.origin = 'user') DESC, length(r.pattern) DESC
   LIMIT 1;
  IF FOUND THEN
    UPDATE public.finance_rules SET hits = hits + 1, last_hit_at = now() WHERE id = v_rule.id;
    IF v_rule.action = 'ignore' THEN
      UPDATE public.finance_events SET state = 'ignored', reason = 'rule' WHERE id = v_ev.id;
      RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'ignored', 'reason', 'rule');
    END IF;
  END IF;

  IF v_ev.account_id IS NULL THEN
    UPDATE public.finance_events SET reason = 'unknown_account' WHERE id = v_ev.id;
    RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'review', 'reason', 'unknown_account');
  END IF;

  -- Transfer between own accounts: the other side already arrived.
  IF public.finance_is_transfer_kind(v_ev.kind) OR (v_rule.id IS NOT NULL AND v_rule.action = 'transfer') THEN
    -- Both sides of one message (same reference) landed on the same account,
    -- e.g. a pocket that is not an account of its own: no money moved.
    IF v_ev.reference IS NOT NULL THEN
      SELECT * INTO v_other FROM public.finance_events c
       WHERE c.user_id = p_user AND c.id <> v_ev.id AND c.provider = v_ev.provider AND c.reference = v_ev.reference
         AND public.finance_direction(c.kind) = -v_dir AND c.account_id = v_ev.account_id
         AND c.state IN ('pending_pair', 'review') AND c.transaction_id IS NULL
       LIMIT 1;
      IF FOUND THEN
        UPDATE public.finance_events SET state = 'ignored', reason = 'same_account', linked_event_id = v_other.id, pair_deadline = NULL WHERE id = v_ev.id;
        UPDATE public.finance_events SET state = 'ignored', reason = 'same_account', pair_deadline = NULL WHERE id = v_other.id;
        RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'ignored', 'reason', 'same_account');
      END IF;
    END IF;
    SELECT * INTO v_other FROM public.finance_events c
     WHERE c.user_id = p_user AND c.id <> v_ev.id AND c.state IN ('pending_pair', 'recorded', 'review')
       AND c.linked_event_id IS NULL
       AND public.finance_direction(c.kind) = -v_dir
       AND public.finance_is_transfer_kind(c.kind)
       AND c.amount = v_ev.amount
       AND c.account_id IS NOT NULL AND c.account_id <> v_ev.account_id
       AND abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at)) <= extract(epoch FROM c_pair_window)
       AND NOT EXISTS (SELECT 1 FROM public.finance_events x WHERE x.linked_event_id = c.id)
     ORDER BY abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at))
     LIMIT 1;
    IF FOUND AND v_other.transaction_id IS NOT NULL
       AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = v_other.transaction_id AND t.type = 'transfer') THEN
      -- Already written as a transfer (by a rule): this is its other side.
      UPDATE public.finance_events SET state = 'duplicate', reason = 'transfer_other_side', linked_event_id = v_other.id, transaction_id = v_other.transaction_id
       WHERE id = v_ev.id;
      RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'duplicate', 'reason', 'transfer_other_side');
    END IF;
    IF FOUND THEN
      v_from := CASE WHEN v_dir < 0 THEN v_ev.account_id ELSE v_other.account_id END;
      v_to := CASE WHEN v_dir < 0 THEN v_other.account_id ELSE v_ev.account_id END;
      IF least(v_ev.confidence, v_other.confidence) < c_min_conf THEN
        -- Both sides seen but one is unsure: let the owner confirm the pair.
        UPDATE public.finance_events SET reason = 'possible_transfer', linked_event_id = v_other.id WHERE id = v_ev.id;
        IF v_other.state = 'pending_pair' THEN
          UPDATE public.finance_events SET state = 'review', reason = 'possible_transfer', pair_deadline = NULL WHERE id = v_other.id;
        END IF;
        RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'review', 'reason', 'possible_transfer');
      END IF;
      IF v_other.transaction_id IS NOT NULL THEN
        SELECT t.type INTO v_existing_type FROM public.transactions t WHERE t.id = v_other.transaction_id;
      END IF;
      IF v_other.transaction_id IS NOT NULL AND v_existing_type IN ('income', 'expense') THEN
        -- The other side was already written as income or spending: turn it into the transfer.
        UPDATE public.transactions SET type = 'transfer', category = 'Transfer', account_id = v_from, to_account_id = v_to,
               account = coalesce((SELECT a.name FROM public.financial_accounts a WHERE a.id = v_from), account)
         WHERE id = v_other.transaction_id AND user_id = p_user;
        v_tx := v_other.transaction_id;
      ELSIF v_other.transaction_id IS NOT NULL THEN
        v_tx := v_other.transaction_id;
      ELSE
        v_tx := public.finance_write_tx(p_user, 'transfer', v_ev.amount, least(v_ev.local_date, v_other.local_date),
          coalesce(v_ev.description, v_other.description, 'Transfer'), NULL, v_from, v_to);
      END IF;
      UPDATE public.finance_events SET state = 'recorded', reason = 'transfer_pair', transaction_id = v_tx, linked_event_id = v_other.id, pair_deadline = NULL
       WHERE id = v_ev.id;
      UPDATE public.finance_events SET state = 'recorded', reason = 'transfer_pair', transaction_id = v_tx, pair_deadline = NULL
       WHERE id = v_other.id;
      -- Only the fee is spending.
      IF (CASE WHEN v_dir < 0 THEN v_ev.fee ELSE v_other.fee END) > 0 THEN
        PERFORM public.finance_write_tx(p_user, 'expense', CASE WHEN v_dir < 0 THEN v_ev.fee ELSE v_other.fee END,
          least(v_ev.local_date, v_other.local_date), 'Biaya admin', 'Biaya Admin', v_from, NULL);
      END IF;
      RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'recorded', 'reason', 'transfer_pair', 'transaction_id', v_tx);
    END IF;

    -- The other side was already written as a transfer (from a rule): this is its echo.
    SELECT * INTO v_other FROM public.finance_events c
     WHERE c.user_id = p_user AND c.state = 'recorded' AND c.transaction_id IS NOT NULL
       AND c.amount = v_ev.amount AND public.finance_direction(c.kind) = -v_dir
       AND abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at)) <= extract(epoch FROM c_pair_window)
       AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = c.transaction_id AND t.type = 'transfer'
                   AND (t.account_id = v_ev.account_id OR t.to_account_id = v_ev.account_id))
       AND NOT EXISTS (SELECT 1 FROM public.finance_events x WHERE x.linked_event_id = c.id)
     LIMIT 1;
    IF FOUND THEN
      UPDATE public.finance_events SET state = 'duplicate', reason = 'transfer_other_side', linked_event_id = v_other.id, transaction_id = v_other.transaction_id
       WHERE id = v_ev.id;
      RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'duplicate', 'reason', 'transfer_other_side');
    END IF;

    -- A rule names the other account: write the transfer now.
    IF v_rule.id IS NOT NULL AND v_rule.action = 'transfer' AND v_rule.to_account_id <> v_ev.account_id
       AND v_ev.confidence >= c_min_conf THEN
      v_from := CASE WHEN v_dir < 0 THEN v_ev.account_id ELSE v_rule.to_account_id END;
      v_to := CASE WHEN v_dir < 0 THEN v_rule.to_account_id ELSE v_ev.account_id END;
      v_tx := public.finance_write_tx(p_user, 'transfer', v_ev.amount, v_ev.local_date, coalesce(v_ev.description, 'Transfer'), NULL, v_from, v_to);
      UPDATE public.finance_events SET state = 'recorded', reason = 'rule_transfer', transaction_id = v_tx WHERE id = v_ev.id;
      IF v_dir < 0 AND v_ev.fee > 0 THEN
        PERFORM public.finance_write_tx(p_user, 'expense', v_ev.fee, v_ev.local_date, 'Biaya admin', 'Biaya Admin', v_from, NULL);
      END IF;
      RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'recorded', 'reason', 'rule_transfer', 'transaction_id', v_tx);
    END IF;

    -- Wait a while for the other side before deciding.
    IF public.finance_is_transfer_kind(v_ev.kind) THEN
      UPDATE public.finance_events SET state = 'pending_pair', reason = 'waiting_pair', pair_deadline = now() + interval '2 hours'
       WHERE id = v_ev.id;
      RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'pending_pair');
    END IF;
  END IF;

  IF v_ev.confidence < c_min_conf THEN
    UPDATE public.finance_events SET reason = 'low_confidence' WHERE id = v_ev.id;
    RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'review', 'reason', 'low_confidence');
  END IF;

  v_type := CASE WHEN v_dir > 0 THEN 'income' ELSE 'expense' END;
  v_tx := public.finance_write_tx(p_user, v_type, v_ev.amount, v_ev.local_date,
    coalesce(v_ev.merchant, v_ev.description), CASE WHEN v_rule.id IS NOT NULL AND v_rule.action = 'category' THEN v_rule.category ELSE v_ev.suggested_category END,
    v_ev.account_id, NULL);
  IF v_dir < 0 AND v_ev.fee > 0 THEN
    PERFORM public.finance_write_tx(p_user, 'expense', v_ev.fee, v_ev.local_date, 'Biaya admin', 'Biaya Admin', v_ev.account_id, NULL);
  END IF;
  UPDATE public.finance_events SET state = 'recorded', reason = CASE WHEN v_rule.id IS NOT NULL THEN 'rule' ELSE 'parsed' END, transaction_id = v_tx
   WHERE id = v_ev.id;
  RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'recorded', 'transaction_id', v_tx);
END;
$$;

-- Housekeeping, run on every call: transfers that waited long enough, retention.
CREATE OR REPLACE FUNCTION public.finance_maintain(p_user UUID)
RETURNS VOID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_ev public.finance_events;
  v_other public.finance_events;
  v_tx UUID;
BEGIN
  FOR v_ev IN SELECT * FROM public.finance_events
               WHERE user_id = p_user AND state = 'pending_pair' AND pair_deadline < now() FOR UPDATE LOOP
    -- The same message named the other side, but its account is not linked yet:
    -- a move between own accounts, not spending. Let the owner pick the account.
    SELECT * INTO v_other FROM public.finance_events c
     WHERE c.user_id = p_user AND c.id <> v_ev.id AND v_ev.reference IS NOT NULL
       AND c.provider = v_ev.provider AND c.reference = v_ev.reference
       AND public.finance_direction(c.kind) = -public.finance_direction(v_ev.kind)
       AND c.state = 'review'
     LIMIT 1;
    IF FOUND THEN
      UPDATE public.finance_events SET state = 'review', reason = 'possible_transfer', linked_event_id = v_other.id, pair_deadline = NULL WHERE id = v_ev.id;
      UPDATE public.finance_events SET reason = 'possible_transfer' WHERE id = v_other.id;
      CONTINUE;
    END IF;
    IF v_ev.confidence >= 0.80 AND v_ev.account_id IS NOT NULL THEN
      -- No other side came: a transfer to or from someone else.
      v_tx := public.finance_write_tx(p_user, CASE WHEN public.finance_direction(v_ev.kind) > 0 THEN 'income' ELSE 'expense' END,
        v_ev.amount, v_ev.local_date, coalesce(v_ev.merchant, v_ev.description), v_ev.suggested_category, v_ev.account_id, NULL);
      IF public.finance_direction(v_ev.kind) < 0 AND v_ev.fee > 0 THEN
        PERFORM public.finance_write_tx(p_user, 'expense', v_ev.fee, v_ev.local_date, 'Biaya admin', 'Biaya Admin', v_ev.account_id, NULL);
      END IF;
      UPDATE public.finance_events SET state = 'recorded', reason = 'no_pair', transaction_id = v_tx, pair_deadline = NULL WHERE id = v_ev.id;
    ELSE
      UPDATE public.finance_events SET state = 'review', reason = 'no_pair', pair_deadline = NULL WHERE id = v_ev.id;
    END IF;
  END LOOP;
  -- Masked text is kept 30 days for review, sync history 90 days.
  UPDATE public.finance_events SET excerpt = NULL
   WHERE user_id = p_user AND excerpt IS NOT NULL AND created_at < now() - interval '30 days' AND state <> 'review';
  DELETE FROM public.finance_sync_log WHERE user_id = p_user AND created_at < now() - interval '90 days';
END;
$$;

-- ── The entry point for /api/finance/ingest ──────────────────────────
-- p_events: array of normalized events (see src/lib/finance-automation/types.ts).
-- p_skipped: messages the API dropped before sending (OTP, chat, promo), counted only.
CREATE OR REPLACE FUNCTION public.finance_ingest(p_token TEXT, p_events JSONB, p_skipped INTEGER DEFAULT 0)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_src public.finance_sources;
  e JSONB;
  r JSONB;
  v_results JSONB := '[]'::JSONB;
  n_rec INTEGER := 0; n_rev INTEGER := 0; n_dup INTEGER := 0; n_ign INTEGER := 0; n_fail INTEGER := 0;
BEGIN
  IF p_token IS NULL OR length(p_token) NOT BETWEEN 20 AND 128 THEN
    RAISE EXCEPTION 'invalid_token' USING ERRCODE = '22023';
  END IF;
  SELECT * INTO v_src FROM public.finance_sources WHERE token_hash = encode(sha256(convert_to(p_token, 'UTF8')), 'hex');
  IF NOT FOUND THEN
    RAISE EXCEPTION 'invalid_token' USING ERRCODE = '22023';
  END IF;
  IF p_events IS NULL OR jsonb_typeof(p_events) <> 'array' OR jsonb_array_length(p_events) > 100 THEN
    RAISE EXCEPTION 'bad_request' USING ERRCODE = '22023';
  END IF;
  -- One call at a time per owner, so two sources cannot both write the same transfer.
  PERFORM pg_advisory_xact_lock(hashtext('finance_ingest:' || v_src.user_id::text));
  IF (SELECT count(*) FROM public.finance_events WHERE source_id = v_src.id AND created_at > now() - interval '1 minute') > 300 THEN
    RAISE EXCEPTION 'rate_limited' USING ERRCODE = '22023';
  END IF;
  UPDATE public.finance_sources SET last_seen_at = now() WHERE id = v_src.id;

  FOR e IN SELECT value FROM jsonb_array_elements(p_events) LOOP
    BEGIN
      r := public.finance_process_event(v_src.user_id, v_src.id, e);
    EXCEPTION WHEN OTHERS THEN
      -- Never lose a message silently: keep a failed row the owner can see.
      INSERT INTO public.finance_events (user_id, source_id, channel, source_event_id, provider, occurred_at, local_date, state, reason, excerpt)
      VALUES (v_src.user_id, v_src.id,
              CASE WHEN e->>'channel' IN ('email', 'notification', 'statement', 'webhook') THEN e->>'channel' ELSE 'webhook' END,
              left(coalesce(nullif(e->>'source_event_id', ''), gen_random_uuid()::text), 200),
              coalesce(nullif(left(e->>'provider', 30), ''), 'unknown'), now(), current_date, 'failed', left(SQLERRM, 200),
              left(nullif(e->>'excerpt', ''), 600))
      ON CONFLICT (user_id, channel, source_event_id) DO NOTHING;
      r := jsonb_build_object('outcome', 'failed', 'reason', left(SQLERRM, 200));
      UPDATE public.finance_sources SET last_error = left(SQLERRM, 200), last_error_at = now() WHERE id = v_src.id;
    END;
    v_results := v_results || jsonb_build_array(r);
    CASE r->>'outcome'
      WHEN 'recorded' THEN n_rec := n_rec + 1;
      WHEN 'review' THEN n_rev := n_rev + 1;
      WHEN 'pending_pair' THEN n_rev := n_rev + 1;
      WHEN 'duplicate' THEN n_dup := n_dup + 1;
      WHEN 'replay' THEN n_dup := n_dup + 1;
      WHEN 'ignored' THEN n_ign := n_ign + 1;
      ELSE n_fail := n_fail + 1;
    END CASE;
  END LOOP;

  PERFORM public.finance_maintain(v_src.user_id);
  IF jsonb_array_length(p_events) > 0 OR coalesce(p_skipped, 0) > 0 THEN
    INSERT INTO public.finance_sync_log (user_id, source_id, received, recorded, review, duplicate, ignored, failed, skipped)
    VALUES (v_src.user_id, v_src.id, jsonb_array_length(p_events), n_rec, n_rev, n_dup, n_ign, n_fail, greatest(0, coalesce(p_skipped, 0)));
  END IF;
  RETURN jsonb_build_object('results', v_results, 'recorded', n_rec, 'review', n_rev, 'duplicate', n_dup, 'ignored', n_ign, 'failed', n_fail);
END;
$$;

REVOKE ALL ON FUNCTION public.create_finance_source(TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finance_write_tx(UUID, TEXT, NUMERIC, DATE, TEXT, TEXT, UUID, UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finance_resolve_account(UUID, TEXT, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finance_process_event(UUID, UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finance_maintain(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finance_ingest(TEXT, JSONB, INTEGER) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.create_finance_source(TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.finance_ingest(TEXT, JSONB, INTEGER) TO anon, authenticated;
