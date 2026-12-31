// Quick capture: one line of text becomes a draft transaction, task or Inbox
// note. Plain rules on this device, nothing is sent anywhere, and the draft is
// only saved after it was confirmed in its form.
import { addDays, addMonths, isValidISODate, startOfWeek } from '@/lib/date';
import { amountIn } from '@/lib/data/tables/inbox';
import { suggestCategory } from '@/lib/finance-automation/parse';

export const CAPTURE_KINDS = ['transaction', 'task', 'note'] as const;
export type CaptureKind = (typeof CAPTURE_KINDS)[number];

export interface Capture {
  kind: CaptureKind;
  /** The line without the amount, date and time that were understood. */
  title: string;
  /** The whole line, for a note. */
  text: string;
  amount: number | null;
  income: boolean;
  category: string | null;
  date: string | null;
  start: string | null;
  end: string | null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'mei|may', 'jun', 'jul', 'agu|agt|aug', 'sep', 'okt|oct', 'nov', 'des|dec'];
/** Monday first. "minggu" is only a day when nothing makes it a week. */
const DAYS = ['senin|monday', 'selasa|tuesday', 'rabu|wednesday', 'kamis|thursday', "jum'?at|friday", 'sabtu|saturday', 'minggu|ahad|sunday'];
const FROM = String.raw`(?<![\p{L}\d])`;
const TO = String.raw`(?![\p{L}\d])`;
const word = (body: string) => new RegExp(`${FROM}(?:${body})${TO}`, 'iu');

const pad = (n: number) => String(n).padStart(2, '0');

interface Found<T> {
  value: T;
  match: string;
}

/** The first of these days in a month that is today or later. */
function monthDay(today: string, day: number, month: number | null, year: number | null): string | null {
  const make = (y: number, m: number) => `${y}-${pad(m)}-${pad(day)}`;
  const valid = (s: string) => (isValidISODate(s) ? s : null);
  const [y, m] = today.split('-').map(Number);
  if (month && year) return valid(make(year, month));
  if (month) return [make(y, month), make(y + 1, month)].find((s) => isValidISODate(s) && s >= today) ?? null;
  const next = addMonths(`${today.slice(0, 7)}-01`, 1).split('-').map(Number);
  return [make(y, m), make(next[0], next[1])].find((s) => isValidISODate(s) && s >= today) ?? null;
}

function findDate(text: string, today: string): Found<string> | null {
  const rules: [RegExp, (m: RegExpExecArray) => string | null][] = [
    [word('hari ini|today|malam ini|nanti malam|sore ini|siang ini|tonight'), () => today],
    [word('besok lusa|lusa'), () => addDays(today, 2)],
    [word('besok|besuk|tomorrow'), () => addDays(today, 1)],
    [word('kemarin|yesterday|tadi malam|semalam'), () => addDays(today, -1)],
    [word(String.raw`(\d{1,2}) hari lagi|in (\d{1,2}) days`), (m) => addDays(today, Number(m[1] ?? m[2]))],
    [word('minggu depan|pekan depan|next week'), () => addDays(startOfWeek(today), 7)],
    [
      word(String.raw`(?:tanggal |tgl\.? |on )?(\d{1,2}) (${MONTHS.map((m) => `(?:${m})`).join('|')})[a-z]*(?: (20\d{2}))?`),
      (m) => monthDay(today, Number(m[1]), MONTHS.findIndex((x) => new RegExp(`^(?:${x})`, 'i').test(m[2])) + 1, m[3] ? Number(m[3]) : null),
    ],
    [word(String.raw`(?:tanggal |tgl\.? )?(\d{1,2})/(\d{1,2})(?:/(20\d{2}))?`), (m) => monthDay(today, Number(m[1]), Number(m[2]), m[3] ? Number(m[3]) : null)],
    [word(String.raw`(?:tanggal|tgl\.?) (\d{1,2})`), (m) => monthDay(today, Number(m[1]), null, null)],
    ...DAYS.map((names, i): [RegExp, () => string] => [
      // Not "1 minggu", "tiap minggu", "minggu ini": those are about weeks.
      new RegExp(String.raw`${FROM}(?<!\d |tiap |setiap |per |se|every )(?:hari |on )?(?:${names})( depan)?(?! ini| lalu| ke)${TO}`, 'iu'),
      () => {
        const date = addDays(startOfWeek(today), i);
        return date > today ? date : addDays(date, 7);
      },
    ]),
  ];
  for (const [re, make] of rules) {
    const m = re.exec(text);
    const value = m && make(m);
    if (m && value) {
      // "Jumat depan" is the Friday of next week.
      const nextWeek = / depan$/i.test(m[0]) && DAYS.some((d) => word(d).test(m[0].replace(/ depan$/i, ''))) && value < addDays(startOfWeek(today), 7);
      return { value: nextWeek ? addDays(value, 7) : value, match: m[0] };
    }
  }
  return null;
}

const PART = 'pagi|siang|sore|malam|am|pm';
/** 24-hour time. Without "pagi" or "malam", 1 to 4 is taken as the afternoon. */
function clock(hour: string, minute: string | undefined, part: string | undefined): string | null {
  let h = Number(hour);
  const min = Number(minute ?? 0);
  if (h > 24 || min > 59) return null;
  const p = part?.toLowerCase();
  if (h < 12 && (p === 'pm' || p === 'sore' || (p === 'malam' && h >= 6) || (p === 'siang' && h <= 4))) h += 12;
  else if (h === 12 && (p === 'malam' || p === 'am')) h = 0;
  else if (!p && !minute && h >= 1 && h <= 4) h += 12;
  return `${pad(h % 24)}:${pad(min)}`;
}

function findTime(text: string): Found<{ start: string; end: string | null }> | null {
  const half = word(String.raw`(?:jam |pukul )setengah (\d{1,2})(?: (${PART}))?`).exec(text);
  if (half) {
    const start = clock(String((Number(half[1]) || 12) - 1 || 12), '30', half[2]);
    if (start) return { value: { start, end: null }, match: half[0] };
  }
  const m =
    word(String.raw`(?:jam |pukul |pkl\.? |at )(\d{1,2})(?:[.:](\d{2}))?(?: ?(?:-|–|sampai|sd|s/d|to) ?(\d{1,2})(?:[.:](\d{2}))?)? ?(${PART})?`).exec(text) ??
    word(String.raw`(\d{1,2}):(\d{2})(?: ?(?:-|–) ?(\d{1,2}):(\d{2}))? ?(${PART})?`).exec(text);
  if (!m) return null;
  const start = clock(m[1], m[2], m[5]);
  if (!start) return null;
  const end = m[3] ? clock(m[3], m[4], m[5]) : null;
  return { value: { start, end: end && end > start ? end : null }, match: m[0] };
}

const AMOUNT = new RegExp(String.raw`(?:rp\.?\s*)?\d+(?:[.,]\d+)*\s*(?:rb|ribu|k|jt|juta)${TO}|rp\.?\s*\d[\d.]*|(?<![\d.,])\d{1,3}(?:\.\d{3})+(?!\d)`, 'iu');
/** "makan siang 15000": a bare round number from 1.000, but not a year. */
const BARE = new RegExp(String.raw`(?<![\p{L}\d.,/:\-])(\d{4,9})(?![\p{L}\d.,/:\-])`, 'u');

function findAmount(text: string): Found<number> | null {
  const value = amountIn(text);
  if (value) return { value, match: AMOUNT.exec(text)?.[0] ?? '' };
  const bare = BARE.exec(text);
  const n = bare ? Number(bare[1]) : 0;
  return bare && n % 100 === 0 && !(n >= 1900 && n <= 2100) ? { value: n, match: bare[0] } : null;
}

const INCOME = word('gaji|gajian|bonus|dapat|terima|diterima|pemasukan|cashback|refund|salary|received|income');
/** Money owed is not spending; it goes to the Inbox, where "Utang" is one of the choices. */
const OWED = word('utang|hutang|ngutang|pinjam|meminjam|dipinjam|minjam|pinjaman|owe|owes|lent|borrowed');
const PAID = word('bayar|lunas|melunasi|cicilan|paid|pay');
const FOOD = word('makan|makanan|sarapan|jajan|minum|minuman|lunch|dinner|breakfast|snack|nasi|bakso|ayam');

/** What is left of the line, without the pieces taken out and words left dangling at the end. */
function rest(text: string, pieces: string[]): string {
  let out = text;
  for (const p of pieces) if (p) out = out.replace(p, ' ');
  out = out.replace(/\s+/g, ' ').replace(/\s+([,.;])/g, '$1').trim();
  const dangling = /(?:^|\s)(?:pada|di|sebesar|seharga|harga|tanggal|tgl|jam|pukul|on|at|for|,|-)$/i;
  while (dangling.test(out)) out = out.replace(dangling, '').trim();
  out = out.replace(/^[,.;:-]+\s*|[,;:-]+$/g, '').trim();
  return out ? out[0].toUpperCase() + out.slice(1) : '';
}

/**
 * An amount makes a transaction, unless the day is still to come (a plan, so a
 * task) or it is about money owed. A day or a time makes a task, unless it has
 * passed. Everything else is a note.
 */
export function readCapture(line: string, today: string): Capture {
  const text = line.replace(/\s+/g, ' ').trim();
  const time = findTime(text);
  const amount = findAmount(time ? text.replace(time.match, ' ') : text);
  const date = findDate(text, today);
  const owed = OWED.test(text) && !PAID.test(text);
  const future = Boolean(date && date.value > today);
  const past = Boolean(date && date.value < today);
  const kind: CaptureKind = owed ? 'note' : amount && !future ? 'transaction' : (date || time) && !past ? 'task' : 'note';
  return captureAs(kind, text, today, { time, amount, date });
}

function captureAs(kind: CaptureKind, text: string, today: string, found: { time: ReturnType<typeof findTime>; amount: Found<number> | null; date: Found<string> | null }): Capture {
  const { time, amount, date } = found;
  const income = INCOME.test(text);
  const pieces = kind === 'transaction' ? [amount?.match, date?.match, time?.match] : kind === 'task' ? [time?.match, date?.match] : [];
  const title = kind === 'note' ? text : rest(text, pieces.filter((p): p is string => Boolean(p)));
  return {
    kind,
    // A transaction may go without a title; its category names it then.
    title: title || (kind === 'transaction' ? '' : text),
    text,
    amount: amount?.value ?? null,
    income,
    category: suggestCategory(text, income ? 'income' : 'expense') ?? (!income && FOOD.test(text) ? 'Makanan & Minuman' : null),
    // A time without a day means today.
    date: date?.value ?? (time ? today : null),
    start: time?.value.start ?? null,
    end: time?.value.end ?? null,
  };
}

/** The same line, read as the kind that was chosen. */
export function readCaptureAs(kind: CaptureKind, line: string, today: string): Capture {
  const text = line.replace(/\s+/g, ' ').trim();
  const time = findTime(text);
  return captureAs(kind, text, today, { time, amount: findAmount(time ? text.replace(time.match, ' ') : text), date: findDate(text, today) });
}
