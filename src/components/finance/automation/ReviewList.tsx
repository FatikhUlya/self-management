'use client';

// "Perlu dicek": events with an amount first; messages without one wait in a
// closed group. Several can be ignored at once, or all from one sender. Ignoring
// only happens when asked and can be undone.
import { useState } from 'react';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Checkbox } from '@/components/ui/Checkbox';
import { List, ListItem } from '@/components/ui/ListItem';
import { useI18n } from '@/lib/i18n/context';
import { formatDate } from '@/lib/date';
import { hasAmount, reasonLabel, type FinanceEvent } from '@/lib/data/tables/automation';
import { providerLabel } from '@/lib/finance-automation/parse';
import { useIgnoreEvents } from './useIgnoreEvents';

interface ReviewListProps {
  events: FinanceEvent[];
  title: (e: FinanceEvent) => string;
  amount: (e: FinanceEvent) => React.ReactNode;
  onOpen: (e: FinanceEvent) => void;
}

export function ReviewList({ events, ...rest }: ReviewListProps) {
  const { t } = useI18n();
  const ready = events.filter(hasAmount);
  const without = events.filter((e) => !hasAmount(e));
  return (
    <div className="space-y-5">
      {ready.length > 0 ? (
        <section className="space-y-2" aria-labelledby="ready-title">
          <h2 id="ready-title" className="px-1 text-sm font-medium text-fg-muted">{t('auto_ready', { count: ready.length })}</h2>
          <Group events={ready} label={t('auto_ready', { count: ready.length })} {...rest} />
        </section>
      ) : (
        <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('auto_ready_none')}</p>
      )}
      {without.length > 0 && (
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center px-1 text-sm font-medium text-fg-muted">{t('auto_without', { count: without.length })}</summary>
          <div className="space-y-2">
            <p className="px-1 text-sm text-fg-muted">{t('auto_without_hint')}</p>
            <Group events={without} label={t('auto_without', { count: without.length })} {...rest} />
          </div>
        </details>
      )}
    </div>
  );
}

function Group({ events, label, title, amount, onOpen }: ReviewListProps & { label: string }) {
  const { t, locale } = useI18n();
  const { ignore, busy } = useIgnoreEvents();
  const [picking, setPicking] = useState(false);
  const [picked, setPicked] = useState<Set<string>>(new Set());
  // Only what is still in the list counts.
  const chosen = events.filter((e) => picked.has(e.id));
  const all = chosen.length === events.length;

  const toggle = (id: string) =>
    setPicked((s) => {
      const next = new Set(s);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const stop = () => {
    setPicking(false);
    setPicked(new Set());
  };

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {picking ? (
          <>
            <Button size="sm" variant="secondary" loading={busy} disabled={chosen.length === 0} onClick={() => void ignore(chosen).then((ok) => ok && stop())}>
              {t('auto_ignore_picked', { count: chosen.length })}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPicked(all ? new Set() : new Set(events.map((e) => e.id)))}>
              {all ? t('auto_pick_none') : t('auto_pick_all')}
            </Button>
            <Button size="sm" variant="ghost" onClick={stop}>{t('ui_cancel')}</Button>
          </>
        ) : (
          <Button size="sm" variant="ghost" icon="checkSquare" onClick={() => setPicking(true)}>{t('auto_pick')}</Button>
        )}
      </div>
      <List label={label}>
        {events.map((e) => {
          const sender = providerLabel(e.provider);
          const same = events.filter((x) => x.provider === e.provider);
          return (
            <ListItem
              key={e.id}
              leading={picking ? <Checkbox checked={picked.has(e.id)} onCheckedChange={() => toggle(e.id)} aria-label={t('auto_pick_one', { name: title(e) })} /> : undefined}
              title={title(e)}
              meta={[
                <span key="p">{sender} · {formatDate(e.local_date, locale, 'medium')}</span>,
                <Badge key="r" tone={e.state === 'failed' ? 'danger' : 'warning'}>{e.state === 'failed' ? t('auto_state_failed') : reasonLabel(e, t)}</Badge>,
              ]}
              trailing={amount(e)}
              onClick={() => (picking ? toggle(e.id) : onOpen(e))}
              actions={picking ? undefined : [
                { label: t('auto_review_title'), icon: 'edit', onSelect: () => onOpen(e) },
                { label: t('auto_ignore'), icon: 'x', onSelect: () => void ignore([e]) },
                { label: t('auto_ignore_sender', { name: sender, count: same.length }), icon: 'x', onSelect: () => void ignore(same) },
              ]}
            />
          );
        })}
      </List>
    </div>
  );
}
