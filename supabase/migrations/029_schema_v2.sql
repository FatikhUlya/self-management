-- ============================================================
-- 029 — Schema v2 (additive only)
--
-- Adds the columns and tables the redesigned app uses. Nothing is
-- dropped or renamed, so the current app keeps working after this runs.
-- Safe to run more than once.
-- Run after 028. The data itself moves in 030.
-- ============================================================

-- ── Bookkeeping ─────────────────────────────────────────────

-- Which data migrations have run.
CREATE TABLE IF NOT EXISTS public.app_migrations (
  id TEXT PRIMARY KEY,
  applied_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  runs INTEGER NOT NULL DEFAULT 1
);
ALTER TABLE public.app_migrations ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "app_migrations_read" ON public.app_migrations;
CREATE POLICY "app_migrations_read" ON public.app_migrations FOR SELECT TO authenticated USING (true);

-- Every row moved by 030: where it came from and where it went.
CREATE TABLE IF NOT EXISTS public.legacy_id_map (
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  old_table TEXT NOT NULL,
  old_id UUID NOT NULL,
  new_table TEXT NOT NULL,
  new_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (old_table, old_id, new_table)
);
CREATE INDEX IF NOT EXISTS idx_legacy_id_map_user ON public.legacy_id_map(user_id);
ALTER TABLE public.legacy_id_map ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "legacy_id_map_own" ON public.legacy_id_map;
CREATE POLICY "legacy_id_map_own" ON public.legacy_id_map FOR SELECT TO authenticated USING (user_id = auth.uid());

-- Rows that 030 merges away (duplicates, second half of a transfer) are
-- kept here in full instead of being lost.
CREATE TABLE IF NOT EXISTS public.legacy_rows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  table_name TEXT NOT NULL,
  row_id UUID NOT NULL,
  reason TEXT NOT NULL,
  row_data JSONB NOT NULL,
  archived_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (table_name, row_id)
);
ALTER TABLE public.legacy_rows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "legacy_rows_own" ON public.legacy_rows;
CREATE POLICY "legacy_rows_own" ON public.legacy_rows FOR SELECT TO authenticated USING (user_id = auth.uid());

-- ── updated_at, set by the database ─────────────────────────

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END $$;

DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'dictionary', 'feedback_requests', 'financial_accounts', 'focus_sessions', 'goal_targets',
    'growth_goal_milestones', 'habit_logs', 'learning_modules', 'learning_subjects',
    'rule_compliance_logs', 'self_assessment_domains', 'self_rules', 'wishlist_items',
    'workout_exercises', 'workout_sets', 'feedback_responses', 'feedback_response_domains'
  ] LOOP
    EXECUTE format('ALTER TABLE public.%I ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now()', t);
  END LOOP;

  FOR t IN
    SELECT c.table_name FROM information_schema.columns c
    JOIN information_schema.tables tb ON tb.table_schema = c.table_schema AND tb.table_name = c.table_name
    WHERE c.table_schema = 'public' AND c.column_name = 'updated_at' AND tb.table_type = 'BASE TABLE'
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%s_updated_at ON public.%I', t, t);
    EXECUTE format('CREATE TRIGGER trg_%s_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at()', t, t);
  END LOOP;
END $$;

-- ── users ───────────────────────────────────────────────────

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS theme TEXT NOT NULL DEFAULT 'light';
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_theme_check;
ALTER TABLE public.users ADD CONSTRAINT users_theme_check CHECK (theme IN ('light', 'dark', 'system'));
-- 1 = data as the old app wrote it; 2 = after 030.
ALTER TABLE public.users ADD COLUMN IF NOT EXISTS schema_version INTEGER NOT NULL DEFAULT 1;

-- ── Tasks (agenda items of kind "task" move here) ───────────

ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS start_time TIME;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS end_time TIME;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS life_goal_id UUID REFERENCES public.life_goals(id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS google_sync BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS sort_order INTEGER;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS legacy JSONB;
CREATE INDEX IF NOT EXISTS idx_tasks_user_due ON public.tasks(user_id, due);
CREATE INDEX IF NOT EXISTS idx_tasks_life_goal ON public.tasks(life_goal_id) WHERE life_goal_id IS NOT NULL;

-- ── Events (next_day_plans; "task" rows are moved to tasks by 030) ──

ALTER TABLE public.next_day_plans ALTER COLUMN start_time DROP NOT NULL;
ALTER TABLE public.next_day_plans ALTER COLUMN end_time DROP NOT NULL;
ALTER TABLE public.next_day_plans ADD COLUMN IF NOT EXISTS all_day BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.next_day_plans ADD COLUMN IF NOT EXISTS end_date DATE;
ALTER TABLE public.next_day_plans ADD COLUMN IF NOT EXISTS google_sync BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.next_day_plans ADD COLUMN IF NOT EXISTS google_origin TEXT;
ALTER TABLE public.next_day_plans DROP CONSTRAINT IF EXISTS next_day_plans_google_origin_check;
ALTER TABLE public.next_day_plans ADD CONSTRAINT next_day_plans_google_origin_check CHECK (google_origin IN ('lifeos', 'google'));
ALTER TABLE public.next_day_plans ADD COLUMN IF NOT EXISTS migrated_task_id UUID REFERENCES public.tasks(id) ON DELETE SET NULL;
ALTER TABLE public.next_day_plans ADD COLUMN IF NOT EXISTS legacy JSONB;
CREATE INDEX IF NOT EXISTS idx_next_day_plans_user_date ON public.next_day_plans(user_id, date);

-- ── Projects, inbox ─────────────────────────────────────────

ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS life_goal_id UUID REFERENCES public.life_goals(id) ON DELETE SET NULL;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS description TEXT;
ALTER TABLE public.projects ADD COLUMN IF NOT EXISTS legacy JSONB;

-- What a note became: {"type": "task"|"project"|"goal", "id": "<uuid>"}.
ALTER TABLE public.ideas ADD COLUMN IF NOT EXISTS converted_to JSONB;

-- ── Goals: annual goals are the only goal system ────────────

ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS metric_unit TEXT;
ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS metric_start NUMERIC;
ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS metric_target NUMERIC;
ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS metric_current NUMERIC;
ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS target_date DATE;
ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS self_domain_key TEXT;
-- Goals created by 030 from old systems; the app asks the user to review them once.
ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS needs_review BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE public.life_goals ADD COLUMN IF NOT EXISTS legacy JSONB;

ALTER TABLE public.goal_targets DROP CONSTRAINT IF EXISTS goal_targets_period_type_check;
ALTER TABLE public.goal_targets ADD CONSTRAINT goal_targets_period_type_check
  CHECK (period_type IN ('year', 'quarter', 'month', 'week', 'day', 'none'));
ALTER TABLE public.goal_targets ADD COLUMN IF NOT EXISTS target_value NUMERIC;
ALTER TABLE public.goal_targets ADD COLUMN IF NOT EXISTS current_value NUMERIC;
ALTER TABLE public.goal_targets ADD COLUMN IF NOT EXISTS unit TEXT;
ALTER TABLE public.goal_targets ADD COLUMN IF NOT EXISTS sort_order INTEGER;
ALTER TABLE public.goal_targets ADD COLUMN IF NOT EXISTS legacy JSONB;

-- goal_targets.task_id was TEXT without a foreign key. Links to tasks that
-- no longer exist are cleared (kept in legacy), then the column becomes a
-- real uuid reference. The current app still writes it as a string, which
-- Postgres accepts for a uuid column.
DO $$
BEGIN
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'goal_targets' AND column_name = 'task_id') = 'text' THEN
    UPDATE public.goal_targets gt
       SET legacy = coalesce(gt.legacy, '{}'::jsonb) || jsonb_build_object('task_id', gt.task_id),
           task_id = NULL
     WHERE gt.task_id IS NOT NULL
       AND (gt.task_id !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            OR NOT EXISTS (SELECT 1 FROM public.tasks t WHERE t.id::text = gt.task_id));
    ALTER TABLE public.goal_targets ALTER COLUMN task_id TYPE UUID USING task_id::uuid;
    ALTER TABLE public.goal_targets
      ADD CONSTRAINT goal_targets_task_id_fkey FOREIGN KEY (task_id) REFERENCES public.tasks(id) ON DELETE SET NULL;
  END IF;
END $$;

-- ── Habits ──────────────────────────────────────────────────

ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS life_goal_id UUID REFERENCES public.life_goals(id) ON DELETE SET NULL;
ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS sort_order INTEGER;
-- Archived habits keep their history and leave the daily list.
ALTER TABLE public.habits ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

-- ── Journal: one entry per day, daily review included ───────

ALTER TABLE public.journals ADD COLUMN IF NOT EXISTS day_score INTEGER;
ALTER TABLE public.journals DROP CONSTRAINT IF EXISTS journals_day_score_check;
ALTER TABLE public.journals ADD CONSTRAINT journals_day_score_check CHECK (day_score BETWEEN 1 AND 5);
ALTER TABLE public.journals ADD COLUMN IF NOT EXISTS day_note TEXT;
-- {"water": 5, "prayers": {"subuh": true, ...}}
ALTER TABLE public.journals ADD COLUMN IF NOT EXISTS checks JSONB;
-- {"drains": "...", "stress": "...", "helpers": "..."}
ALTER TABLE public.journals ADD COLUMN IF NOT EXISTS wellbeing JSONB;
ALTER TABLE public.journals ADD COLUMN IF NOT EXISTS legacy JSONB;
-- An entry can now start from a water or prayer check: mood and energy stay
-- empty until written, instead of defaulting to 3.
ALTER TABLE public.journals ALTER COLUMN mood DROP DEFAULT;
ALTER TABLE public.journals ALTER COLUMN energy DROP DEFAULT;

-- ── Periodic reviews ────────────────────────────────────────

ALTER TABLE public.reviews DROP CONSTRAINT IF EXISTS reviews_period_check;
ALTER TABLE public.reviews ADD CONSTRAINT reviews_period_check
  CHECK (period IN ('daily', 'weekly', 'monthly', 'quarterly', 'yearly'));
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS period_start DATE;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS period_end DATE;
-- {"wins": "...", "lessons": "...", "challenges": "...", "focus": "...", "stop": "...", ...}
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS answers JSONB;
ALTER TABLE public.reviews ADD COLUMN IF NOT EXISTS legacy JSONB;
CREATE INDEX IF NOT EXISTS idx_reviews_user_period ON public.reviews(user_id, period, period_start);

-- ── Money ───────────────────────────────────────────────────

ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_type_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_type_check CHECK (type IN ('income', 'expense', 'transfer'));
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL;
-- Destination account of a transfer.
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS to_account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL;
ALTER TABLE public.transactions ADD COLUMN IF NOT EXISTS legacy JSONB;
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_transfer_accounts_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_transfer_accounts_check
  CHECK (type <> 'transfer' OR to_account_id IS NULL OR to_account_id IS DISTINCT FROM account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user_date ON public.transactions(user_id, date);
CREATE INDEX IF NOT EXISTS idx_transactions_account ON public.transactions(account_id);
CREATE INDEX IF NOT EXISTS idx_transactions_to_account ON public.transactions(to_account_id);

-- An account with transactions is archived, not deleted.
ALTER TABLE public.financial_accounts ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;
ALTER TABLE public.financial_accounts ADD COLUMN IF NOT EXISTS sort_order INTEGER;

ALTER TABLE public.financial_goals ADD COLUMN IF NOT EXISTS life_goal_id UUID REFERENCES public.life_goals(id) ON DELETE SET NULL;
ALTER TABLE public.financial_goals ADD COLUMN IF NOT EXISTS account_id UUID REFERENCES public.financial_accounts(id) ON DELETE SET NULL;

-- ── Self profile: the "what kind of person am I" catalog ────

CREATE TABLE IF NOT EXISTS public.self_profile_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('strength', 'weakness', 'value', 'trait', 'interest', 'trigger', 'energizer', 'other')),
  title TEXT NOT NULL,
  description TEXT,
  -- A concrete example that shows it.
  evidence TEXT,
  rating INTEGER CHECK (rating BETWEEN 1 AND 5),
  domain_key TEXT,
  sort_order INTEGER,
  legacy JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_self_profile_items_user ON public.self_profile_items(user_id, kind);
ALTER TABLE public.self_profile_items ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "self_profile_items_own" ON public.self_profile_items;
CREATE POLICY "self_profile_items_own" ON public.self_profile_items
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
DROP TRIGGER IF EXISTS trg_self_profile_items_updated_at ON public.self_profile_items;
CREATE TRIGGER trg_self_profile_items_updated_at BEFORE UPDATE ON public.self_profile_items
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ── Workout programs (Push/Pull/Leg …) become editable records ──

ALTER TABLE public.life_records DROP CONSTRAINT IF EXISTS life_records_kind_check;
ALTER TABLE public.life_records ADD CONSTRAINT life_records_kind_check CHECK (kind IN (
  'decision','lesson','body','career','site_visit','case_study','meeting','period_review','daily',
  'profile','milestone','reading','workout_program'
));

INSERT INTO public.app_migrations (id) VALUES ('029_schema_v2')
ON CONFLICT (id) DO UPDATE SET runs = public.app_migrations.runs + 1, applied_at = now();
