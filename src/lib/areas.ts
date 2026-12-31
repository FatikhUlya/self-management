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

/** The words Habit and Proyek store. */
const STORED: Record<string, AreaKey> = {
  Agama: 'spiritual',
  Karir: 'career',
  Keuangan: 'finance',
  Kesehatan: 'health',
  Pembelajaran: 'learning',
  'Sosial & Keluarga': 'relationship',
  Personal: 'personal',
  'Hobbies & Kreativitas': 'hobbies',
};

/** Label of an area stored by a habit or project; one typed in the old app is shown as it is. */
export function areaLabel(value: string | null | undefined, t: (key: TranslationKey) => string): string {
  if (!value) return '';
  const key = Object.hasOwn(STORED, value) ? STORED[value] : null;
  return key ? t(AREA[key].label) : value;
}
