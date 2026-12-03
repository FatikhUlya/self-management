'use client';

import { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Icon } from '@/components/ui/Icon';
import { Input } from '@/components/ui/Input';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { GoalsNav } from '@/components/goals/GoalsNav';
import { GoalYearSwitch } from '@/components/goals/GoalYearSwitch';
import { GoalSheet } from '@/components/goals/GoalSheet';
import { useDeleteGoal } from '@/components/goals/useDeleteGoal';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useGoalYear } from '@/components/goals/useGoalYear';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { GOAL_SUGGESTIONS, suggestionText } from '@/lib/data/goalSuggestions';
import {
  lifeGoalsStore, categoryOf, setPriority, statusOf, prioritiesOf,
  GOAL_CATEGORIES, GOAL_CATEGORY_ICON, GOAL_CATEGORY_LABEL, GOAL_STATUS_LABEL, MIN_GOALS_PER_CATEGORY,
  type GoalCategory, type GoalStatus, type LifeGoal,
} from '@/lib/data/tables/lifeGoals';

const STATUS_TONE: Record<GoalStatus, 'neutral' | 'primary' | 'success'> = { idea: 'neutral', active: 'primary', achieved: 'success', dropped: 'neutral' };

export default function GoalLibraryPage() {
  const { t, locale } = useI18n();
  const router = useRouter();
  const toast = useToast();
  const goalYear = useGoalYear();
  const { year } = goalYear;
  const goals = useTable(lifeGoalsStore);
  const actions = useTableActions(lifeGoalsStore);
  const [cat, setCat] = usePersistentState<GoalCategory>('goals:library:category', 'finance', GOAL_CATEGORIES);
  const [showIdeas, setShowIdeas] = useState(false);
  const [quick, setQuick] = useState('');
  const [sheet, setSheet] = useState<{ open: boolean; goal: LifeGoal | null }>({ open: false, goal: null });
  const { askDelete, dialog } = useDeleteGoal();

  const priorities = useMemo(() => prioritiesOf(goals.items, year), [goals.items, year]);
  const list = goals.items
    .filter((g) => categoryOf(g) === cat)
    .sort((a, b) => Number(Boolean(b.priority_year === year)) - Number(Boolean(a.priority_year === year)) || (a.created_at ?? '').localeCompare(b.created_at ?? ''));
  const titles = new Set(list.map((g) => g.title.toLowerCase()));
  const ideas = GOAL_SUGGESTIONS[cat].map((p) => suggestionText(p, locale)).filter((s) => !titles.has(s.toLowerCase()));

  const togglePriority = async (g: LifeGoal) => {
    try {
      await setPriority(goals.items, g, year, g.priority_year !== year);
    } catch {
      toast.error(t('ui_save_failed'));
    }
  };
  const add = async (title: string) => Boolean(await actions.add({ title, category: cat, status: 'idea' }));
  const submitQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const title = quick.trim();
    if (!title) return;
    setQuick('');
    if (!(await add(title))) setQuick(title);
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_goals')}
        actions={<Button variant="primary" icon="plus" onClick={() => setSheet({ open: true, goal: null })}>{t('goal_add')}</Button>}
      />
      <GoalsNav />
      <GoalYearSwitch {...goalYear} />

      {goals.status === 'error' ? (
        <ErrorState description={goals.error?.message} onRetry={() => void lifeGoalsStore.reload()} />
      ) : goals.status !== 'ready' ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
          <nav aria-label={t('goal_areas')} className="-mx-4 overflow-x-auto px-4 no-scrollbar lg:mx-0 lg:px-0">
            <ul className="flex w-max gap-2 lg:w-auto lg:flex-col">
              {GOAL_CATEGORIES.map((c) => {
                const n = goals.items.filter((g) => categoryOf(g) === c).length;
                const active = c === cat;
                return (
                  <li key={c}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => setCat(c)}
                      className={cn(
                        'flex min-h-11 w-full items-center gap-3 rounded-md px-3 text-left text-sm transition-colors duration-fast',
                        active ? 'bg-primary text-primary-fg' : 'bg-surface text-fg ring-1 ring-inset ring-border hover:bg-surface-2',
                      )}
                    >
                      <Icon name={GOAL_CATEGORY_ICON[c]} size={16} className="shrink-0" />
                      <span className="flex-1 whitespace-nowrap lg:whitespace-normal">{t(GOAL_CATEGORY_LABEL[c])}</span>
                      {priorities.has(c) && <Icon name="star" size={14} />}
                      <span className="tabular-nums">{n}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </nav>

          <section className="min-w-0 space-y-4" aria-labelledby="lib-title">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2 id="lib-title" className="text-lg font-medium text-fg">{t(GOAL_CATEGORY_LABEL[cat])}</h2>
                <p className="text-sm text-fg-muted">{t('goal_library_hint', { min: MIN_GOALS_PER_CATEGORY, year, count: list.length })}</p>
              </div>
              <Button variant="secondary" size="sm" icon="lightbulb" aria-expanded={showIdeas} onClick={() => setShowIdeas((s) => !s)}>
                {showIdeas ? t('goal_ideas_hide') : t('goal_ideas_show', { count: ideas.length })}
              </Button>
            </div>

            {showIdeas && (
              <ul className="flex flex-wrap gap-2" aria-label={t('goal_ideas')}>
                {ideas.map((idea) => (
                  <li key={idea}>
                    <button
                      type="button"
                      onClick={() => void add(idea)}
                      className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-border-strong px-3 text-sm text-fg hover:bg-surface-2"
                    >
                      <Icon name="plus" size={14} />
                      {idea}
                    </button>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={submitQuick} className="flex gap-2">
              <Input value={quick} onChange={(e) => setQuick(e.target.value)} placeholder={t('goal_quick_placeholder')} aria-label={t('goal_quick_label', { area: t(GOAL_CATEGORY_LABEL[cat]) })} className="min-w-0 flex-1" />
              <Button type="submit" variant="secondary" icon="plus" disabled={!quick.trim()}>{t('ui_add')}</Button>
            </form>

            {list.length === 0 ? (
              <EmptyState icon="target" title={t('goal_library_empty')} description={t('goal_library_empty_hint')} />
            ) : (
              <List label={t(GOAL_CATEGORY_LABEL[cat])}>
                {list.map((g) => {
                  const isPriority = g.priority_year === year;
                  return (
                    <ListItem
                      key={g.id}
                      title={g.title}
                      done={statusOf(g) === 'dropped'}
                      meta={[
                        <Badge key="s" tone={STATUS_TONE[statusOf(g)]}>{t(GOAL_STATUS_LABEL[statusOf(g)])}</Badge>,
                        isPriority ? <Badge key="p" tone="warning">{t('goal_priority_of', { year })}</Badge> : null,
                        g.priority_year && !isPriority ? <span key="o">{t('goal_priority_of', { year: g.priority_year })}</span> : null,
                        g.needs_review ? <Badge key="r" tone="warning">{t('goal_needs_review')}</Badge> : null,
                      ].filter(Boolean)}
                      onClick={() => router.push(`/goals/${g.id}`)}
                      trailing={
                        statusOf(g) !== 'dropped' && statusOf(g) !== 'achieved' ? (
                          <Button size="sm" variant={isPriority ? 'secondary' : 'ghost'} icon="star" onClick={() => void togglePriority(g)} aria-pressed={isPriority}>
                            <span className="hidden sm:inline">{isPriority ? t('goal_unset_priority', { year }) : t('goal_set_priority', { year })}</span>
                            <span className="sr-only sm:hidden">{isPriority ? t('goal_unset_priority', { year }) : t('goal_set_priority', { year })}</span>
                          </Button>
                        ) : undefined
                      }
                      actions={[
                        { label: t('ui_edit'), icon: 'edit', onSelect: () => setSheet({ open: true, goal: g }) },
                        { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => askDelete(g) },
                      ]}
                    />
                  );
                })}
              </List>
            )}
          </section>
        </div>
      )}

      <GoalSheet open={sheet.open} goal={sheet.goal} category={cat} onClose={() => setSheet((s) => ({ ...s, open: false }))} onDelete={askDelete} />
      {dialog}
    </div>
  );
}
