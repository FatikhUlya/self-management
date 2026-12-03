'use client';

import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { StatCard } from '@/components/ui/StatCard';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { MoneyValue } from '@/components/finance/MoneyValue';
import { WishSheet } from '@/components/finance/WishSheet';
import { PaymentSheet } from '@/components/finance/PaymentSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate, todayISO } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  wishlistStore, accountsStore, addTransaction, urgencyOf, wishStatusOf, URGENCIES, URGENCY_LABEL, WISH_STATUS_LABEL,
  type WishItem, type WishStatus,
} from '@/lib/data/tables/money';

type Filter = 'open' | 'bought' | 'cancelled' | 'all';
const FILTERS: Filter[] = ['open', 'bought', 'cancelled', 'all'];
const FILTER_LABEL = { open: 'wish_filter_open', bought: 'wish_bought', cancelled: 'wish_cancelled', all: 'ui_all' } as const;
const isOpen = (s: WishStatus) => s === 'planned' || s === 'postponed';

export default function WishlistPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const today = todayISO();
  const wish = useTable(wishlistStore);
  const actions = useTableActions(wishlistStore);
  const [filter, setFilter] = usePersistentState<Filter>('finance:wishlist:filter', 'open', FILTERS);
  const [editing, setEditing] = useState<WishItem | null | undefined>(undefined);
  const [buying, setBuying] = useState<WishItem | null>(null);

  const shown = useMemo(
    () => wish.items
      .filter((w) => filter === 'all' || (filter === 'open' ? isOpen(wishStatusOf(w)) : wishStatusOf(w) === filter))
      .sort((a, b) => URGENCIES.indexOf(urgencyOf(a)) - URGENCIES.indexOf(urgencyOf(b)) || (a.target_date || '9999').localeCompare(b.target_date || '9999')),
    [wish.items, filter],
  );
  const open = wish.items.filter((w) => isOpen(wishStatusOf(w)));
  const bought = wish.items.filter((w) => wishStatusOf(w) === 'bought');
  const sum = (xs: WishItem[]) => xs.reduce((s, w) => s + (Number(w.price) || 0), 0);

  const setStatus = (w: WishItem, status: WishStatus) => actions.update(w.id, { status });

  const buy = async (w: WishItem, amount: number, date: string, accountId: string | null) => {
    try {
      await addTransaction(
        { type: 'expense', title: w.name, amount, date, category: 'Belanja & Kebutuhan', accountId, toAccountId: null, notes: t('wish_tx_note'), recurring: null, fee: 0 },
        accountsStore.getSnapshot().items,
        '',
      );
      await wishlistStore.update(w.id, { status: 'bought', price: amount });
      toast.success(t('wish_bought_toast', { name: w.name }));
      return true;
    } catch {
      toast.error(t('ui_save_failed'));
      return false;
    }
  };

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} actions={<Button variant="primary" icon="plus" onClick={() => setEditing(null)}>{t('wish_add')}</Button>} />
      <FinanceNav />

      {wish.status === 'error' ? (
        <ErrorState description={wish.error?.message} onRetry={() => void wishlistStore.reload()} />
      ) : wish.status !== 'ready' ? (
        <SkeletonList rows={4} label={t('ui_loading')} />
      ) : wish.items.length === 0 ? (
        <EmptyState icon="star" title={t('wish_empty')} description={t('wish_empty_hint')} action={{ label: t('wish_add'), onClick: () => setEditing(null), icon: 'plus' }} />
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3">
            <StatCard label={t('wish_stat_open', { count: open.length })} value={<MoneyValue value={sum(open)} />} />
            <StatCard label={t('wish_stat_bought', { count: bought.length })} value={<MoneyValue value={sum(bought)} />} />
          </div>
          <SegmentedControl label={t('wish_status')} value={filter} onChange={setFilter} options={FILTERS.map((f) => ({ value: f, label: t(FILTER_LABEL[f]) }))} />
          {shown.length === 0 ? (
            <EmptyState compact icon="search" title={t('ui_no_results')} />
          ) : (
            <List label={t('fin_tab_wishlist')}>
              {shown.map((w) => {
                const s = wishStatusOf(w);
                const u = urgencyOf(w);
                const late = s === 'planned' && w.target_date && w.target_date < today;
                return (
                  <ListItem
                    key={w.id}
                    title={w.name}
                    done={s === 'bought' || s === 'cancelled'}
                    meta={[
                      <Badge key="u" tone={u === 'high' ? 'danger' : u === 'medium' ? 'warning' : 'neutral'}>{t('wish_urgency_badge', { level: t(URGENCY_LABEL[u]) })}</Badge>,
                      s !== 'planned' ? <Badge key="s" tone={s === 'bought' ? 'success' : 'neutral'}>{t(WISH_STATUS_LABEL[s])}</Badge> : null,
                      w.target_date ? <span key="d" className={late ? 'text-danger' : undefined}>{formatDate(w.target_date, locale, 'medium')}</span> : null,
                      w.benefit ? <span key="b" className="line-clamp-1 w-full">{w.benefit}</span> : null,
                    ].filter(Boolean)}
                    trailing={w.price != null ? <span className="text-sm font-medium tabular-nums text-fg">{formatMoney(Number(w.price), locale)}</span> : undefined}
                    onClick={() => setEditing(w)}
                    actions={[
                      ...(isOpen(s) ? [{ label: t('wish_buy'), icon: 'wallet', onSelect: () => setBuying(w) }] : []),
                      ...(s === 'planned' ? [{ label: t('wish_postpone'), icon: 'clock', onSelect: () => void setStatus(w, 'postponed') }] : []),
                      ...(isOpen(s) ? [{ label: t('wish_cancel'), icon: 'x', onSelect: () => void setStatus(w, 'cancelled') }] : []),
                      ...(!isOpen(s) || s === 'postponed' ? [{ label: t('wish_reopen'), icon: 'refresh', onSelect: () => void setStatus(w, 'planned') }] : []),
                      { label: t('ui_edit'), icon: 'edit', onSelect: () => setEditing(w) },
                      { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => actions.remove(w.id, t('fin_item_deleted', { name: w.name })) },
                    ]}
                  />
                );
              })}
            </List>
          )}
        </>
      )}

      <WishSheet open={editing !== undefined} item={editing} onClose={() => setEditing(undefined)} />
      <PaymentSheet
        open={buying !== null}
        onClose={() => setBuying(null)}
        title={t('wish_buy')}
        description={buying ? t('wish_buy_hint', { name: buying.name }) : undefined}
        amount={buying?.price != null ? Number(buying.price) : null}
        submitLabel={t('wish_buy')}
        onConfirm={(p) => (buying ? buy(buying, p.amount, p.date, p.accountId) : Promise.resolve(false))}
      />
    </div>
  );
}
