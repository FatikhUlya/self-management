import type { Locale } from './date';

const intlLocale = (l: Locale) => (l === 'en' ? 'en-US' : 'id-ID');

/** 1250000 → "1.250.000" (id) / "1,250,000" (en). */
export function formatNumber(n: number, locale: Locale, maxFraction = 0): string {
  return n.toLocaleString(intlLocale(locale), { maximumFractionDigits: maxFraction });
}

/** 1250000 → "Rp 1.250.000"; negative → "−Rp 1.250.000". */
export function formatMoney(n: number, locale: Locale): string {
  const abs = formatNumber(Math.abs(Math.round(n)), locale);
  return `${n < 0 ? '−' : ''}Rp ${abs}`;
}

/** Signed money for income/expense lists: "+Rp 7.500.000" / "−Rp 35.000". */
export function formatSignedMoney(n: number, locale: Locale): string {
  return n > 0 ? `+${formatMoney(n, locale)}` : formatMoney(n, locale);
}

/** Short money for tight spaces: 1.2 jt / 1.2M, 850 rb / 850K. */
export function formatMoneyCompact(n: number, locale: Locale): string {
  const abs = Math.abs(n);
  const sign = n < 0 ? '−' : '';
  const units: [number, string, string][] = [
    [1e9, 'M', 'B'],
    [1e6, 'jt', 'M'],
    [1e3, 'rb', 'K'],
  ];
  for (const [size, id, en] of units) {
    if (abs >= size) {
      const v = formatNumber(abs / size, locale, abs / size < 10 ? 1 : 0);
      return `${sign}Rp ${v}${locale === 'id' ? ' ' + id : en}`;
    }
  }
  return formatMoney(n, locale);
}

/** Digits typed into a money field → integer rupiah ("1.250.000" → 1250000). */
export function parseMoneyInput(text: string): number {
  const digits = text.replace(/\D/g, '');
  return digits ? Number(digits) : 0;
}

/** Decimal typed with comma or dot ("72,5" → 72.5). Empty → null. */
export function parseDecimal(text: string): number | null {
  const t = text.trim().replace(/\s/g, '').replace(',', '.');
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export function percent(value: number, total: number): number {
  return total > 0 ? Math.round((value / total) * 100) : 0;
}
