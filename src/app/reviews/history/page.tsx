'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ReviewsNav } from '@/components/reviews/ReviewsNav';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { getPeriod } from '@/lib/period';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  reviewsStore, isPeriodic, typeOf, startOf, reviewText, archiveOf, REVIEW_TYPES, type Review, type ReviewType,
} from '@/lib/data/tables/reviews';

type Filter = 'all' | ReviewType;
const FILTERS: Filter[] = ['all', ...REVIEW_TYPES];
const TYPE_LABEL = { week: 'ui_period_week', month: 'ui_period_month', quarter: 'ui_period_quarter', year: 'ui_period_year' } as const;

export default function ReviewHistoryPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const reviews = useTable(reviewsStore);
  const actions = useTableActions(reviewsStore);
  const [filter, setFilter] = usePersistentState<Filter>('reviews:history:filter', 'all', FILTERS);
  const [query, setQuery] = useState('');

  // Daily reviews now live in the journal entry of that day.
  const periodic = useMemo(
    () => reviews.items.filter(isPeriodic).sort((a, b) => startOf(b).localeCompare(startOf(a)) || REVIEW_TYPES.indexOf(typeOf(b)) - REVIEW_TYPES.indexOf(typeOf(a))),
    [reviews.items],
  );
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return periodic.filter((r) => (filter === 'all' || typeOf(r) === filter) && (!q || reviewText(r).toLowerCase().includes(q)));
  }, [periodic, filter, query]);
  const groups = useMemo(() => {
    const map = new Map<string, Review[]>();
    for (const r of shown) {
      const y = startOf(r).slice(0, 4);
      map.set(y, [...(map.get(y) ?? []), r]);
    }
    return Array.from(map.entries());
  }, [shown]);

  const open = (r: Review) => router.push(`/reviews?type=${typeOf(r)}&date=${startOf(r)}`);
  const labelOf = (r: Review) => getPeriod(typeOf(r), startOf(r), locale).label;

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_reviews')} />
      <ReviewsNav />

      {reviews.status === 'error' ? (
        <ErrorState description={reviews.error?.message} onRetry={() => void reviewsStore.reload()} />
      ) : reviews.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : periodic.length === 0 ? (
        <EmptyState icon="review" title={t('rv_history_empty')} description={t('rv_history_empty_hint')} action={{ label: t('rv_write_now'), onClick: () => router.push('/reviews'), icon: 'edit' }} />
      ) : (
        <>
          <div className="flex flex-col gap-3 md:flex-row md:items-center">
            <SegmentedControl
              label={t('rv_filter')}
              value={filter}
              onChange={setFilter}
              options={FILTERS.map((f) => ({ value: f, label: f === 'all' ? t('ui_all') : t(TYPE_LABEL[f]) }))}
            />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('rv_search')} className="md:ml-auto md:w-72" />
          </div>
          {shown.length === 0 ? (
            <EmptyState icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <div className="space-y-5">
              {groups.map(([year, list]) => (
                <ListSection key={year} title={year} meta={String(list.length)}>
                  <List label={year}>
                    {list.map((r) => (
                      <ListItem
                        key={r.id}
                        title={labelOf(r)}
                        meta={[
                          <Badge key="p">{t(TYPE_LABEL[typeOf(r)])}</Badge>,
                          r.score ? <Badge key="s" tone="primary">{t('rv_score_badge', { n: r.score })}</Badge> : null,
                          archiveOf(r).ai ? <Badge key="a">{t('rv_ai_badge')}</Badge> : null,
                          <span key="x" className="line-clamp-1 w-full">{reviewText(r)}</span>,
                        ].filter(Boolean)}
                        onClick={() => open(r)}
                        actions={[
                          { label: t('rv_open'), icon: 'edit', onSelect: () => open(r) },
                          { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => actions.remove(r.id, t('rv_deleted', { period: labelOf(r) })) },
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
