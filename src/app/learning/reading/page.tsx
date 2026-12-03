'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { LearningNav } from '@/components/learning/LearningNav';
import { ReadingSheet } from '@/components/learning/ReadingSheet';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { readingStore, readingData, applyAsTasks, lines, isSourceType, SOURCE_LABEL, type LifeRecord } from '@/lib/data/tables/learning';

export default function ReadingPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const records = useTable(readingStore);
  const actions = useTableActions(readingStore);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<LifeRecord | null | undefined>(undefined);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records.items
      .filter((r) => {
        if (!q) return true;
        const d = readingData(r);
        return [r.title, d.author, d.keyIdeas, d.quotes, d.apply].some((x) => String(x ?? '').toLowerCase().includes(q));
      })
      .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? '') || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  }, [records.items, query]);

  const toTasks = async (r: LifeRecord) => {
    try {
      const n = await applyAsTasks(r, todayISO());
      toast.success(t('ln_tasks_created', { count: n }));
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_learning')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('ln_add_reading')}</Button>} />
      <LearningNav />

      {records.status === 'error' ? (
        <ErrorState description={records.error?.message} onRetry={() => void readingStore.reload()} />
      ) : records.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : records.items.length === 0 ? (
        <EmptyState icon="bookOpen" title={t('ln_reading_empty')} description={t('ln_reading_empty_hint')} action={{ label: t('ln_add_reading'), onClick: () => setEditing(null), icon: 'plus' }} />
      ) : (
        <>
          <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('ln_search_reading')} className="sm:max-w-xs" />
          {shown.length === 0 ? (
            <EmptyState compact icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <List label={t('ln_tab_reading')}>
              {shown.map((r) => {
                const d = readingData(r);
                const src = String(d.sourceType ?? '');
                const toApply = lines(d.apply);
                return (
                  <ListItem
                    key={r.id}
                    title={r.title || t('ln_untitled')}
                    meta={[
                      src ? <Badge key="s">{isSourceType(src) ? t(SOURCE_LABEL[src]) : src}</Badge> : null,
                      d.author ? <span key="a">{String(d.author)}</span> : null,
                      r.date ? <span key="d">{formatDate(r.date, locale, 'medium')}</span> : null,
                      Number(d.minutes) > 0 ? <span key="m">{t('hl_minutes_n', { n: Number(d.minutes) })}</span> : null,
                      d.keyIdeas ? <span key="k" className="line-clamp-2 w-full">{String(d.keyIdeas)}</span> : null,
                      d.applyTasked ? <Badge key="t" tone="success">{t('ln_tasks_made')}</Badge> : null,
                    ].filter(Boolean)}
                    onClick={() => setEditing(r)}
                    actions={[
                      ...(toApply.length && !d.applyTasked ? [{ label: t('ln_make_tasks', { count: toApply.length }), icon: 'checkSquare', onSelect: () => void toTasks(r) }] : []),
                      { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(r) },
                      { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(r.id, t('ln_reading_deleted', { name: r.title || t('ln_untitled') })) },
                    ]}
                  />
                );
              })}
            </List>
          )}
        </>
      )}

      <ReadingSheet open={editing !== undefined} record={editing} onClose={() => setEditing(undefined)} />
    </div>
  );
}
