'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { SelfNav } from '@/components/self/SelfNav';
import { DecisionSheet } from '@/components/self/DecisionSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { principlesStore, principleText } from '@/lib/data/tables/principles';
import { decisionsStore, decisionData, isReviewed, isDueForReview, obj, text, type LifeRecord } from '@/lib/data/tables/self';

type Filter = 'all' | 'due' | 'open' | 'reviewed';
const FILTERS: Filter[] = ['all', 'due', 'open', 'reviewed'];

export default function DecisionsPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const decisions = useTable(decisionsStore);
  const principles = useTable(principlesStore).items;
  const actions = useTableActions(decisionsStore);
  const [filter, setFilter] = usePersistentState<Filter>('self:decisions', 'all', FILTERS);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ record?: LifeRecord; review?: boolean } | null>(null);

  const due = decisions.items.filter((r) => isDueForReview(r, today)).length;
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return decisions.items
      .filter((r) => filter === 'all' || (filter === 'due' ? isDueForReview(r, today) : filter === 'reviewed' ? isReviewed(r) : !isReviewed(r)))
      .filter((r) => !q || [r.title, ...Object.values(obj(r.data)).map(text)].some((x) => (x ?? '').toLowerCase().includes(q)))
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  }, [decisions.items, filter, query, today]);

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_self')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing({})}>{t('sf_add_decision')}</Button>} />
      <SelfNav />

      {decisions.status === 'error' ? (
        <ErrorState description={decisions.error?.message} onRetry={() => void decisionsStore.reload()} />
      ) : decisions.status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : decisions.items.length === 0 ? (
        <EmptyState icon="compass" title={t('sf_decisions_empty')} description={t('sf_decisions_empty_hint')} action={{ label: t('sf_add_decision'), onClick: () => setEditing({}), icon: 'plus' }} />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SegmentedControl
              label={t('cr_status')}
              value={filter}
              onChange={setFilter}
              options={[
                { value: 'all', label: t('ui_all') },
                { value: 'due', label: due ? `${t('sf_dec_due')} (${due})` : t('sf_dec_due') },
                { value: 'open', label: t('sf_dec_open') },
                { value: 'reviewed', label: t('sf_dec_reviewed') },
              ]}
            />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('sf_search_decisions')} className="sm:max-w-xs" />
          </div>
          {shown.length === 0 ? (
            <EmptyState compact icon="search" title={filter === 'due' && !query ? t('sf_nothing_due') : t('ui_no_results')} />
          ) : (
            <List label={t('sf_tab_decisions')}>
              {shown.map((r) => {
                const d = decisionData(r);
                const principle = principles.find((p) => p.id === d.principle);
                const dueNow = isDueForReview(r, today);
                return (
                  <ListItem
                    key={r.id}
                    title={r.title || t('ln_untitled')}
                    meta={[
                      r.date ? <span key="d">{formatDate(r.date, locale, 'medium')}</span> : null,
                      isReviewed(r) ? <Badge key="s" tone="success">{t('sf_dec_reviewed')}</Badge> : dueNow ? <Badge key="s" tone="warning">{t('sf_dec_due')}</Badge> : d.reviewDate ? <span key="s">{t('sf_review_at', { date: formatDate(String(d.reviewDate), locale, 'medium') })}</span> : null,
                      principle ? <span key="p" className="line-clamp-1">◆ {principleText(principle)}</span> : null,
                      d.reason ? <span key="r" className="line-clamp-2 w-full">{String(d.reason)}</span> : d.context ? <span key="c" className="line-clamp-2 w-full">{String(d.context)}</span> : null,
                      isReviewed(r) && d.outcome ? <span key="o" className="line-clamp-2 w-full">{t('sf_outcome_prefix', { text: String(d.outcome) })}</span> : null,
                    ].filter(Boolean)}
                    onClick={() => setEditing({ record: r })}
                    actions={[
                      ...(!isReviewed(r) ? [{ label: t('sf_review_decision'), icon: 'checkSquare', onSelect: () => setEditing({ record: r, review: true }) }] : []),
                      { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing({ record: r }) },
                      { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(r.id, t('sf_decision_deleted', { name: r.title || '' })) },
                    ]}
                  />
                );
              })}
            </List>
          )}
        </>
      )}

      <DecisionSheet open={editing !== null} record={editing?.record} review={editing?.review} onClose={() => setEditing(null)} />
    </div>
  );
}
