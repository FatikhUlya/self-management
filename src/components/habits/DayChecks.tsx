'use client';

// Prayers and water of one day, kept in that day's journal entry (journals.checks).
// Beranda and Habit show both; Kesehatan shows the water.
import { IconButton } from '@/components/ui/IconButton';
import { Icon } from '@/components/ui/Icon';
import { Skeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { journalsStore, journalOn, checksOf, saveChecks, PRAYERS, PRAYER_LABEL, WATER_GOAL, type DailyChecks } from '@/lib/data/tables/journals';

export function DayChecks({ date, only }: { date: string; only?: 'water' }) {
  const t = useT();
  const toast = useToast();
  const { items, status } = useTable(journalsStore);
  const { water, prayers } = checksOf(journalOn(items, date));
  const prayed = PRAYERS.filter((p) => prayers[p]).length;

  const write = (change: (now: DailyChecks) => Partial<DailyChecks>) => {
    saveChecks(date, change).catch(() => toast.error(t('ui_save_failed'), () => write(change)));
  };

  if (status === 'error') {
    return (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-danger-soft px-3 py-2 text-sm text-fg">
        <span>{t('ui_load_failed')}</span>
        <Button size="sm" variant="ghost" icon="refresh" onClick={() => void journalsStore.reload()}>{t('ui_retry')}</Button>
      </div>
    );
  }
  // Nothing to tap until the day's entry is known: a tap would write over it.
  if (status !== 'ready') return <Skeleton className="h-24 w-full" />;

  return (
    <div className="space-y-5">
      {only !== 'water' && (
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
                onClick={() => write((now) => ({ prayers: { ...now.prayers, [p]: !prayers[p] } }))}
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

      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="inline-flex items-center gap-2 text-sm font-medium text-fg">
            <Icon name="droplet" size={16} className="text-primary-text" />
            {t('jr_water')}
          </h3>
          <span className="text-sm tabular-nums text-fg-muted">{t('jr_water_count', { count: water, goal: WATER_GOAL })}</span>
        </div>
        <div className="flex items-center gap-2">
          <IconButton icon="minus" label={t('jr_water_less')} disabled={water === 0} onClick={() => write((now) => ({ water: Math.max(0, now.water - 1) }))} />
          <div className="grid flex-1 grid-cols-8 gap-1" aria-hidden="true">
            {Array.from({ length: WATER_GOAL }, (_, i) => (
              <span key={i} className={cn('h-3 rounded-full', i < water ? 'bg-primary' : 'bg-surface-2')} />
            ))}
          </div>
          <IconButton icon="plus" label={t('jr_water_more')} variant="secondary" onClick={() => write((now) => ({ water: now.water + 1 }))} />
        </div>
      </div>
    </div>
  );
}
