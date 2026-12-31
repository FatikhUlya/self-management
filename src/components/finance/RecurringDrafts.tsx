'use client';

// Drafts of recurring transactions that came due. Nothing is recorded before
// one of the buttons is pressed, and every answer can be undone. When
// something similar is already there, that is asked first.
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { useToast } from '@/components/ui/Toast';
import { TransactionSheet } from './TransactionSheet';
import { useAccounts } from './useAccounts';
import { useI18n } from '@/lib/i18n/context';
import { formatDate } from '@/lib/date';
import { formatMoney, formatSignedMoney } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { financeEventsStore } from '@/lib/data/tables/automation';
import { categoryLabel, transactionsStore } from '@/lib/data/tables/money';
import {
  findMatches, isInterval, linkRecorded, matchDraft, patchSchedules, recordDraft, recurringEntriesStore, skipDraft, type Draft, type Schedule,
} from '@/lib/data/tables/recurring';

const SHOWN = 10;

export function RecurringDrafts({ drafts, today }: { drafts: Draft[]; today: string }) {
  const { t, locale } = useI18n();
  const toast = useToast();
  const accounts = useAccounts();
  const txs = useTable(transactionsStore).items;
  const events = useTable(financeEventsStore).items;
  const entries = useTable(recurringEntriesStore).items;
  const [busy, setBusy] = useState(false);
  const [all, setAll] = useState(false);
  /** Drafts answered "not yet" to "already recorded?". */
  const [notYet, setNotYet] = useState<string[]>([]);
  const [editing, setEditing] = useState<Draft | null>(null);
  const matches = useMemo(() => findMatches(drafts, entries, txs, events, accounts.all), [drafts, entries, txs, events, accounts.all]);
  const missed = drafts.filter((d) => d.due < today);
  const shown = all ? drafts : drafts.slice(0, SHOWN);

  const run = async (work: () => Promise<() => Promise<void>>, message: string) => {
    if (busy) return;
    setBusy(true);
    try {
      const undo = await work();
      toast.undoable(message, { onUndo: () => void undo().catch(() => toast.error(t('ui_save_failed'))), onCommit: () => undefined });
    } catch {
      toast.error(t('ui_save_failed'));
      // Another device may have answered this one already.
      void recurringEntriesStore.reload();
    } finally {
      setBusy(false);
    }
  };

  const record = (d: Draft) => {
    // Without its account there is nothing to book it on: ask in the form.
    if (!accounts.all.some((a) => a.id === d.schedule.account_id)) setEditing(d);
    else void run(() => recordDraft(d, accounts.all), t('rec_recorded', { title: d.schedule.title }));
  };
  const skipMissed = () => {
    const list = Array.from(new Map(missed.map((d): [string, Schedule] => [d.schedule.id, d.schedule])).values());
    void run(() => patchSchedules(list, { from_date: today }), t('rec_skipped_n', { count: missed.length }));
  };

  if (drafts.length === 0) return null;
  return (
    <Card as="section" className="space-y-3" aria-labelledby="rec-drafts">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="rec-drafts" className="text-title-sm text-fg">{t('rec_drafts_title', { count: drafts.length })}</h2>
        {missed.length > 1 && <Button size="sm" variant="ghost" disabled={busy} onClick={skipMissed}>{t('rec_skip_missed', { count: missed.length })}</Button>}
      </div>
      <p className="text-sm text-fg-muted">{t('rec_drafts_hint')}</p>
      <ul className="divide-y divide-border">
        {shown.map((d) => {
          const s = d.schedule;
          const match = notYet.includes(d.key) ? undefined : matches.get(d.key);
          const tx = match?.transaction;
          const account = accounts.all.find((a) => a.id === s.account_id)?.name;
          const name = `${s.title}, ${formatDate(d.due, locale, 'medium')}`;
          return (
            <li key={d.key} className="space-y-2 py-3 first:pt-0 last:pb-0">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="break-words text-sm font-medium text-fg">{s.title}</p>
                  <p className="mt-0.5 text-sm text-fg-muted">
                    {[d.due === today ? t('ui_today') : formatDate(d.due, locale, 'medium'), account, categoryLabel(s.category, t)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <span className={`shrink-0 text-sm font-medium tabular-nums ${s.type === 'income' ? 'text-success' : 'text-fg'}`}>
                  {formatSignedMoney(s.type === 'income' ? Number(s.amount) : -Number(s.amount), locale)}
                </span>
              </div>
              {tx ? (
                <div className="space-y-2 rounded-md bg-surface-2 px-3 py-3">
                  <p className="text-sm text-fg">
                    <span className="font-medium">{t('rec_already')}</span>{' '}
                    {[tx.title, formatMoney(Number(tx.amount), locale), formatDate(tx.date, locale, 'medium')].join(' · ')}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" disabled={busy} aria-label={`${t('rec_already_yes')}: ${name}`} onClick={() => void run(() => matchDraft(d, tx), t('rec_matched', { title: s.title }))}>{t('rec_already_yes')}</Button>
                    <Button size="sm" variant="secondary" aria-label={`${t('rec_already_no')}: ${name}`} onClick={() => setNotYet((x) => [...x, d.key])}>{t('rec_already_no')}</Button>
                  </div>
                </div>
              ) : (
                <>
                  {match?.event && (
                    <p className="text-sm text-fg-muted">
                      {t('rec_in_automation')}{' '}
                      <Link href="/finance/automation" className="text-primary-text underline">{t('rec_check_automation')}</Link>
                    </p>
                  )}
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="primary" disabled={busy} aria-label={`${t('rec_record')}: ${name}`} onClick={() => record(d)}>{t('rec_record')}</Button>
                    <Button size="sm" variant="secondary" disabled={busy} aria-label={`${t('rec_change')}: ${name}`} onClick={() => setEditing(d)}>{t('rec_change')}</Button>
                    <Button size="sm" variant="ghost" disabled={busy} aria-label={`${t('rec_skip')}: ${name}`} onClick={() => void run(() => skipDraft(d), t('rec_skipped', { title: s.title }))}>{t('rec_skip')}</Button>
                  </div>
                </>
              )}
            </li>
          );
        })}
      </ul>
      {!all && drafts.length > SHOWN && <Button size="sm" variant="ghost" onClick={() => setAll(true)}>{t('home_attention_all', { count: drafts.length })}</Button>}

      <TransactionSheet
        open={editing !== null}
        onClose={() => setEditing(null)}
        initial={editing ? {
          title: editing.schedule.title, notes: editing.schedule.notes ?? undefined, amount: Number(editing.schedule.amount),
          type: editing.schedule.type === 'income' ? 'income' : 'expense', category: editing.schedule.category, date: editing.due,
          accountId: editing.schedule.account_id, recurring: isInterval(editing.schedule.repeat_every) ? editing.schedule.repeat_every : null,
        } : undefined}
        onSaved={(_tx, made) => {
          const d = editing;
          if (d) void run(() => linkRecorded(d, made), t('rec_recorded', { title: d.schedule.title }));
        }}
      />
    </Card>
  );
}
