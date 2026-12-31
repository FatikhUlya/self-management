'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Card, CardHeader } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/Toast';
import { SelfNav } from '@/components/self/SelfNav';
import { PrincipleSheet } from '@/components/self/PrincipleSheet';
import { useT } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { addDays, todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  principlesStore, principleLogsStore, comparePrinciples, principleText, isActivePrinciple, sectionOf, movePrinciple, keptIn, cadenceOf, CADENCE_LABEL,
  EXAMPLE_PRINCIPLES, CREED, CREED_SECTION, type Principle,
} from '@/lib/data/tables/principles';

const WINDOW = 30;

export default function PrinciplesPage() {
  const t = useT();
  const toast = useToast();
  const today = todayISO();
  const from = addDays(today, -(WINDOW - 1));
  const principles = useTable(principlesStore);
  const logs = useTable(principleLogsStore);
  const actions = useTableActions(principlesStore);
  const [section, setSection] = usePersistentState<string>('self:principles:section', '');
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ principle?: Principle; section?: string } | null>(null);
  const [deleting, setDeleting] = useState<Principle | null>(null);
  const [showExamples, setShowExamples] = useState(false);

  const sorted = useMemo(() => [...principles.items].sort(comparePrinciples), [principles.items]);
  const sections = useMemo(() => Array.from(new Set(sorted.map(sectionOf))), [sorted]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return sorted
      .filter((p) => !section || sectionOf(p) === section)
      .filter((p) => !q || [principleText(p), p.description, p.section].some((x) => (x ?? '').toLowerCase().includes(q)));
  }, [sorted, section, query]);
  const groups = sections.map((s) => [s, shown.filter((p) => sectionOf(p) === s)] as const).filter(([, list]) => list.length);
  const nextOrder = sorted.reduce((m, p) => Math.max(m, p.order_index ?? 0), -1) + 1;

  const logCount = (p: Principle) => logs.items.filter((l) => l.rule_id === p.id).length;
  const remove = (p: Principle) => {
    if (logCount(p) > 0) setDeleting(p);
    else actions.remove(p.id, t('sf_principle_deleted'));
  };
  const has = (text: string) => sorted.some((p) => principleText(p).trim().toLowerCase() === text.toLowerCase());
  const addExample = async (text: string, sec: string, description?: string) => {
    const row = await actions.add({ rule_text: text, section: sec, description: description ?? null, is_active: true, order_index: nextOrder });
    if (row) toast.success(t('sf_principle_added'));
  };

  const examples = (
    <Card>
      <CardHeader title={t('sf_examples')} />
      <p className="mb-3 text-sm text-fg-muted">{t('sf_examples_hint')}</p>
      <ul className="divide-y divide-border">
        {[...EXAMPLE_PRINCIPLES.map((e) => ({ ...e, description: undefined as string | undefined })), ...CREED.map((c) => ({ text: c.text, section: CREED_SECTION, description: c.description }))].map((e) => (
          <li key={e.text} className="flex items-start gap-3 py-2.5">
            <div className="min-w-0 flex-1">
              <p className="text-sm text-fg">{e.text}</p>
              <p className="text-caption text-fg-muted">{e.section}{e.description ? ` · ${e.description}` : ''}</p>
            </div>
            {has(e.text) ? (
              <Badge tone="success">{t('sf_added')}</Badge>
            ) : (
              <Button size="sm" variant="secondary" icon="plus" onClick={() => void addExample(e.text, e.section, e.description)} aria-label={t('sf_add_example', { text: e.text })}>
                {t('ui_add')}
              </Button>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );

  const failed = [principles, logs].find((s) => s.status === 'error');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_self')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing({ section: section || undefined })}>{t('sf_add_principle')}</Button>} />
      <SelfNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([principlesStore.reload(), principleLogsStore.reload()])} />
      ) : principles.status !== 'ready' || logs.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : sorted.length === 0 ? (
        <>
          <EmptyState icon="compass" title={t('sf_principles_empty')} description={t('sf_principles_empty_hint')} action={{ label: t('sf_add_principle'), onClick: () => setEditing({}), icon: 'plus' }} />
          {examples}
        </>
      ) : (
        <>
          <p className="flex flex-wrap items-center gap-x-2 text-sm text-fg-muted">
            {t('sf_principles_summary', { active: sorted.filter(isActivePrinciple).length, total: sorted.length })}
            <Button href="/journal" variant="ghost" size="sm" iconRight="arrowRight">{t('sf_check_in_journal')}</Button>
          </p>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:max-w-lg">
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('sf_search_principles')} />
            <Select
              aria-label={t('sf_section')}
              value={sections.includes(section) ? section : ''}
              onChange={(e) => setSection(e.target.value)}
              options={[{ value: '', label: t('sf_all_sections') }, ...sections.map((s) => ({ value: s, label: s === 'General' ? t('sf_section_general') : s }))]}
            />
          </div>

          {groups.length === 0 ? (
            <EmptyState compact icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
          ) : (
            <div className="space-y-5">
              {groups.map(([name, list]) => (
                <ListSection key={name} title={name === 'General' ? t('sf_section_general') : name} meta={String(list.length)}>
                  <List label={name === 'General' ? t('sf_section_general') : name}>
                    {list.map((p, i) => {
                      const active = isActivePrinciple(p);
                      const cadence = cadenceOf(p);
                      // Answers for a period are dated on its last day, which can lie ahead: this week's or this year's.
                      const periodic = cadence === 'weekly' || cadence === 'monthly' || cadence === 'yearly';
                      const { kept, checked } = periodic ? keptIn(logs.items, p.id, addDays(today, -364), addDays(today, 366)) : keptIn(logs.items, p.id, from, today);
                      return (
                        <ListItem
                          key={p.id}
                          title={principleText(p)}
                          done={!active}
                          meta={[
                            !active ? <Badge key="a">{t('sf_inactive')}</Badge> : null,
                            <Badge key="c">{t(cadence ? CADENCE_LABEL[cadence] : 'pr_cad_none')}</Badge>,
                            cadence === 'reminder' ? null : checked ? <span key="k">{periodic ? t('pr_kept_times', { kept, checked }) : t('sf_kept_days', { kept, checked, days: WINDOW })}</span> : active ? <span key="k">{t(periodic ? 'pr_not_checked' : 'sf_not_checked')}</span> : null,
                            p.description ? <span key="d" className="line-clamp-2 w-full">{p.description}</span> : null,
                          ].filter(Boolean)}
                          onClick={() => setEditing({ principle: p })}
                          actions={[
                            { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing({ principle: p }) },
                            ...(!query && i > 0 ? [{ label: t('ui_move_up'), icon: 'arrowUp', onSelect: () => void movePrinciple(sorted, p.id, -1) }] : []),
                            ...(!query && i < list.length - 1 ? [{ label: t('ui_move_down'), icon: 'arrowDown', onSelect: () => void movePrinciple(sorted, p.id, 1) }] : []),
                            active
                              ? { label: t('sf_deactivate'), icon: 'square', onSelect: () => void actions.update(p.id, { is_active: false }) }
                              : { label: t('sf_activate'), icon: 'checkSquare', onSelect: () => void actions.update(p.id, { is_active: true }) },
                            { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => remove(p) },
                          ]}
                        />
                      );
                    })}
                  </List>
                </ListSection>
              ))}
            </div>
          )}
          {!query && !section && (showExamples ? examples : (
            <Button variant="ghost" icon="lightbulb" onClick={() => setShowExamples(true)}>{t('sf_show_examples')}</Button>
          ))}
        </>
      )}

      <PrincipleSheet open={editing !== null} principle={editing?.principle} section={editing?.section} sections={sections} nextOrder={nextOrder} onClose={() => setEditing(null)} />
      <ConfirmDialog
        open={deleting !== null}
        onClose={() => setDeleting(null)}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await principlesStore.remove(deleting.id);
            toast.success(t('sf_principle_deleted'));
          } catch {
            toast.error(t('ui_delete_failed'));
          }
          setDeleting(null);
        }}
        title={t('sf_delete_principle_title')}
        description={deleting ? t('sf_delete_principle_desc', { count: logCount(deleting) }) : undefined}
        confirmLabel={t('ui_delete')}
      />
    </div>
  );
}
