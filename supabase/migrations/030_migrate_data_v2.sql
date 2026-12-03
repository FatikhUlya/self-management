-- ============================================================
-- 030 — Move data into the v2 structure
--
-- Before running: download a backup in Settings › Data, then run 028 and 029.
-- Runs in one transaction: it either completes or changes nothing.
-- Safe to run again (each step skips rows it already handled), so run it
-- once more right before the new app is deployed to carry over anything
-- entered in the old app in between.
--
-- Nothing is lost:
--   * every source row stays where it is, except the two kinds of rows
--     that are merged (second half of a transfer pair, duplicate rule
--     check-ins), which are copied in full to legacy_rows first;
--   * values with no place in the new structure go to a `legacy` column;
--   * legacy_id_map records every row created from another row.
--
-- Report after the run:  SELECT * FROM public.migration_v2_report();
-- ============================================================

BEGIN;

-- ── Helpers (temporary, gone when the session ends) ─────────
-- Text to number; NULL when the text is not a number.
CREATE OR REPLACE FUNCTION pg_temp.to_num(v text) RETURNS numeric LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE WHEN trim(v) ~ '^-?[0-9]+([.][0-9]+)?$' THEN trim(v)::numeric END
$fn$;

-- Old OKR category label to the life-goal category.
CREATE OR REPLACE FUNCTION pg_temp.okr_category(cat text) RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE
    WHEN cat ILIKE 'career%' OR cat ILIKE '%karir%' OR cat ILIKE '%karier%' THEN 'career'
    WHEN cat ILIKE 'finance%' OR cat ILIKE '%keuangan%' THEN 'finance'
    WHEN cat ILIKE 'health%' OR cat ILIKE '%kesehatan%' THEN 'health'
    WHEN cat ILIKE 'learning%' OR cat ILIKE 'personal growth%' OR cat ILIKE '%belajar%' OR cat ILIKE '%pembelajaran%' THEN 'learning'
    WHEN cat ILIKE 'mindfulness%' OR cat ILIKE '%spiritual%' OR cat ILIKE '%agama%' THEN 'spiritual'
    WHEN cat ILIKE '%business%' OR cat ILIKE '%bisnis%' THEN 'business'
    WHEN cat ILIKE '%relation%' OR cat ILIKE '%sosial%' OR cat ILIKE '%keluarga%' THEN 'relationship'
    ELSE 'lifestyle'
  END
$fn$;

-- The journal of a day, created when missing.
CREATE OR REPLACE FUNCTION pg_temp.journal_for(p_user uuid, p_date date) RETURNS uuid LANGUAGE plpgsql AS $fn$
DECLARE
  jid uuid;
BEGIN
  SELECT id INTO jid FROM public.journals WHERE user_id = p_user AND date = p_date;
  IF jid IS NULL THEN
    jid := gen_random_uuid();
    -- Mood and energy stay empty: this entry only carries moved data.
    INSERT INTO public.journals (id, user_id, date, mood, energy) VALUES (jid, p_user, p_date, NULL, NULL);
  END IF;
  RETURN jid;
END $fn$;

-- Appends a labelled paragraph, never overwriting what is there.
CREATE OR REPLACE FUNCTION pg_temp.append_text(existing text, label text, addition text) RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE
    WHEN nullif(trim(addition), '') IS NULL THEN existing
    WHEN nullif(trim(existing), '') IS NULL THEN CASE WHEN label = '' THEN addition ELSE label || ': ' || addition END
    WHEN position(addition IN existing) > 0 THEN existing
    ELSE existing || E'\n\n' || CASE WHEN label = '' THEN addition ELSE label || ': ' || addition END
  END
$fn$;

-- Old category name to the standard list. Unknown names stay as they are
-- and show up as custom categories.
CREATE OR REPLACE FUNCTION pg_temp.new_category(cat text) RETURNS text LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE cat
    WHEN 'Belanja & Hiburan' THEN 'Belanja & Kebutuhan'
    WHEN 'Pendidikan & Skill' THEN 'Pendidikan'
    WHEN 'Bisnis / Side Hustle' THEN 'Bisnis'
    WHEN 'Hadiah / Pemberian' THEN 'Hadiah'
    WHEN 'Hadiah / Cashback' THEN 'Hadiah'
    WHEN 'Gaji Pokok' THEN 'Gaji'
    WHEN 'Investasi & Dividen' THEN 'Investasi'
    ELSE cat
  END
$fn$;

-- ── 1. Task status and priority ─────────────────────────────
-- Status: todo · doing · done · cancelled.  Priority: Low · Medium · High.
UPDATE public.tasks
   SET legacy = coalesce(legacy, '{}'::jsonb) || jsonb_build_object('status', status),
       status = CASE
         WHEN status = 'completed' THEN 'done'
         WHEN status = 'in_progress' THEN 'doing'
         ELSE 'todo'                                    -- inbox, planned, today, blocked
       END
 WHERE status IN ('completed', 'in_progress', 'inbox', 'planned', 'today', 'blocked');

UPDATE public.tasks
   SET legacy = coalesce(legacy, '{}'::jsonb) || jsonb_build_object('priority', priority),
       priority = CASE priority WHEN 'P1' THEN 'High' WHEN 'P2' THEN 'Medium' ELSE 'Low' END
 WHERE priority IN ('P1', 'P2', 'P3');

UPDATE public.tasks SET completed_at = coalesce(updated_at, now())
 WHERE status = 'done' AND completed_at IS NULL;

-- ── 2. Agenda items of kind "task" become tasks ─────────────
DO $do$
DECLARE
  p record;
  new_id uuid;
BEGIN
  FOR p IN SELECT * FROM public.next_day_plans WHERE kind = 'task' AND migrated_task_id IS NULL LOOP
    new_id := gen_random_uuid();
    INSERT INTO public.tasks (id, user_id, title, due, start_time, end_time, priority, status, completed_at,
                              description, google_event_id, created_at, updated_at, legacy)
    VALUES (new_id, p.user_id, p.title, p.date, p.start_time, p.end_time,
            CASE WHEN p.priority IN ('Low', 'Medium', 'High') THEN p.priority ELSE 'Medium' END,
            CASE WHEN p.status = 'done' THEN 'done' ELSE 'todo' END,
            CASE WHEN p.status = 'done' THEN coalesce(p.completed_at, p.updated_at, now()) END,
            p.notes, p.google_event_id, p.created_at, coalesce(p.updated_at, now()),
            jsonb_build_object('from', 'next_day_plans', 'area', p.area));
    UPDATE public.next_day_plans SET migrated_task_id = new_id WHERE id = p.id;
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (p.user_id, 'next_day_plans', p.id, 'tasks', new_id) ON CONFLICT DO NOTHING;
  END LOOP;
END $do$;

-- Events: where a Google event came from.
UPDATE public.next_day_plans SET google_origin = 'google'
 WHERE google_origin IS NULL AND area = 'Google Calendar';
UPDATE public.next_day_plans SET google_origin = 'lifeos'
 WHERE google_origin IS NULL AND google_event_id IS NOT NULL;

-- ── 3. OKR goals become annual goals (+ a year target per key result) ──
DO $do$
DECLARE
  g record;
  kr jsonb;
  new_id uuid;
  yr date;
  i int;
BEGIN
  FOR g IN
    SELECT * FROM public.goals o
     WHERE NOT EXISTS (SELECT 1 FROM public.legacy_id_map m WHERE m.old_table = 'goals' AND m.old_id = o.id)
  LOOP
    new_id := gen_random_uuid();
    INSERT INTO public.life_goals (id, user_id, category, title, status, metric_unit, metric_start,
                                   metric_target, metric_current, target_date, needs_review, created_at, updated_at, legacy)
    VALUES (new_id, g.user_id, pg_temp.okr_category(g.category), g.title,
            CASE WHEN coalesce(g.progress, 0) >= 100 THEN 'achieved' ELSE 'active' END,
            nullif(g.unit, ''), 0, g.target_value, g.current_value, g.target_date, true,
            coalesce(g.created_at, now()), coalesce(g.updated_at, now()),
            jsonb_build_object('from', 'goals', 'row', to_jsonb(g)));
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (g.user_id, 'goals', g.id, 'life_goals', new_id) ON CONFLICT DO NOTHING;

    yr := date_trunc('year', coalesce(g.target_date, g.created_at::date, current_date))::date;
    i := 0;
    FOR kr IN SELECT * FROM jsonb_array_elements(CASE WHEN jsonb_typeof(g.key_results) = 'array' THEN g.key_results ELSE '[]'::jsonb END)
    LOOP
      i := i + 1;
      INSERT INTO public.goal_targets (id, user_id, life_goal_id, period_type, period_start, title, done,
                                       target_value, current_value, unit, sort_order, legacy)
      VALUES (gen_random_uuid(), g.user_id, new_id, 'year', yr,
              coalesce(nullif(kr->>'title', ''), 'Key result ' || i),
              coalesce(pg_temp.to_num(kr->>'currentValue'), 0) >= coalesce(pg_temp.to_num(kr->>'targetValue'), 0)
                AND coalesce(pg_temp.to_num(kr->>'targetValue'), 0) > 0,
              pg_temp.to_num(kr->>'targetValue'), pg_temp.to_num(kr->>'currentValue'), nullif(kr->>'unit', ''), i,
              jsonb_build_object('from', 'goals.key_results', 'item', kr));
    END LOOP;
  END LOOP;
END $do$;

-- Objectives (never had a screen; usually empty) become annual goals too.
DO $do$
DECLARE
  o record;
  new_id uuid;
  parent_category text;
BEGIN
  FOR o IN
    SELECT * FROM public.objectives x
     WHERE NOT EXISTS (SELECT 1 FROM public.legacy_id_map m WHERE m.old_table = 'objectives' AND m.old_id = x.id)
  LOOP
    parent_category := NULL;
    SELECT pg_temp.okr_category(category) INTO parent_category FROM public.goals WHERE id = o.goal_id;
    new_id := gen_random_uuid();
    INSERT INTO public.life_goals (id, user_id, category, title, notes, status, needs_review, created_at, updated_at, legacy)
    VALUES (new_id, o.user_id, coalesce(parent_category, 'lifestyle'), o.title, o.description,
            CASE o.status WHEN 'completed' THEN 'achieved' WHEN 'cancelled' THEN 'dropped' ELSE 'active' END,
            true, coalesce(o.created_at, now()), coalesce(o.updated_at, now()),
            jsonb_build_object('from', 'objectives', 'row', to_jsonb(o)));
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (o.user_id, 'objectives', o.id, 'life_goals', new_id) ON CONFLICT DO NOTHING;
  END LOOP;
END $do$;

-- Links from projects and tasks follow their goal.
UPDATE public.projects p SET life_goal_id = m.new_id
  FROM public.legacy_id_map m
 WHERE p.life_goal_id IS NULL AND m.old_table = 'goals' AND m.old_id = p.goal_id AND m.new_table = 'life_goals';
UPDATE public.projects p SET life_goal_id = m.new_id
  FROM public.legacy_id_map m
 WHERE p.life_goal_id IS NULL AND m.old_table = 'objectives' AND m.old_id = p.objective_id AND m.new_table = 'life_goals';
UPDATE public.tasks t SET life_goal_id = m.new_id
  FROM public.legacy_id_map m
 WHERE t.life_goal_id IS NULL AND m.old_table = 'goals' AND m.old_id = t.goal_id AND m.new_table = 'life_goals';
UPDATE public.tasks t SET life_goal_id = m.new_id
  FROM public.legacy_id_map m
 WHERE t.life_goal_id IS NULL AND m.old_table = 'objectives' AND m.old_id = t.objective_id AND m.new_table = 'life_goals';

-- ── 4. Growth goals (Cermin) become annual goals ────────────
DO $do$
DECLARE
  g record;
  ms record;
  new_id uuid;
  notes text;
BEGIN
  FOR g IN
    SELECT * FROM public.growth_goals x
     WHERE NOT EXISTS (SELECT 1 FROM public.legacy_id_map m WHERE m.old_table = 'growth_goals' AND m.old_id = x.id)
  LOOP
    new_id := gen_random_uuid();
    notes := concat_ws(E'\n',
      'Keadaan sekarang: ' || nullif(g.current_state, ''),
      'Spesifik: ' || nullif(g.smart_specific, ''),
      'Terukur: ' || nullif(g.smart_measurable, ''),
      'Realistis: ' || nullif(g.smart_achievable, ''),
      'Relevan: ' || nullif(g.smart_relevant, ''),
      'Batas waktu: ' || nullif(g.smart_timebound, ''));
    INSERT INTO public.life_goals (id, user_id, category, title, notes, why, status, target_date, self_domain_key,
                                   needs_review, created_at, updated_at, legacy)
    VALUES (new_id, g.user_id, 'learning', g.target_state, nullif(notes, ''), nullif(g.smart_relevant, ''),
            CASE g.status WHEN 'achieved' THEN 'achieved' WHEN 'stopped' THEN 'dropped' ELSE 'active' END,
            g.target_date, g.domain_key, true, coalesce(g.created_at, now()), coalesce(g.updated_at, now()),
            jsonb_build_object('from', 'growth_goals', 'row', to_jsonb(g)));
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (g.user_id, 'growth_goals', g.id, 'life_goals', new_id) ON CONFLICT DO NOTHING;

    FOR ms IN SELECT * FROM public.growth_goal_milestones WHERE goal_id = g.id ORDER BY sort_order NULLS LAST, created_at LOOP
      INSERT INTO public.goal_targets (id, user_id, life_goal_id, period_type, period_start, title, done, sort_order, created_at, legacy)
      VALUES (gen_random_uuid(), g.user_id, new_id, 'none', coalesce(ms.created_at::date, current_date), ms.title,
              coalesce(ms.is_completed, false), ms.sort_order, coalesce(ms.created_at, now()),
              jsonb_build_object('from', 'growth_goal_milestones', 'id', ms.id, 'completed_at', ms.completed_at));
    END LOOP;
  END LOOP;
END $do$;

-- ── 5. Daily review → the journal entry of that day ─────────
-- 5a. Evening review from the old morning/evening check-in (daily_plans).
DO $do$
DECLARE
  d record;
  jid uuid;
  rating int;
  review jsonb;
BEGIN
  FOR d IN
    SELECT * FROM public.daily_plans x
     WHERE NOT EXISTS (SELECT 1 FROM public.legacy_id_map m WHERE m.old_table = 'daily_plans' AND m.old_id = x.id)
  LOOP
    jid := pg_temp.journal_for(d.user_id, d.date);
    review := CASE WHEN jsonb_typeof(d.daily_review) = 'object' THEN d.daily_review ELSE '{}'::jsonb END;
    rating := coalesce(
      CASE WHEN review->>'rating' ~ '^[0-9]+$' THEN (review->>'rating')::int END,
      (substring(review->>'lessons' FROM 'Rating:\s*([0-9])'))::int);
    UPDATE public.journals j SET
      day_score = coalesce(j.day_score, CASE WHEN rating BETWEEN 1 AND 5 THEN rating END),
      day_note = pg_temp.append_text(j.day_note, '', nullif(trim(coalesce(review->>'wins', review->>'note', '')), '')),
      legacy = coalesce(j.legacy, '{}'::jsonb) || jsonb_build_object('daily_plan', to_jsonb(d))
    WHERE j.id = jid;
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (d.user_id, 'daily_plans', d.id, 'journals', jid) ON CONFLICT DO NOTHING;
  END LOOP;
END $do$;

-- 5b. Reviews written with period "daily".
DO $do$
DECLARE
  r record;
  jid uuid;
BEGIN
  FOR r IN
    SELECT * FROM public.reviews x
     WHERE x.period = 'daily'
       AND NOT EXISTS (SELECT 1 FROM public.legacy_id_map m WHERE m.old_table = 'reviews' AND m.old_id = x.id)
  LOOP
    jid := pg_temp.journal_for(r.user_id, r.date);
    UPDATE public.journals j SET
      win = pg_temp.append_text(j.win, '', r.wins),
      day_score = coalesce(j.day_score, CASE WHEN r.score BETWEEN 1 AND 10 THEN greatest(1, ceil(r.score / 2.0)::int) END),
      day_note = pg_temp.append_text(pg_temp.append_text(pg_temp.append_text(pg_temp.append_text(
                   j.day_note, 'Pelajaran', r.lessons), 'Tantangan', r.challenges), 'Fokus besok', r.focus), 'Catatan', r.evaluation_notes),
      legacy = coalesce(j.legacy, '{}'::jsonb) || jsonb_build_object('daily_review_' || r.id, to_jsonb(r))
    WHERE j.id = jid;
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (r.user_id, 'reviews', r.id, 'journals', jid) ON CONFLICT DO NOTHING;
  END LOOP;
END $do$;

-- 5c. Daily checks (water, prayers) and energy & stress notes (life_records "daily").
DO $do$
DECLARE
  rec record;
  jid uuid;
BEGIN
  FOR rec IN
    SELECT * FROM public.life_records x
     WHERE x.kind = 'daily' AND x.date IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.legacy_id_map m WHERE m.old_table = 'life_records' AND m.old_id = x.id)
  LOOP
    jid := pg_temp.journal_for(rec.user_id, rec.date);
    UPDATE public.journals j SET
      checks = coalesce(j.checks, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
                 'water', rec.data->'water', 'prayers', rec.data->'prayers')),
      wellbeing = coalesce(j.wellbeing, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
                 'drains', rec.data->'drains', 'stress', rec.data->'stress', 'helpers', rec.data->'helpers'))
    WHERE j.id = jid;
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (rec.user_id, 'life_records', rec.id, 'journals', jid) ON CONFLICT DO NOTHING;
  END LOOP;
END $do$;

-- ── 6. Periodic reviews: one format ─────────────────────────
UPDATE public.reviews SET
  period_start = CASE period
    WHEN 'weekly' THEN date_trunc('week', date)::date
    WHEN 'monthly' THEN date_trunc('month', date)::date
    WHEN 'quarterly' THEN date_trunc('quarter', date)::date
    WHEN 'yearly' THEN date_trunc('year', date)::date
  END
 WHERE period <> 'daily' AND period_start IS NULL;

UPDATE public.reviews SET
  period_end = CASE period
    WHEN 'weekly' THEN period_start + 6
    WHEN 'monthly' THEN (period_start + interval '1 month' - interval '1 day')::date
    WHEN 'quarterly' THEN (period_start + interval '3 months' - interval '1 day')::date
    WHEN 'yearly' THEN (period_start + interval '1 year' - interval '1 day')::date
  END
 WHERE period <> 'daily' AND period_end IS NULL AND period_start IS NOT NULL;

UPDATE public.reviews SET
  answers = jsonb_strip_nulls(jsonb_build_object(
    'wins', nullif(wins, ''), 'lessons', nullif(lessons, ''), 'challenges', nullif(challenges, ''),
    'focus', nullif(focus, ''), 'notes', nullif(evaluation_notes, ''), 'outputs', nullif(outputs, ''),
    'remaining', nullif(remaining_tasks, ''), 'distraction', nullif(distraction, ''))),
  legacy = coalesce(legacy, '{}'::jsonb) || jsonb_strip_nulls(jsonb_build_object(
    'ai_summary', ai_summary, 'mit_completed', mit_completed, 'tomorrow_mit', tomorrow_mit,
    'self_mirror', self_mirror, 'auto_metrics', auto_metrics))
 WHERE period <> 'daily' AND answers IS NULL;

-- Monthly / quarterly evaluations written in the notebook (life_records "period_review").
DO $do$
DECLARE
  rec record;
  per text;
  pstart date;
  existing uuid;
  ans jsonb;
  new_id uuid;
BEGIN
  FOR rec IN
    SELECT * FROM public.life_records x
     WHERE x.kind = 'period_review' AND x.date IS NOT NULL
       AND NOT EXISTS (SELECT 1 FROM public.legacy_id_map m WHERE m.old_table = 'life_records' AND m.old_id = x.id)
  LOOP
    per := CASE rec.data->>'periodType' WHEN 'quarter' THEN 'quarterly' WHEN 'year' THEN 'yearly' WHEN 'week' THEN 'weekly' ELSE 'monthly' END;
    pstart := CASE per WHEN 'quarterly' THEN date_trunc('quarter', rec.date) WHEN 'yearly' THEN date_trunc('year', rec.date)
                       WHEN 'weekly' THEN date_trunc('week', rec.date) ELSE date_trunc('month', rec.date) END::date;
    ans := coalesce(rec.data, '{}'::jsonb) - 'periodType' - 'score';
    existing := NULL;
    SELECT id INTO existing FROM public.reviews
     WHERE user_id = rec.user_id AND period = per AND period_start = pstart
     ORDER BY updated_at DESC NULLS LAST LIMIT 1;
    IF existing IS NULL THEN
      new_id := gen_random_uuid();
      INSERT INTO public.reviews (id, user_id, date, period, period_start, period_end, score, answers, created_at, updated_at, legacy)
      VALUES (new_id, rec.user_id, rec.date, per, pstart,
              CASE per
                WHEN 'weekly' THEN pstart + 6
                WHEN 'quarterly' THEN (pstart + interval '3 months' - interval '1 day')::date
                WHEN 'yearly' THEN (pstart + interval '1 year' - interval '1 day')::date
                ELSE (pstart + interval '1 month' - interval '1 day')::date
              END,
              CASE WHEN rec.data->>'score' ~ '^[0-9]+$' AND (rec.data->>'score')::int BETWEEN 1 AND 10 THEN (rec.data->>'score')::int END,
              ans, coalesce(rec.created_at, now()), coalesce(rec.updated_at, now()),
              jsonb_build_object('from', 'life_records', 'title', rec.title));
    ELSE
      -- Same period already reviewed: add the notebook answers without overwriting any.
      new_id := existing;
      UPDATE public.reviews SET
        answers = ans || coalesce(answers, '{}'::jsonb),
        legacy = coalesce(legacy, '{}'::jsonb) || jsonb_build_object('period_review_' || rec.id, coalesce(rec.data, '{}'::jsonb))
      WHERE id = existing;
    END IF;
    INSERT INTO public.legacy_id_map (user_id, old_table, old_id, new_table, new_id)
    VALUES (rec.user_id, 'life_records', rec.id, 'reviews', new_id) ON CONFLICT DO NOTHING;
  END LOOP;
END $do$;

-- ── 7. Rule check-ins: one per rule per day ─────────────────
-- Every click used to add a row. The latest row of each day is kept;
-- the others are copied to legacy_rows, then removed.
WITH ranked AS (
  SELECT l.*, row_number() OVER (PARTITION BY user_id, rule_id, date ORDER BY created_at DESC, id DESC) AS rn
  FROM public.rule_compliance_logs l
)
INSERT INTO public.legacy_rows (user_id, table_name, row_id, reason, row_data)
SELECT user_id, 'rule_compliance_logs', id, 'duplicate check-in of the same rule and day',
       to_jsonb(ranked) - 'rn'
FROM ranked WHERE rn > 1
ON CONFLICT (table_name, row_id) DO NOTHING;

DELETE FROM public.rule_compliance_logs l
 USING public.legacy_rows lr
 WHERE lr.table_name = 'rule_compliance_logs' AND lr.row_id = l.id;

CREATE UNIQUE INDEX IF NOT EXISTS uq_rule_compliance_day ON public.rule_compliance_logs(user_id, rule_id, date);

-- ── 8. Money ────────────────────────────────────────────────
-- 8a. Accounts named in transactions but missing from the account list are
--     created as archived accounts, so every transaction has an account id
--     and no balance changes. The old app counted a transaction with no
--     account name in "Tunai", so those go to the "Tunai" account.
INSERT INTO public.financial_accounts (user_id, name, opening_balance, archived_at)
SELECT DISTINCT ON (t.user_id, lower(coalesce(nullif(trim(t.account), ''), 'Tunai')))
       t.user_id, coalesce(nullif(trim(t.account), ''), 'Tunai'), 0, now()
  FROM public.transactions t
 WHERE t.account_id IS NULL
   AND NOT EXISTS (SELECT 1 FROM public.financial_accounts a
                    WHERE a.user_id = t.user_id
                      AND lower(trim(a.name)) = lower(coalesce(nullif(trim(t.account), ''), 'Tunai')))
 ORDER BY t.user_id, lower(coalesce(nullif(trim(t.account), ''), 'Tunai')), t.date, t.created_at
ON CONFLICT (user_id, name) DO NOTHING;

UPDATE public.transactions t SET account_id = a.id
  FROM public.financial_accounts a
 WHERE t.account_id IS NULL AND a.user_id = t.user_id
   AND lower(trim(a.name)) = lower(coalesce(nullif(trim(t.account), ''), 'Tunai'));

-- 8b. Transfers: the old app wrote two rows, "Transfer ke <B>: x" (expense
--     from A) and "Transfer dari <A>: x" (income to B). They become one
--     transfer row (the expense row is kept, the income row is archived).
--     A half without its partner stays as it is (see the report).
WITH outgoing AS (
  SELECT t.*, substring(t.title FROM '^Transfer ke (.*?): ') AS to_name,
         substring(t.title FROM '^Transfer ke .*?: (.*)$') AS note,
         row_number() OVER (PARTITION BY t.user_id, t.date, t.amount, t.title ORDER BY t.created_at, t.id) AS rn
    FROM public.transactions t
   WHERE t.type = 'expense' AND t.category = 'Transfer' AND t.title LIKE 'Transfer ke %: %'
), incoming AS (
  SELECT t.*, substring(t.title FROM '^Transfer dari (.*?): ') AS from_name,
         substring(t.title FROM '^Transfer dari .*?: (.*)$') AS note,
         row_number() OVER (PARTITION BY t.user_id, t.date, t.amount, t.title ORDER BY t.created_at, t.id) AS rn
    FROM public.transactions t
   WHERE t.type = 'income' AND t.category = 'Transfer' AND t.title LIKE 'Transfer dari %: %'
), pairs AS (
  SELECT o.id AS out_id, i.id AS in_id, o.user_id, o.note, i.account_id AS to_account_id, to_jsonb(i) AS in_row
    FROM outgoing o
    JOIN incoming i
      ON i.user_id = o.user_id AND i.date = o.date AND i.amount = o.amount AND i.rn = o.rn
     AND i.note IS NOT DISTINCT FROM o.note
     AND lower(trim(i.account)) = lower(trim(o.to_name))
     AND lower(trim(o.account)) = lower(trim(i.from_name))
   WHERE i.account_id IS NOT NULL AND o.account_id IS NOT NULL AND i.account_id <> o.account_id
), archived AS (
  INSERT INTO public.legacy_rows (user_id, table_name, row_id, reason, row_data)
  SELECT p.user_id, 'transactions', p.in_id, 'income half of a transfer, merged into ' || p.out_id,
         p.in_row - 'rn' - 'from_name' - 'note'
    FROM pairs p
  ON CONFLICT (table_name, row_id) DO NOTHING
  RETURNING row_id
)
UPDATE public.transactions t SET
  type = 'transfer',
  to_account_id = p.to_account_id,
  title = coalesce(nullif(trim(p.note), ''), t.title),
  legacy = coalesce(t.legacy, '{}'::jsonb) || jsonb_build_object('title', t.title, 'type', 'expense', 'paired_income_id', p.in_id)
  FROM pairs p
 WHERE t.id = p.out_id;

DELETE FROM public.transactions t
 USING public.legacy_rows lr, public.transactions o
 WHERE lr.table_name = 'transactions' AND lr.row_id = t.id
   AND o.type = 'transfer' AND (o.legacy->>'paired_income_id')::uuid = t.id;

-- 8c. One category list.
UPDATE public.transactions SET
  legacy = coalesce(legacy, '{}'::jsonb) || jsonb_build_object('category', category),
  category = pg_temp.new_category(category)
 WHERE category IS DISTINCT FROM pg_temp.new_category(category);

-- Budgets: renamed only when the new name has no budget for that period yet.
UPDATE public.budgets b SET category = pg_temp.new_category(b.category)
 WHERE b.category IS DISTINCT FROM pg_temp.new_category(b.category)
   AND NOT EXISTS (SELECT 1 FROM public.budgets o
                    WHERE o.user_id = b.user_id AND o.period = b.period AND o.category = pg_temp.new_category(b.category));

-- 8d. Savings linked by account id instead of name.
UPDATE public.financial_goals g SET account_id = a.id
  FROM public.financial_accounts a
 WHERE g.account_id IS NULL AND g.linked_account_name IS NOT NULL
   AND a.user_id = g.user_id AND lower(trim(a.name)) = lower(trim(g.linked_account_name));

-- ── 9. Done ─────────────────────────────────────────────────
UPDATE public.users SET schema_version = 2 WHERE schema_version < 2;

INSERT INTO public.app_migrations (id) VALUES ('030_migrate_data_v2')
ON CONFLICT (id) DO UPDATE SET runs = public.app_migrations.runs + 1, applied_at = now();

-- ── Report ──────────────────────────────────────────────────
-- What moved, and what still needs a look (unpaired transfers).
CREATE OR REPLACE FUNCTION public.migration_v2_report()
RETURNS TABLE (item text, count bigint)
LANGUAGE sql STABLE SECURITY INVOKER AS $fn$
  SELECT 'agenda tasks → tasks', count(*) FROM public.legacy_id_map WHERE old_table = 'next_day_plans'
  UNION ALL SELECT 'OKR goals → annual goals', count(*) FROM public.legacy_id_map WHERE old_table = 'goals'
  UNION ALL SELECT 'objectives → annual goals', count(*) FROM public.legacy_id_map WHERE old_table = 'objectives'
  UNION ALL SELECT 'growth goals → annual goals', count(*) FROM public.legacy_id_map WHERE old_table = 'growth_goals'
  UNION ALL SELECT 'evening reviews → journal', count(*) FROM public.legacy_id_map WHERE old_table = 'daily_plans'
  UNION ALL SELECT 'daily reviews → journal', count(*) FROM public.legacy_id_map WHERE old_table = 'reviews'
  UNION ALL SELECT 'notebook daily checks → journal', count(*) FROM public.legacy_id_map WHERE old_table = 'life_records' AND new_table = 'journals'
  UNION ALL SELECT 'notebook period reviews → reviews', count(*) FROM public.legacy_id_map WHERE old_table = 'life_records' AND new_table = 'reviews'
  UNION ALL SELECT 'transfers merged', count(*) FROM public.transactions WHERE type = 'transfer'
  UNION ALL SELECT 'duplicate rule check-ins archived', count(*) FROM public.legacy_rows WHERE table_name = 'rule_compliance_logs'
  UNION ALL SELECT 'UNPAIRED old transfer rows (check these)', count(*) FROM public.transactions
            WHERE category = 'Transfer' AND type IN ('income', 'expense')
  UNION ALL SELECT 'transactions without account', count(*) FROM public.transactions WHERE account_id IS NULL
  UNION ALL SELECT 'goals to review in the app', count(*) FROM public.life_goals WHERE needs_review
$fn$;

COMMIT;
