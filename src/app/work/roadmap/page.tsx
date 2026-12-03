'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { CareerNav } from '@/components/career/CareerNav';
import { MilestoneSheet } from '@/components/career/MilestoneSheet';
import { useI18n } from '@/lib/i18n/context';
import { formatDate, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { lifeGoalsStore } from '@/lib/data/tables/lifeGoals';
import { linesToTasks, lines, isTasked } from '@/lib/data/tables/recordTasks';
import {
  roadmapStore, obj, text, horizonOf, milestoneStatusOf, HORIZONS, HORIZON_LABEL, MILESTONE_STATUS_LABEL, type Horizon, type LifeRecord,
} from '@/lib/data/tables/career';

export default function RoadmapPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const records = useTable(roadmapStore);
  const goals = useTable(lifeGoalsStore);
  const actions = useTableActions(roadmapStore);
  const [editing, setEditing] = useState<{ record?: LifeRecord; horizon?: Horizon } | null>(null);

  const groups = useMemo(
    () => HORIZONS.map((h) => [h, records.items.filter((r) => horizonOf(r) === h).sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'))] as const),
    [records.items],
  );

  const toTasks = async (r: LifeRecord) => {
    try {
      toast.success(t('ln_tasks_created', { count: await linesToTasks(roadmapStore, r, 'steps', todayISO()) }));
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_career')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing({})}>{t('cr_add_milestone')}</Button>} />
      <CareerNav />

      {records.status === 'error' ? (
        <ErrorState description={records.error?.message} onRetry={() => void roadmapStore.reload()} />
      ) : records.status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : records.items.length === 0 ? (
        <EmptyState icon="trendingUp" title={t('cr_roadmap_empty')} description={t('cr_roadmap_empty_hint')} action={{ label: t('cr_add_milestone'), onClick: () => setEditing({ horizon: '1y' }), icon: 'plus' }} />
      ) : (
        <div className="space-y-6">
          {groups.map(([h, list]) => (
            <ListSection key={h} title={t(HORIZON_LABEL[h])} meta={<Button size="sm" variant="ghost" icon="plus" onClick={() => setEditing({ horizon: h })} aria-label={t('cr_add_in_horizon', { horizon: t(HORIZON_LABEL[h]) })}>{t('ui_add')}</Button>}>
              {list.length === 0 ? (
                <p className="text-sm text-fg-muted">{t('cr_horizon_empty')}</p>
              ) : (
                <List label={t(HORIZON_LABEL[h])}>
                  {list.map((r) => {
                    const d = obj(r.data);
                    const st = milestoneStatusOf(r);
                    const goal = goals.items.find((g) => g.id === text(d.goal));
                    const steps = lines(d.steps);
                    return (
                      <ListItem
                        key={r.id}
                        title={r.title || t('ln_untitled')}
                        done={st === 'done'}
                        meta={[
                          <Badge key="s" tone={st === 'done' ? 'success' : st === 'doing' ? 'primary' : 'neutral'}>{t(MILESTONE_STATUS_LABEL[st])}</Badge>,
                          r.date ? <span key="d">{t('cr_target_on', { date: formatDate(r.date, locale, 'medium') })}</span> : null,
                          goal ? <span key="g">◎ {goal.title}</span> : null,
                          text(d.skills) ? <span key="k" className="line-clamp-1 w-full">{text(d.skills)}</span> : null,
                          isTasked(r, 'steps') ? <Badge key="t" tone="success">{t('ln_tasks_made')}</Badge> : null,
                        ].filter(Boolean)}
                        onClick={() => setEditing({ record: r })}
                        actions={[
                          ...(steps.length && !isTasked(r, 'steps') ? [{ label: t('ln_make_tasks', { count: steps.length }), icon: 'checkSquare', onSelect: () => void toTasks(r) }] : []),
                          { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing({ record: r }) },
                          { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(r.id, t('cr_milestone_deleted', { name: r.title || '' })) },
                        ]}
                      />
                    );
                  })}
                </List>
              )}
            </ListSection>
          ))}
        </div>
      )}

      <MilestoneSheet open={editing !== null} record={editing?.record} horizon={editing?.horizon} onClose={() => setEditing(null)} />
    </div>
  );
}
