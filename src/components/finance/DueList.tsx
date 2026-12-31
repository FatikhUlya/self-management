'use client';

// Installments due by the end of this month, earliest first, each one tap
// from paid. Past due is stated calmly (glossary: "Lewat jatuh tempo").
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { useI18n } from '@/lib/i18n/context';
import { diffDays, formatDate } from '@/lib/date';
import { formatMoney } from '@/lib/format';
import type { Debt } from '@/lib/data/tables/money';
import { suggestedInstallment } from '@/lib/data/tables/money';

export function DueList({ debts, today, onPay }: { debts: Debt[]; today: string; onPay: (d: Debt) => void }) {
  const { t, locale } = useI18n();
  return (
    <ul className="divide-y divide-border">
      {debts.map((d) => {
        const due = d.next_due_date!;
        const days = diffDays(today, due);
        const amount = suggestedInstallment(d) ?? 0;
        return (
          <li key={d.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
            <div className="min-w-0 flex-1">
              <p className="break-words text-sm font-medium text-fg">{d.name}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-caption text-fg-muted">
                {days < 0 ? (
                  <Badge tone="warning">{t('fin_debt_late')}</Badge>
                ) : (
                  <span>{days === 0 ? t('fin_due_today') : `${t('fin_due_on', { date: formatDate(due, locale, 'dayMonth') })} · ${t('fin_days_left', { days })}`}</span>
                )}
              </p>
            </div>
            <span className="text-sm font-medium tabular-nums text-fg">{formatMoney(amount, locale)}</span>
            <Button size="sm" variant="secondary" onClick={() => onPay(d)} aria-label={`${t('fin_pay')} ${d.name}`}>{t('fin_pay')}</Button>
          </li>
        );
      })}
    </ul>
  );
}
