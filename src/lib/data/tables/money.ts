// Money: transactions. (The Finance module adds accounts, budgets, …)
import { createTableStore, type Item } from '../store';

export type Transaction = Item<'transactions'>;
export const transactionsStore = createTableStore('transactions', { orderBy: { column: 'date', ascending: false } });

/** Income and spending in a date range; transfers between own accounts are neither. */
export function cashflow(items: Transaction[], from: string, to: string): { income: number; expense: number } {
  let income = 0;
  let expense = 0;
  for (const t of items) {
    if (t.date < from || t.date > to) continue;
    const n = Number(t.amount) || 0;
    if (t.type === 'income') income += n;
    else if (t.type === 'expense') expense += n;
  }
  return { income, expense };
}
