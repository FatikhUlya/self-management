'use client';

import { useEffect, useMemo, useState } from 'react';
import { PageHeader } from '@/components/ui/PageHeader';
import { Button } from '@/components/ui/Button';
import { Card, CardHeader } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { Select } from '@/components/ui/Select';
import { Sheet } from '@/components/ui/Sheet';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { List, ListItem, ListSection } from '@/components/ui/ListItem';
import { EmptyState } from '@/components/ui/EmptyState';
import { ErrorState } from '@/components/ui/ErrorState';
import { SkeletonList } from '@/components/ui/Skeleton';
import { useToast } from '@/components/ui/Toast';
import { HealthNav } from '@/components/health/HealthNav';
import { ActiveSession } from '@/components/health/ActiveSession';
import { CardioSheet } from '@/components/health/CardioSheet';
import { ProgramSheet } from '@/components/health/ProgramSheet';
import { useI18n } from '@/lib/i18n/context';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { formatDate, todayISO } from '@/lib/date';
import { formatNumber } from '@/lib/format';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  workoutsStore, exercisesStore, setsStore, programsStore, programsOf, programIdFor, exercisesByWorkout, lastPerformance,
  knownExercises, readActiveSession, writeActiveSession, finishedExercises, saveSession, emptySet, isStrength, isCardioType,
  CARDIO_LABEL, SET_TYPE_LABEL, type ActiveSession as Session, type Program, type Workout, type DoneExercise,
} from '@/lib/data/tables/health';

type View = 'history' | 'exercise';
const VIEWS: View[] = ['history', 'exercise'];

export default function WorkoutPage() {
  const { t, locale } = useI18n();
  const toast = useToast();
  const workouts = useTable(workoutsStore);
  const exercises = useTable(exercisesStore);
  const sets = useTable(setsStore);
  const programRecords = useTable(programsStore);
  const workoutActions = useTableActions(workoutsStore);
  const programActions = useTableActions(programsStore);
  const [view, setView] = usePersistentState<View>('health:workout:view', 'history', VIEWS);
  const [session, setSession] = useState<Session | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [cardio, setCardio] = useState<Workout | null | undefined>(undefined);
  const [program, setProgram] = useState<Program | null | undefined>(undefined);
  const [detail, setDetail] = useState<Workout | null>(null);
  const [exercise, setExercise] = usePersistentState<string>('health:workout:exercise', '');

  // The unfinished session from this browser, if any.
  useEffect(() => setSession(readActiveSession()), []);
  const change = (s: Session | null) => {
    setSession(s);
    writeActiveSession(s);
  };

  const programs = useMemo(() => programsOf(programRecords.items), [programRecords.items]);
  const byWorkout = useMemo(() => exercisesByWorkout(exercises.items, sets.items), [exercises.items, sets.items]);
  const last = useMemo(() => lastPerformance(workouts.items, byWorkout), [workouts.items, byWorkout]);
  const known = useMemo(() => knownExercises(programs, exercises.items), [programs, exercises.items]);
  const sorted = useMemo(
    () => workouts.items.slice().sort((a, b) => b.date.localeCompare(a.date) || (b.created_at ?? '').localeCompare(a.created_at ?? '')),
    [workouts.items],
  );
  const months = useMemo(() => {
    const map = new Map<string, Workout[]>();
    for (const w of sorted) map.set(w.date.slice(0, 7), [...(map.get(w.date.slice(0, 7)) ?? []), w]);
    return Array.from(map.entries());
  }, [sorted]);
  const doneNames = useMemo(() => Array.from(new Set(exercises.items.map((e) => e.name))).sort((a, b) => a.localeCompare(b)), [exercises.items]);
  const shownExercise = doneNames.includes(exercise) ? exercise : doneNames[0] ?? '';
  const exerciseRows = useMemo(
    () => sorted.filter(isStrength).flatMap((w) => (byWorkout.get(w.id) ?? []).filter((e) => e.name === shownExercise).map((e) => ({ w, e }))),
    [sorted, byWorkout, shownExercise],
  );

  const start = (p: Program | null) =>
    change({
      title: p?.name ?? t('hl_free_session'),
      startTime: new Date().toISOString(),
      notes: '',
      exercises: (p?.exercises ?? []).map((name) => ({ name, sets: [emptySet(), emptySet(), emptySet()] })),
    });

  const finish = async () => {
    if (!session) return;
    if (finishedExercises(session).length === 0) {
      toast.error(t('hl_no_sets'));
      return;
    }
    setFinishing(true);
    try {
      const minutes = Math.max(1, Math.round((Date.now() - new Date(session.startTime).getTime()) / 60000));
      await saveSession({ ...session, title: session.title.trim() || t('hl_free_session') }, todayISO(), minutes);
      change(null);
      toast.success(t('hl_session_saved'));
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setFinishing(false);
    }
  };

  const removeProgram = async (p: Program) => {
    try {
      const id = await programIdFor(p);
      if (id) programActions.remove(id, t('hl_program_deleted', { name: p.name }));
    } catch {
      toast.error(t('ui_delete_failed'));
    }
  };

  const n = (v: number) => formatNumber(v, locale, 2);
  const workoutName = (w: Workout) => (isStrength(w) ? w.program || w.type || t('hl_strength') : isCardioType(w.activity) ? t(CARDIO_LABEL[w.activity]) : w.activity || w.program || w.type || t('hl_cardio'));
  const summary = (list: DoneExercise[]) => {
    const count = list.reduce((s, e) => s + e.sets.length, 0);
    return t('hl_workout_summary', { exercises: list.length, sets: count });
  };
  const loading = [workouts, exercises, sets].some((s) => s.status === 'loading' || s.status === 'idle');
  const failed = [workouts, exercises, sets, programRecords].find((s) => s.status === 'error');

  return (
    <div className="mx-auto max-w-content space-y-5 pb-24">
      <PageHeader
        title={t('mod_health')}
        actions={!session ? <Button variant="primary" icon="play" onClick={() => start(null)}>{t('hl_start_free')}</Button> : undefined}
      />
      <HealthNav />

      {session ? (
        <ActiveSession session={session} onChange={change} onFinish={() => void finish()} onDiscard={() => change(null)} finishing={finishing} last={last} known={known} />
      ) : (
        <Card as="section" aria-labelledby="programs-title">
          <CardHeader
            title={<span id="programs-title">{t('hl_programs')}</span>}
            meta={<Button size="sm" variant="ghost" icon="plus" onClick={() => setProgram(null)}>{t('hl_add_program')}</Button>}
          />
          {programs.length === 0 ? (
            <EmptyState compact icon="dumbbell" title={t('hl_programs_empty')} action={{ label: t('hl_add_program'), onClick: () => setProgram(null), icon: 'plus' }} />
          ) : (
            <List label={t('hl_programs')}>
              {programs.map((p) => (
                <ListItem
                  key={p.id ?? p.name}
                  title={p.name}
                  meta={[<span key="e" className="line-clamp-1">{p.exercises.join(', ')}</span>]}
                  trailing={<Button size="sm" variant="secondary" icon="play" onClick={() => start(p)} aria-label={t('hl_start_program', { name: p.name })}>{t('hl_start')}</Button>}
                  actions={[
                    { label: t('hl_start'), icon: 'play', onSelect: () => start(p) },
                    { label: t('ui_edit'), icon: 'edit', onSelect: () => setProgram(p) },
                    { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => void removeProgram(p) },
                  ]}
                />
              ))}
            </List>
          )}
          <div className="mt-3 flex flex-wrap gap-2">
            <Button variant="secondary" icon="activity" onClick={() => setCardio(null)}>{t('hl_add_cardio')}</Button>
          </div>
        </Card>
      )}

      <section aria-labelledby="history-title" className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="history-title" className="text-title-sm text-fg">{t('hl_history')}</h2>
          <SegmentedControl label={t('hl_history')} value={view} onChange={setView} options={[{ value: 'history', label: t('hl_by_session') }, { value: 'exercise', label: t('hl_by_exercise') }]} />
        </div>

        {failed ? (
          <ErrorState description={failed.error?.message} onRetry={() => void Promise.all([workoutsStore.reload(), exercisesStore.reload(), setsStore.reload(), programsStore.reload()])} />
        ) : loading ? (
          <SkeletonList rows={4} label={t('ui_loading')} />
        ) : sorted.length === 0 ? (
          <EmptyState icon="dumbbell" title={t('hl_workouts_empty')} description={t('hl_workouts_empty_hint')} />
        ) : view === 'history' ? (
          <div className="space-y-5">
            {months.map(([month, list]) => (
              <ListSection key={month} title={formatDate(`${month}-01`, locale, 'month')} meta={t('hl_sessions_count', { count: list.length })}>
                <List label={formatDate(`${month}-01`, locale, 'month')}>
                  {list.map((w) => {
                    const done = byWorkout.get(w.id) ?? [];
                    return (
                      <ListItem
                        key={w.id}
                        title={workoutName(w)}
                        meta={[
                          <span key="d">{formatDate(w.date, locale, 'medium')}</span>,
                          w.minutes ? <span key="m">{t('hl_minutes_n', { n: w.minutes })}</span> : null,
                          isStrength(w) ? <span key="s">{summary(done)}</span> : <Badge key="c">{t('hl_cardio')}</Badge>,
                        ].filter(Boolean)}
                        onClick={() => (isStrength(w) ? setDetail(w) : setCardio(w))}
                        actions={[
                          isStrength(w)
                            ? { label: t('hl_view_detail'), icon: 'eye', onSelect: () => setDetail(w) }
                            : { label: t('ui_edit'), icon: 'edit', onSelect: () => setCardio(w) },
                          { label: t('ui_delete'), icon: 'trash', tone: 'danger' as const, onSelect: () => workoutActions.remove(w.id, t('hl_workout_deleted', { name: workoutName(w) })) },
                        ]}
                      />
                    );
                  })}
                </List>
              </ListSection>
            ))}
          </div>
        ) : doneNames.length === 0 ? (
          <EmptyState compact icon="dumbbell" title={t('hl_exercises_empty')} />
        ) : (
          <div className="space-y-3">
            <Select aria-label={t('hl_pick_exercise')} value={shownExercise} onChange={(e) => setExercise(e.target.value)} options={doneNames.map((x) => ({ value: x, label: x }))} />
            <List label={t('hl_history_of', { name: shownExercise })}>
              {exerciseRows.map(({ w, e }, i) => (
                <ListItem
                  key={`${w.id}-${i}`}
                  title={formatDate(w.date, locale, 'medium')}
                  meta={[<span key="p">{workoutName(w)}</span>]}
                  trailing={<span className="text-right text-sm tabular-nums text-fg">{e.sets.map((s) => `${n(s.weight)}×${s.reps}${s.setType !== 'N' ? ` ${s.setType}` : ''}`).join(' · ')}</span>}
                />
              ))}
            </List>
          </div>
        )}
      </section>

      <Sheet open={detail !== null} onClose={() => setDetail(null)} title={detail ? workoutName(detail) : ''} description={detail ? formatDate(detail.date, locale, 'long') : undefined}>
        {detail && (
          <div className="space-y-4">
            {detail.notes && <p className="whitespace-pre-line text-sm text-fg">{detail.notes}</p>}
            {(byWorkout.get(detail.id) ?? []).length === 0 ? (
              <p className="text-sm text-fg-muted">{t('hl_no_exercises_saved')}</p>
            ) : (
              (byWorkout.get(detail.id) ?? []).map((e, i) => (
                <section key={i} className="space-y-1">
                  <h3 className="text-sm font-semibold text-fg">{e.name}</h3>
                  <ol className="space-y-0.5 text-sm tabular-nums text-fg-muted">
                    {e.sets.map((s, k) => (
                      <li key={k}>
                        {t('hl_set_line', { n: k + 1, weight: n(s.weight), reps: s.reps })}
                        {s.setType !== 'N' ? ` · ${t(SET_TYPE_LABEL[s.setType])}` : ''}
                      </li>
                    ))}
                  </ol>
                </section>
              ))
            )}
          </div>
        )}
      </Sheet>
      <CardioSheet open={cardio !== undefined} workout={cardio} onClose={() => setCardio(undefined)} />
      <ProgramSheet open={program !== undefined} program={program ?? null} names={programs.map((p) => p.name)} onClose={() => setProgram(undefined)} />
    </div>
  );
}
