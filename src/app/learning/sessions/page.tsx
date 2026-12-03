'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { LearningNav } from '@/components/learning/LearningNav';
import { SessionSheet } from '@/components/learning/SessionSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  learningSessionsStore, statusOf, hasCornell, SESSION_STATUSES, SESSION_STATUS_LABEL, type LearningSession, type SessionStatus,
} from '@/lib/data/tables/learning';

type Filter = 'all' | SessionStatus;
const FILTERS: Filter[] = ['all', ...SESSION_STATUSES];

export default function SessionsPage() {
  const { t, locale } = useI18n();
  const sessions = useTable(learningSessionsStore);
  const actions = useTableActions(learningSessionsStore);
  const [filter, setFilter] = usePersistentState<Filter>('learning:sessions:filter', 'all', FILTERS);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<LearningSession | null | undefined>(undefined);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sessions.items
      .filter((s) => filter === 'all' || statusOf(s) === filter)
      .filter((s) => !q || [s.topic, s.resource, s.notes, s.notes_cues, s.notes_notes, s.notes_summary].some((x) => (x ?? '').toLowerCase().includes(q)))
      .sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  }, [sessions.items, filter, query]);
  const months = useMemo(() => {
    const map = new Map<string, LearningSession[]>();
    for (const s of shown) map.set(s.date.slice(0, 7), [...(map.get(s.date.slice(0, 7)) ?? []), s]);
    return Array.from(map.entries());
  }, [shown]);

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_learning')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('ln_add_session')}</Button>} />
      <LearningNav />

      {sessions.status === 'error' ? (
        <ErrorState description={sessions.error?.message} onRetry={() => void learningSessionsStore.reload()} />
      ) : sessions.status !== 'ready' ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : sessions.items.length === 0 ? (
        <EmptyState icon="book" title={t('ln_sessions_empty')} description={t('ln_sessions_empty_hint')} action={{ label: t('ln_add_session'), onClick: () => setEditing(null), icon: 'plus' }} />
      ) : (
        <>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <SegmentedControl label={t('ln_status')} value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: f === 'all' ? t('ui_all') : t(SESSION_STATUS_LABEL[f]) }))} />
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('ln_search_sessions')} className="sm:max-w-xs" />
          </div>
          {shown.length === 0 ? (
            <EmptyState compact icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <div className="space-y-5">
              {months.map(([month, list]) => {
                const total = list.reduce((s, x) => s + (Number(x.minutes) || 0), 0);
                return (
                  <ListSection key={month} title={formatDate(`${month}-01`, locale, 'month')} meta={t('hl_minutes_n', { n: formatNumber(total, locale) })}>
                    <List label={formatDate(`${month}-01`, locale, 'month')}>
                      {list.map((s) => {
                        const st = statusOf(s);
                        return (
                          <ListItem
                            key={s.id}
                            title={s.topic}
                            meta={[
                              <span key="d">{formatDate(s.date, locale, 'medium')}</span>,
                              s.minutes ? <span key="m">{t('hl_minutes_n', { n: s.minutes })}</span> : null,
                              s.resource ? <span key="r" className="line-clamp-1">{s.resource}</span> : null,
                              st !== 'completed' ? <Badge key="s" tone={st === 'learning' ? 'primary' : 'neutral'}>{t(SESSION_STATUS_LABEL[st])}</Badge> : null,
                              hasCornell(s) ? <Badge key="c">{t('ln_cornell_short')}</Badge> : null,
                            ].filter(Boolean)}
                            onClick={() => setEditing(s)}
                            actions={[
                              ...(st !== 'completed' ? [{ label: t('ln_mark_completed'), icon: 'check', onSelect: () => void actions.update(s.id, { status: 'completed' }) }] : []),
                              { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(s) },
                              { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(s.id, t('ln_session_deleted', { name: s.topic })) },
                            ]}
                          />
                        );
                      })}
                    </List>
                  </ListSection>
                );
              })}
            </div>
          )}
        </>
      )}

      <SessionSheet open={editing !== undefined} session={editing} onClose={() => setEditing(undefined)} />
    </div>
  );
}
