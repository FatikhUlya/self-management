'use client';

// Beranda: a summary of one day. Every card opens its module; ticking a
// task, habit or goal target and adding a glass of water work in place.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Checkbox } from '@/components/ui/Checkbox';
import { IconButton } from '@/components/ui/IconButton';
import { Icon } from '@/components/ui/Icon';
import { List } from '@/components/ui/ListItem';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { DateNavigator } from '@/components/ui/DateNavigator';
import { Skeleton } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { HomeCard } from '@/components/home/HomeCard';
import { HomeHero } from '@/components/home/HomeHero';
import { TaskRow } from '@/components/tasks/TaskRow';
import { useHabitActions } from '@/components/habits/useHabitActions';
import { useTargets } from '@/components/health/NutritionSummary';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { cn } from '@/lib/utils';
import { useI18n, useT } from '@/lib/i18n/context';
import { addDays, formatDate, formatTime, todayISO } from '@/lib/date';
import { getPeriod } from '@/lib/period';
import { formatMoney, formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { tasksStore, isOpen as isOpenTask, compareTasks } from '@/lib/data/tables/tasks';
import { projectsStore } from '@/lib/data/tables/projects';
import { habitsStore, habitLogsStore, indexLogs, isArchived, activeOn, isDoneOn, compareHabits, dayProgress, weekTargetMet } from '@/lib/data/tables/habits';
import { eventsStore, eventOn } from '@/lib/data/tables/events';
import { journalsStore, journalOn, hasWriting, journalText, checksOf, saveJournal, WATER_GOAL } from '@/lib/data/tables/journals';
import { principlesStore, principleLogsStore, isActivePrinciple } from '@/lib/data/tables/principles';
import { transactionsStore, budgetsStore, debtsStore, cashflow, budgetSummary, budgetTitle } from '@/lib/data/tables/money';
import { mealsStore, totals } from '@/lib/data/tables/health';
import { lifeGoalsStore, goalTargetsStore, toggleTarget, statusOf, periodStart, type GoalTarget } from '@/lib/data/tables/lifeGoals';
import { decisionsStore, isDueForReview } from '@/lib/data/tables/self';
import { applicationsStore, stageOf } from '@/lib/data/tables/career';
import { useGoogleEvents } from '@/lib/google/useGoogle';
import { googleEventTimes, lifeosIdOf } from '@/lib/google/calendar';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';

const SHOWN = 5;

/** A card whose data could not be loaded: say so, offer a retry. */
function CardFailed({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-fg">
      <span>{t('ui_load_failed')}</span>
      <Button size="sm" variant="ghost" icon="refresh" onClick={onRetry}>{t('ui_retry')}</Button>
    </div>
  );
}

function greetingKey(): TranslationKey {
  const h = new Date().getHours();
  return h < 11 ? 'home_morning' : h < 15 ? 'home_noon' : h < 18 ? 'home_afternoon' : 'home_evening';
}

export default function HomePage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const isToday = date === today;
  // Set after mount: the hour on the server is not the reader's hour.
  const [greeting, setGreeting] = useState<TranslationKey | null>(null);
  useEffect(() => setGreeting(greetingKey()), []);

  const tasks = useTable(tasksStore);
  const taskActions = useTableActions(tasksStore);
  const projects = useTable(projectsStore).items;
  const habits = useTable(habitsStore);
  const logs = useTable(habitLogsStore).items;
  const habitActions = useHabitActions();
  const events = useTable(eventsStore).items;
  const journals = useTable(journalsStore);
  const principles = useTable(principlesStore).items;
  const principleLogs = useTable(principleLogsStore).items;
  const txs = useTable(transactionsStore);
  const budgets = useTable(budgetsStore).items;
  const debts = useTable(debtsStore).items;
  const meals = useTable(mealsStore);
  const { targets: nutrition } = useTargets();
  const goals = useTable(lifeGoalsStore).items;
  const goalTargets = useTable(goalTargetsStore).items;
  const decisions = useTable(decisionsStore).items;
  const applications = useTable(applicationsStore).items;
  const google = useGoogleEvents(date, date);

  // ── Tasks: due this day (and overdue, when looking at today)
  const dayTasks = useMemo(
    () => tasks.items.filter((x) => isOpenTask(x) && x.due && (x.due === date || (isToday && x.due < date))).sort(compareTasks),
    [tasks.items, date, isToday],
  );
  const doneOnDay = tasks.items.filter((x) => x.status === 'done' && x.due === date).length;

  // ── Habits
  const index = useMemo(() => indexLogs(logs), [logs]);
  const dayHabits = habits.items.filter((h) => !isArchived(h) && activeOn(h, index, date)).sort(compareHabits);
  const habitsDone = dayProgress(dayHabits, index, date).done;
  const countsReady = tasks.status === 'ready' && habits.status === 'ready';
  const waiting = dayTasks.length + dayHabits.length - habitsDone;

  // ── Events: own events, then Google's (minus the ones Life OS sent)
  const agenda = useMemo(() => {
    const shownGoogle = new Set(google.events.map((g) => g.id));
    const own = events
      .filter((e) => eventOn(e, date) && !(e.google_origin === 'google' && e.google_event_id && shownGoogle.has(e.google_event_id)))
      .map((e) => ({ id: e.id, title: e.title, start: e.date === date && !e.all_day ? e.start_time : null, google: false }));
    const ids = new Set(events.map((e) => e.id).concat(tasks.items.map((x) => x.id)));
    const fromGoogle = google.events
      .filter((g) => !ids.has(lifeosIdOf(g) ?? ''))
      .map((g) => ({ g, times: googleEventTimes(g) }))
      .filter(({ times }) => times.date <= date && times.endDate >= date)
      .map(({ g, times }) => ({ id: g.id, title: g.summary || t('gcal_untitled'), start: times.date === date && !times.allDay ? times.start : null, google: true }));
    return [...own, ...fromGoogle].sort((a, b) => (a.start ?? '').localeCompare(b.start ?? '') || a.title.localeCompare(b.title));
  }, [events, google.events, tasks.items, date, t]);

  // ── Journal
  const entry = journalOn(journals.items, date);
  const activePrinciples = principles.filter(isActivePrinciple);
  const kept = principleLogs.filter((l) => l.date === date && l.status === 'followed' && activePrinciples.some((p) => p.id === l.rule_id)).length;

  // ── Money: this day, all of this month, and the monthly budgets with their own categories
  const dayFlow = cashflow(txs.items, date, date);
  const month = getPeriod('month', date, locale);
  const monthSpent = cashflow(txs.items, month.start, month.end).expense;
  const budget = budgetSummary(budgets, txs.items, 'monthly', month);

  // ── Health
  const eaten = totals(meals.items.filter((m) => m.date === date));
  const { water } = checksOf(entry);
  const addWater = (by: 1 | -1) => {
    const base = entry?.checks && typeof entry.checks === 'object' && !Array.isArray(entry.checks) ? entry.checks : {};
    saveJournal(date, { checks: { ...base, water: Math.max(0, water + by) } as Json }).catch(() => toast.error(t('ui_save_failed')));
  };

  // ── Goals: this week's and this day's targets of active goals
  const weekStart = periodStart('week', date);
  const goalOf = (x: GoalTarget) => goals.find((g) => g.id === x.life_goal_id);
  const dueTargets = goalTargets
    .filter((x) => (x.period_type === 'week' && x.period_start === weekStart) || (x.period_type === 'day' && x.period_start === date))
    .filter((x) => {
      const g = goalOf(x);
      return g && statusOf(g) === 'active';
    })
    .sort((a, b) => Number(a.done) - Number(b.done) || (a.period_type === 'day' ? -1 : 1));

  // ── Needs attention (today only)
  const soon = addDays(today, 3);
  const alerts = isToday
    ? [
        ...(budget && budget.spent >= budget.limit * 0.9
          ? [{ id: 'budget', icon: 'wallet', href: '/finance/budget', text: t(budget.spent > budget.limit ? 'home_alert_budget_over' : 'home_alert_budget_near', { budget: budgetTitle(budget, t), pct: budget.pct }), tone: budget.spent > budget.limit ? 'danger' : 'warning' }]
          : []),
        ...debts
          .filter((d) => d.next_due_date && d.next_due_date >= today && d.next_due_date <= soon && Number(d.remaining_amount) > 0)
          .map((d) => ({ id: `debt-${d.id}`, icon: 'receipt', href: '/finance/accounts', text: t('home_alert_debt', { name: d.name, date: formatDate(d.next_due_date!, locale, 'dayMonth'), amount: formatMoney(Number(d.monthly_installment) || 0, locale) }), tone: 'warning' })),
        ...goals
          .filter((g) => statusOf(g) === 'active' && g.target_date && g.target_date >= today && g.target_date <= addDays(today, 7))
          .map((g) => ({ id: `goal-${g.id}`, icon: 'target', href: `/goals/${g.id}`, text: t('home_alert_goal', { name: g.title, date: formatDate(g.target_date!, locale, 'dayMonth') }), tone: 'warning' })),
        ...applications
          .filter((a) => a.deadline && a.deadline >= today && a.deadline <= soon && stageOf(a) === 'wishlist')
          .map((a) => ({ id: `app-${a.id}`, icon: 'briefcase', href: '/work', text: t('home_alert_application', { name: `${a.role} · ${a.company}`, date: formatDate(a.deadline!, locale, 'dayMonth') }), tone: 'warning' })),
        ...(decisions.some((d) => isDueForReview(d, today))
          ? [{ id: 'decisions', icon: 'compass', href: '/self/decisions', text: t('home_alert_decisions', { count: decisions.filter((d) => isDueForReview(d, today)).length }), tone: 'neutral' }]
          : []),
      ]
    : [];

  const n = (v: number) => formatNumber(Math.round(v), locale);
  const loadingTasks = tasks.status !== 'ready';

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <h1 className="font-display text-h1-lg md:text-display text-fg">
            {isToday && greeting ? `${t(greeting)},` : t('home_other_day')}
            {countsReady && (
              <span className="block text-fg-subtle">
                {waiting > 0 ? t('home_hero_waiting', { count: waiting }) : t('home_hero_clear')}
              </span>
            )}
          </h1>
          <p className="mt-2 text-sm text-fg-muted">{formatDate(date, locale, 'long')}</p>
        </div>
        <DateNavigator value={date} onChange={setDate} />
      </header>

      {countsReady && doneOnDay + dayTasks.length + dayHabits.length > 0 && (
        <HomeHero tasksDone={doneOnDay} tasksTotal={doneOnDay + dayTasks.length} habitsDone={habitsDone} habitsTotal={dayHabits.length} />
      )}

      {alerts.length > 0 && (
        <section aria-label={t('home_attention')} className="space-y-2">
          {alerts.map((a) => (
            <Link
              key={a.id}
              href={a.href}
              className={cn(
                'flex items-center gap-3 rounded-lg border px-4 py-3 text-sm text-fg transition-shadow hover:shadow-md',
                a.tone === 'danger'
                  ? 'border-danger/25 bg-gradient-to-r from-danger-soft to-surface'
                  : a.tone === 'warning'
                    ? 'border-warning/25 bg-gradient-to-r from-warning-soft to-surface'
                    : 'border-border/70 bg-surface',
              )}
            >
              <Icon name={a.icon} size={16} className={a.tone === 'danger' ? 'text-danger' : a.tone === 'warning' ? 'text-warning' : 'text-fg-muted'} />
              <span className="min-w-0 flex-1">{a.text}</span>
              <Icon name="chevronRight" size={16} className="text-fg-muted" />
            </Link>
          ))}
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        <HomeCard title={isToday ? t('home_tasks_today') : t('home_tasks_day')} href="/tasks" meta={loadingTasks ? null : t('home_left', { count: dayTasks.length })} className="lg:col-span-2">
          {tasks.status === 'error' ? (
            <CardFailed onRetry={() => void tasksStore.reload()} />
          ) : loadingTasks ? (
            <Skeleton className="h-24 w-full" />
          ) : dayTasks.length === 0 ? (
            <p className="text-sm text-fg-muted">{doneOnDay ? t('home_tasks_all_done', { count: doneOnDay }) : t('home_tasks_none')}</p>
          ) : (
            <>
              <List label={t('home_tasks_today')}>
                {dayTasks.slice(0, SHOWN).map((task) => (
                  <TaskRow
                    key={task.id}
                    task={task}
                    actions={taskActions}
                    today={today}
                    showDate={task.due !== date}
                    projectName={projects.find((p) => p.id === task.project_id)?.name}
                    onOpen={() => router.push('/tasks')}
                  />
                ))}
              </List>
              {dayTasks.length > SHOWN && (
                <Button href="/tasks" variant="ghost" size="sm" iconRight="arrowRight">{t('home_more', { count: dayTasks.length - SHOWN })}</Button>
              )}
            </>
          )}
        </HomeCard>

        <HomeCard title={t('mod_habits')} href="/habits" meta={dayHabits.length ? `${habitsDone}/${dayHabits.length}` : null}>
          {habits.status === 'error' ? (
            <CardFailed onRetry={() => void habitsStore.reload()} />
          ) : habits.status !== 'ready' ? (
            <Skeleton className="h-16 w-full" />
          ) : dayHabits.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('home_habits_none')}</p>
          ) : (
            <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
              {dayHabits.map((h) => (
                <li key={h.id} className="min-h-11 py-1">
                  <Checkbox
                    checked={isDoneOn(index, h.id, date)}
                    onCheckedChange={() => void habitActions.toggle(h, date)}
                    label={h.name}
                    description={weekTargetMet(h, index, date) ? t('hab_week_met') : undefined}
                  />
                </li>
              ))}
            </ul>
          )}
        </HomeCard>

        <HomeCard title={isToday ? t('home_events_today') : t('home_events_day')} href="/tasks/calendar?view=day" meta={agenda.length || null}>
          {agenda.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('home_events_none')}</p>
          ) : (
            <ul className="space-y-1.5">
              {agenda.slice(0, SHOWN).map((e) => (
                <li key={e.id} className="flex items-baseline gap-3 text-sm">
                  <span className="w-12 shrink-0 tabular-nums text-fg-muted">{e.start ? formatTime(e.start, locale) : t('home_all_day')}</span>
                  <span className="min-w-0 flex-1 text-fg">{e.title}</span>
                  {e.google && <Badge>Google</Badge>}
                </li>
              ))}
              {agenda.length > SHOWN && <li className="text-sm text-fg-muted">{t('home_more', { count: agenda.length - SHOWN })}</li>}
            </ul>
          )}
        </HomeCard>

        <HomeCard title={t('mod_journal')} href={`/journal?date=${date}`} meta={activePrinciples.length ? t('home_principles_kept', { kept, total: activePrinciples.length }) : null}>
          {journals.status === 'error' ? (
            <CardFailed onRetry={() => void journalsStore.reload()} />
          ) : journals.status !== 'ready' ? (
            <Skeleton className="h-12 w-full" />
          ) : entry && hasWriting(entry) ? (
            <>
              {(entry.mood || entry.day_score) && (
                <p className="text-sm text-fg-muted">
                  {[entry.mood ? t('home_mood', { n: entry.mood }) : null, entry.day_score ? t('home_day_score', { n: entry.day_score }) : null].filter(Boolean).join(' · ')}
                </p>
              )}
              <p className="line-clamp-3 text-sm text-fg">{journalText(entry) || t('home_journal_checked')}</p>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm text-fg-muted">{t('home_journal_empty')}</p>
              <Button href={`/journal?date=${date}`} size="sm" icon="edit">{t('home_write_journal')}</Button>
            </div>
          )}
        </HomeCard>

        <HomeCard title={t('mod_finance')} href="/finance">
          {txs.status === 'error' ? (
            <CardFailed onRetry={() => void transactionsStore.reload()} />
          ) : txs.status !== 'ready' ? (
            <Skeleton className="h-12 w-full" />
          ) : (
            <div className="space-y-3">
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div>
                  <dt className="text-fg-muted">{t('home_spent_day')}</dt>
                  <dd className="text-base font-medium text-fg"><MoneyValue value={dayFlow.expense} /></dd>
                </div>
                <div>
                  <dt className="text-fg-muted">{t('home_income_day')}</dt>
                  <dd className="text-base font-medium text-fg"><MoneyValue value={dayFlow.income} /></dd>
                </div>
              </dl>
              <p className="flex items-baseline justify-between gap-3 text-sm">
                <span className="text-fg-muted">{t('fin_all_spending', { period: month.short })}</span>
                <span className="font-medium text-fg"><MoneyValue value={monthSpent} /></span>
              </p>
              {budget && (
                <ProgressBar
                  label={`${budgetTitle(budget, t)} · ${month.short}`}
                  value={Math.min(budget.spent, budget.limit)}
                  max={budget.limit}
                  detail={t('home_budget_used', { pct: budget.pct })}
                  tone={budget.spent > budget.limit ? 'danger' : budget.spent > budget.limit * 0.8 ? 'warning' : 'primary'}
                />
              )}
            </div>
          )}
        </HomeCard>

        <HomeCard title={t('mod_health')} href="/health">
          {meals.status === 'error' ? (
            <CardFailed onRetry={() => void mealsStore.reload()} />
          ) : meals.status !== 'ready' ? (
            <Skeleton className="h-12 w-full" />
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-sm text-fg">
                  <span className="text-base font-medium tabular-nums">{n(eaten.calories)}</span>
                  <span className="text-fg-muted"> {nutrition ? `/ ${n(nutrition.calories)} ${t('hl_kcal')}` : t('hl_kcal')}</span>
                </p>
                {nutrition && <ProgressBar label={t('hl_calories')} hideLabel value={Math.min(eaten.calories, nutrition.calories)} max={nutrition.calories} tone={eaten.calories > nutrition.calories ? 'warning' : 'primary'} className="mt-1.5" />}
              </div>
              <div className="flex items-center gap-2">
                <Icon name="droplet" size={16} className="text-primary-text" />
                <span className="flex-1 text-sm tabular-nums text-fg">{t('jr_water_count', { count: water, goal: WATER_GOAL })}</span>
                <IconButton icon="minus" label={t('jr_water_less')} size="sm" disabled={water === 0} onClick={() => addWater(-1)} />
                <IconButton icon="plus" label={t('jr_water_more')} size="sm" variant="secondary" onClick={() => addWater(1)} />
              </div>
            </div>
          )}
        </HomeCard>

        <HomeCard title={t('home_goal_targets')} href="/goals" meta={dueTargets.length ? `${dueTargets.filter((x) => x.done).length}/${dueTargets.length}` : null}>
          {dueTargets.length === 0 ? (
            <p className="text-sm text-fg-muted">{t('home_targets_none')}</p>
          ) : (
            <ul className="grid gap-x-4 gap-y-1 sm:grid-cols-2">
              {dueTargets.map((x) => (
                <li key={x.id} className="min-h-11 py-1">
                  <Checkbox
                    checked={Boolean(x.done)}
                    onCheckedChange={(on) => void toggleTarget(x, on).catch(() => toast.error(t('ui_save_failed')))}
                    label={x.title}
                    description={`${goalOf(x)?.title ?? ''} · ${x.period_type === 'day' ? t('home_target_day') : t('home_target_week')}`}
                  />
                </li>
              ))}
            </ul>
          )}
        </HomeCard>
      </div>
    </div>
  );
}
