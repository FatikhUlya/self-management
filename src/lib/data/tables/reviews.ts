// Periodic reviews (week, month, quarter, year): one per period, the same
// questions for every period, plus lessons (debriefs of one event).
import { createTableStore, type Item, type Patch } from '../store';
import { getPeriod, type PeriodType } from '@/lib/period';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';

export type Review = Item<'reviews'>;

const REVIEW_PERIODS = ['weekly', 'monthly', 'quarterly', 'yearly'] as const;
export type ReviewPeriod = (typeof REVIEW_PERIODS)[number];
const REVIEW_PERIOD_TYPE: Record<ReviewPeriod, 'week' | 'month' | 'quarter' | 'year'> = { weekly: 'week', monthly: 'month', quarterly: 'quarter', yearly: 'year' };
const PERIOD_OF_TYPE: Partial<Record<PeriodType, ReviewPeriod>> = { week: 'weekly', month: 'monthly', quarter: 'quarterly', year: 'yearly' };
export const REVIEW_TYPES = ['week', 'month', 'quarter', 'year'] as const satisfies readonly PeriodType[];
export type ReviewType = (typeof REVIEW_TYPES)[number];

export const reviewsStore = createTableStore('reviews', {
  orderBy: { column: 'date', ascending: false },
  validate: (r) => {
    if (r.score != null && (!Number.isInteger(r.score) || r.score < 1 || r.score > 10)) throw new Error('score must be 1–10');
  },
});

/** The questions, in order. `focus` is about the next period. */
export const ANSWER_KEYS = ['wins', 'change', 'challenges', 'lessons', 'stop', 'continue', 'start', 'focus', 'notes'] as const;
export type AnswerKey = (typeof ANSWER_KEYS)[number];
export const ANSWER_LABEL: Record<AnswerKey, TranslationKey> = {
  wins: 'rv_q_wins',
  change: 'rv_q_change',
  challenges: 'rv_q_challenges',
  lessons: 'rv_q_lessons',
  stop: 'rv_q_stop',
  continue: 'rv_q_continue',
  start: 'rv_q_start',
  focus: 'rv_q_focus',
  notes: 'rv_q_notes',
};
/** The weekly review asks these three; the rest is optional. `change` is only asked there. */
export const WEEK_KEYS = ['wins', 'change', 'focus'] as const satisfies readonly AnswerKey[];
/** Questions the old forms asked: shown (and editable) only when they hold an answer. */
export const OLD_ANSWER_LABEL: Record<string, TranslationKey> = {
  worked: 'rv_q_worked',
  notWorked: 'rv_q_not_worked',
  goals: 'rv_q_goals',
  outputs: 'rv_q_outputs',
  remaining: 'rv_q_remaining',
  distraction: 'rv_q_distraction',
};

export type Answers = Record<string, string>;

const obj = (v: Json | null | undefined): Record<string, Json> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : {};

/** Answers as text, also for reviews written before answers existed. */
export function answersOf(r: Review | null | undefined): Answers {
  if (!r) return {};
  const out: Answers = {};
  for (const [k, v] of Object.entries(obj(r.answers))) {
    if (typeof v === 'string') out[k] = v;
    else if (typeof v === 'number') out[k] = String(v);
  }
  const old: [string, string | null][] = [
    ['wins', r.wins], ['lessons', r.lessons], ['challenges', r.challenges], ['focus', r.focus], ['notes', r.evaluation_notes],
    ['outputs', r.outputs], ['remaining', r.remaining_tasks], ['distraction', r.distraction],
  ];
  for (const [k, v] of old) if (out[k] == null && v) out[k] = v;
  return out;
}

export const isPeriodic = (r: Review): r is Review & { period: ReviewPeriod } => (REVIEW_PERIODS as readonly string[]).includes(r.period);
export const typeOf = (r: Review): ReviewType => REVIEW_PERIOD_TYPE[isPeriodic(r) ? r.period : 'weekly'];
/** First day of the reviewed period. */
export const startOf = (r: Review): string => r.period_start ?? getPeriod(typeOf(r), r.date).start;

export function reviewOf(items: Review[], type: ReviewType, start: string): Review | null {
  const period = PERIOD_OF_TYPE[type];
  return items.find((r) => r.period === period && startOf(r) === start) ?? null;
}

/** AI summary and next-day focus the old app saved; kept for reading. */
export function archiveOf(r: Review): { ai: string | null } {
  const l = obj(r.legacy);
  const ai = typeof l.ai_summary === 'string' ? l.ai_summary : r.ai_summary;
  return { ai: ai || null };
}

export function reviewText(r: Review): string {
  return Object.values(answersOf(r)).filter(Boolean).join(' · ');
}

type ReviewPatch = Pick<Patch<'reviews'>, 'score' | 'answers'>;
let chain: Promise<unknown> = Promise.resolve();

/** Saves the review of a period, creating it when there is none. */
export function saveReview(type: ReviewType, anchor: string, patch: ReviewPatch): Promise<void> {
  const period = PERIOD_OF_TYPE[type]!;
  const range = getPeriod(type, anchor);
  const run = async () => {
    const existing = reviewOf(reviewsStore.getSnapshot().items, type, range.start);
    const stamp = { updated_at: new Date().toISOString(), period_start: range.start, period_end: range.end };
    if (existing) return reviewsStore.update(existing.id, { ...patch, ...stamp });
    try {
      await reviewsStore.add({ date: range.start, period, ...patch, ...stamp });
    } catch (e) {
      await reviewsStore.reload();
      const again = reviewOf(reviewsStore.getSnapshot().items, type, range.start);
      if (!again) throw e;
      await reviewsStore.update(again.id, { ...patch, ...stamp });
    }
  };
  const next = chain.then(run, run);
  chain = next.catch(() => undefined);
  return next;
}

// ── Lessons (debrief of one event) ──────────────────────────
export type Lesson = Item<'life_records'>;
export const lessonsStore = createTableStore('life_records', { filter: { kind: 'lesson' }, orderBy: { column: 'date', ascending: false } });

export const LESSON_FIELDS = ['happened', 'wentWell', 'wentWrong', 'rootCause', 'lesson'] as const;
export type LessonField = (typeof LESSON_FIELDS)[number];
export const LESSON_FIELD_LABEL: Record<LessonField, TranslationKey> = {
  happened: 'ls_happened',
  wentWell: 'ls_went_well',
  wentWrong: 'ls_went_wrong',
  rootCause: 'ls_root_cause',
  lesson: 'ls_lesson',
};

export interface LessonData extends Partial<Record<LessonField, string>> {
  project?: string;
  actions?: string | string[];
  actionsTasked?: boolean;
  actionsTaskIds?: string[];
}

export function lessonData(l: Lesson): LessonData & Record<string, Json> {
  return obj(l.data) as LessonData & Record<string, Json>;
}

/** One action per line; list markers are dropped. */
export const actionLines = (v: unknown): string[] =>
  (Array.isArray(v) ? v.map(String) : String(v || '').split('\n'))
    .map((s) => s.replace(/^[-•*\d.)\s]+/, '').trim())
    .filter(Boolean);
