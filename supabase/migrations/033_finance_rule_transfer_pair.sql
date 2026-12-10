-- 033: Transfers to the owner's own shop, and the engine at its latest.
--
-- A rule "text contains X → transfer to account A" now also joins an
-- event that already arrived on account A as plain income or spending: a
-- QRIS payment from a bank to the owner's own shop (DANA Bisnis says
-- "Pembayaran Masuk") becomes one transfer instead of spending + income,
-- whichever side arrives first. When the bank side does not name the shop
-- (myBCA: "You spent … at Payment"), the pair waits in the inbox as a
-- possible transfer instead of counting as spending and income.
--
-- Functions only (CREATE OR REPLACE): no table, column or row changes, so
-- nothing to back up. It also restates finance_maintain, so a database that
-- ran an earlier draft of 032 ends up with the same engine as the tests.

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

    -- Money into the owner's own shop, and a payment of the same amount just
    -- left another own account without naming the shop (myBCA says "at
    -- Payment"): probably the owner paying themself. One tap to confirm.
    IF v_rule.id IS NOT NULL AND v_rule.action = 'transfer' AND v_rule.to_account_id = v_ev.account_id AND v_dir > 0 THEN
      SELECT * INTO v_other FROM public.finance_events c
       WHERE c.user_id = p_user AND c.id <> v_ev.id AND c.state = 'recorded'
         AND c.account_id IS NOT NULL AND c.account_id <> v_ev.account_id AND c.amount = v_ev.amount
         AND public.finance_direction(c.kind) = -1 AND c.linked_event_id IS NULL
         AND abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at)) <= extract(epoch FROM c_dup_window)
         AND NOT EXISTS (SELECT 1 FROM public.finance_events x WHERE x.linked_event_id = c.id)
         AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = c.transaction_id AND t.type = 'expense')
       ORDER BY abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at))
       LIMIT 1;
      IF FOUND THEN
        UPDATE public.finance_events SET reason = 'possible_transfer', linked_event_id = v_other.id WHERE id = v_ev.id;
        RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'review', 'reason', 'possible_transfer');
      END IF;
    END IF;

    -- A rule names the other account, and that account's side already came in
    -- as plain income or spending (e.g. a QRIS payment to the owner's own
    -- shop, whose wallet says "payment received"): make both one transfer.
    IF v_rule.id IS NOT NULL AND v_rule.action = 'transfer' AND v_rule.to_account_id <> v_ev.account_id
       AND v_ev.confidence >= c_min_conf THEN
      SELECT * INTO v_other FROM public.finance_events c
       WHERE c.user_id = p_user AND c.id <> v_ev.id AND c.state IN ('recorded', 'review')
         AND c.account_id = v_rule.to_account_id AND c.amount = v_ev.amount
         AND public.finance_direction(c.kind) = -v_dir
         AND c.linked_event_id IS NULL
         AND abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at)) <= extract(epoch FROM c_pair_window)
         AND NOT EXISTS (SELECT 1 FROM public.finance_events x WHERE x.linked_event_id = c.id)
         AND (c.transaction_id IS NULL OR EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = c.transaction_id AND t.type IN ('income', 'expense')))
       ORDER BY abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at))
       LIMIT 1;
      IF FOUND THEN
        v_from := CASE WHEN v_dir < 0 THEN v_ev.account_id ELSE v_other.account_id END;
        v_to := CASE WHEN v_dir < 0 THEN v_other.account_id ELSE v_ev.account_id END;
        IF v_other.transaction_id IS NOT NULL THEN
          UPDATE public.transactions SET type = 'transfer', category = 'Transfer', account_id = v_from, to_account_id = v_to,
                 account = coalesce((SELECT a.name FROM public.financial_accounts a WHERE a.id = v_from), account)
           WHERE id = v_other.transaction_id AND user_id = p_user;
          v_tx := v_other.transaction_id;
        ELSE
          v_tx := public.finance_write_tx(p_user, 'transfer', v_ev.amount, least(v_ev.local_date, v_other.local_date),
            coalesce(v_ev.description, v_ev.merchant, 'Transfer'), NULL, v_from, v_to);
        END IF;
        UPDATE public.finance_events SET state = 'recorded', reason = 'transfer_pair', transaction_id = v_tx, linked_event_id = v_other.id, pair_deadline = NULL
         WHERE id = v_ev.id;
        UPDATE public.finance_events SET state = 'recorded', reason = 'transfer_pair', transaction_id = v_tx, pair_deadline = NULL
         WHERE id = v_other.id;
        IF v_dir < 0 AND v_ev.fee > 0 THEN
          PERFORM public.finance_write_tx(p_user, 'expense', v_ev.fee, v_ev.local_date, 'Biaya admin', 'Biaya Admin', v_from, NULL);
        END IF;
        RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'recorded', 'reason', 'transfer_pair', 'transaction_id', v_tx);
      END IF;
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

  -- The other order: the owner's shop already took this amount as income
  -- (a rule sends that shop's payments to its account), and now a payment
  -- with no shop name leaves another own account. One tap to confirm.
  IF v_dir < 0 AND v_rule.id IS NULL THEN
    SELECT * INTO v_other FROM public.finance_events c
     WHERE c.user_id = p_user AND c.id <> v_ev.id AND c.state = 'recorded'
       AND c.account_id IS NOT NULL AND c.account_id <> v_ev.account_id AND c.amount = v_ev.amount
       AND public.finance_direction(c.kind) = 1 AND c.linked_event_id IS NULL
       AND abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at)) <= extract(epoch FROM c_dup_window)
       AND NOT EXISTS (SELECT 1 FROM public.finance_events x WHERE x.linked_event_id = c.id)
       AND EXISTS (SELECT 1 FROM public.transactions t WHERE t.id = c.transaction_id AND t.type = 'income')
       AND EXISTS (SELECT 1 FROM public.finance_rules r
                    WHERE r.user_id = p_user AND r.action = 'transfer' AND r.to_account_id = c.account_id
                      AND position(lower(r.pattern) IN lower(coalesce(c.merchant, '') || ' ' || coalesce(c.description, ''))) > 0)
     ORDER BY abs(extract(epoch FROM c.occurred_at - v_ev.occurred_at))
     LIMIT 1;
    IF FOUND THEN
      UPDATE public.finance_events SET reason = 'possible_transfer', linked_event_id = v_other.id WHERE id = v_ev.id;
      RETURN jsonb_build_object('id', v_ev.id, 'outcome', 'review', 'reason', 'possible_transfer');
    END IF;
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


REVOKE ALL ON FUNCTION public.finance_process_event(UUID, UUID, JSONB) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.finance_maintain(UUID) FROM PUBLIC;
