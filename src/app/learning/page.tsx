'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { StatCard } from '@/components/ui/StatCard';
import { Input } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { LearningNav } from '@/components/learning/LearningNav';
import { SessionSheet } from '@/components/learning/SessionSheet';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { addDays, formatDate, startOfMonth, startOfWeek, todayISO } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import {
  learningSessionsStore, subjectsStore, modulesStore, scheduleStore, dictionaryStore, modulesOf, minutesBetween, saveSchedule, dayKeyOf,
  statusOf, SESSION_STATUS_LABEL, WEEK_DAYS, type WeekDay,
} from '@/lib/data/tables/learning';

export default function LearningOverviewPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const sessions = useTable(learningSessionsStore);
  const subjects = useTable(subjectsStore);
  const modules = useTable(modulesStore);
  const schedule = useTable(scheduleStore);
  const words = useTable(dictionaryStore);
  const [adding, setAdding] = useState<{ topic?: string } | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<WeekDay, string>>>({});

  const n = (v: number) => formatNumber(v, locale);
  const week = minutesBetween(sessions.items, startOfWeek(today), today);
  const month = minutesBetween(sessions.items, startOfMonth(today), today);
  const monthCount = sessions.items.filter((s) => s.date >= startOfMonth(today) && s.date <= today).length;
  const recent = useMemo(() => sessions.items.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')).slice(0, 5), [sessions.items]);
  const paths = useMemo(
    () => subjects.items
      .map((s) => {
        const list = modulesOf(modules.items, s.id);
        return { s, total: list.length, done: list.filter((m) => m.is_completed).length };
      })
      .filter((p) => p.total > 0 && p.done < p.total)
      .slice(0, 3),
    [subjects.items, modules.items],
  );
  const row = schedule.items[0];
  const todayKey = dayKeyOf(today);
  const todayTopic = row?.[todayKey]?.trim() ?? '';
  // Monday of this week, for the day names.
  const monday = startOfWeek(today);

  const saveDay = async (day: WeekDay) => {
    const value = drafts[day];
    if (value === undefined || value.trim() === (row?.[day] ?? '').trim()) return;
    try {
      await saveSchedule(day, value.trim());
      setDrafts((d) => ({ ...d, [day]: undefined }));
    } catch {
      toast.error(t('ui_save_failed'), () => void saveDay(day));
    }
  };

  const failed = [sessions, subjects, modules, schedule].find((s) => s.status === 'error');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_learning')} actions={<Button variant="primary" icon="plus" onClick={() => setAdding({})}>{t('ln_add_session')}</Button>} />
      <LearningNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([learningSessionsStore.reload(), subjectsStore.reload(), modulesStore.reload(), scheduleStore.reload()])} />
      ) : sessions.status !== 'ready' || schedule.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={t('ui_this_week')} value={n(week)} unit={t('hl_min')} />
            <StatCard label={t('ui_this_month')} value={n(month)} unit={t('hl_min')} />
            <StatCard label={t('ln_sessions_month')} value={n(monthCount)} href="/learning/sessions" />
            <StatCard label={t('ln_words')} value={n(words.items.length)} href="/learning/dictionary" />
          </div>

          <Card as="section" aria-labelledby="schedule-title">
            <CardHeader title={<span id="schedule-title">{t('ln_schedule')}</span>} />
            <p className="mb-3 text-sm text-fg-muted">{t('ln_schedule_hint')}</p>
            <ul className="grid grid-cols-2 gap-2 lg:grid-cols-4">
              {WEEK_DAYS.map((day, i) => {
                const isToday = day === todayKey;
                const label = formatDate(addDays(monday, i), locale, 'weekday');
                return (
                  <li key={day} className={cn('rounded-lg border p-2', isToday ? 'border-primary bg-primary-soft' : 'border-border')}>
                    <label className="block space-y-1">
                      <span className={cn('block text-caption', isToday ? 'font-semibold text-primary-text' : 'text-fg-muted')}>
                        {label}{isToday ? ` · ${t('ui_today')}` : ''}
                      </span>
                      <Input
                        value={drafts[day] ?? row?.[day] ?? ''}
                        onChange={(e) => setDrafts((d) => ({ ...d, [day]: e.target.value }))}
                        onBlur={() => void saveDay(day)}
                        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                        placeholder={t('ln_schedule_placeholder')}
                      />
                    </label>
                  </li>
                );
              })}
            </ul>
            {todayTopic && (
              <Button className="mt-3" variant="secondary" icon="play" onClick={() => setAdding({ topic: todayTopic })}>
                {t('ln_log_today_topic', { topic: todayTopic })}
              </Button>
            )}
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card as="section" aria-labelledby="recent-title">
              <CardHeader title={<span id="recent-title">{t('ln_recent_sessions')}</span>} meta={<Button size="sm" variant="ghost" href="/learning/sessions" icon="arrowRight">{t('ln_all_sessions')}</Button>} />
              {recent.length === 0 ? (
                <EmptyState compact icon="book" title={t('ln_sessions_empty')} action={{ label: t('ln_add_session'), onClick: () => setAdding({}), icon: 'plus' }} />
              ) : (
                <List label={t('ln_recent_sessions')}>
                  {recent.map((s) => (
                    <ListItem
                      key={s.id}
                      title={s.topic}
                      meta={[
                        <span key="d">{formatDate(s.date, locale, 'medium')}</span>,
                        s.minutes ? <span key="m">{t('hl_minutes_n', { n: s.minutes })}</span> : null,
                        statusOf(s) !== 'completed' ? <span key="s">{t(SESSION_STATUS_LABEL[statusOf(s)])}</span> : null,
                      ].filter(Boolean)}
                    />
                  ))}
                </List>
              )}
            </Card>

            <Card as="section" aria-labelledby="paths-title">
              <CardHeader title={<span id="paths-title">{t('ln_paths_in_progress')}</span>} meta={<Button size="sm" variant="ghost" href="/learning/paths" icon="arrowRight">{t('ln_all_paths')}</Button>} />
              {paths.length === 0 ? (
                <p className="text-sm text-fg-muted">{subjects.items.length ? t('ln_paths_all_done') : t('ln_paths_empty_hint')}</p>
              ) : (
                <ul className="space-y-4">
                  {paths.map(({ s, total, done }) => (
                    <li key={s.id}>
                      <Link href={`/learning/paths/${s.id}`} className="block space-y-1.5 rounded-md hover:bg-surface-2">
                        <span className="flex items-baseline justify-between gap-2 text-sm">
                          <span className="font-medium text-fg">{s.title}</span>
                          <span className="tabular-nums text-fg-muted">{done}/{total}</span>
                        </span>
                        <ProgressBar value={done} max={total} label={s.title} hideLabel />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>
        </>
      )}

      <SessionSheet open={adding !== null} topic={adding?.topic} onClose={() => setAdding(null)} />
    </div>
  );
}
