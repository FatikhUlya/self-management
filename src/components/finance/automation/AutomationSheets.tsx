'use client';

// Small forms of the automation page: link a provider to an account, and a rule.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useI18n } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import { categoriesFor, categoryLabel } from '@/lib/data/tables/money';
import { financeLinksStore, financeRulesStore, type FinanceLink, type FinanceRule } from '@/lib/data/tables/automation';
import { PROVIDERS } from '@/lib/finance-automation/parse';
import { useAccounts } from '../useAccounts';

const providerOptions = (empty?: string) => [
  ...(empty ? [{ value: '', label: empty }] : []),
  ...PROVIDERS.map((p) => ({ value: p.key, label: p.label })),
];

// ── Link ──────────────────────────────────────────────────────────────
interface LinkSheetProps {
  /** undefined: closed; null: new; a link: edit. */
  link: FinanceLink | null | undefined;
  /** Prefill for a new link (from "messages without an account"). */
  preset?: { provider: string; hint: string } | null;
  onClose: () => void;
}

export function LinkSheet({ link, preset, onClose }: LinkSheetProps) {
  const { t } = useI18n();
  const actions = useTableActions(financeLinksStore);
  const accounts = useAccounts();
  const [provider, setProvider] = useState('');
  const [hint, setHint] = useState('');
  const [accountId, setAccountId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (link === undefined) return;
    setProvider(link?.provider ?? preset?.provider ?? '');
    setHint(link?.hint ?? preset?.hint ?? '');
    setAccountId(link?.account_id ?? '');
    setErrors({});
  }, [link, preset]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!provider) err.provider = t('ui_required');
    if (!accountId) err.account = t('ui_required');
    setErrors(err);
    if (Object.keys(err).length) return;
    const values = { provider, hint: hint.trim().toLowerCase().slice(0, 40), account_id: accountId };
    const ok = link ? await actions.update(link.id, values) : Boolean(await actions.add(values));
    if (ok) onClose();
  };

  return (
    <Sheet
      open={link !== undefined}
      onClose={onClose}
      size="sm"
      title={link ? t('auto_link_edit') : t('auto_link_add')}
      description={t('auto_link_desc')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary">{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('auto_provider')} required error={errors.provider}>
          <Select value={provider} onChange={(e) => setProvider(e.target.value)} options={providerOptions(t('auto_pick_provider'))} />
        </Field>
        <Field label={t('auto_hint')} hint={t('auto_hint_hint')}>
          <Input value={hint} maxLength={40} onChange={(e) => setHint(e.target.value)} />
        </Field>
        <Field label={t('fin_account')} required error={errors.account}>
          <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} options={accounts.options(accountId, t('fin_pick_account'))} />
        </Field>
      </div>
    </Sheet>
  );
}

// ── Rule ──────────────────────────────────────────────────────────────
type RuleAction = 'category' | 'transfer' | 'ignore';
const RULE_ACTIONS: RuleAction[] = ['category', 'transfer', 'ignore'];
const isAction = (v: string): v is RuleAction => (RULE_ACTIONS as string[]).includes(v);

interface RuleSheetProps {
  rule: FinanceRule | null | undefined;
  onClose: () => void;
}

export function RuleSheet({ rule, onClose }: RuleSheetProps) {
  const { t } = useI18n();
  const actions = useTableActions(financeRulesStore);
  const accounts = useAccounts();
  const [pattern, setPattern] = useState('');
  const [provider, setProvider] = useState('');
  const [action, setAction] = useState<RuleAction>('category');
  const [category, setCategory] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (rule === undefined) return;
    setPattern(rule?.pattern ?? '');
    setProvider(rule?.provider ?? '');
    setAction(rule && isAction(rule.action) ? rule.action : 'category');
    setCategory(rule?.category ?? categoriesFor('expense')[0] ?? '');
    setToAccountId(rule?.to_account_id ?? '');
    setErrors({});
  }, [rule]);

  const cats = [...categoriesFor('expense'), ...categoriesFor('income')];
  if (category && !cats.includes(category)) cats.push(category);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    const p = pattern.trim().toLowerCase();
    if (p.length < 2 || p.length > 80) err.pattern = t('auto_pattern_len');
    if (action === 'transfer' && !toAccountId) err.to = t('ui_required');
    setErrors(err);
    if (Object.keys(err).length) return;
    const values = {
      pattern: p,
      provider: provider || null,
      action,
      // An ignore rule still names a category, so the row stays valid.
      category: action === 'transfer' ? null : category,
      to_account_id: action === 'transfer' ? toAccountId : null,
      origin: 'user',
    };
    const ok = rule ? await actions.update(rule.id, values) : Boolean(await actions.add({ ...values, hits: 0, last_hit_at: null }));
    if (ok) onClose();
  };

  return (
    <Sheet
      open={rule !== undefined}
      onClose={onClose}
      title={rule ? t('auto_rule_edit') : t('auto_rule_add')}
      description={t('auto_rule_desc')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary">{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('auto_pattern')} hint={t('auto_pattern_hint')} required error={errors.pattern}>
          <Input value={pattern} maxLength={80} onChange={(e) => setPattern(e.target.value)} />
        </Field>
        <Field label={t('auto_provider')} hint={t('ui_optional')}>
          <Select value={provider} onChange={(e) => setProvider(e.target.value)} options={providerOptions(t('auto_any_provider'))} />
        </Field>
        <SegmentedControl
          fullWidth
          label={t('auto_rule_then')}
          value={action}
          onChange={setAction}
          options={RULE_ACTIONS.map((v) => ({ value: v, label: t(`auto_action_${v}` as const) }))}
        />
        {action === 'category' && (
          <Field label={t('fin_category')}>
            <Select value={category} onChange={(e) => setCategory(e.target.value)} options={cats.map((c) => ({ value: c, label: categoryLabel(c, t) }))} />
          </Field>
        )}
        {action === 'transfer' && (
          <Field label={t('auto_other_account')} hint={t('auto_other_account_hint')} required error={errors.to}>
            <Select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} options={accounts.options(toAccountId, t('fin_pick_account'))} />
          </Field>
        )}
        {action === 'ignore' && <p className="text-sm text-fg-muted">{t('auto_ignore_hint')}</p>}
      </div>
    </Sheet>
  );
}
