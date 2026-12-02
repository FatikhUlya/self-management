'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { PeriodNavigator } from '@/components/ui/PeriodNavigator';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { Checkbox } from '@/components/ui/Checkbox';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { TasksNav } from '@/components/tasks/TasksNav';
import { TaskSheet } from '@/components/tasks/TaskSheet';
import { EventSheet } from '@/components/tasks/EventSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { addDays, daysBetween, formatDate, formatTime, monthGrid, startOfWeek, todayISO } from '@/lib/date';
import { cn } from '@/lib/utils';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { tasksStore, compareTasks, type Task } from '@/lib/data/tables/tasks';
import { eventsStore, eventOn, type CalendarEvent } from '@/lib/data/tables/events';
import { googleEventTimes, lifeosIdOf, type GoogleEvent } from '@/lib/google/calendar';
import { useGoogleEvents, usePendingGoogle } from '@/lib/google/useGoogle';
import { useConnectGoogle } from '@/components/google/GoogleConnect';

const VIEWS = ['day', 'week', 'month'] as const;
type View = (typeof VIEWS)[number];

type Entry =
  | { kind: 'event'; id: string; title: string; start: string | null; end: string | null; allDay: boolean; event: CalendarEvent }
  | { kind: 'task'; id: string; title: string; start: string | null; end: string | null; allDay: boolean; task: Task; done: boolean }
  | { kind: 'google'; id: string; title: string; start: string | null; end: string | null; allDay: boolean; google: GoogleEvent; endDate: string };

/** First and last day on screen for a view. */
function visibleRange(view: View, anchor: string): [string, string] {
  if (view === 'day') return [anchor, anchor];
  if (view === 'week') {
    const start = startOfWeek(anchor);
    return [start, addDays(start, 6)];
  }
  const grid = monthGrid(anchor);
  return [grid[0], grid[grid.length - 1]];
}

export default function CalendarPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const tasks = useTable(tasksStore);
  const events = useTable(eventsStore);
  const taskActions = useTableActions(tasksStore);
  const [view, setView] = usePersistentState<View>('tasks:calendar:view', 'day', VIEWS);
  const [anchor, setAnchor] = useState(today);
  const [taskSheet, setTaskSheet] = useState<{ open: boolean; task: Task | null; date?: string }>({ open: false, task: null });
  const [eventSheet, setEventSheet] = useState<{ open: boolean; event: CalendarEvent | null; date?: string }>({ open: false, event: null });

  const [from, to] = visibleRange(view, anchor);
  const google = useGoogleEvents(from, to);
  const pending = usePendingGoogle();
  const { connect, busy: connecting } = useConnectGoogle();
  const [hintHidden, setHintHidden] = usePersistentState<boolean>('tasks:calendar:gcal-hint-hidden', false);

  // Google events, minus the ones Life OS itself sent (already shown as items).
  const googleItems = useMemo(() => {
    const own = new Set([...events.items.map((e) => e.id), ...tasks.items.map((x) => x.id)]);
    return google.events.filter((g) => !own.has(lifeosIdOf(g) ?? '')).map((g) => ({ g, times: googleEventTimes(g) }));
  }, [google.events, events.items, tasks.items]);
  // Copies imported by the old app are hidden while their original is shown.
  const shownGoogleIds = useMemo(() => new Set(google.events.map((g) => g.id)), [google.events]);

  // Old links (/planning, /planning/month) arrive with ?view=.
  useEffect(() => {
    const v = new URLSearchParams(window.location.search).get('view');
    if (v && (VIEWS as readonly string[]).includes(v)) setView(v as View);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const entriesOn = useMemo(() => {
    return (day: string): Entry[] => {
      const list: Entry[] = [];
      for (const e of events.items) {
        if (!eventOn(e, day)) continue;
        if (e.google_origin === 'google' && e.google_event_id && shownGoogleIds.has(e.google_event_id)) continue;
        // A multi-day timed event shows its time on its first day only.
        const first = e.date === day;
        list.push({ kind: 'event', id: e.id, title: e.title, start: first ? e.start_time : null, end: first ? e.end_time : null, allDay: Boolean(e.all_day) || !first || !e.start_time, event: e });
      }
      for (const task of tasks.items) {
        if (task.due !== day || task.status === 'cancelled') continue;
        list.push({ kind: 'task', id: task.id, title: task.title, start: task.start_time, end: task.end_time, allDay: !task.start_time, task, done: task.status === 'done' });
      }
      for (const { g, times } of googleItems) {
        if (times.date > day || times.endDate < day) continue;
        const first = times.date === day;
        list.push({ kind: 'google', id: g.id, title: g.summary || t('gcal_untitled'), start: first ? times.start : null, end: first ? times.end : null, allDay: times.allDay || !first, google: g, endDate: times.endDate });
      }
      return list.sort((a, b) => {
        if (a.allDay !== b.allDay) return a.allDay ? -1 : 1;
        if (a.kind === 'task' && b.kind === 'task' && a.allDay) return compareTasks(a.task, b.task);
        return (a.start ?? '').localeCompare(b.start ?? '') || a.title.localeCompare(b.title);
      });
    };
  }, [events.items, tasks.items, googleItems, shownGoogleIds, t]);

  const openEntry = (entry: Entry) => {
    if (entry.kind === 'event') setEventSheet({ open: true, event: entry.event });
    else if (entry.kind === 'task') setTaskSheet({ open: true, task: entry.task });
    // Google's own events are edited in Google.
    else if (entry.google.htmlLink) window.open(entry.google.htmlLink, '_blank', 'noopener');
  };

  const timeLabel = (entry: Entry) => {
    if (!entry.start) return null;
    return `${formatTime(entry.start, locale)}${entry.end ? `–${formatTime(entry.end, locale)}` : ''}`;
  };

  const row = (entry: Entry) => (
    <ListItem
      key={`${entry.kind}-${entry.id}`}
      title={entry.title}
      done={entry.kind === 'task' && entry.done}
      meta={[
        timeLabel(entry) ? <span key="t" className="inline-flex items-center gap-1"><Icon name="clock" size={14} />{timeLabel(entry)}</span> : null,
        entry.kind === 'event' && entry.event.end_date && entry.event.end_date !== entry.event.date ? (
          <span key="r">{t('event_until', { date: formatDate(entry.event.end_date, locale, 'short') })}</span>
        ) : null,
        entry.kind === 'google' && entry.endDate > googleEventTimes(entry.google).date ? (
          <span key="r">{t('event_until', { date: formatDate(entry.endDate, locale, 'short') })}</span>
        ) : null,
        entry.kind === 'google' ? (
          <Badge key="k" tone="success">Google</Badge>
        ) : (
          <Badge key="k" tone={entry.kind === 'event' ? 'primary' : 'neutral'}>{entry.kind === 'event' ? t('cal_event') : t('cal_task')}</Badge>
        ),
        (entry.kind === 'event' && entry.event.google_sync) || (entry.kind === 'task' && entry.task.google_sync) ? (
          <span key="g" className="text-caption">{t('gcal_synced_mark')}</span>
        ) : null,
      ].filter(Boolean)}
      leading={
        entry.kind === 'task' ? (
          <Checkbox
            checked={entry.done}
            onCheckedChange={(c) => void taskActions.update(entry.id, c ? { status: 'done', completed_at: new Date().toISOString() } : { status: 'todo', completed_at: null })}
            aria-label={entry.done ? t('task_mark_open', { title: entry.title }) : t('task_mark_done', { title: entry.title })}
            size="lg"
          />
        ) : (
          <span className={cn('flex h-6 w-6 items-center justify-center', entry.kind === 'google' ? 'text-success' : 'text-primary-text')}>
            <Icon name={entry.kind === 'google' ? 'externalLink' : 'calendar'} size={18} />
          </span>
        )
      }
      onClick={() => openEntry(entry)}
    />
  );

  const loading = tasks.status !== 'ready' || events.status !== 'ready';
  const failed = tasks.status === 'error' ? tasks : events.status === 'error' ? events : null;

  const dayView = () => {
    const list = entriesOn(anchor);
    if (list.length === 0) {
      return (
        <EmptyState
          icon="calendar"
          title={t('cal_empty_day')}
          description={t('cal_empty_day_hint')}
          action={{ label: t('event_add'), onClick: () => setEventSheet({ open: true, event: null, date: anchor }), icon: 'plus' }}
        />
      );
    }
    const allDay = list.filter((e) => e.allDay);
    const timed = list.filter((e) => !e.allDay);
    return (
      <div className="space-y-5">
        {timed.length > 0 && (
          <ListSection title={t('cal_scheduled')} meta={String(timed.length)}>
            <List label={t('cal_scheduled')}>{timed.map(row)}</List>
          </ListSection>
        )}
        {allDay.length > 0 && (
          <ListSection title={t('cal_all_day')} meta={String(allDay.length)}>
            <List label={t('cal_all_day')}>{allDay.map(row)}</List>
          </ListSection>
        )}
      </div>
    );
  };

  const weekView = () => {
    const start = startOfWeek(anchor);
    const days = daysBetween(start, addDays(start, 6));
    return (
      <div className="space-y-5">
        {days.map((day) => {
          const list = entriesOn(day);
          return (
            <ListSection
              key={day}
              title={
                <button type="button" className={cn('rounded-sm hover:underline', day === today && 'text-primary-text')} onClick={() => { setAnchor(day); setView('day'); }}>
                  {formatDate(day, locale, 'short')}
                  {day === today ? ` · ${t('ui_today')}` : ''}
                </button>
              }
              meta={list.length ? String(list.length) : undefined}
            >
              {list.length ? <List label={formatDate(day, locale, 'long')}>{list.map(row)}</List> : <p className="px-1 text-sm text-fg-muted">{t('cal_nothing')}</p>}
            </ListSection>
          );
        })}
      </div>
    );
  };

  const monthView = () => {
    const grid = monthGrid(anchor);
    const month = anchor.slice(0, 7);
    return (
      <div className="overflow-hidden rounded-lg border border-border bg-surface">
        <div className="grid grid-cols-7 border-b border-border bg-surface-2 text-center text-caption text-fg-muted">
          {grid.slice(0, 7).map((d) => (
            <div key={d} className="py-2">{formatDate(d, locale, 'weekday')}</div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {grid.map((day) => {
            const list = entriesOn(day);
            const inMonth = day.slice(0, 7) === month;
            return (
              <button
                key={day}
                type="button"
                onClick={() => { setAnchor(day); setView('day'); }}
                aria-label={`${formatDate(day, locale, 'long')}: ${t('cal_items', { count: list.length })}`}
                className={cn(
                  'flex min-h-16 flex-col items-stretch gap-1 border-b border-r border-border p-1 text-left md:min-h-24 md:p-1.5 [&:nth-child(7n)]:border-r-0',
                  !inMonth && 'bg-surface-2/50 text-fg-muted',
                  'hover:bg-primary-soft/50',
                )}
              >
                <span className={cn('flex h-6 w-6 items-center justify-center self-start rounded-full text-sm tabular-nums', day === today && 'bg-primary text-primary-fg font-semibold')}>
                  {Number(day.slice(8))}
                </span>
                <span className="hidden min-w-0 flex-col gap-0.5 md:flex">
                  {list.slice(0, 3).map((e) => (
                    <span key={`${e.kind}-${e.id}`} className={cn('truncate rounded-sm px-1 text-caption', e.kind === 'event' ? 'bg-primary-soft text-primary-text' : e.kind === 'google' ? 'bg-success-soft text-success' : 'bg-surface-2 text-fg', e.kind === 'task' && e.done && 'line-through text-fg-muted')}>
                      {e.start ? `${formatTime(e.start, locale)} ` : ''}{e.title}
                    </span>
                  ))}
                  {list.length > 3 && <span className="px-1 text-caption text-fg-muted">{t('cal_more', { count: list.length - 3 })}</span>}
                </span>
                {list.length > 0 && (
                  <span className="flex flex-wrap gap-0.5 md:hidden" aria-hidden="true">
                    {list.slice(0, 4).map((e) => (
                      <span key={`${e.kind}-${e.id}`} className={cn('h-1.5 w-1.5 rounded-full', e.kind === 'event' ? 'bg-primary' : e.kind === 'google' ? 'bg-success' : 'bg-fg-muted')} />
                    ))}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_tasks')}
        actions={
          <>
            <Button icon="plus" onClick={() => setTaskSheet({ open: true, task: null, date: view === 'day' ? anchor : today })}>
              {t('task_add')}
            </Button>
            <Button variant="primary" icon="plus" onClick={() => setEventSheet({ open: true, event: null, date: view === 'day' ? anchor : today })}>
              {t('event_add')}
            </Button>
          </>
        }
      />
      <TasksNav />
      <PeriodNavigator
        type={view}
        anchor={anchor}
        types={[...VIEWS]}
        onChange={(type, next) => {
          setView(type as View);
          setAnchor(next);
        }}
      />

      {google.status === 'connected' && google.error && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg">
          <Icon name="alertTriangle" size={18} className="text-warning" />
          <span className="flex-1">{t('gcal_load_failed')}</span>
          <Button size="sm" variant="secondary" icon="refresh" onClick={google.retry}>{t('ui_retry')}</Button>
        </div>
      )}
      {google.status === 'expired' && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-md border border-warning/40 bg-warning-soft px-3 py-2 text-sm text-fg">
          <Icon name="alertTriangle" size={18} className="text-warning" />
          <span className="flex-1">{t('gcal_expired_hint')}</span>
          <Button size="sm" variant="primary" loading={connecting} onClick={connect}>{t('gcal_reconnect')}</Button>
        </div>
      )}
      {google.status === 'disconnected' && !hintHidden && (
        <div className="flex flex-wrap items-center gap-3 rounded-md border border-border bg-surface px-3 py-2 text-sm text-fg">
          <Icon name="calendar" size={18} className="text-primary-text" />
          <span className="flex-1">{t('gcal_connect_hint')}</span>
          <Button size="sm" variant="ghost" onClick={() => setHintHidden(true)}>{t('ui_dismiss')}</Button>
          <Button size="sm" variant="primary" loading={connecting} onClick={connect}>{t('gcal_connect')}</Button>
        </div>
      )}
      {pending > 0 && google.status !== 'expired' && <p className="text-sm text-warning">{t('gcal_pending', { count: pending })}</p>}

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => { void tasksStore.reload(); void eventsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : view === 'day' ? (
        dayView()
      ) : view === 'week' ? (
        weekView()
      ) : (
        monthView()
      )}

      <TaskSheet
        open={taskSheet.open}
        task={taskSheet.task}
        defaults={{ due: taskSheet.date }}
        onClose={() => setTaskSheet((s) => ({ ...s, open: false }))}
      />
      <EventSheet
        open={eventSheet.open}
        event={eventSheet.event}
        date={eventSheet.date}
        onClose={() => setEventSheet((s) => ({ ...s, open: false }))}
      />
    </div>
  );
}
