// Health: meals, weight, body measurements, the nutrition profile and
// workouts (with their exercises and sets, and editable programs).
import { createTableStore, type Item } from '../store';
import { calculateDailyNutrition, type Gender, type Goal } from '@/lib/nutritionEngine';
import type { Json } from '@/lib/supabase/types';
import type { TranslationKey } from '@/lib/i18n/id';

export type Workout = Item<'workouts'>;
export type WorkoutExercise = Item<'workout_exercises'>;
export type WorkoutSet = Item<'workout_sets'>;
export type Meal = Item<'meals'>;
export type WeightLog = Item<'weight_logs'>;
export type HealthProfile = Item<'health_profiles'>;
export type LifeRecord = Item<'life_records'>;

export const workoutsStore = createTableStore('workouts', { orderBy: { column: 'date', ascending: false } });
export const exercisesStore = createTableStore('workout_exercises', { orderBy: { column: 'sort_order' } });
export const setsStore = createTableStore('workout_sets', { orderBy: { column: 'set_number' } });
export const mealsStore = createTableStore('meals', { orderBy: { column: 'date', ascending: false } });
export const weightLogsStore = createTableStore('weight_logs', { orderBy: { column: 'date', ascending: false } });
export const healthProfileStore = createTableStore('health_profiles');
export const programsStore = createTableStore('life_records', { filter: { kind: 'workout_program' } });
export const bodyStore = createTableStore('life_records', { filter: { kind: 'body' }, orderBy: { column: 'date', ascending: false } });

const obj = (v: Json | undefined | null): Record<string, Json> =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, Json>) : {};
const num = (v: unknown) => (v == null || v === '' ? 0 : Number(v) || 0);

// ── Meals ────────────────────────────────────────────────────

/** Stored as the old app wrote them (English words). */
export const MEAL_TYPES = ['Breakfast', 'Lunch', 'Dinner', 'Snack'] as const;
export type MealType = (typeof MEAL_TYPES)[number];
export const MEAL_TYPE_LABEL: Record<MealType, TranslationKey> = {
  Breakfast: 'hl_meal_breakfast',
  Lunch: 'hl_meal_lunch',
  Dinner: 'hl_meal_dinner',
  Snack: 'hl_meal_snack',
};
export const isMealType = (v: unknown): v is MealType => (MEAL_TYPES as readonly unknown[]).includes(v);
/** The meal type a clock time suggests. */
export function mealTypeAt(hour: number): MealType {
  if (hour < 10) return 'Breakfast';
  if (hour >= 11 && hour < 15) return 'Lunch';
  if (hour >= 17 && hour < 22) return 'Dinner';
  return 'Snack';
}

export interface Macros {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}
export function totals(meals: Meal[]): Macros {
  return meals.reduce(
    (s, m) => ({ calories: s.calories + num(m.calories), protein: s.protein + num(m.protein), carbs: s.carbs + num(m.carbs), fat: s.fat + num(m.fat) }),
    { calories: 0, protein: 0, carbs: 0, fat: 0 },
  );
}

// ── Weight and body ──────────────────────────────────────────

export const latestWeight = (logs: WeightLog[]): WeightLog | undefined =>
  logs.reduce<WeightLog | undefined>((best, w) => (!best || w.date > best.date ? w : best), undefined);

/** One weight per day: a second entry on the same date replaces the first. */
export async function saveWeight(date: string, weight: number, notes?: string | null) {
  await weightLogsStore.load();
  const existing = weightLogsStore.getSnapshot().items.find((w) => w.date === date);
  if (existing) await weightLogsStore.update(existing.id, notes === undefined ? { weight } : { weight, notes });
  else await weightLogsStore.add({ date, weight, notes: notes ?? null });
}

export const BODY_SIZES = ['waist', 'chest', 'hip', 'arm', 'thigh'] as const;
export type BodySize = (typeof BODY_SIZES)[number];
export const BODY_SIZE_LABEL: Record<BodySize, TranslationKey> = {
  waist: 'hl_waist',
  chest: 'hl_chest',
  hip: 'hl_hip',
  arm: 'hl_arm',
  thigh: 'hl_thigh',
};
export interface BodyData {
  weight?: number | string;
  bodyFat?: number | string;
  waist?: number | string;
  chest?: number | string;
  hip?: number | string;
  arm?: number | string;
  thigh?: number | string;
  photo?: string;
  notes?: string;
}
export const bodyData = (r: LifeRecord) => obj(r.data) as BodyData & Record<string, Json>;
export const sizeOf = (v: unknown): number | null => (v == null || v === '' || !Number(v) ? null : Number(v));

// ── Profile and targets ──────────────────────────────────────

export const ACTIVITY_LEVELS = ['sedentary', 'light', 'moderate', 'active', 'very_active'] as const;
export type ActivityLevel = (typeof ACTIVITY_LEVELS)[number];
export const ACTIVITY_FACTOR: Record<ActivityLevel, number> = { sedentary: 1.2, light: 1.375, moderate: 1.55, active: 1.725, very_active: 1.9 };
export const ACTIVITY_LABEL: Record<ActivityLevel, TranslationKey> = {
  sedentary: 'hl_act_sedentary',
  light: 'hl_act_light',
  moderate: 'hl_act_moderate',
  active: 'hl_act_active',
  very_active: 'hl_act_very_active',
};
export const GOALS = ['lose_weight', 'maintain', 'muscle_gain'] as const;
export const GOAL_LABEL: Record<Goal, TranslationKey> = { lose_weight: 'hl_goal_lose', maintain: 'hl_goal_maintain', muscle_gain: 'hl_goal_gain' };
export const GENDERS = ['male', 'female'] as const;
export const GENDER_LABEL: Record<Gender, TranslationKey> = { male: 'hl_male', female: 'hl_female' };

export interface Targets extends Macros {
  /** Calories come from the profile's own number, not the formula. */
  custom: boolean;
  /** Formula results, when the profile is complete. */
  bmr: number | null;
  tdee: number | null;
}

/** Daily targets from the profile and latest weight; null until there is enough to compute or a calorie goal is set. */
export function targetsOf(profile: HealthProfile | undefined, weight: number | null): Targets | null {
  const level = profile?.activity_level as ActivityLevel | undefined;
  const computed =
    profile && weight
      ? calculateDailyNutrition({
          weight_kg: weight,
          height_cm: num(profile.height),
          age_years: num(profile.age),
          gender: (profile.gender ?? '') as Gender,
          activity_level: level ? ACTIVITY_FACTOR[level] ?? 0 : 0,
          goal: (profile.goal ?? '') as Goal,
        })
      : null;
  const own = num(profile?.meal_goal_calories);
  if (!computed && !own) return null;
  return {
    calories: own || computed!.calories,
    protein: computed?.protein_g ?? 0,
    carbs: computed?.carbs_g ?? 0,
    fat: computed?.fat_g ?? 0,
    custom: own > 0,
    bmr: computed ? Math.round(computed.bmr) : null,
    tdee: computed ? Math.round(computed.tdee) : null,
  };
}

// ── Workouts ─────────────────────────────────────────────────

/** Strength sessions have exercises and sets; "simple" ones are a duration (cardio). */
export const isStrength = (w: Workout) => w.category === 'strength';
export const CARDIO_TYPES = ['Lari', 'Renang', 'Cardio', 'Other'] as const;
export type CardioType = (typeof CARDIO_TYPES)[number];
export const CARDIO_LABEL: Record<CardioType, TranslationKey> = { Lari: 'hl_cardio_run', Renang: 'hl_cardio_swim', Cardio: 'hl_cardio_cardio', Other: 'hl_cardio_other' };
export const isCardioType = (v: unknown): v is CardioType => (CARDIO_TYPES as readonly unknown[]).includes(v);

export const SET_TYPES = ['N', 'W', 'D', 'F'] as const;
export type SetType = (typeof SET_TYPES)[number];
export const SET_TYPE_LABEL: Record<SetType, TranslationKey> = { N: 'hl_set_normal', W: 'hl_set_warmup', D: 'hl_set_drop', F: 'hl_set_failure' };
export const setTypeOf = (v: unknown): SetType => ((SET_TYPES as readonly unknown[]).includes(v) ? (v as SetType) : 'N');

/** The session in progress, kept in this browser under the old key so an unfinished session survives updates. */
export const ACTIVE_SESSION_KEY = 'lifeos_active_workout';
export interface ActiveSet {
  weight: string;
  reps: string;
  setType: SetType;
  isDone: boolean;
}
export interface ActiveSession {
  title: string;
  startTime: string;
  notes: string;
  exercises: { name: string; sets: ActiveSet[] }[];
}
export const emptySet = (): ActiveSet => ({ weight: '', reps: '', setType: 'N', isDone: false });

export function readActiveSession(): ActiveSession | null {
  try {
    const raw = JSON.parse(window.localStorage.getItem(ACTIVE_SESSION_KEY) ?? 'null');
    if (!raw || typeof raw !== 'object' || !Array.isArray(raw.exercises)) return null;
    return {
      title: String(raw.title ?? ''),
      startTime: String(raw.startTime ?? new Date().toISOString()),
      notes: String(raw.notes ?? ''),
      exercises: raw.exercises.map((e: { name?: unknown; sets?: unknown }) => ({
        name: String(e?.name ?? ''),
        sets: (Array.isArray(e?.sets) ? e.sets : []).map((s: Partial<Record<keyof ActiveSet, unknown>>) => ({
          weight: s?.weight == null ? '' : String(s.weight),
          reps: s?.reps == null ? '' : String(s.reps),
          setType: setTypeOf(s?.setType),
          isDone: Boolean(s?.isDone),
        })),
      })),
    };
  } catch {
    return null;
  }
}
export function writeActiveSession(s: ActiveSession | null) {
  if (s) window.localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(s));
  else window.localStorage.removeItem(ACTIVE_SESSION_KEY);
}

const decimal = (v: string) => Number(v.replace(',', '.')) || 0;

/** Sets with a weight or reps; exercises without any are left out. */
export function finishedExercises(s: ActiveSession) {
  return s.exercises
    .map((e) => ({
      name: e.name,
      sets: e.sets.map((x) => ({ weight: decimal(x.weight), reps: parseInt(x.reps, 10) || 0, setType: x.setType })).filter((x) => x.weight > 0 || x.reps > 0),
    }))
    .filter((e) => e.sets.length > 0);
}

/** Saves a finished strength session: the workout, then its exercises, then their sets. */
export async function saveSession(s: ActiveSession, date: string, minutes: number): Promise<Workout> {
  const exercises = finishedExercises(s);
  const workout = await workoutsStore.add({ date, type: s.title, program: s.title, category: 'strength', minutes, notes: s.notes.trim() || null });
  await exercisesStore.load();
  await setsStore.load();
  for (let i = 0; i < exercises.length; i++) {
    const e = exercises[i];
    const ex = await exercisesStore.add({ workout_id: workout.id, name: e.name, sort_order: i });
    for (let j = 0; j < e.sets.length; j++) {
      const x = e.sets[j];
      await setsStore.add({ exercise_id: ex.id, set_number: j + 1, weight: x.weight, reps: x.reps, set_type: x.setType });
    }
  }
  return workout;
}

export interface DoneSet {
  weight: number;
  reps: number;
  setType: SetType;
}
export interface DoneExercise {
  name: string;
  sets: DoneSet[];
}

/** Exercises (with sets) of each workout, in order. */
export function exercisesByWorkout(exercises: WorkoutExercise[], sets: WorkoutSet[]): Map<string, DoneExercise[]> {
  const setsOf = new Map<string, WorkoutSet[]>();
  for (const s of sets) setsOf.set(s.exercise_id, [...(setsOf.get(s.exercise_id) ?? []), s]);
  const out = new Map<string, (WorkoutExercise & { done: DoneExercise })[]>();
  for (const e of exercises) {
    const done = {
      name: e.name,
      sets: (setsOf.get(e.id) ?? [])
        .slice()
        .sort((a, b) => a.set_number - b.set_number)
        .map((s) => ({ weight: num(s.weight), reps: num(s.reps), setType: setTypeOf(s.set_type) })),
    };
    out.set(e.workout_id, [...(out.get(e.workout_id) ?? []), { ...e, done }]);
  }
  return new Map(
    Array.from(out.entries()).map(([id, list]) => [id, list.sort((a, b) => num(a.sort_order) - num(b.sort_order)).map((e) => e.done)]),
  );
}

/** Each exercise's sets from its most recent strength session, newest first. */
export function lastPerformance(workouts: Workout[], byWorkout: Map<string, DoneExercise[]>): Map<string, DoneSet[]> {
  const out = new Map<string, DoneSet[]>();
  const ordered = workouts.filter(isStrength).sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? ''));
  for (const w of ordered) for (const e of byWorkout.get(w.id) ?? []) if (!out.has(e.name) && e.sets.length) out.set(e.name, e.sets);
  return out;
}

// A deleted workout takes its exercises and sets with it (the database
// cascades; the local store is cleaned up here).
workoutsStore.onWrite(async (e) => {
  if (e.op !== 'remove') return;
  await Promise.all([exercisesStore.load(), setsStore.load()]);
  for (const ex of exercisesStore.getSnapshot().items.filter((x) => x.workout_id === e.prev.id)) {
    for (const s of setsStore.getSnapshot().items.filter((x) => x.exercise_id === ex.id)) await setsStore.remove(s.id).catch(() => undefined);
    await exercisesStore.remove(ex.id).catch(() => undefined);
  }
});

// ── Programs ─────────────────────────────────────────────────

/** The programs the app came with; shown until the user changes any. */
export const DEFAULT_PROGRAMS: { name: string; exercises: string[] }[] = [
  { name: 'Push A', exercises: ['Bench Press (Smith Machine)', 'Incline Chest Press (Machine)', 'Shoulder Press (Machine Plates)', 'Cable Fly Crossovers', 'Lateral Raise (Dumbbell)', 'Triceps Pushdown'] },
  { name: 'Pull A', exercises: ['Lat Pulldown', 'Chest Supported Incline Row (Dumbbell)', 'Single Arm Cable Row', 'Straight Arm Lat Pulldown (Cable)', 'Rear Delt Reverse Fly (Machine)', 'Bicep Curl (Dumbbell)', 'Hammer Curl (Dumbbell)'] },
  { name: 'Leg A', exercises: ['Squat (Smith Machine)', 'Bulgarian Split Squat', 'Leg Extension', 'Lying Leg Curl', 'Seated Calf Raise', 'Cable Crunch'] },
  { name: 'Push B', exercises: ['Shoulder Press (Machine Plates)', 'Incline Chest Press (Machine)', 'Bench Press (Dumbbell)', 'Lateral Raise (Cable)', 'Butterfly (Pec Deck)', 'Overhead Triceps Extension (Cable)', 'Triceps Pushdown'] },
  { name: 'Pull B', exercises: ['Seated Cable Row', 'Lat Pulldown', 'Barbel Row', 'Face pull', 'Rear delt reverse Fly', 'Preacher Curl (Dumbbell)', 'Bicep Curl (Cable)'] },
  { name: 'Leg B', exercises: ['Romanian Deadlift', 'Leg Press', 'Hip Trust', 'Lying leg curl', 'Walking lunge', 'Seated calf raise', 'Hanging knee raise'] },
];

export interface Program {
  /** Null for a built-in program not saved yet. */
  id: string | null;
  name: string;
  exercises: string[];
}
const exercisesOf = (r: LifeRecord) => {
  const v = obj(r.data).exercises;
  return Array.isArray(v) ? v.map(String).filter(Boolean) : [];
};
export function programsOf(records: LifeRecord[]): Program[] {
  if (records.length === 0) return DEFAULT_PROGRAMS.map((p) => ({ id: null, ...p }));
  return records
    .slice()
    .sort((a, b) => num(obj(a.data).order) - num(obj(b.data).order) || (a.created_at ?? '').localeCompare(b.created_at ?? ''))
    .map((r) => ({ id: r.id, name: r.title ?? '', exercises: exercisesOf(r) }));
}

/** Saves the built-in programs as the user's own, once, before the first change. */
async function seedPrograms() {
  await programsStore.load();
  if (programsStore.getSnapshot().items.length) return;
  for (let i = 0; i < DEFAULT_PROGRAMS.length; i++) {
    const p = DEFAULT_PROGRAMS[i];
    await programsStore.add({ kind: 'workout_program', title: p.name, date: null, data: { exercises: p.exercises, order: i } });
  }
}

/** Creates or changes a program. `id` null with `from` = a built-in program being edited for the first time. */
export async function saveProgram(id: string | null, name: string, exercises: string[], from?: string) {
  await seedPrograms();
  const items = programsStore.getSnapshot().items;
  const target = id ? items.find((r) => r.id === id) : from ? items.find((r) => r.title === from) : undefined;
  if (target) {
    await programsStore.update(target.id, { title: name, data: { ...obj(target.data), exercises } });
  } else {
    const order = Math.max(-1, ...items.map((r) => num(obj(r.data).order))) + 1;
    await programsStore.add({ kind: 'workout_program', title: name, date: null, data: { exercises, order } });
  }
}

/** Deletes a program; a built-in one is saved first so the others stay. Returns the stored id to remove. */
export async function programIdFor(p: Program): Promise<string | null> {
  if (p.id) return p.id;
  await seedPrograms();
  return programsStore.getSnapshot().items.find((r) => r.title === p.name)?.id ?? null;
}

/** Every exercise name known: from programs and past sessions. */
export function knownExercises(programs: Program[], exercises: WorkoutExercise[]): string[] {
  const all = new Map<string, string>();
  for (const n of [...programs.flatMap((p) => p.exercises), ...exercises.map((e) => e.name)]) {
    const key = n.trim().toLowerCase();
    if (key && !all.has(key)) all.set(key, n.trim());
  }
  return Array.from(all.values()).sort((a, b) => a.localeCompare(b));
}
