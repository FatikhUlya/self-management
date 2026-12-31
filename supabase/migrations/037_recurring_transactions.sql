-- 037: recurring transactions.
--
-- recurring_transactions holds the schedules the owner made. Drafts are worked
-- out from them in the app and never stored, so nothing touches a balance or a
-- budget before it is confirmed. recurring_entries remembers what became of
-- each due date: recorded, already there, or skipped.
--
-- Additive only: two new tables. No existing table, column or row is changed;
-- transactions.is_recurring and recurring_interval stay the markers they were.
--
-- To undo (transactions already recorded stay):
--   DROP TABLE IF EXISTS public.recurring_entries;
--   DROP TABLE IF EXISTS public.recurring_transactions;

CREATE TABLE IF NOT EXISTS public.recurring_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
  title TEXT NOT NULL CHECK (length(btrim(title)) > 0),
  amount NUMERIC(14,2) NOT NULL CHECK (amount > 0),
  category TEXT NOT NULL,
  account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL,
  notes TEXT,
  repeat_every TEXT NOT NULL CHECK (repeat_every IN ('daily', 'weekly', 'monthly', 'yearly')),
  -- The date the repeats are counted from. Kept apart from from_date so that
  -- "every 31st" is still the 31st after a short month.
  anchor_date DATE NOT NULL,
  -- Due dates before this one are not offered (a new start, a pause, "skip all").
  from_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'paused', 'stopped')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_recurring_transactions_user ON public.recurring_transactions(user_id);

CREATE TABLE IF NOT EXISTS public.recurring_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recurring_id UUID NOT NULL REFERENCES public.recurring_transactions(id) ON DELETE CASCADE,
  due_date DATE NOT NULL,
  result TEXT NOT NULL CHECK (result IN ('recorded', 'matched', 'skipped')),
  transaction_id UUID REFERENCES public.transactions(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  -- One answer per due date, also when two devices answer at once.
  UNIQUE (recurring_id, due_date)
);
CREATE INDEX IF NOT EXISTS idx_recurring_entries_user ON public.recurring_entries(user_id);
CREATE INDEX IF NOT EXISTS idx_recurring_entries_tx ON public.recurring_entries(transaction_id);

ALTER TABLE public.recurring_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recurring_entries ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "recurring_transactions_own" ON public.recurring_transactions;
CREATE POLICY "recurring_transactions_own" ON public.recurring_transactions FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP POLICY IF EXISTS "recurring_entries_own" ON public.recurring_entries;
CREATE POLICY "recurring_entries_own" ON public.recurring_entries FOR ALL TO authenticated
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid() AND EXISTS (SELECT 1 FROM public.recurring_transactions r WHERE r.id = recurring_id AND r.user_id = auth.uid()));

REVOKE ALL ON public.recurring_transactions, public.recurring_entries FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.recurring_transactions, public.recurring_entries TO authenticated;
