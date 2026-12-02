// Calendar dates are local "YYYY-MM-DD" strings. Moments are ISO UTC timestamps.
// Never derive a calendar date with toISOString().slice(0, 10): that is the UTC
// date, which is yesterday before 07:00 in Jakarta.

export type ISODate = string;
export type Locale = 'id' | 'en';

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(d: Date): ISODate {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Local midnight of a calendar date. */
export function parseISODate(s: ISODate): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export function todayISO(): ISODate {
  return toISODate(new Date());
}

export function nowTimestamp(): string {
  return new Date().toISOString();
}

export function isValidISODate(s: unknown): s is ISODate {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(parseISODate(s).getTime());
}

export function addDays(s: ISODate, days: number): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** Adds months, clamping to the last day (31 Jan + 1 month = 28/29 Feb). */
export function addMonths(s: ISODate, months: number): ISODate {
  const d = parseISODate(s);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return toISODate(d);
}

/** Whole days from a to b (b - a). */
export function diffDays(a: ISODate, b: ISODate): number {
  return Math.round((parseISODate(b).getTime() - parseISODate(a).getTime()) / 86_400_000);
}

/** Monday of the week containing s. */
export function startOfWeek(s: ISODate): ISODate {
  const d = parseISODate(s);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return toISODate(d);
}

export function startOfMonth(s: ISODate): ISODate {
  return s.slice(0, 8) + '01';
}

export function endOfMonth(s: ISODate): ISODate {
  const d = parseISODate(s);
  return toISODate(new Date(d.getFullYear(), d.getMonth() + 1, 0));
}

/** Days from start to end inclusive. */
export function daysBetween(start: ISODate, end: ISODate): ISODate[] {
  const out: ISODate[] = [];
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d);
  return out;
}

/** The 6×7 grid of a month view, Monday first; days outside the month included. */
export function monthGrid(s: ISODate): ISODate[] {
  const first = startOfWeek(startOfMonth(s));
  return Array.from({ length: 42 }, (_, i) => addDays(first, i));
}

const intlLocale = (l: Locale) => (l === 'en' ? 'en-GB' : 'id-ID');

const FORMATS = {
  /** Rab, 2 Des */
  short: { weekday: 'short', day: 'numeric', month: 'short' },
  /** 2 Des 2026 */
  medium: { day: 'numeric', month: 'short', year: 'numeric' },
  /** Rabu, 2 Desember 2026 */
  long: { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' },
  /** Desember 2026 */
  month: { month: 'long', year: 'numeric' },
  /** 2 Des */
  dayMonth: { day: 'numeric', month: 'short' },
  /** Rab */
  weekday: { weekday: 'short' },
  /** R */
  weekdayNarrow: { weekday: 'narrow' },
  /** Des */
  monthShort: { month: 'short' },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type DateFormat = keyof typeof FORMATS;

export function formatDate(s: ISODate, locale: Locale, format: DateFormat = 'medium'): string {
  return parseISODate(s).toLocaleDateString(intlLocale(locale), FORMATS[format]);
}

/** "09.00" (id) / "09:00" (en) from "HH:MM" or "HH:MM:SS". */
export function formatTime(time: string, locale: Locale): string {
  const [h, m] = time.split(':');
  return locale === 'id' ? `${h}.${m}` : `${h}:${m}`;
}

/** Local date and time of a timestamp. */
export function formatTimestamp(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleString(intlLocale(locale), { dateStyle: 'medium', timeStyle: 'short' });
}

/** "HH:MM" local time of a timestamp. */
export function timeOf(iso: string): string {
  const d = new Date(iso);
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
