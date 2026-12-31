// "Perlu perhatian" on Beranda: what is due soon or already past its date.
// Pure, so the rules can be tested without a page.
import { addDays, formatDate, type Locale } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import type { TranslationKey } from '@/lib/i18n/id';
import { stageOf, type Application } from '@/lib/data/tables/career';
import { statusOf, type LifeGoal } from '@/lib/data/tables/lifeGoals';
import { budgetTitle, dueDebts, suggestedInstallment, type BudgetSummary, type Debt } from '@/lib/data/tables/money';
import { isDueForReview } from '@/lib/data/tables/self';

export interface AttentionItem {
  id: string;
  icon: string;
  href: string;
  text: string;
  tone: 'danger' | 'warning' | 'neutral';
}

interface AttentionInput {
  today: string;
  locale: Locale;
  budget: BudgetSummary | null;
  debts: Debt[];
  /** Recurring drafts waiting for an answer. */
  recurring: number;
  goals: LifeGoal[];
  applications: Application[];
  decisions: Parameters<typeof isDueForReview>[0][];
}

const DAYS_AHEAD = 3;
const GOAL_DAYS_AHEAD = 7;

/** The budget first, then recurring drafts, then everything with a date (oldest first), then decisions to review. */
export function attentionItems(
  { today, locale, budget, debts, recurring, goals, applications, decisions }: AttentionInput,
  t: (k: TranslationKey, vars?: Record<string, string | number>) => string,
): AttentionItem[] {
  const soon = addDays(today, DAYS_AHEAD);
  const day = (d: string) => formatDate(d, locale, d.slice(0, 4) === today.slice(0, 4) ? 'dayMonth' : 'medium');
  const dated: (AttentionItem & { date: string })[] = [
    ...dueDebts(debts, soon).map((d) => {
      const date = d.next_due_date!;
      return {
        id: `debt-${d.id}`, icon: 'receipt', href: '/finance/accounts', tone: 'warning' as const, date,
        text: t(date < today ? 'home_alert_debt_late' : 'home_alert_debt', { name: d.name, date: day(date), amount: formatMoney(suggestedInstallment(d) ?? 0, locale) }),
      };
    }),
    ...goals
      .filter((g) => statusOf(g) === 'active' && g.target_date && g.target_date <= addDays(today, GOAL_DAYS_AHEAD))
      .map((g) => {
        const date = g.target_date!;
        return {
          id: `goal-${g.id}`, icon: 'target', href: `/goals/${g.id}`, tone: 'warning' as const, date,
          text: t(date < today ? 'home_alert_goal_late' : 'home_alert_goal', { name: g.title, date: day(date) }),
        };
      }),
    ...applications
      .filter((a) => a.deadline && a.deadline <= soon && stageOf(a) === 'wishlist')
      .map((a) => {
        const date = a.deadline!;
        return {
          id: `app-${a.id}`, icon: 'briefcase', href: '/work', tone: 'warning' as const, date,
          text: t(date < today ? 'home_alert_application_late' : 'home_alert_application', { name: `${a.role} · ${a.company}`, date: day(date) }),
        };
      }),
  ].sort((a, b) => a.date.localeCompare(b.date) || a.text.localeCompare(b.text));
  const toReview = decisions.filter((d) => isDueForReview(d, today)).length;

  const items: AttentionItem[] = [];
  if (budget && budget.spent >= budget.limit * 0.9) {
    const over = budget.spent > budget.limit;
    items.push({
      id: 'budget', icon: 'wallet', href: '/finance/budget', tone: over ? 'danger' : 'warning',
      text: t(over ? 'home_alert_budget_over' : 'home_alert_budget_near', { budget: budgetTitle(budget, t), pct: budget.pct }),
    });
  }
  if (recurring) items.push({ id: 'recurring', icon: 'repeat', href: '/finance/recurring', tone: 'neutral', text: t('home_alert_recurring', { count: recurring }) });
  items.push(...dated.map(({ date: _date, ...item }) => item));
  if (toReview) items.push({ id: 'decisions', icon: 'compass', href: '/self/decisions', tone: 'neutral', text: t('home_alert_decisions', { count: toReview }) });
  return items;
}
