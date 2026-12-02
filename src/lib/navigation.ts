// The app's modules: one list drives the sidebar, the tablet rail, the
// mobile bottom bar and the "More" sheet.
import type { TranslationKey } from '@/lib/i18n/id';

export type ModuleId =
  | 'home' | 'tasks' | 'habits' | 'journal'
  | 'goals' | 'reviews'
  | 'finance' | 'health' | 'learning' | 'career' | 'self'
  | 'settings';

export type NavGroup = 'daily' | 'plan' | 'life' | 'system';

export interface AppModule {
  id: ModuleId;
  labelKey: TranslationKey;
  icon: string;
  /** Default page of the module. */
  href: string;
  /** Route prefixes that belong to the module (old routes included until redirected). */
  match: string[];
  group: NavGroup;
  /** In the mobile bottom bar (max 4 + "More"). */
  bottomBar?: boolean;
}

export const MODULES: AppModule[] = [
  { id: 'home', labelKey: 'mod_home', icon: 'home', href: '/', match: ['/'], group: 'daily', bottomBar: true },
  { id: 'tasks', labelKey: 'mod_tasks', icon: 'checkSquare', href: '/projects', match: ['/tasks', '/projects', '/planning', '/capture', '/focus'], group: 'daily', bottomBar: true },
  { id: 'habits', labelKey: 'mod_habits', icon: 'repeat', href: '/habits', match: ['/habits'], group: 'daily', bottomBar: true },
  { id: 'journal', labelKey: 'mod_journal', icon: 'journal', href: '/journal', match: ['/journal'], group: 'daily', bottomBar: true },
  { id: 'goals', labelKey: 'mod_goals', icon: 'target', href: '/goals', match: ['/goals'], group: 'plan' },
  { id: 'reviews', labelKey: 'mod_reviews', icon: 'review', href: '/reviews', match: ['/reviews', '/reports'], group: 'plan' },
  { id: 'finance', labelKey: 'mod_finance', icon: 'wallet', href: '/finance', match: ['/finance'], group: 'life' },
  { id: 'health', labelKey: 'mod_health', icon: 'activity', href: '/health', match: ['/health'], group: 'life' },
  { id: 'learning', labelKey: 'mod_learning', icon: 'book', href: '/learning', match: ['/learning'], group: 'life' },
  { id: 'career', labelKey: 'mod_career', icon: 'briefcase', href: '/work', match: ['/work'], group: 'life' },
  { id: 'self', labelKey: 'mod_self', icon: 'user', href: '/mirror', match: ['/self', '/mirror', '/rules'], group: 'life' },
  { id: 'settings', labelKey: 'mod_settings', icon: 'settings', href: '/settings', match: ['/settings'], group: 'system' },
];

export const NAV_GROUP_LABEL: Record<Exclude<NavGroup, 'daily' | 'system'>, TranslationKey> = {
  plan: 'nav_group_plan',
  life: 'nav_group_life',
};

/** The module a path belongs to (longest matching prefix). */
export function moduleForPath(pathname: string | null): AppModule | undefined {
  if (!pathname) return undefined;
  let best: { m: AppModule; len: number } | undefined;
  for (const m of MODULES) {
    for (const prefix of m.match) {
      const hit = prefix === '/' ? pathname === '/' : pathname === prefix || pathname.startsWith(prefix + '/');
      if (hit && (!best || prefix.length > best.len)) best = { m, len: prefix.length };
    }
  }
  return best?.m;
}
