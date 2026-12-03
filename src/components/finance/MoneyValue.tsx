'use client';

import { useI18n } from '@/lib/i18n/context';
import { formatMoney, formatMoneyCompact, formatSignedMoney } from '@/lib/format';

/** A money figure for stat cards: short on narrow screens (Rp 5,2 jt), exact from lg up. */
export function MoneyValue({ value, signed = false }: { value: number; signed?: boolean }) {
  const { locale } = useI18n();
  const full = signed ? formatSignedMoney(value, locale) : formatMoney(value, locale);
  const short = (signed && value > 0 ? '+' : '') + formatMoneyCompact(value, locale);
  return (
    <>
      <span className="lg:hidden">{short}</span>
      <span className="hidden lg:inline">{full}</span>
    </>
  );
}
