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
