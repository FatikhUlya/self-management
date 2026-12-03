'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { StatCard } from '@/components/ui/StatCard';
import { Menu } from '@/components/ui/Menu';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { CareerNav } from '@/components/career/CareerNav';
import { ApplicationSheet } from '@/components/career/ApplicationSheet';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { addDays, formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  applicationsStore, stageOf, priorityOf, isActive, movedStage, STAGES, STAGE_LABEL, STAGE_TONE, PRIORITIES, PRIORITY_LABEL,
  type Application, type Stage, type Priority,
} from '@/lib/data/tables/career';

type View = 'board' | 'list' | 'deadlines';
const VIEWS: View[] = ['board', 'list', 'deadlines'];

export default function ApplicationsPage() {
  const { t, locale } = useI18n();
  const today = todayISO();
  const apps = useTable(applicationsStore);
  const actions = useTableActions(applicationsStore);
  const [view, setView] = usePersistentState<View>('career:view', 'list', VIEWS);
  const [priority, setPriority] = usePersistentState<'' | Priority>('career:priority', '', ['', ...PRIORITIES]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ app?: Application; stage?: Stage } | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return apps.items
      .filter((a) => !priority || priorityOf(a) === priority)
      .filter((a) => !q || [a.company, a.role, a.source, a.notes, a.next_action].some((x) => (x ?? '').toLowerCase().includes(q)));
  }, [apps.items, priority, query]);
  const byStage = (s: Stage) =>
    shown.filter((a) => stageOf(a) === s).sort((a, b) => (a.deadline || '9999').localeCompare(b.deadline || '9999') || a.company.localeCompare(b.company));
  const deadlines = useMemo(() => shown.filter((a) => a.deadline).sort((a, b) => a.deadline!.localeCompare(b.deadline!)), [shown]);
  const soon = apps.items.filter((a) => a.deadline && a.deadline >= today && a.deadline <= addDays(today, 7) && stageOf(a) !== 'rejected' && stageOf(a) !== 'offer').length;

  const move = (a: Application, by: -1 | 1) => {
    const patch = movedStage(a, by, today);
    if (patch) void actions.update(a.id, patch);
  };
  const menu = (a: Application) => {
    const i = STAGES.indexOf(stageOf(a));
    return [
      ...(i < STAGES.length - 1 ? [{ label: t('cr_move_to', { stage: t(STAGE_LABEL[STAGES[i + 1]]) }), icon: 'arrowRight', onSelect: () => move(a, 1) }] : []),
      ...(i > 0 ? [{ label: t('cr_move_to', { stage: t(STAGE_LABEL[STAGES[i - 1]]) }), icon: 'arrowLeft', onSelect: () => move(a, -1) }] : []),
      { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing({ app: a }) },
      { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(a.id, t('cr_app_deleted', { name: `${a.role} · ${a.company}` })) },
    ];
  };
  const late = (a: Application) => Boolean(a.deadline && a.deadline < today && stageOf(a) === 'wishlist');
  const meta = (a: Application, withStage: boolean) =>
    [
      withStage ? <Badge key="s" tone={STAGE_TONE[stageOf(a)]}>{t(STAGE_LABEL[stageOf(a)])}</Badge> : null,
      priorityOf(a) === 'High' ? <Badge key="p" tone="danger">{t('cr_priority_high')}</Badge> : null,
      a.deadline ? <span key="d" className={late(a) ? 'text-danger' : undefined}>{t('cr_deadline_on', { date: formatDate(a.deadline, locale, 'medium') })}</span> : null,
      a.next_action ? <span key="n" className="line-clamp-1 w-full">→ {a.next_action}</span> : null,
    ].filter(Boolean);

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_career')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing({})}>{t('cr_add_app')}</Button>} />
      <CareerNav />

      {apps.status === 'error' ? (
        <ErrorState description={apps.error?.message} onRetry={() => void applicationsStore.reload()} />
      ) : apps.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : apps.items.length === 0 ? (
        <EmptyState icon="briefcase" title={t('cr_apps_empty')} description={t('cr_apps_empty_hint')} action={{ label: t('cr_add_app'), onClick: () => setEditing({}), icon: 'plus' }} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label={t('cr_stage_wishlist')} value={apps.items.filter((a) => stageOf(a) === 'wishlist').length} />
            <StatCard label={t('cr_stat_active')} value={apps.items.filter((a) => isActive(stageOf(a))).length} />
            <StatCard label={t('cr_stage_offer')} value={apps.items.filter((a) => stageOf(a) === 'offer').length} tone="success" />
            <StatCard label={t('cr_stat_soon')} value={soon} tone={soon ? 'warning' : 'default'} />
          </div>

          <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
            <SegmentedControl label={t('cr_view')} value={view} onChange={setView} options={[{ value: 'board', label: t('cr_view_board') }, { value: 'list', label: t('cr_view_list') }, { value: 'deadlines', label: t('cr_view_deadlines') }]} />
            <div className="grid flex-1 grid-cols-[minmax(0,1fr)_auto] gap-3 lg:max-w-lg">
              <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('cr_search')} />
              <Select aria-label={t('cr_priority')} value={priority} onChange={(e) => setPriority(e.target.value as '' | Priority)} options={[{ value: '', label: t('cr_all_priorities') }, ...PRIORITIES.map((p) => ({ value: p, label: t(PRIORITY_LABEL[p]) }))]} />
            </div>
          </div>

          {shown.length === 0 ? (
            <EmptyState compact icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : view === 'board' ? (
            <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
              <div className="grid w-max grid-flow-col auto-cols-[16rem] gap-3">
                {STAGES.map((s) => {
                  const list = byStage(s);
                  return (
                    <section key={s} aria-label={t(STAGE_LABEL[s])} className="flex flex-col gap-2 rounded-lg bg-surface-2 p-2">
                      <header className="flex items-center justify-between px-1">
                        <h2 className="text-sm font-semibold text-fg">{t(STAGE_LABEL[s])}</h2>
                        <span className="text-caption tabular-nums text-fg-muted">{list.length}</span>
                      </header>
                      {list.map((a) => (
                        <Card key={a.id} padding="sm" className="space-y-1">
                          <div className="flex items-start justify-between gap-1">
                            <button type="button" onClick={() => setEditing({ app: a })} className="min-w-0 flex-1 rounded-sm text-left">
                              <span className="block text-sm font-medium text-fg">{a.role}</span>
                              <span className="block text-sm text-fg-muted">{a.company}</span>
                            </button>
                            <Menu actions={menu(a)} label={t('ui_more_actions')} />
                          </div>
                          <div className="flex flex-wrap gap-x-2 gap-y-1 text-caption text-fg-muted">{meta(a, false)}</div>
                        </Card>
                      ))}
                      <Button size="sm" variant="ghost" icon="plus" onClick={() => setEditing({ stage: s })} aria-label={t('cr_add_in_stage', { stage: t(STAGE_LABEL[s]) })}>{t('ui_add')}</Button>
                    </section>
                  );
                })}
              </div>
            </div>
          ) : view === 'list' ? (
            <div className="space-y-5">
              {STAGES.map((s) => {
                const list = byStage(s);
                if (!list.length) return null;
                return (
                  <ListSection key={s} title={t(STAGE_LABEL[s])} meta={String(list.length)}>
                    <List label={t(STAGE_LABEL[s])}>
                      {list.map((a) => (
                        <ListItem key={a.id} title={`${a.role} · ${a.company}`} meta={meta(a, false)} onClick={() => setEditing({ app: a })} actions={menu(a)} done={s === 'rejected'} />
                      ))}
                    </List>
                  </ListSection>
                );
              })}
            </div>
          ) : deadlines.length === 0 ? (
            <EmptyState compact icon="calendar" title={t('cr_no_deadlines')} />
          ) : (
            <List label={t('cr_view_deadlines')}>
              {deadlines.map((a) => (
                <ListItem
                  key={a.id}
                  leading={
                    <span className={cn('w-14 text-center text-sm font-medium tabular-nums', a.deadline! < today ? 'text-fg-muted' : 'text-fg')}>
                      {formatDate(a.deadline!, locale, 'dayMonth')}
                    </span>
                  }
                  title={`${a.role} · ${a.company}`}
                  meta={meta(a, true).filter((x) => (x as { key?: string }).key !== 'd')}
                  onClick={() => setEditing({ app: a })}
                  actions={menu(a)}
                  done={a.deadline! < today}
                />
              ))}
            </List>
          )}
        </>
      )}

      <ApplicationSheet open={editing !== null} application={editing?.app} stage={editing?.stage} onClose={() => setEditing(null)} />
    </div>
  );
}
