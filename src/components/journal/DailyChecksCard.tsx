'use client';

// Water and the five daily prayers for one day. Each tap saves at once.
import { Card } from '@/components/ui/Card';
import { IconButton } from '@/components/ui/IconButton';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import type { Json } from '@/lib/supabase/types';
import {
  journalsStore, journalOn, checksOf, saveJournal, PRAYERS, PRAYER_LABEL, WATER_GOAL, type Prayer,
} from '@/lib/data/tables/journals';

/** Water and prayers of a day, saved in that day's journal entry. waterOnly: the Health page. */
export function DailyChecksCard({ date, className, waterOnly = false }: { date: string; className?: string; waterOnly?: boolean }) {
  const t = useT();
  const toast = useToast();
  const items = useTable(journalsStore).items;
  const entry = journalOn(items, date);
  const { water, prayers } = checksOf(entry);
  const prayed = PRAYERS.filter((p) => prayers[p]).length;

  const write = (next: { water?: number; prayers?: Partial<Record<Prayer, boolean>> }) => {
    const base = entry?.checks && typeof entry.checks === 'object' && !Array.isArray(entry.checks) ? entry.checks : {};
    const checks = { ...base, water: next.water ?? water, prayers: next.prayers ?? prayers } as Json;
    saveJournal(date, { checks }).catch(() => toast.error(t('ui_save_failed'), () => write(next)));
  };

  return (
    <Card as="section" className={cn('space-y-5', className)} aria-labelledby="checks-title">
      <h2 id="checks-title" className="text-base font-medium text-fg">{waterOnly ? t('jr_water') : t('jr_checks')}</h2>

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          {waterOnly ? (
            <Icon name="droplet" size={16} className="text-primary-text" />
          ) : (
            <h3 className="inline-flex items-center gap-2 text-sm font-medium text-fg">
              <Icon name="droplet" size={16} className="text-primary-text" />
              {t('jr_water')}
            </h3>
          )}
          <span className="text-sm tabular-nums text-fg-muted">{t('jr_water_count', { count: water, goal: WATER_GOAL })}</span>
        </div>
        <div className="flex items-center gap-2">
          <IconButton icon="minus" label={t('jr_water_less')} disabled={water === 0} onClick={() => write({ water: water - 1 })} />
          <div className="grid flex-1 grid-cols-8 gap-1" aria-hidden="true">
            {Array.from({ length: WATER_GOAL }, (_, i) => (
              <span key={i} className={cn('h-3 rounded-full', i < water ? 'bg-primary' : 'bg-surface-2')} />
            ))}
          </div>
          <IconButton icon="plus" label={t('jr_water_more')} variant="secondary" onClick={() => write({ water: water + 1 })} />
        </div>
      </div>

      {!waterOnly && (
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 text-sm font-medium text-fg">
            <Icon name="moon" size={16} className="text-primary-text" />
            {t('jr_prayers')}
          </h3>
          <span className="text-sm tabular-nums text-fg-muted">{prayed}/5</span>
        </div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(5.5rem,1fr))] gap-1.5">
          {PRAYERS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={Boolean(prayers[p])}
              onClick={() => write({ prayers: { ...prayers, [p]: !prayers[p] } })}
              className={cn(
                'flex min-h-11 items-center justify-center gap-1 rounded-md border px-1 text-sm transition-colors duration-fast',
                prayers[p] ? 'border-success bg-success-soft font-medium text-success' : 'border-border-strong text-fg hover:bg-surface-2',
              )}
            >
              {prayers[p] && <Icon name="check" size={14} />}
              {t(PRAYER_LABEL[p])}
            </button>
          ))}
        </div>
      </div>
      )}
    </Card>
  );
}
