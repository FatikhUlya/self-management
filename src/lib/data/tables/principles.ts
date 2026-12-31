// Personal principles (self_rules) and the daily "kept / broken" check-in.
import { createTableStore, type Item } from '../store';
import { diffDays } from '@/lib/date';
import { getPeriod, type PeriodType } from '@/lib/period';
import type { TranslationKey } from '@/lib/i18n/id';

export type Principle = Item<'self_rules'>;
export type PrincipleLog = Item<'rule_compliance_logs'>;

export const principlesStore = createTableStore('self_rules', { orderBy: { column: 'created_at' } });
export const principleLogsStore = createTableStore('rule_compliance_logs', { orderBy: { column: 'date', ascending: false } });

export const PRINCIPLE_STATUSES = ['followed', 'missed', 'exempt', 'not_applicable'] as const;
export type PrincipleStatus = (typeof PRINCIPLE_STATUSES)[number];
export const principleText = (p: Principle) => p.title || p.rule_text;
export const isActivePrinciple = (p: Principle) => p.is_active !== false;

export function comparePrinciples(a: Principle, b: Principle): number {
  return (a.order_index ?? 1e9) - (b.order_index ?? 1e9) || (a.created_at ?? '').localeCompare(b.created_at ?? '');
}

// ── When a principle is checked (migration 035) ─────────────
export const CADENCES = ['daily', 'weekly', 'monthly', 'yearly', 'reminder'] as const;
export type Cadence = (typeof CADENCES)[number];
export const CADENCE_LABEL: Record<Cadence, TranslationKey> = {
  daily: 'pr_cad_daily',
  weekly: 'pr_cad_weekly',
  monthly: 'pr_cad_monthly',
  yearly: 'pr_cad_yearly',
  reminder: 'pr_cad_reminder',
};
/** The chosen schedule; null when none is chosen, which counts as daily. */
export const cadenceOf = (p: Principle): Cadence | null =>
  (CADENCES as readonly unknown[]).includes(p.cadence) ? (p.cadence as Cadence) : null;
const PERIOD_OF: Partial<Record<Cadence, PeriodType>> = { weekly: 'week', monthly: 'month', yearly: 'year' };

/** Principles the review of this kind of period asks about. A quarter has none. */
export const principlesForReview = (all: Principle[], type: PeriodType): Principle[] =>
  all.filter((p) => isActivePrinciple(p) && PERIOD_OF[cadenceOf(p) ?? 'daily'] === type).sort(comparePrinciples);

/** `count` items a day, moving on so that every item gets its turn. */
function turn<T>(list: T[], date: string, count: number): T[] {
  if (list.length <= count) return list;
  const start = (Math.abs(diffDays('2026-01-01', date)) * count) % list.length;
  return Array.from({ length: count }, (_, i) => list[(start + i) % list.length]);
}

export const DAILY_SHOWN = 3;
/**
 * The day's principles in the journal: at most three daily ones, in turn. Ones
 * already answered that day are always there, also when their schedule changed
 * since. An answer for a whole period is dated on its last day and belongs to
 * the review, not to that day.
 */
export function principlesOn(all: Principle[], logs: PrincipleLog[], date: string): Principle[] {
  const active = all.filter(isActivePrinciple).sort(comparePrinciples);
  const answered = new Set(logs.filter((l) => l.date === date).map((l) => l.rule_id));
  const ofPeriod = (p: Principle) => {
    const type = PERIOD_OF[cadenceOf(p) ?? 'daily'];
    return Boolean(type && getPeriod(type, date).end === date);
  };
  const shown = active.filter((p) => answered.has(p.id) && !ofPeriod(p));
  for (const p of turn(active.filter((x) => (cadenceOf(x) ?? 'daily') === 'daily'), date, DAILY_SHOWN)) {
    if (shown.length < DAILY_SHOWN && !shown.includes(p)) shown.push(p);
  }
  return shown.sort(comparePrinciples);
}

/** One reminder a day, in turn: read, not answered. */
export const reminderOn = (all: Principle[], date: string): Principle | null =>
  turn(all.filter((p) => isActivePrinciple(p) && cadenceOf(p) === 'reminder').sort(comparePrinciples), date, 1)[0] ?? null;

/** Section names offered when none is typed yet (as the old page had them). */
export const DEFAULT_SECTIONS = ['Fokus & Deep Work', 'Kesehatan & Energi', 'Integritas & Karakter', 'Keuangan & Kebiasaan', 'Komunikasi & Sosial'];
export const sectionOf = (p: Principle) => p.section?.trim() || 'General';

/** Example principles the old page offered, to add with one tap. */
export const EXAMPLE_PRINCIPLES: { text: string; section: string }[] = [
  { text: 'Tidak ada scrolling media sosial sebelum menyelesaikan 1 blok Deep Work di pagi hari.', section: 'Fokus & Deep Work' },
  { text: 'Tidur minimal 7 jam dan hentikan paparan layar 45 menit sebelum istirahat.', section: 'Kesehatan & Energi' },
  { text: 'Tentukan 1 prioritas terpenting (The One Thing) sebelum membuka pesan / notifikasi.', section: 'Fokus & Deep Work' },
  { text: 'Belanja berdasarkan anggaran terencana, tunda 24 jam untuk pembelian impulsif.', section: 'Keuangan & Kebiasaan' },
  { text: 'Radikal transparan pada diri sendiri: jika gagal mencapai target, perbaiki sistemnya.', section: 'Integritas & Karakter' },
];
/** The old "Operating creed" tab; added as principles in their own section. */
export const CREED_SECTION = 'Etos Solo Operator';
export const CREED: { text: string; description: string }[] = [
  { text: 'Single-Tasking Over Multitasking', description: 'Lakukan satu hal dengan konsentrasi penuh hingga selesai. Multitasking adalah ilusi yang memecah kualitas kognitif.' },
  { text: 'Ship Small, Iterate Fast', description: 'Kesempurnaan adalah musuh eksekusi. Luncurkan progres kecil setiap hari, pelajari responsnya, lalu sempurnakan.' },
  { text: 'Sleep & Energy are Non-Negotiable', description: 'Energi tubuh dan pikiran adalah bahan bakar utama. Istirahat yang cukup bukan pemborosan waktu, melainkan investasi ketajaman.' },
  { text: 'Systems Over Willpower', description: 'Kemauan bisa melemah saat lelah, tetapi sistem dan aturan yang jelas akan selalu menjaga tetap berada di jalur yang benar.' },
];

/** Swaps a principle with its neighbour in the same section, then numbers all of them in order. */
export async function movePrinciple(sorted: Principle[], id: string, by: -1 | 1) {
  const p = sorted.find((x) => x.id === id);
  if (!p) return;
  const same = sorted.filter((x) => sectionOf(x) === sectionOf(p));
  const other = same[same.indexOf(p) + by];
  if (!other) return;
  const order = sorted.map((x) => x.id);
  const a = order.indexOf(p.id);
  const b = order.indexOf(other.id);
  [order[a], order[b]] = [order[b], order[a]];
  for (let i = 0; i < order.length; i++) {
    const row = sorted.find((x) => x.id === order[i])!;
    if (row.order_index !== i) await principlesStore.update(row.id, { order_index: i });
  }
}

/** Kept / checked days of a principle in the last `days` days up to today. */
export function keptIn(logs: PrincipleLog[], ruleId: string, from: string, to: string) {
  const mine = logs.filter((l) => l.rule_id === ruleId && l.date >= from && l.date <= to && (l.status === 'followed' || l.status === 'missed'));
  return { kept: mine.filter((l) => l.status === 'followed').length, checked: mine.length };
}

// A deleted principle takes its check-ins with it (the database cascades;
// the local store is cleaned up here).
principlesStore.onWrite(async (e) => {
  if (e.op !== 'remove') return;
  await principleLogsStore.load();
  for (const l of principleLogsStore.getSnapshot().items.filter((x) => x.rule_id === e.prev.id)) {
    await principleLogsStore.remove(l.id).catch(() => undefined);
  }
});
