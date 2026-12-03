'use client';

// The strength session in progress: exercises, sets, a running clock and a
// rest timer after each finished set. Every change is kept in this browser
// at once, so closing the page does not lose the session.
import { useEffect, useState } from 'react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { Input, Textarea } from '@/components/ui/Input';
import { Checkbox } from '@/components/ui/Checkbox';
import { Menu } from '@/components/ui/Menu';
import { Badge } from '@/components/ui/Badge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Field } from '@/components/ui/Field';
import { cn } from '@/lib/utils';
import { useI18n } from '@/lib/i18n/context';
import { formatNumber } from '@/lib/format';
import { emptySet, SET_TYPES, SET_TYPE_LABEL, type ActiveSession as Session, type DoneSet } from '@/lib/data/tables/health';

const REST_SECONDS = 90;

const clock = (secs: number) => {
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

interface ActiveSessionProps {
  session: Session;
  onChange: (s: Session) => void;
  onFinish: () => void;
  onDiscard: () => void;
  finishing: boolean;
  last: Map<string, DoneSet[]>;
  known: string[];
}

export function ActiveSession({ session, onChange, onFinish, onDiscard, finishing, last, known }: ActiveSessionProps) {
  const { t, locale } = useI18n();
  const [now, setNow] = useState(() => Date.now());
  const [restUntil, setRestUntil] = useState<number | null>(null);
  const [newExercise, setNewExercise] = useState('');
  const [confirmDiscard, setConfirmDiscard] = useState(false);

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const elapsed = Math.max(0, Math.floor((now - new Date(session.startTime).getTime()) / 1000));
  const rest = restUntil ? Math.max(0, Math.ceil((restUntil - now) / 1000)) : 0;
  useEffect(() => {
    if (restUntil && rest === 0) setRestUntil(null);
  }, [rest, restUntil]);

  const n = (v: number) => formatNumber(v, locale, 2);
  const setText = (s: DoneSet) => `${n(s.weight)} kg × ${s.reps}`;

  const edit = (fn: (s: Session) => Session) => onChange(fn(session));
  const editExercise = (i: number, fn: (e: Session['exercises'][number]) => Session['exercises'][number]) =>
    edit((s) => ({ ...s, exercises: s.exercises.map((e, j) => (j === i ? fn(e) : e)) }));
  const editSet = (i: number, k: number, patch: Partial<Session['exercises'][number]['sets'][number]>) =>
    editExercise(i, (e) => ({ ...e, sets: e.sets.map((x, j) => (j === k ? { ...x, ...patch } : x)) }));
  const move = (i: number, by: number) =>
    edit((s) => {
      const list = s.exercises.slice();
      const [item] = list.splice(i, 1);
      list.splice(i + by, 0, item);
      return { ...s, exercises: list };
    });

  const addExercise = () => {
    const name = newExercise.trim();
    if (!name) return;
    edit((s) => ({ ...s, exercises: [...s.exercises, { name, sets: [emptySet(), emptySet(), emptySet()] }] }));
    setNewExercise('');
  };

  const doneSets = session.exercises.reduce((c, e) => c + e.sets.filter((x) => x.isDone).length, 0);
  const allSets = session.exercises.reduce((c, e) => c + e.sets.length, 0);

  return (
    <section aria-label={session.title || t('hl_session_name')} className="space-y-4">
      <Card className="space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Field label={t('hl_session_name')} hideLabel>
              <Input value={session.title} onChange={(e) => edit((s) => ({ ...s, title: e.target.value }))} className="text-base font-semibold" />
            </Field>
            <p className="mt-1 text-sm text-fg-muted">
              <span className="tabular-nums" aria-label={t('hl_elapsed')}>{clock(elapsed)}</span>
              {' · '}
              {t('hl_sets_done', { done: doneSets, total: allSets })}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => setConfirmDiscard(true)}>{t('hl_discard')}</Button>
            <Button variant="primary" icon="check" loading={finishing} onClick={onFinish}>{t('hl_finish')}</Button>
          </div>
        </div>
        {restUntil && rest > 0 && (
          <div role="timer" aria-live="off" className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-primary-soft px-3 py-2 text-sm text-fg">
            <span className="inline-flex items-center gap-2">
              <span>{t('hl_rest')}</span>
              <span className="text-base font-semibold tabular-nums">{clock(rest)}</span>
            </span>
            <span className="flex gap-1">
              <Button size="sm" variant="ghost" onClick={() => setRestUntil((r) => (r ?? Date.now()) + 30_000)}>+30 s</Button>
              <Button size="sm" variant="ghost" onClick={() => setRestUntil(null)}>{t('hl_rest_skip')}</Button>
            </span>
          </div>
        )}
      </Card>

      {session.exercises.map((ex, i) => {
        const prev = last.get(ex.name);
        return (
          <Card key={`${i}-${ex.name}`} as="section" aria-label={ex.name} className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-fg">{ex.name}</h3>
                <p className="text-caption text-fg-muted">{prev ? t('hl_last_time', { sets: prev.map(setText).join(', ') }) : t('hl_first_time')}</p>
              </div>
              <Menu
                label={t('ui_more_actions')}
                actions={[
                  ...(i > 0 ? [{ label: t('hl_move_up'), icon: 'arrowUp', onSelect: () => move(i, -1) }] : []),
                  ...(i < session.exercises.length - 1 ? [{ label: t('hl_move_down'), icon: 'arrowDown', onSelect: () => move(i, 1) }] : []),
                  { label: t('hl_remove_exercise'), icon: 'trash', tone: 'danger' as const, onSelect: () => edit((s) => ({ ...s, exercises: s.exercises.filter((_, j) => j !== i) })) },
                ]}
              />
            </div>

            <div role="table" aria-label={t('hl_sets_of', { name: ex.name })} className="space-y-1.5">
              <div role="row" className="grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem_2.75rem] items-center gap-2 text-caption text-fg-muted">
                <span role="columnheader">{t('hl_set')}</span>
                <span role="columnheader">kg</span>
                <span role="columnheader">{t('hl_reps')}</span>
                <span role="columnheader" className="text-center">{t('hl_done')}</span>
                <span role="columnheader" className="sr-only">{t('ui_delete')}</span>
              </div>
              {ex.sets.map((s, k) => {
                const p = prev?.[k];
                const typeIndex = SET_TYPES.indexOf(s.setType);
                return (
                  <div key={k} role="row" className={cn('grid grid-cols-[2.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem_2.75rem] items-center gap-2 rounded-md', s.isDone && 'bg-success-soft')}>
                    <span role="cell">
                      <button
                        type="button"
                        className="h-10 w-10 rounded-md text-sm font-semibold text-fg hover:bg-surface-2"
                        aria-label={t('hl_set_type_button', { n: k + 1, type: t(SET_TYPE_LABEL[s.setType]) })}
                        title={t(SET_TYPE_LABEL[s.setType])}
                        onClick={() => editSet(i, k, { setType: SET_TYPES[(typeIndex + 1) % SET_TYPES.length] })}
                      >
                        {s.setType === 'N' ? k + 1 : s.setType}
                      </button>
                    </span>
                    <span role="cell">
                      <Input
                        inputMode="decimal"
                        value={s.weight}
                        onChange={(e) => editSet(i, k, { weight: e.target.value.replace(/[^\d.,]/g, '') })}
                        placeholder={p ? n(p.weight) : '0'}
                        aria-label={t('hl_weight_of_set', { n: k + 1, name: ex.name })}
                        className="tabular-nums"
                      />
                    </span>
                    <span role="cell">
                      <Input
                        inputMode="numeric"
                        value={s.reps}
                        onChange={(e) => editSet(i, k, { reps: e.target.value.replace(/\D/g, '') })}
                        placeholder={p ? String(p.reps) : '0'}
                        aria-label={t('hl_reps_of_set', { n: k + 1, name: ex.name })}
                        className="tabular-nums"
                      />
                    </span>
                    <span role="cell" className="flex justify-center">
                      <Checkbox
                        checked={s.isDone}
                        aria-label={t('hl_set_done', { n: k + 1, name: ex.name })}
                        onCheckedChange={(done) => {
                          // A finished set without numbers takes last time's.
                          const fill = done && p && !s.weight && !s.reps ? { weight: String(p.weight).replace('.', ','), reps: String(p.reps) } : {};
                          editSet(i, k, { isDone: done, ...fill });
                          setRestUntil(done ? Date.now() + REST_SECONDS * 1000 : null);
                        }}
                      />
                    </span>
                    <span role="cell">
                      <IconButton
                        icon="x"
                        label={t('hl_delete_set', { n: k + 1, name: ex.name })}
                        onClick={() => editExercise(i, (e) => ({ ...e, sets: e.sets.filter((_, j) => j !== k) }))}
                      />
                    </span>
                  </div>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="secondary" icon="plus" onClick={() => editExercise(i, (e) => ({ ...e, sets: [...e.sets, emptySet()] }))}>{t('hl_add_set')}</Button>
              {ex.sets.some((s) => s.setType !== 'N') && <Badge>{SET_TYPES.filter((x) => x !== 'N').map((x) => `${x} = ${t(SET_TYPE_LABEL[x])}`).join(' · ')}</Badge>}
            </div>
          </Card>
        );
      })}

      <Card className="space-y-3">
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            addExercise();
          }}
        >
          <Input value={newExercise} onChange={(e) => setNewExercise(e.target.value)} list="known-exercises" placeholder={t('hl_exercise_placeholder')} aria-label={t('hl_add_exercise')} className="min-w-[12rem] flex-1" />
          <datalist id="known-exercises">
            {known.map((k) => <option key={k} value={k} />)}
          </datalist>
          <Button type="submit" variant="secondary" icon="plus" disabled={!newExercise.trim()}>{t('hl_add_exercise')}</Button>
        </form>
        <Field label={t('ui_notes')}>
          <Textarea value={session.notes} onChange={(e) => edit((s) => ({ ...s, notes: e.target.value }))} rows={2} />
        </Field>
      </Card>

      <ConfirmDialog
        open={confirmDiscard}
        onClose={() => setConfirmDiscard(false)}
        onConfirm={() => {
          setConfirmDiscard(false);
          onDiscard();
        }}
        title={t('hl_discard_title')}
        description={t('hl_discard_hint')}
        confirmLabel={t('hl_discard')}
      />
    </section>
  );
}
