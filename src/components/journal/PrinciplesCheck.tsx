'use client';

// Was each of these principles kept? The journal asks about the day's (three at
// most), a review about those of its period. "Broken" asks
// (optionally) why and what to do differently.
import { useState } from 'react';
import Link from 'next/link';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Sheet } from '@/components/ui/Sheet';
import { Field } from '@/components/ui/Field';
import { Textarea } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import type { PeriodType } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import {
  principlesStore, principleLogsStore, isActivePrinciple, principleText, principlesForReview, principlesOn, reminderOn,
  type Principle, type PrincipleStatus,
} from '@/lib/data/tables/principles';

type Choice = '' | 'followed' | 'missed';

interface PrinciplesCheckProps {
  /** The day the answers are kept under: the day itself, or the last day of the period. */
  date: string;
  /** Set in a review: the kind of period it covers. */
  period?: { type: PeriodType; title: string };
}

export function PrinciplesCheck({ date, period }: PrinciplesCheckProps) {
  const t = useT();
  const toast = useToast();
  const principles = useTable(principlesStore);
  const logs = useTable(principleLogsStore).items;
  const [missed, setMissed] = useState<Principle | null>(null);
  const [reason, setReason] = useState('');
  const [improvement, setImprovement] = useState('');

  const active = period ? principlesForReview(principles.items, period.type) : principlesOn(principles.items, logs, date);
  const reminder = period ? null : reminderOn(principles.items, date);
  const logOf = (p: Principle) => logs.find((l) => l.rule_id === p.id && l.date === date);
  const kept = active.filter((p) => logOf(p)?.status === 'followed').length;

  const write = async (p: Principle, status: PrincipleStatus | null, extra: { reason?: string; improvement?: string } = {}) => {
    const log = logOf(p);
    try {
      if (!status) {
        if (log) await principleLogsStore.remove(log.id);
      } else if (log) {
        await principleLogsStore.update(log.id, { status, reason: extra.reason ?? (status === 'missed' ? log.reason : ''), improvement: extra.improvement ?? (status === 'missed' ? log.improvement : '') });
      } else {
        await principleLogsStore.add({ rule_id: p.id, date, status, reason: extra.reason ?? '', improvement: extra.improvement ?? '' });
      }
    } catch {
      toast.error(t('ui_save_failed'), () => void write(p, status, extra));
    }
  };

  const choose = (p: Principle, next: Choice) => {
    if (next === 'missed') {
      const log = logOf(p);
      setReason(log?.reason ?? '');
      setImprovement(log?.improvement ?? '');
      setMissed(p);
      void write(p, 'missed');
      return;
    }
    void write(p, next || null);
  };

  // A review without principles of its period has nothing to ask.
  if (period && active.length === 0) return null;
  if (principles.status === 'ready' && !principles.items.some(isActivePrinciple)) {
    return (
      <p className="text-sm text-fg-muted">
        {t('jr_principles_none')}{' '}
        <Link href="/self/principles" className="font-medium text-primary-text underline-offset-2 hover:underline">{t('jr_principles_add')}</Link>
      </p>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex items-baseline justify-between">
        <h3 className="text-sm font-medium text-fg">{period?.title ?? t('jr_principles')}</h3>
        {active.length > 0 && <span className="text-sm tabular-nums text-fg-muted">{t('jr_principles_kept', { kept, total: active.length })}</span>}
      </div>
      {reminder && (
        <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg">
          <span className="block text-fg-muted">{t('pr_cad_reminder')}</span>
          {principleText(reminder)}
        </p>
      )}
      {active.length === 0 && <p className="text-sm text-fg-muted">{t('jr_principles_no_daily')}</p>}
      {active.length > 0 && <ul className="divide-y divide-border rounded-md border border-border">
        {active.map((p) => {
          const log = logOf(p);
          const value: Choice = log?.status === 'followed' ? 'followed' : log?.status === 'missed' ? 'missed' : '';
          return (
            <li key={p.id} className="flex flex-col gap-2 p-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="text-base text-fg">{principleText(p)}</p>
                {log?.status === 'missed' && log.reason && <p className="text-sm text-fg-muted">{t('jr_missed_reason_short', { reason: log.reason })}</p>}
                {log && log.status !== 'followed' && log.status !== 'missed' && <p className="text-sm text-fg-muted">{t(log.status === 'exempt' ? 'pr_status_exempt' : 'pr_status_na')}</p>}
              </div>
              <SegmentedControl<Choice>
                label={principleText(p)}
                value={value}
                onChange={(v) => choose(p, v === value ? '' : v)}
                options={[
                  { value: 'followed', label: t('pr_status_followed') },
                  { value: 'missed', label: t('pr_status_missed') },
                ]}
                className="shrink-0 self-start sm:self-center"
              />
            </li>
          );
        })}
      </ul>}

      <Sheet
        open={Boolean(missed)}
        onClose={() => setMissed(null)}
        title={t('jr_missed_title')}
        description={missed ? principleText(missed) : undefined}
        onSubmit={(e) => {
          e.preventDefault();
          if (missed) void write(missed, 'missed', { reason: reason.trim(), improvement: improvement.trim() });
          setMissed(null);
        }}
        footer={
          <>
            <Button type="button" variant="ghost" onClick={() => setMissed(null)}>{t('jr_skip')}</Button>
            <Button type="submit" variant="primary">{t('ui_save')}</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label={t('jr_missed_reason')} hint={t('ui_optional')}>
            <Textarea value={reason} onChange={(e) => setReason(e.target.value)} rows={2} />
          </Field>
          <Field label={t('jr_missed_improvement')} hint={t('ui_optional')}>
            <Textarea value={improvement} onChange={(e) => setImprovement(e.target.value)} rows={2} />
          </Field>
        </div>
      </Sheet>
    </div>
  );
}
