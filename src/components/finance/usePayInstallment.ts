'use client';

// Paying a debt installment: writes the spending and moves the debt on a month.
// Shared by Akun & kekayaan and the Ringkasan "Jatuh tempo" block.
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { accountsStore, addTransaction, afterInstallment, debtsStore, type Debt } from '@/lib/data/tables/money';

export function usePayInstallment() {
  const t = useT();
  const toast = useToast();
  return async (d: Debt, amount: number, date: string, accountId: string | null): Promise<boolean> => {
    try {
      await addTransaction(
        { type: 'expense', title: t('fin_installment_title', { name: d.name }), amount, date, category: 'Tagihan & Utilitas', accountId, toAccountId: null, notes: '', recurring: null, fee: 0 },
        accountsStore.getSnapshot().items,
        '',
      );
      await debtsStore.update(d.id, afterInstallment(d, amount));
      toast.success(t('fin_installment_paid'));
      return true;
    } catch {
      toast.error(t('ui_save_failed'));
      return false;
    }
  };
}

/** The amount a payment starts with: the installment, never more than what is left. */
export const suggestedInstallment = (d: Debt): number | null =>
  Math.min(Number(d.monthly_installment) || Number(d.remaining_amount) || 0, Number(d.remaining_amount) || 0) || null;
