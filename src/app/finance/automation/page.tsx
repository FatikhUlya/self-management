'use client';

// Keuangan › Otomatis: what was recorded on its own, what needs a look, and
// where the messages come from. The inbox comes first; setup waits behind tabs.
import { useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { FinanceNav } from '@/components/finance/FinanceNav';
import { useAccounts } from '@/components/finance/useAccounts';
import { ReviewSheet } from '@/components/finance/automation/ReviewSheet';
import { SourceSheet } from '@/components/finance/automation/SourceSheet';
import { LinkSheet, RuleSheet } from '@/components/finance/automation/AutomationSheets';
import { useI18n } from '@/lib/i18n/context';
import { useAuth } from '@/lib/auth';
import { formatMoney } from '@/lib/format';
import { formatDate, formatTimestamp, todayISO } from '@/lib/date';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { transactionsStore, balances, categoryLabel, type Account } from '@/lib/data/tables/money';
import {
  financeEventsStore, financeSourcesStore, financeLinksStore, financeRulesStore, syncLogStore,
  needsReview, directionOf, pairOf, reasonLabel, reportedBalances, adjustBalance, sourceLive, STATE_LABEL,
  type FinanceEvent, type FinanceLink, type FinanceRule, type FinanceSource, type SourceKind, sourceKindLabel,
} from '@/lib/data/tables/automation';
import { providerLabel } from '@/lib/finance-automation/parse';

const TABS = ['inbox', 'accounts', 'sources', 'rules', 'activity'] as const;
type Tab = (typeof TABS)[number];

const STATE_TONE: Record<string, BadgeTone> = {
  recorded: 'success', review: 'warning', pending_pair: 'neutral', duplicate: 'neutral', ignored: 'neutral', failed: 'danger',
};

export default function AutomationPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const { isDbConnected } = useAuth();
  const events = useTable(financeEventsStore);
  const sources = useTable(financeSourcesStore);
  const links = useTable(financeLinksStore);
  const rules = useTable(financeRulesStore);
  const logs = useTable(syncLogStore);
  const txs = useTable(transactionsStore);
  const accounts = useAccounts();
  const linkActions = useTableActions(financeLinksStore);
  const ruleActions = useTableActions(financeRulesStore);

  const [tab, setTab] = usePersistentState<Tab>('finance:automation-tab', 'inbox', TABS);
  const [reviewing, setReviewing] = useState<FinanceEvent | null>(null);
  const [connect, setConnect] = useState<SourceKind | null>(null);
  const [link, setLink] = useState<FinanceLink | null | undefined>(undefined);
  const [linkPreset, setLinkPreset] = useState<{ provider: string; hint: string } | null>(null);
  const [rule, setRule] = useState<FinanceRule | null | undefined>(undefined);
  const [revoking, setRevoking] = useState<FinanceSource | null>(null);
  const [adjusting, setAdjusting] = useState<{ account: Account; calculated: number; reported: number; date: string } | null>(null);

  const month = todayISO().slice(0, 7);
  const inbox = useMemo(() => events.items.filter(needsReview), [events.items]);
  const autoThisMonth = events.items.filter((e) => e.state === 'recorded' && e.channel !== 'manual' && e.local_date.startsWith(month)).length;
  const failedSources = sources.items.filter((s) => s.last_error_at && (!s.last_seen_at || s.last_error_at > s.last_seen_at));
  const lastSync = sources.items.map((s) => s.last_seen_at).filter(Boolean).sort().at(-1) ?? null;
  const live = sources.items.some((s) => sourceLive(s));
  const bal = useMemo(() => balances(accounts.all, txs.items), [accounts.all, txs.items]);
  const reported = useMemo(() => reportedBalances(events.items), [events.items]);
  const balanceOn = (accountId: string, date: string) =>
    balances(accounts.all, txs.items.filter((x) => x.date <= date)).rows.find((r) => r.account.id === accountId)?.balance ?? 0;

  // Providers seen in messages that no account claims yet.
  const unlinked = useMemo(() => {
    const seen = new Map<string, { provider: string; hint: string; count: number }>();
    for (const e of events.items) {
      if (e.reason !== 'unknown_account' || !needsReview(e)) continue;
      const key = `${e.provider}|${e.account_hint ?? ''}`;
      const row = seen.get(key) ?? { provider: e.provider, hint: e.account_hint ?? '', count: 0 };
      row.count += 1;
      seen.set(key, row);
    }
    return Array.from(seen.values());
  }, [events.items]);

  const tables = [events, sources, links, rules, logs, txs, accounts.state];
  const failed = tables.find((s) => s.status === 'error');
  const loading = tables.some((s) => s.status !== 'ready');
  const reload = () => {
    for (const s of [financeEventsStore, financeSourcesStore, financeLinksStore, financeRulesStore, syncLogStore, transactionsStore]) void s.reload();
  };

  const signed = (e: FinanceEvent) => {
    if (e.amount === null) return <span className="text-sm text-fg-muted">{t('auto_no_amount')}</span>;
    const d = directionOf(e.kind);
    return (
      <span className={d > 0 ? 'text-sm font-medium tabular-nums text-success' : 'text-sm font-medium tabular-nums text-fg'}>
        {d > 0 ? '+' : d < 0 ? '−' : ''}{formatMoney(Number(e.amount), locale)}
      </span>
    );
  };
  const eventTitle = (e: FinanceEvent) => e.merchant || e.description?.slice(0, 60) || providerLabel(e.provider);
  const accountName = (id: string | null) => accounts.all.find((a) => a.id === id)?.name ?? '';

  const status: { tone: BadgeTone; label: string } = sources.items.length === 0
    ? { tone: 'neutral', label: t('auto_status_off') }
    : failedSources.length > 0
      ? { tone: 'danger', label: t('auto_status_error') }
      : live
        ? { tone: 'success', label: t('auto_status_on') }
        : { tone: 'warning', label: t('auto_status_quiet') };

  const inboxTab = inbox.length === 0 ? (
    <EmptyState icon="check" title={t('auto_inbox_empty')} description={sources.items.length ? t('auto_inbox_empty_desc') : t('auto_inbox_start')} action={sources.items.length ? undefined : { label: t('auto_tab_sources'), onClick: () => setTab('sources') }} />
  ) : (
    <List label={t('auto_tab_inbox')}>
      {inbox.map((e) => (
        <ListItem
          key={e.id}
          title={eventTitle(e)}
          meta={[
            <span key="p">{providerLabel(e.provider)} · {formatDate(e.local_date, locale, 'medium')}</span>,
            <Badge key="r" tone={e.state === 'failed' ? 'danger' : 'warning'}>{e.state === 'failed' ? t('auto_state_failed') : reasonLabel(e, t)}</Badge>,
          ]}
          trailing={signed(e)}
          onClick={() => setReviewing(e)}
        />
      ))}
    </List>
  );

  const accountsTab = (
    <div className="space-y-5">
      {unlinked.length > 0 && (
        <ListSection title={t('auto_unlinked_title')}>
          <List label={t('auto_unlinked_title')}>
            {unlinked.map((u) => (
              <ListItem
                key={`${u.provider}|${u.hint}`}
                title={u.hint ? `${providerLabel(u.provider)} · ${u.hint}` : providerLabel(u.provider)}
                meta={t('auto_unlinked_count', { count: u.count })}
                trailing={<Button size="sm" variant="secondary" onClick={() => { setLinkPreset({ provider: u.provider, hint: u.hint }); setLink(null); }}>{t('auto_link_action')}</Button>}
              />
            ))}
          </List>
        </ListSection>
      )}
      <ListSection title={t('auto_links_title')} meta={<Button size="sm" variant="ghost" icon="plus" onClick={() => { setLinkPreset(null); setLink(null); }}>{t('auto_link_add')}</Button>}>
        {accounts.active.length === 0 ? (
          <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('fin_no_accounts')}</p>
        ) : (
          <div className="space-y-3">
            {accounts.active.map((a) => {
              const mine = links.items.filter((l) => l.account_id === a.id);
              const calculated = bal.rows.find((r) => r.account.id === a.id)?.balance ?? 0;
              const rep = reported.get(a.id);
              // Compared on the day the bank said it, not today.
              const calcThen = rep ? balanceOn(a.id, rep.date) : 0;
              const diff = rep ? Math.round((rep.amount - calcThen) * 100) / 100 : 0;
              const count = events.items.filter((e) => e.account_id === a.id && e.state === 'recorded' && e.channel !== 'manual').length;
              return (
                <div key={a.id} className="space-y-3 rounded-lg border border-border bg-surface p-4">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="break-words font-medium text-fg">{a.name}</p>
                      <p className="text-sm text-fg-muted">{t('auto_calc_balance', { amount: formatMoney(calculated, locale) })} · {t('auto_auto_count', { count })}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {mine.length === 0 && <span className="text-sm text-fg-muted">{t('auto_no_links')}</span>}
                    {mine.map((l) => (
                      <span key={l.id} className="inline-flex items-center gap-1 rounded-full bg-surface-2 pl-3 text-sm text-fg">
                        <button type="button" className="min-h-9 text-left" onClick={() => { setLinkPreset(null); setLink(l); }}>
                          {providerLabel(l.provider)}{l.hint ? ` · ${l.hint}` : ''}
                        </button>
                        <Button
                          size="sm"
                          variant="ghost"
                          icon="x"
                          aria-label={t('auto_unlink', { name: providerLabel(l.provider) })}
                          onClick={() => linkActions.remove(l.id, t('auto_unlinked', { name: providerLabel(l.provider) }))}
                        />
                      </span>
                    ))}
                  </div>
                  {rep && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-surface-2 px-3 py-2 text-sm">
                      <span className="text-fg-muted">
                        {t('auto_reported_balance', { amount: formatMoney(rep.amount, locale), date: formatTimestamp(rep.at, locale) })}
                        {diff !== 0 && <> · <span className="font-medium text-warning">{t('auto_diff', { amount: formatMoney(diff, locale), date: formatDate(rep.date, locale, 'medium') })}</span></>}
                      </span>
                      {diff !== 0 && (
                        <Button size="sm" variant="secondary" onClick={() => setAdjusting({ account: a, calculated: calcThen, reported: rep.amount, date: rep.date })}>{t('auto_adjust')}</Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
        <p className="text-sm text-fg-muted">{t('auto_balance_note')}</p>
      </ListSection>
    </div>
  );

  const sourcesTab = (
    <div className="space-y-5">
      {!isDbConnected && <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('auto_local_mode')}</p>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Card className="space-y-2">
          <p className="font-medium text-fg">{t('auto_connect_gmail')}</p>
          <p className="text-sm text-fg-muted">{t('auto_gmail_card')}</p>
          <Button size="sm" variant="secondary" icon="mail" disabled={!isDbConnected} onClick={() => setConnect('gmail')}>{t('auto_connect')}</Button>
        </Card>
        <Card className="space-y-2">
          <p className="font-medium text-fg">{t('auto_connect_android')}</p>
          <p className="text-sm text-fg-muted">{t('auto_android_card')}</p>
          <Button size="sm" variant="secondary" icon="bell" disabled={!isDbConnected} onClick={() => setConnect('android')}>{t('auto_connect')}</Button>
        </Card>
        <Card className="space-y-2">
          <p className="font-medium text-fg">{t('auto_connect_ios')}</p>
          <p className="text-sm text-fg-muted">{t('auto_ios_card')}</p>
          <Button size="sm" variant="secondary" icon="bell" disabled={!isDbConnected} onClick={() => setConnect('webhook')}>{t('auto_connect')}</Button>
        </Card>
      </div>
      <p className="text-sm text-fg-muted">{t('auto_ios_note')}</p>
      <ListSection title={t('auto_sources_title')}>
        {sources.items.length === 0 ? (
          <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('auto_sources_empty')}</p>
        ) : (
          <List label={t('auto_sources_title')}>
            {sources.items.map((s) => {
              const broken = failedSources.includes(s);
              return (
                <ListItem
                  key={s.id}
                  title={s.name}
                  meta={[
                    <span key="k">{sourceKindLabel(s.kind)}</span>,
                    <span key="s">{s.last_seen_at ? t('auto_last_seen', { date: formatTimestamp(s.last_seen_at, locale) }) : t('auto_never_seen')}</span>,
                    broken && s.last_error ? <span key="e" className="text-danger">{s.last_error}</span> : null,
                  ].filter(Boolean)}
                  trailing={<Badge tone={broken ? 'danger' : sourceLive(s) ? 'success' : 'neutral'}>{broken ? t('auto_status_error') : sourceLive(s) ? t('auto_status_on') : t('auto_status_quiet')}</Badge>}
                  actions={[{ label: t('auto_revoke'), icon: 'trash', tone: 'danger', onSelect: () => setRevoking(s) }]}
                />
              );
            })}
          </List>
        )}
      </ListSection>
    </div>
  );

  const ruleText = (r: FinanceRule) =>
    r.action === 'ignore' ? t('auto_action_ignore')
      : r.action === 'transfer' ? t('auto_rule_to', { name: accountName(r.to_account_id) })
        : categoryLabel(r.category ?? '', t);

  const rulesTab = (
    <ListSection title={t('auto_rules_title')} meta={<Button size="sm" variant="ghost" icon="plus" onClick={() => setRule(null)}>{t('auto_rule_add')}</Button>}>
      {rules.items.length === 0 ? (
        <EmptyState compact icon="zap" title={t('auto_rules_empty')} description={t('auto_rules_empty_desc')} />
      ) : (
        <List label={t('auto_rules_title')}>
          {rules.items.map((r) => (
            <ListItem
              key={r.id}
              title={`“${r.pattern}” → ${ruleText(r)}`}
              meta={[
                r.provider ? <span key="p">{providerLabel(r.provider)}</span> : null,
                r.origin === 'learned' ? <Badge key="l">{t('auto_learned')}</Badge> : null,
                <span key="h">{t('auto_hits', { count: r.hits })}</span>,
              ].filter(Boolean)}
              onClick={() => setRule(r)}
              actions={[
                { label: t('ui_edit'), icon: 'edit', onSelect: () => setRule(r) },
                { label: t('ui_delete'), icon: 'trash', tone: 'danger', onSelect: () => ruleActions.remove(r.id, t('auto_rule_deleted', { name: r.pattern })) },
              ]}
            />
          ))}
        </List>
      )}
    </ListSection>
  );

  const activityTab = (
    <div className="space-y-5">
      <ListSection title={t('auto_feed_title')}>
        {events.items.length === 0 ? (
          <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('auto_feed_empty')}</p>
        ) : (
          <List label={t('auto_feed_title')}>
            {events.items.slice(0, 50).map((e) => (
              <ListItem
                key={e.id}
                title={eventTitle(e)}
                meta={[
                  <span key="p">{providerLabel(e.provider)} · {e.channel === 'email' ? t('auto_via_email') : e.channel === 'manual' ? t('auto_via_manual') : t('auto_via_notification')} · {formatTimestamp(e.occurred_at, locale)}</span>,
                  <Badge key="s" tone={STATE_TONE[e.state] ?? 'neutral'}>{STATE_LABEL[e.state] ? t(STATE_LABEL[e.state]) : e.state}</Badge>,
                  e.reason && e.state !== 'recorded' ? <span key="r">{reasonLabel(e, t)}</span> : null,
                ].filter(Boolean)}
                trailing={signed(e)}
                onClick={needsReview(e) ? () => setReviewing(e) : undefined}
              />
            ))}
          </List>
        )}
      </ListSection>
      <ListSection title={t('auto_log_title')}>
        {logs.items.length === 0 ? (
          <p className="rounded-md bg-surface-2 px-3 py-2 text-sm text-fg-muted">{t('auto_log_empty')}</p>
        ) : (
          <List label={t('auto_log_title')}>
            {logs.items.slice(0, 20).map((l) => (
              <ListItem
                key={l.id}
                title={formatTimestamp(l.created_at, locale)}
                meta={t('auto_log_line', { received: l.received, recorded: l.recorded, review: l.review, duplicate: l.duplicate, skipped: l.ignored + l.skipped })}
                trailing={l.failed > 0 ? <Badge tone="danger">{t('auto_log_failed', { count: l.failed })}</Badge> : null}
              />
            ))}
          </List>
        )}
      </ListSection>
    </div>
  );

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader title={t('mod_finance')} />
      <FinanceNav />

      {failed ? (
        <ErrorState description={failed.error?.message} onRetry={reload} />
      ) : loading ? (
        <SkeletonList rows={6} label={t('ui_loading')} />
      ) : (
        <>
          <Card className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-medium text-fg">{t('auto_title')}</h2>
              <Badge tone={status.tone}>{status.label}</Badge>
            </div>
            <p className="text-sm text-fg-muted">
              {sources.items.length === 0
                ? t('auto_intro')
                : `${t('auto_sources_count', { count: sources.items.length })} · ${lastSync ? t('auto_last_sync', { date: formatTimestamp(lastSync, locale) }) : t('auto_never_seen')}`}
            </p>
            <dl className="grid grid-cols-3 gap-2 text-sm">
              <div>
                <dt className="text-fg-muted">{t('auto_stat_auto')}</dt>
                <dd className="font-display text-xl tabular-nums text-fg">{autoThisMonth}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('auto_stat_review')}</dt>
                <dd className={inbox.length ? 'font-display text-xl tabular-nums text-warning' : 'font-display text-xl tabular-nums text-fg'}>{inbox.length}</dd>
              </div>
              <div>
                <dt className="text-fg-muted">{t('auto_stat_rules')}</dt>
                <dd className="font-display text-xl tabular-nums text-fg">{rules.items.length}</dd>
              </div>
            </dl>
          </Card>

          <SegmentedControl
            fullWidth
            label={t('auto_title')}
            value={tab}
            onChange={setTab}
            options={TABS.map((v) => ({ value: v, label: v === 'inbox' && inbox.length ? `${t('auto_tab_inbox')} · ${inbox.length}` : t(`auto_tab_${v}` as const) }))}
          />

          {tab === 'inbox' && inboxTab}
          {tab === 'accounts' && accountsTab}
          {tab === 'sources' && sourcesTab}
          {tab === 'rules' && rulesTab}
          {tab === 'activity' && activityTab}
        </>
      )}

      <ReviewSheet event={reviewing} pair={reviewing ? pairOf(reviewing, events.items) : null} onClose={() => setReviewing(null)} />
      <SourceSheet kind={connect} onClose={() => setConnect(null)} />
      <LinkSheet link={link} preset={linkPreset} onClose={() => setLink(undefined)} />
      <RuleSheet rule={rule} onClose={() => setRule(undefined)} />
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => setRevoking(null)}
        title={t('auto_revoke_title', { name: revoking?.name ?? '' })}
        description={t('auto_revoke_desc')}
        confirmLabel={t('auto_revoke')}
        onConfirm={async () => {
          if (!revoking) return;
          try {
            await financeSourcesStore.remove(revoking.id);
            toast.success(t('auto_revoked'));
          } catch {
            toast.error(t('ui_save_failed'));
          }
          setRevoking(null);
        }}
      />
      <ConfirmDialog
        open={adjusting !== null}
        onClose={() => setAdjusting(null)}
        tone="primary"
        title={t('auto_adjust_title', { name: adjusting?.account.name ?? '' })}
        description={adjusting ? t('auto_adjust_desc', { amount: formatMoney(adjusting.reported - adjusting.calculated, locale), reported: formatMoney(adjusting.reported, locale) }) : undefined}
        confirmLabel={t('auto_adjust')}
        onConfirm={async () => {
          if (!adjusting) return;
          try {
            await adjustBalance(adjusting.account.id, adjusting.calculated, adjusting.reported, t('auto_adjust_note'), adjusting.date);
            toast.success(t('auto_adjusted'));
          } catch {
            toast.error(t('ui_save_failed'));
          }
          setAdjusting(null);
        }}
      />
    </div>
  );
}
