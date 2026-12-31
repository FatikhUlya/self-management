// "Tentang Saya": who I am and what I am working on, gathered from the modules
// that already hold it. Nothing is stored twice; the page shows these sections
// and the export writes the same ones as Markdown.
import type { TranslationKey } from '@/lib/i18n/id';
import type { Locale } from '@/lib/i18n/context';
import { areaLabel } from '@/lib/areas';
import { addDays, endOfMonth, formatDate, startOfMonth } from '@/lib/date';
import { formatMoney, formatNumber } from '@/lib/format';
import type { Json } from '@/lib/supabase/types';
import { compareProfileItems, kindOf, PROFILE_KINDS, PROFILE_KIND_LABEL, type ProfileItem } from '@/lib/data/tables/self';
import { cadenceOf, CADENCE_LABEL, comparePrinciples, isActivePrinciple, principleText, sectionOf, type Principle } from '@/lib/data/tables/principles';
import { categoryOf, COMPASS_FIELDS, GOAL_CATEGORY_LABEL, metricProgress, statusOf, type LifeGoal } from '@/lib/data/tables/lifeGoals';
import type { Project } from '@/lib/data/tables/projects';
import type { Task } from '@/lib/data/tables/tasks';
import { balances, cashflow, type Account, type Transaction } from '@/lib/data/tables/money';
import { ACTIVITY_LABEL, ACTIVITY_LEVELS, GOAL_LABEL, GOALS, latestWeight, type HealthProfile, type WeightLog, type Workout } from '@/lib/data/tables/health';
import { hasWriting, journalText, type Journal } from '@/lib/data/tables/journals';

export const ABOUT_SECTIONS = ['profile', 'principles', 'compass', 'goals', 'projects', 'finance', 'health', 'journal'] as const;
export type AboutId = (typeof ABOUT_SECTIONS)[number];
/** Off until chosen, on every visit. */
export const PRIVATE_SECTIONS: readonly AboutId[] = ['finance', 'health', 'journal'];
export const ABOUT_LABEL: Record<AboutId, TranslationKey> = {
  profile: 'sf_tab_profile',
  principles: 'sf_tab_principles',
  compass: 'ab_compass',
  goals: 'ab_goals',
  projects: 'ab_projects',
  finance: 'mod_finance',
  health: 'mod_health',
  journal: 'mod_journal',
};
export const ABOUT_HREF: Record<AboutId, string> = {
  profile: '/self',
  principles: '/self/principles',
  compass: '/goals/compass',
  goals: '/goals',
  projects: '/tasks/projects',
  finance: '/finance',
  health: '/health',
  journal: '/journal/archive',
};

export interface AboutLine {
  text: string;
  /** Second line: reason, area, progress. */
  detail?: string;
}
export interface AboutSection {
  id: AboutId;
  title: string;
  groups: { title?: string; lines: AboutLine[] }[];
}

export interface AboutData {
  profile: ProfileItem[];
  principles: Principle[];
  compass: Json | null | undefined;
  goals: LifeGoal[];
  projects: Project[];
  tasks: Task[];
  transactions: Transaction[];
  accounts: Account[];
  health: HealthProfile | undefined;
  weights: WeightLog[];
  workouts: Workout[];
  journals: Journal[];
}

type T = (key: TranslationKey, vars?: Record<string, string | number>) => string;
const join = (...parts: (string | null | undefined | false)[]) => parts.filter(Boolean).join(' · ') || undefined;

/** Groups in the order their first item appears. */
function groupBy<X>(items: X[], name: (x: X) => string, line: (x: X) => AboutLine) {
  const map = new Map<string, AboutLine[]>();
  for (const x of items) map.set(name(x), [...(map.get(name(x)) ?? []), line(x)]);
  return Array.from(map, ([title, lines]) => ({ title, lines }));
}

const DAYS = 30;
const ENTRIES = 7;

export function aboutSection(id: AboutId, d: AboutData, t: T, locale: Locale, today: string): AboutSection {
  const make = (groups: AboutSection['groups']): AboutSection => ({ id, title: t(ABOUT_LABEL[id]), groups: groups.filter((g) => g.lines.length > 0) });
  const recent = (date: string | null) => Boolean(date && date > addDays(today, -DAYS) && date <= today);

  switch (id) {
    case 'profile': {
      const items = [...d.profile].sort(compareProfileItems);
      return make(PROFILE_KINDS.map((k) => ({
        title: t(PROFILE_KIND_LABEL[k]),
        lines: items.filter((p) => kindOf(p) === k).map((p) => ({ text: p.title, detail: p.description?.trim() || undefined })),
      })));
    }
    case 'principles':
      return make(groupBy(
        d.principles.filter(isActivePrinciple).sort(comparePrinciples),
        (p) => (sectionOf(p) === 'General' ? t('sf_section_general') : sectionOf(p)),
        (p) => {
          const cadence = cadenceOf(p);
          return { text: principleText(p), detail: join(cadence && t(CADENCE_LABEL[cadence]), p.description?.trim()) };
        },
      ));
    case 'compass': {
      const c = d.compass && typeof d.compass === 'object' && !Array.isArray(d.compass) ? d.compass : {};
      return make(COMPASS_FIELDS.map((k) => ({
        title: t(`compass_${k}`),
        lines: typeof c[k] === 'string' && (c[k] as string).trim() ? [{ text: (c[k] as string).trim() }] : [],
      })));
    }
    case 'goals':
      return make([{
        lines: d.goals.filter((g) => statusOf(g) === 'active').map((g) => {
          const progress = metricProgress(g);
          return {
            text: g.title,
            detail: join(
              t(GOAL_CATEGORY_LABEL[categoryOf(g)]),
              progress !== null && `${progress}%`,
              g.target_date && t('ab_until', { date: formatDate(g.target_date, locale, 'medium') }),
              g.why?.trim(),
              g.success_metric?.trim(),
            ),
          };
        }),
      }]);
    case 'projects':
      return make([{
        lines: d.projects.filter((p) => (p.status ?? 'active') === 'active').map((p) => {
          const tasks = d.tasks.filter((x) => x.project_id === p.id && x.status !== 'cancelled');
          return {
            text: p.name,
            detail: join(
              p.area && areaLabel(p.area, t),
              tasks.length > 0 && t('ab_tasks_done', { done: tasks.filter((x) => x.status === 'done').length, total: tasks.length }),
              p.description?.trim(),
            ),
          };
        }),
      }]);
    case 'finance': {
      if (d.accounts.length === 0 && d.transactions.length === 0) return make([]);
      const flow = cashflow(d.transactions, startOfMonth(today), endOfMonth(today));
      return make([{
        lines: [
          { text: t('ab_balance', { amount: formatMoney(balances(d.accounts, d.transactions).total, locale) }) },
          { text: t('ab_month_flow', { income: formatMoney(flow.income, locale), expense: formatMoney(flow.expense, locale) }) },
        ],
      }]);
    }
    case 'health': {
      const weight = latestWeight(d.weights);
      const level = ACTIVITY_LEVELS.find((x) => x === d.health?.activity_level);
      const goal = GOALS.find((x) => x === d.health?.goal);
      const sessions = d.workouts.filter((w) => recent(w.date)).length;
      const lines: (AboutLine | false | null | undefined)[] = [
        d.health?.height != null && { text: t('ab_height', { n: formatNumber(Number(d.health.height), locale) }) },
        weight && { text: t('ab_weight', { n: formatNumber(Number(weight.weight), locale, 1), date: formatDate(weight.date, locale, 'medium') }) },
        goal && { text: t('ab_health_goal', { goal: t(GOAL_LABEL[goal]) }) },
        level && { text: t('ab_activity', { level: t(ACTIVITY_LABEL[level]) }) },
        sessions > 0 && { text: t('ab_workouts', { n: sessions, days: DAYS }) },
      ];
      return make([{ lines: lines.filter((l): l is AboutLine => Boolean(l)) }]);
    }
    case 'journal':
      return make([{
        lines: d.journals
          .filter((j) => hasWriting(j) && journalText(j))
          .sort((a, b) => b.date.localeCompare(a.date))
          .slice(0, ENTRIES)
          .map((j) => ({ text: formatDate(j.date, locale, 'medium'), detail: join(j.mood != null && t('ab_mood', { n: j.mood }), journalText(j)) })),
      }]);
  }
}

/** Line breaks inside a list item are indented, so they stay in the item. */
const indent = (s: string, by: string) => s.trim().replace(/\r?\n+/g, `\n${by}`);

export function aboutMarkdown(title: string, note: string, sections: AboutSection[]): string {
  const out = [`# ${title}`, '', note];
  for (const s of sections) {
    if (s.groups.length === 0) continue;
    out.push('', `## ${s.title}`);
    for (const g of s.groups) {
      out.push('');
      if (g.title) out.push(`### ${g.title}`, '');
      for (const l of g.lines) {
        out.push(`- ${indent(l.text, '  ')}`);
        if (l.detail) out.push(`  - ${indent(l.detail, '    ')}`);
      }
    }
  }
  return `${out.join('\n')}\n`;
}
