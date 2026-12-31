'use client';

// Rutin: what came due, the schedules, and old transactions marked "Rutin"
// that can become one. Nothing here records or starts anything by itself.
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { RecurringDrafts } from '@/components/finance/RecurringDrafts';
import { ScheduleSheet } from '@/components/finance/ScheduleSheet';
import { useAccounts } from '@/components/finance/useAccounts';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { formatSignedMoney } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { accountsStore, debtsStore, RECURRING_LABEL, transactionsStore, type RecurringInterval } from '@/lib/data/tables/money';
import {
  candidates, debtOf, dueDrafts, nextDate, patchSchedules, recurringEntriesStore, schedulesStore, type Candidate, type Schedule,
} from '@/lib/data/tables/recurring';

const CANDIDATES_SHOWN = 5;

export default function RecurringPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const schedules = useTable(schedulesStore);
  const entries = useTable(recurringEntriesStore);
  const txs = useTable(transactionsStore);
  const debts = useTable(debtsStore);
  const accounts = useAccounts();
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Schedule | null>(null);
  const [from, setFrom] = useState<Candidate | null>(null);
  const [allOld, setAllOld] = useState(false);

  const drafts = useMemo(() => dueDrafts(schedules.items, entries.items, debts.items, today), [schedules.items, entries.items, debts.items, today]);
  const old = useMemo(() => candidates(txs.items, schedules.items, entries.items, accounts.all), [txs.items, schedules.items, entries.items, accounts.all]);
  const running = schedules.items.filter((s) => s.status !== 'stopped').sort((a, b) => Number(a.status === 'paused') - Number(b.status === 'paused') || nextDate(a, entries.items, today).localeCompare(nextDate(b, entries.items, today)));
  const stopped = schedules.items.filter((s) => s.status === 'stopped');

  const states = [schedules, entries, txs, debts, accounts.state];
  const failed = states.some((s) => s.status === 'error');
  const loading = states.some((s) => s.status !== 'ready');
  const money = (type: string, amount: number) => (
    <span className={`text-sm font-medium tabular-nums ${type === 'income' ? 'text-success' : 'text-fg'}`}>{formatSignedMoney(type === 'income' ? amount : -amount, locale)}</span>
  );
  const everyLabel = (v: string) => t(RECURRING_LABEL[v as RecurringInterval] ?? 'fin_recurring');

  const setStatus = async (s: Schedule, status: 'active' | 'paused' | 'stopped') => {
    try {
      // Coming back starts from today: dates that passed in between are not offered.
      const undo = await patchSchedules([s], { status, ...(status === 'active' ? { from_date: s.from_date > today ? s.from_date : today } : {}) });
      const message = t(status === 'active' ? 'rec_resumed' : status === 'paused' ? 'rec_paused' : 'rec_stopped', { title: s.title });
      toast.undoable(message, { onUndo: () => void undo().catch(() => toast.error(t('ui_save_failed'))), onCommit: () => undefined });
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  const row = (s: Schedule) => {
    const debt = s.status === 'active' ? debtOf(s, debts.items) : null;
    return (
      <ListItem
        key={s.id}
        title={s.title}
        meta={[
          <span key="e">{everyLabel(s.repeat_every)}</span>,
          s.status === 'active' && !debt ? <span key="n">{t('rec_next', { date: formatDate(nextDate(s, entries.items, today), locale, 'medium') })}</span> : null,
          s.status === 'paused' ? <Badge key="p">{t('rec_badge_paused')}</Badge> : null,
          s.status === 'stopped' ? <Badge key="s">{t('rec_badge_stopped')}</Badge> : null,
          debt ? <Badge key="d">{t('rec_badge_debt')}</Badge> : null,
        ].filter(Boolean)}
        trailing={money(s.type, Number(s.amount))}
        onClick={() => setEditing(s)}
        actions={[
          { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(s) },
          ...(s.status === 'active' ? [{ label: t('rec_pause'), icon: 'clock', onSelect: () => void setStatus(s, 'paused') }] : []),
          ...(s.status !== 'active' ? [{ label: t('rec_resume'), icon: 'play', onSelect: () => void setStatus(s, 'active') }] : []),
          ...(s.status !== 'stopped' ? [{ label: t('rec_stop'), icon: 'x', onSelect: () => void setStatus(s, 'stopped') }] : []),
        ]}
      />
    );
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} actions={<Button variant="primary" icon="plus" onClick={() => setAdding(true)}>{t('rec_add')}</Button>} />
      <FinanceNav />

      {failed ? (
        <ErrorState description={schedules.status === 'error' || entries.status === 'error' ? t('rec_load_failed') : undefined} onRetry={() => { for (const s of [schedulesStore, recurringEntriesStore, transactionsStore, debtsStore]) void s.reload(); void accountsStore.reload(); }} />
      ) : loading ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : (
        <>
          <RecurringDrafts drafts={drafts} today={today} />

          {running.length > 0 ? (
            <section className="space-y-2" aria-labelledby="rec-active">
              <h2 id="rec-active" className="px-1 text-title-sm text-fg">{t('rec_active_title')}</h2>
              <List label={t('rec_active_title')}>{running.map(row)}</List>
            </section>
          ) : (
            <EmptyState icon="repeat" title={t('rec_empty')} description={t('rec_empty_hint')} />
          )}

          {old.length > 0 && (
            <section className="space-y-2" aria-labelledby="rec-old">
              <h2 id="rec-old" className="px-1 text-title-sm text-fg">{t('rec_old_title')}</h2>
              <p className="px-1 text-sm text-fg-muted">{t('rec_old_hint')}</p>
              <List label={t('rec_old_title')}>
                {(allOld ? old : old.slice(0, CANDIDATES_SHOWN)).map((c) => {
                  const debt = debtOf({ ...c.latest, amount: Number(c.latest.amount), repeat_every: c.every, anchor_date: c.latest.date }, debts.items);
                  return (
                    <ListItem
                      key={c.key}
                      title={c.latest.title}
                      meta={[
                        <span key="e">{everyLabel(c.every)}</span>,
                        <span key="c">{t('rec_old_count', { count: c.count, date: formatDate(c.latest.date, locale, 'medium') })}</span>,
                        <span key="m">{money(c.latest.type, Number(c.latest.amount))}</span>,
                      ]}
                      trailing={debt
                        ? <Badge>{t('rec_badge_debt')}</Badge>
                        : <Button size="sm" variant="secondary" aria-label={`${t('rec_make')}: ${c.latest.title}`} onClick={() => setFrom(c)}>{t('rec_make')}</Button>}
                    />
                  );
                })}
              </List>
              {!allOld && old.length > CANDIDATES_SHOWN && <Button size="sm" variant="ghost" onClick={() => setAllOld(true)}>{t('home_attention_all', { count: old.length })}</Button>}
            </section>
          )}

          {stopped.length > 0 && (
            <details className="group rounded-md border border-border">
              <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 text-sm font-medium text-fg">
                {t('rec_stopped_title', { count: stopped.length })}
                <Icon name="chevronDown" size={16} className="shrink-0 text-fg-muted transition-transform group-open:rotate-180" />
              </summary>
              <List label={t('rec_badge_stopped')}>{stopped.map(row)}</List>
            </details>
          )}
        </>
      )}

      <ScheduleSheet
        open={adding || editing !== null || from !== null}
        schedule={editing}
        from={from}
        onClose={() => { setAdding(false); setEditing(null); setFrom(null); }}
      />
    </div>
  );
}
