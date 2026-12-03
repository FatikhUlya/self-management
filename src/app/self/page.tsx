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
import { SelfNav } from '@/components/self/SelfNav';
import { ProfileItemSheet } from '@/components/self/ProfileItemSheet';
import { useT } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  profileItemsStore, kindOf, compareProfileItems, moveProfileItem, legacyPolarity, domainLabel, PROFILE_KINDS, PROFILE_KIND_LABEL, PROFILE_KIND_HINT,
  type ProfileItem, type ProfileKind,
} from '@/lib/data/tables/self';

type Filter = '' | ProfileKind;

export default function SelfProfilePage() {
  const t = useT();
  const items = useTable(profileItemsStore);
  const actions = useTableActions(profileItemsStore);
  const [filter, setFilter] = usePersistentState<Filter>('self:kind', '', ['', ...PROFILE_KINDS]);
  const [query, setQuery] = useState('');
  const [editing, setEditing] = useState<{ item?: ProfileItem; kind?: ProfileKind } | null>(null);

  const byKind = useMemo(() => {
    const q = query.trim().toLowerCase();
    const map = new Map<ProfileKind, ProfileItem[]>();
    for (const p of items.items) {
      if (q && ![p.title, p.description, p.evidence].some((x) => (x ?? '').toLowerCase().includes(q))) continue;
      const k = kindOf(p);
      map.set(k, [...(map.get(k) ?? []), p]);
    }
    map.forEach((list) => list.sort(compareProfileItems));
    return map;
  }, [items.items, query]);
  const kindsShown = PROFILE_KINDS.filter((k) => (!filter || k === filter) && byKind.get(k)?.length);
  const emptyKinds = PROFILE_KINDS.filter((k) => !items.items.some((p) => kindOf(p) === k));

  const add = (kind?: ProfileKind) => setEditing({ kind: kind ?? (filter || undefined) });

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_self')} actions={<Button variant="primary" icon="plus" onClick={() => add()}>{t('sf_add_item')}</Button>} />
      <SelfNav />

      {items.status === 'error' ? (
        <ErrorState description={items.error?.message} onRetry={() => void profileItemsStore.reload()} />
      ) : items.status !== 'ready' ? (
        <SkeletonList rows={5} label={t('ui_loading')} />
      ) : items.items.length === 0 ? (
        <EmptyState icon="user" title={t('sf_profile_empty')} description={t('sf_profile_empty_hint')} action={{ label: t('sf_add_item'), onClick: () => add(), icon: 'plus' }} />
      ) : (
        <>
          <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 sm:max-w-lg">
            <Input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('ui_search')} aria-label={t('sf_search_profile')} />
            <Select aria-label={t('sf_kind')} value={filter} onChange={(e) => setFilter(e.target.value as Filter)} options={[{ value: '', label: t('sf_all_kinds') }, ...PROFILE_KINDS.map((k) => ({ value: k, label: t(PROFILE_KIND_LABEL[k]) }))]} />
          </div>

          {kindsShown.length === 0 ? (
            filter && !query ? (
              <EmptyState compact icon="user" title={t('sf_kind_empty', { kind: t(PROFILE_KIND_LABEL[filter]) })} description={t(PROFILE_KIND_HINT[filter])} action={{ label: t('sf_add_kind', { kind: t(PROFILE_KIND_LABEL[filter]) }), onClick: () => add(filter), icon: 'plus' }} />
            ) : (
              <EmptyState compact icon="search" title={t('ui_no_results')} description={t('ui_no_results_hint')} />
            )
          ) : (
            <div className="space-y-5">
              {kindsShown.map((k) => {
                const list = byKind.get(k)!;
                return (
                  <ListSection key={k} title={t(PROFILE_KIND_LABEL[k])} meta={String(list.length)}>
                    <List label={t(PROFILE_KIND_LABEL[k])}>
                      {list.map((p, i) => {
                        const polarity = legacyPolarity(p);
                        return (
                          <ListItem
                            key={p.id}
                            title={p.title}
                            meta={[
                              p.rating ? <Badge key="r">{t('sf_rating_of', { n: p.rating })}</Badge> : null,
                              polarity ? <Badge key="l" tone={polarity === '+' ? 'success' : 'warning'}>{polarity === '+' ? t('sf_polarity_plus') : t('sf_polarity_minus')}</Badge> : null,
                              p.domain_key ? <span key="d">{domainLabel(t, p.domain_key)}</span> : null,
                              p.description ? <span key="x" className="line-clamp-2 w-full">{p.description}</span> : null,
                              p.evidence ? <span key="e" className="line-clamp-2 w-full">{t('sf_evidence_prefix', { text: p.evidence })}</span> : null,
                            ].filter(Boolean)}
                            onClick={() => setEditing({ item: p })}
                            actions={[
                              { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing({ item: p }) },
                              ...(!query && i > 0 ? [{ label: t('ui_move_up'), icon: 'arrowUp', onSelect: () => void moveProfileItem(list, i, -1) }] : []),
                              ...(!query && i < list.length - 1 ? [{ label: t('ui_move_down'), icon: 'arrowDown', onSelect: () => void moveProfileItem(list, i, 1) }] : []),
                              { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(p.id, t('sf_item_deleted', { name: p.title })) },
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

          {!filter && !query && emptyKinds.length > 0 && (
            <Card>
              <CardHeader title={t('sf_complete_profile')} />
              <p className="mb-3 text-sm text-fg-muted">{t('sf_complete_profile_hint')}</p>
              <div className="flex flex-wrap gap-2">
                {emptyKinds.map((k) => (
                  <Button key={k} size="sm" variant="secondary" icon="plus" onClick={() => add(k)} title={t(PROFILE_KIND_HINT[k])}>
                    {t(PROFILE_KIND_LABEL[k])}
                  </Button>
                ))}
              </div>
            </Card>
          )}
        </>
      )}

      <ProfileItemSheet open={editing !== null} item={editing?.item} kind={editing?.kind} onClose={() => setEditing(null)} />
    </div>
  );
}
