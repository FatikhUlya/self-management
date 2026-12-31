// Life areas: one label and icon per area, shared by Habit, Proyek and Goals.
// The stored values stay as they are (Habit and Proyek store Indonesian words,
// Goals stores English keys); this only decides how they are shown.
import type { TranslationKey } from '@/lib/i18n/id';

export const AREA = {
  spiritual: { label: 'area_spiritual', icon: 'compass' },
  career: { label: 'area_career', icon: 'briefcase' },
  finance: { label: 'area_finance', icon: 'wallet' },
  health: { label: 'area_health', icon: 'dumbbell' },
  learning: { label: 'area_learning', icon: 'book' },
  relationship: { label: 'area_relationship', icon: 'heart' },
  // These four have no sure counterpart in the other list, so each keeps its own name.
  business: { label: 'area_business', icon: 'trendingUp' },
  lifestyle: { label: 'area_lifestyle', icon: 'globe' },
  personal: { label: 'area_personal', icon: 'user' },
  hobbies: { label: 'area_hobbies', icon: 'camera' },
} as const satisfies Record<string, { label: TranslationKey; icon: string }>;
export type AreaKey = keyof typeof AREA;

/** The words Habit and Proyek store, in lower case; the last four come from the old app. */
const STORED = new Map<string, AreaKey>([
  ['agama', 'spiritual'],
  ['karir', 'career'],
  ['keuangan', 'finance'],
  ['kesehatan', 'health'],
  ['pembelajaran', 'learning'],
  ['sosial & keluarga', 'relationship'],
  ['personal', 'personal'],
  ['hobbies & kreativitas', 'hobbies'],
  ['health & fitness', 'health'],
  ['relationship', 'relationship'],
  ['personal development', 'learning'],
  ['lifestyle', 'lifestyle'],
]);

/** The same for every stored word of one area; an unknown word stands for itself. */
export const areaKey = (value: string): string => STORED.get(value.trim().toLowerCase()) ?? value;

/** Label of an area stored by a habit or project; one typed in the old app is shown as it is. */
export function areaLabel(value: string | null | undefined, t: (key: TranslationKey) => string): string {
  if (!value) return '';
  const key = STORED.get(value.trim().toLowerCase());
  return key ? t(AREA[key].label) : value;
}

/** Choices for a form. The stored word stays the value of its own area, so saving does not change it and no area is listed twice. */
export function areaOptions(current: string, known: readonly string[], t: (key: TranslationKey) => string): { value: string; label: string }[] {
  const values = known.map((a) => (current && areaKey(a) === areaKey(current) ? current : a));
  if (current && !values.includes(current)) values.push(current);
  return values.map((value) => ({ value, label: areaLabel(value, t) }));
}
