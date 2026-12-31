'use client';

// The period in numbers, worked out from what was logged in each module.
import { StatCard } from '@/components/ui/StatCard';
import { useI18n } from '@/lib/i18n/context';
import { formatMoneyCompact, formatNumber } from '@/lib/format';
import { toISODate } from '@/lib/date';
import type { PeriodRange } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { tasksStore } from '@/lib/data/tables/tasks';
import { habitsStore, habitLogsStore, indexLogs, rateIn } from '@/lib/data/tables/habits';
import { journalsStore, hasWriting } from '@/lib/data/tables/journals';
import { goalTargetsStore } from '@/lib/data/tables/lifeGoals';
import { transactionsStore, cashflow } from '@/lib/data/tables/money';
import { workoutsStore } from '@/lib/data/tables/health';
import { learningSessionsStore } from '@/lib/data/tables/learning';

const DASH = '–';
const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

export function ReviewStats({ range, today, title }: { range: PeriodRange; today: string; title?: string }) {
  const { t, locale } = useI18n();
  const tasks = useTable(tasksStore);
  const habits = useTable(habitsStore);
  const logs = useTable(habitLogsStore);
  const journals = useTable(journalsStore);
  const targets = useTable(goalTargetsStore);
  const money = useTable(transactionsStore);
  const workouts = useTable(workoutsStore);
  const learning = useTable(learningSessionsStore);

  const { start, end } = range;
  const until = end < today ? end : today;
  const inRange = (d: string | null | undefined) => Boolean(d) && d! >= start && d! <= end;
  const num = (n: number, digits = 0) => formatNumber(n, locale, digits);
  const ready = (...s: { status: string }[]) => s.every((x) => x.status === 'ready');

  // Tasks: finished in the period, and how many of those due in it got done.
  const done = tasks.items.filter((x) => x.status === 'done' && x.completed_at && inRange(toISODate(new Date(x.completed_at))));
  const due = tasks.items.filter((x) => inRange(x.due) && x.status !== 'cancelled');
  const dueDone = due.filter((x) => x.status === 'done').length;

  // Habits: share of the days each habit counted on that were met.
  const index = indexLogs(logs.items);
  let habitDone = 0;
  let habitDays = 0;
  for (const h of habits.items) {
    const r = rateIn(h, index, start, end, until);
    habitDone += r.done;
    habitDays += r.days;
  }

  const entries = journals.items.filter((j) => inRange(j.date) && hasWriting(j));
  const days = until < start ? 0 : Math.round((Date.parse(until) - Date.parse(start)) / 864e5) + 1;
  const mood = avg(entries.map((j) => j.mood).filter((v): v is number => v != null));
  const dayScore = avg(entries.map((j) => j.day_score).filter((v): v is number => v != null));

  const periodTargets = targets.items.filter((x) => x.period_type !== 'none' && inRange(x.period_start));
  const flow = cashflow(money.items, start, end);
  const net = flow.income - flow.expense;
  const sessions = workouts.items.filter((w) => inRange(w.date));
  const workoutMin = sessions.reduce((a, w) => a + (Number(w.minutes) || 0), 0);
  const learnMin = learning.items.filter((l) => inRange(l.date)).reduce((a, l) => a + (Number(l.minutes) || 0), 0);

  return (
    <section aria-labelledby="rv-stats" className="space-y-3">
      <h2 id="rv-stats" className="text-base font-medium text-fg">{title ?? t('rv_stats_title')}</h2>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard
          href="/tasks"
          label={t('rv_stat_tasks')}
          value={ready(tasks) ? num(done.length) : DASH}
          hint={ready(tasks) && due.length > 0 ? t('rv_stat_tasks_hint', { done: dueDone, total: due.length }) : undefined}
        />
        <StatCard
          href="/habits/stats"
          label={t('rv_stat_habits')}
          value={ready(habits, logs) && habitDays > 0 ? `${Math.round((habitDone / habitDays) * 100)}%` : DASH}
          hint={ready(habits, logs) && habitDays > 0 ? t('rv_stat_habits_hint', { done: habitDone, total: habitDays }) : undefined}
        />
        <StatCard
          href="/journal/archive"
          label={t('rv_stat_journal')}
          value={ready(journals) ? `${entries.length}/${days}` : DASH}
          hint={ready(journals) && mood != null ? t('rv_stat_mood_hint', { n: num(mood, 1) }) : undefined}
        />
        <StatCard
          href="/journal/archive"
          label={t('rv_stat_day_score')}
          value={ready(journals) && dayScore != null ? num(dayScore, 1) : DASH}
          unit={ready(journals) && dayScore != null ? '/5' : undefined}
        />
        <StatCard
          href="/goals"
          label={t('rv_stat_targets')}
          value={ready(targets) ? `${periodTargets.filter((x) => x.done).length}/${periodTargets.length}` : DASH}
        />
        <StatCard
          href="/finance"
          label={t('rv_stat_net')}
          value={ready(money) ? formatMoneyCompact(net, locale) : DASH}
          tone={ready(money) && net < 0 ? 'danger' : 'default'}
          hint={ready(money) ? t('rv_stat_net_hint', { income: formatMoneyCompact(flow.income, locale), expense: formatMoneyCompact(flow.expense, locale) }) : undefined}
        />
        <StatCard
          href="/health"
          label={t('rv_stat_workouts')}
          value={ready(workouts) ? num(sessions.length) : DASH}
          hint={ready(workouts) && workoutMin > 0 ? t('rv_stat_minutes', { n: num(workoutMin) }) : undefined}
        />
        <StatCard
          href="/learning"
          label={t('rv_stat_learning')}
          value={ready(learning) ? num(learnMin / 60, 1) : DASH}
          unit={ready(learning) ? t('rv_unit_hours') : undefined}
        />
      </div>
    </section>
  );
}
