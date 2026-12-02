// Personal principles (self_rules) and the daily "kept / broken" check-in.
import { createTableStore, type Item } from '../store';
import type { TranslationKey } from '@/lib/i18n/id';

export type Principle = Item<'self_rules'>;
export type PrincipleLog = Item<'rule_compliance_logs'>;

export const principlesStore = createTableStore('self_rules', { orderBy: { column: 'created_at' } });
export const principleLogsStore = createTableStore('rule_compliance_logs', { orderBy: { column: 'date', ascending: false } });

export const PRINCIPLE_STATUSES = ['followed', 'missed', 'exempt', 'not_applicable'] as const;
export type PrincipleStatus = (typeof PRINCIPLE_STATUSES)[number];
export const PRINCIPLE_STATUS_LABEL: Record<PrincipleStatus, TranslationKey> = {
  followed: 'pr_status_followed',
  missed: 'pr_status_missed',
  exempt: 'pr_status_exempt',
  not_applicable: 'pr_status_na',
};

export const principleText = (p: Principle) => p.title || p.rule_text;
export const isActivePrinciple = (p: Principle) => p.is_active !== false;

export function comparePrinciples(a: Principle, b: Principle): number {
  return (a.order_index ?? 1e9) - (b.order_index ?? 1e9) || (a.created_at ?? '').localeCompare(b.created_at ?? '');
}
