'use client';

import { useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader } from '@/components/ui/Card';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { SelfNav } from '@/components/self/SelfNav';
import { useI18n } from '@/lib/i18n/context';
import { formatDate } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  snapshotsStore, snapshotDomainsStore, feedbackResponseDomainsStore, feedbackResponsesStore, domainsOfSnapshot, domainLabel, average, periodTypeOf, PERIOD_TYPE_LABEL,
} from '@/lib/data/tables/self';

const one = (n: number) => n.toFixed(1).replace(/\.0$/, '');

export default function AssessmentsPage() {
  const { t, locale } = useI18n();
  const snapshots = useTable(snapshotsStore);
  const domains = useTable(snapshotDomainsStore);
  const responses = useTable(feedbackResponsesStore);
  const feedback = useTable(feedbackResponseDomainsStore);
  const actions = useTableActions(snapshotsStore);
  const router = useRouter();

  const sorted = useMemo(
    () => [...snapshots.items].sort((a, b) => b.period_start.localeCompare(a.period_start) || (b.created_at ?? '').localeCompare(a.created_at ?? '')),
    [snapshots.items],
  );

  // Per area: the latest own rating, its change from the one before, and what others said.
  const trend = useMemo(() => {
    const rows = new Map<string, { label: string; latest: number; previous: number | null; others: number | null }>();
    for (const s of [...sorted].reverse()) {
      for (const d of domainsOfSnapshot(domains.items, s.id)) {
        const prev = rows.get(d.domain_key);
        rows.set(d.domain_key, { label: d.domain_label, latest: d.rating, previous: prev ? prev.latest : null, others: null });
      }
    }
    const known = new Set(responses.items.map((r) => r.id));
    rows.forEach((row, key) => {
      row.others = average(feedback.items.filter((f) => f.domain_key === key && known.has(f.response_id)).map((f) => f.rating));
    });
    return Array.from(rows.entries());
  }, [sorted, domains.items, feedback.items, responses.items]);

  const loading = [snapshots, domains].some((s) => s.status !== 'ready');
  const failed = [snapshots, domains].find((s) => s.status === 'error');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_self')} actions={<Button href="/self/assessments/new" variant="primary" icon="plus">{t('sf_new_assessment')}</Button>} />
      <SelfNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([snapshotsStore.reload(), snapshotDomainsStore.reload()])} />
      ) : loading ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : sorted.length === 0 ? (
        <EmptyState icon="barChart" title={t('sf_assessments_empty')} description={t('sf_assessments_empty_hint')} action={{ label: t('sf_new_assessment'), href: '/self/assessments/new', icon: 'plus' }} />
      ) : (
        <>
          {trend.length > 0 && (
            <Card padding="none">
              <div className="px-4 pt-4 md:px-5">
                <CardHeader title={t('sf_by_area')} meta={t('sf_by_area_meta')} />
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[22rem] text-sm">
                  <thead>
                    <tr className="border-y border-border text-left text-caption text-fg-muted">
                      <th scope="col" className="px-4 py-2 font-medium md:px-5">{t('sf_area')}</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">{t('sf_self_rating')}</th>
                      <th scope="col" className="px-2 py-2 text-right font-medium">{t('sf_change')}</th>
                      <th scope="col" className="px-4 py-2 text-right font-medium md:px-5">{t('sf_others_rating')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {trend.map(([key, row]) => {
                      const delta = row.previous === null ? null : row.latest - row.previous;
                      return (
                        <tr key={key}>
                          <th scope="row" className="px-4 py-2.5 text-left font-normal text-fg md:px-5">{domainLabel(t, key, row.label)}</th>
                          <td className="px-2 py-2.5 text-right tabular-nums text-fg">{row.latest}/5</td>
                          <td className={delta ? (delta > 0 ? 'px-2 py-2.5 text-right tabular-nums text-success' : 'px-2 py-2.5 text-right tabular-nums text-danger') : 'px-2 py-2.5 text-right text-fg-muted'}>
                            {delta === null ? '–' : delta === 0 ? '=' : `${delta > 0 ? '↑' : '↓'} ${Math.abs(delta)}`}
                            {delta ? <span className="sr-only"> {delta > 0 ? t('sf_up') : t('sf_down')}</span> : null}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums text-fg md:px-5">{row.others === null ? <span className="text-fg-muted">–</span> : `${one(row.others)}/5`}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}

          <List label={t('sf_tab_assessments')}>
            {sorted.map((s) => {
              const ds = domainsOfSnapshot(domains.items, s.id);
              const avg = average(ds.map((d) => d.rating));
              return (
                <ListItem
                  key={s.id}
                  href={`/self/assessments/${s.id}`}
                  title={s.period_label}
                  meta={[
                    <Badge key="p">{t(PERIOD_TYPE_LABEL[periodTypeOf(s)])}</Badge>,
                    <span key="d">{s.period_start === s.period_end ? formatDate(s.period_start, locale, 'medium') : `${formatDate(s.period_start, locale, 'medium')} – ${formatDate(s.period_end, locale, 'medium')}`}</span>,
                    avg !== null ? <span key="a">{t('sf_avg', { n: one(avg), count: ds.length })}</span> : null,
                    s.overall_reflection ? <span key="r" className="line-clamp-2 w-full">{s.overall_reflection}</span> : null,
                  ].filter(Boolean)}
                  actions={[
                    { label: t('ui_edit'), icon: 'edit', onSelect: () => router.push(`/self/assessments/${s.id}`) },
                    { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(s.id, t('sf_assessment_deleted', { name: s.period_label })) },
                  ]}
                />
              );
            })}
          </List>
        </>
      )}
    </div>
  );
}
