-- 035: when a principle is checked.
--
-- daily, weekly, monthly, yearly, or reminder (shown, never asked).
-- NULL means not chosen yet: the app treats it as daily, as before.
--
-- Additive only: one empty column. No existing row, principle or check-in
-- (rule_compliance_logs) is changed, and running this twice is harmless.
--
-- To undo (only the chosen schedules are lost):
--   ALTER TABLE public.self_rules DROP COLUMN IF EXISTS cadence;

ALTER TABLE public.self_rules ADD COLUMN IF NOT EXISTS cadence TEXT
  CHECK (cadence IN ('daily', 'weekly', 'monthly', 'yearly', 'reminder'));
