'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Input } from '@/components/ui/Input';
import { StatCard } from '@/components/ui/StatCard';
import { Badge } from '@/components/ui/Badge';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { JournalNav } from '@/components/journal/JournalNav';
import { useI18n } from '@/lib/i18n/context';
import { addDays, formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { journalsStore, hasWriting, journalText, type Journal } from '@/lib/data/tables/journals';

const avg = (xs: number[]) => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);

export default function JournalArchivePage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const today = todayISO();
  const journals = useTable(journalsStore);
  const actions = useTableActions(journalsStore);
  const [query, setQuery] = useState('');

  const written = useMemo(
    () => journals.items.filter(hasWriting).sort((a, b) => b.date.localeCompare(a.date)),
    [journals.items],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? written.filter((j) => journalText(j).toLowerCase().includes(q)) : written;
  }, [written, query]);

  const groups = useMemo(() => {
    const map = new Map<string, Journal[]>();
    for (const j of shown) {
      const key = j.date.slice(0, 7);
      map.set(key, [...(map.get(key) ?? []), j]);
    }
    return Array.from(map.entries());
  }, [shown]);

  // Days in a row with an entry, ending today (or yesterday if today is still empty).
  const dates = new Set(written.map((j) => j.date));
  let streak = 0;
  for (let d = dates.has(today) ? today : addDays(today, -1); dates.has(d); d = addDays(d, -1)) streak++;
  const week = written.filter((j) => j.date > addDays(today, -7));
  const moodAvg = avg(week.map((j) => j.mood).filter((v): v is number => v !== null));
  const energyAvg = avg(week.map((j) => j.energy).filter((v): v is number => v !== null));
  const open = (j: Journal) => router.push(j.date === today ? '/journal' : `/journal?date=${j.date}`);

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_journal')} />
      <JournalNav />

      {journals.status === 'error' ? (
        <ErrorState description={journals.error?.message} onRetry={() => void journalsStore.reload()} />
      ) : journals.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : written.length === 0 ? (
        <EmptyState icon="journal" title={t('jr_archive_empty')} description={t('jr_archive_empty_hint')} action={{ label: t('jr_write_today'), onClick: () => router.push('/journal'), icon: 'edit' }} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <StatCard label={t('jr_stat_streak')} value={String(streak)} unit={t('hab_unit_days')} />
            <StatCard label={t('jr_stat_mood')} value={moodAvg === null ? '–' : String(moodAvg).replace('.', locale === 'id' ? ',' : '.')} unit="/5" />
            <StatCard label={t('jr_stat_energy')} value={energyAvg === null ? '–' : String(energyAvg).replace('.', locale === 'id' ? ',' : '.')} unit="/5" />
            <StatCard label={t('jr_stat_total')} value={String(written.length)} />
          </div>
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('jr_search')} className="md:w-80" />
          {shown.length === 0 ? (
            <EmptyState icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <div className="space-y-5">
              {groups.map(([month, list]) => (
                <ListSection key={month} title={formatDate(`${month}-01`, locale, 'month')} meta={String(list.length)}>
                  <List label={formatDate(`${month}-01`, locale, 'month')}>
                    {list.map((j) => (
                      <ListItem
                        key={j.id}
                        title={formatDate(j.date, locale, 'long')}
                        meta={[
                          j.mood ? <Badge key="m">{t('jr_mood_badge', { n: j.mood })}</Badge> : null,
                          j.energy ? <Badge key="e">{t('jr_energy_badge', { n: j.energy })}</Badge> : null,
                          j.day_score ? <Badge key="s" tone="primary">{t('jr_score_badge', { n: j.day_score })}</Badge> : null,
                          <span key="x" className="line-clamp-1 w-full">{journalText(j)}</span>,
                        ].filter(Boolean)}
                        onClick={() => open(j)}
                        actions={[
                          { label: t('jr_open'), icon: 'edit', onSelect: () => open(j) },
                          { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => actions.remove(j.id, t('jr_deleted', { date: formatDate(j.date, locale, 'short') })) },
                        ]}
                      />
                    ))}
                  </List>
                </ListSection>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
