'use client';

// Add and edit a task: one form for both. Detail fields (description,
// definition of done, estimate, energy …) sit under "More details".
import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker, TimeInput } from '@/components/ui/DatePicker';
import { Icon } from '@/components/ui/Icon';
import { Switch } from '@/components/ui/Checkbox';
import { isGoogleCalendarConfigured } from '@/lib/google/calendar';
import { useGoogleStatus } from '@/lib/google/useGoogle';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import type { NewItem } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  tasksStore, type Task, type TaskPriority, type TaskStatus,
  TASK_PRIORITIES, TASK_PRIORITY_LABEL, TASK_STATUSES, TASK_STATUS_LABEL,
  TASK_ENERGY, TASK_ENERGY_LABEL, TASK_CONTEXTS, TASK_CONTEXT_LABEL, TASK_KINDS, TASK_KIND_LABEL, taskEnergy,
} from '@/lib/data/tables/tasks';
import { projectsStore } from '@/lib/data/tables/projects';
import { lifeGoalsStore, linkableGoals } from '@/lib/data/tables/lifeGoals';

export type TaskDefaults = Partial<Pick<NewItem<'tasks'>, 'due' | 'project_id' | 'life_goal_id' | 'start_time' | 'end_time' | 'title' | 'description'>>;

interface TaskSheetProps {
  open: boolean;
  onClose: () => void;
  /** The task to edit; none to add one. */
  task?: Task | null;
  defaults?: TaskDefaults;
  onSaved?: (task: Task) => void;
}

interface FormState {
  title: string;
  due: string;
  start_time: string;
  end_time: string;
  priority: TaskPriority;
  status: TaskStatus;
  project_id: string;
  life_goal_id: string;
  description: string;
  definition_of_done: string;
  expected_output: string;
  actual_output: string;
  estimated_minutes: number | null;
  energy_requirement: string;
  context: string;
  work_category: string;
  google_sync: boolean;
}

function initialState(task: Task | null | undefined, defaults: TaskDefaults | undefined): FormState {
  const priority = (TASK_PRIORITIES as readonly string[]).includes(task?.priority ?? '') ? (task!.priority as TaskPriority) : 'Medium';
  const status = (TASK_STATUSES as readonly string[]).includes(task?.status ?? '') ? (task!.status as TaskStatus) : 'todo';
  return {
    title: task?.title ?? defaults?.title ?? '',
    due: task ? task.due ?? '' : defaults?.due ?? '',
    start_time: (task?.start_time ?? defaults?.start_time ?? '').slice(0, 5),
    end_time: (task?.end_time ?? defaults?.end_time ?? '').slice(0, 5),
    priority,
    status,
    project_id: task?.project_id ?? defaults?.project_id ?? '',
    life_goal_id: task?.life_goal_id ?? defaults?.life_goal_id ?? '',
    description: task?.description ?? defaults?.description ?? '',
    definition_of_done: task?.definition_of_done ?? '',
    expected_output: task?.expected_output ?? '',
    actual_output: task?.actual_output ?? '',
    estimated_minutes: task?.estimated_minutes ?? null,
    energy_requirement: taskEnergy(task?.energy_requirement ?? null) ?? '',
    context: task?.context ?? '',
    work_category: task?.work_category ?? '',
    google_sync: Boolean(task?.google_sync),
  };
}

const hasDetails = (f: FormState) =>
  Boolean(f.description || f.definition_of_done || f.expected_output || f.actual_output || f.estimated_minutes || f.energy_requirement || f.context || f.work_category);

export function TaskSheet({ open, onClose, task, defaults, onSaved }: TaskSheetProps) {
  const t = useT();
  const actions = useTableActions(tasksStore);
  const projects = useTable(projectsStore).items;
  const goals = useTable(lifeGoalsStore).items;
  const [form, setForm] = useState<FormState>(() => initialState(task, defaults));
  const [titleError, setTitleError] = useState<string | null>(null);
  const [timeError, setTimeError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const googleStatus = useGoogleStatus();

  // Fresh form each time the sheet opens.
  useEffect(() => {
    if (open) {
      setForm(initialState(task, defaults));
      setTitleError(null);
      setTimeError(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task?.id]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const projectOptions = useMemo(() => {
    const list = projects
      .filter((p) => p.status !== 'done' || p.id === form.project_id)
      .map((p) => ({ value: p.id, label: p.name }));
    return [{ value: '', label: t('task_no_project') }, ...list];
  }, [projects, form.project_id, t]);

  const goalOptions = useMemo(
    () => [
      { value: '', label: t('task_no_goal') },
      ...linkableGoals(goals).concat(goals.filter((g) => g.id === form.life_goal_id && g.status === 'dropped')).map((g) => ({ value: g.id, label: g.title })),
    ],
    [goals, form.life_goal_id, t],
  );

  const validate = () => {
    const titleOk = form.title.trim().length > 0;
    setTitleError(titleOk ? null : t('ui_required'));
    const timeOk = !form.start_time || !form.end_time || form.end_time > form.start_time;
    setTimeError(timeOk ? null : t('task_end_before_start'));
    return titleOk && timeOk;
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving(true);
    const due = form.due || null;
    const values = {
      title: form.title.trim(),
      due,
      start_time: due && form.start_time ? form.start_time : null,
      end_time: due && form.start_time && form.end_time ? form.end_time : null,
      priority: form.priority,
      status: form.status,
      project_id: form.project_id || null,
      life_goal_id: form.life_goal_id || null,
      description: form.description.trim() || null,
      definition_of_done: form.definition_of_done.trim() || null,
      expected_output: form.expected_output.trim() || null,
      actual_output: form.actual_output.trim() || null,
      estimated_minutes: form.estimated_minutes,
      energy_requirement: form.energy_requirement || null,
      context: form.context || null,
      work_category: form.work_category || null,
      google_sync: form.google_sync,
    };
    if (task) {
      const wasDone = task.status === 'done';
      const isDone = values.status === 'done';
      const ok = await actions.update(task.id, {
        ...values,
        ...(wasDone !== isDone ? { completed_at: isDone ? new Date().toISOString() : null } : {}),
      });
      setSaving(false);
      if (ok) {
        onSaved?.({ ...task, ...values });
        onClose();
      }
    } else {
      const saved = await actions.add({ ...values, completed_at: values.status === 'done' ? new Date().toISOString() : null });
      setSaving(false);
      if (saved) {
        onSaved?.(saved);
        onClose();
      }
    }
  };

  const remove = () => {
    if (!task) return;
    actions.remove(task.id, t('task_deleted', { title: task.title }));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={task ? t('task_edit') : t('task_add')}
      onSubmit={submit}
      footer={
        <>
          {task && (
            <Button type="button" variant="ghost" icon="trash" className="mr-auto text-danger" onClick={remove}>
              {t('ui_delete')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            {t('ui_cancel')}
          </Button>
          <Button type="submit" variant="primary" loading={saving}>
            {t('ui_save')}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('task_title')} required error={titleError}>
          <Input
            value={form.title}
            onChange={(e) => set('title', e.target.value)}
            onBlur={() => titleError && form.title.trim() && setTitleError(null)}
            placeholder={t('task_title_placeholder')}
            enterKeyHint="done"
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('task_due')}>
            <DatePicker value={form.due} onValueChange={(v) => set('due', v)} />
          </Field>
          <Field label={t('task_project')}>
            <Select value={form.project_id} onChange={(e) => set('project_id', e.target.value)} options={projectOptions} />
          </Field>
        </div>

        {form.due && (
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('task_start_time')} hint={t('ui_optional')}>
              <TimeInput value={form.start_time} onValueChange={(v) => set('start_time', v)} />
            </Field>
            <Field label={t('task_end_time')} error={timeError}>
              <TimeInput value={form.end_time} onValueChange={(v) => set('end_time', v)} disabled={!form.start_time} />
            </Field>
          </div>
        )}
        {form.due && isGoogleCalendarConfigured() && (
          <Switch
            checked={form.google_sync && Boolean(form.start_time)}
            onCheckedChange={(v) => set('google_sync', v)}
            disabled={!form.start_time}
            label={t('gcal_sync_switch')}
            description={!form.start_time ? t('gcal_sync_task_hint') : googleStatus === 'connected' ? undefined : t('gcal_sync_off_hint')}
          />
        )}

        <Field label={t('task_priority')}>
          <SegmentedControl
            label={t('task_priority')}
            value={form.priority}
            onChange={(v) => set('priority', v)}
            options={TASK_PRIORITIES.map((p) => ({ value: p, label: t(TASK_PRIORITY_LABEL[p]) }))}
            fullWidth
          />
        </Field>

        <div className="grid gap-4 sm:grid-cols-2">
          {task && (
            <Field label={t('task_status')}>
              <Select
                value={form.status}
                onChange={(e) => set('status', e.target.value as TaskStatus)}
                options={TASK_STATUSES.map((s) => ({ value: s, label: t(TASK_STATUS_LABEL[s]) }))}
              />
            </Field>
          )}
          <Field label={t('task_goal')}>
            <Select value={form.life_goal_id} onChange={(e) => set('life_goal_id', e.target.value)} options={goalOptions} />
          </Field>
        </div>

        <details className="group rounded-md border border-border" open={hasDetails(initialState(task, defaults)) || undefined}>
          <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 text-sm font-medium text-fg">
            {t('task_more_details')}
            <Icon name="chevronDown" size={16} className="text-fg-muted transition-transform group-open:rotate-180" />
          </summary>
          <div className="space-y-4 border-t border-border p-3">
            <Field label={t('task_description')}>
              <Textarea value={form.description} onChange={(e) => set('description', e.target.value)} rows={3} />
            </Field>
            <Field label={t('task_dod')} hint={t('task_dod_hint')}>
              <Textarea value={form.definition_of_done} onChange={(e) => set('definition_of_done', e.target.value)} rows={2} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('task_expected_output')}>
                <Textarea value={form.expected_output} onChange={(e) => set('expected_output', e.target.value)} rows={2} />
              </Field>
              <Field label={t('task_actual_output')}>
                <Textarea value={form.actual_output} onChange={(e) => set('actual_output', e.target.value)} rows={2} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={t('task_estimate')}>
                <NumberInput value={form.estimated_minutes} onValueChange={(v) => set('estimated_minutes', v === null ? null : Math.round(v))} min={0} max={10000} unit={t('task_minutes_unit')} />
              </Field>
              <Field label={t('task_energy')}>
                <Select
                  value={form.energy_requirement}
                  onChange={(e) => set('energy_requirement', e.target.value)}
                  options={[{ value: '', label: t('ui_none') }, ...TASK_ENERGY.map((v) => ({ value: v, label: t(TASK_ENERGY_LABEL[v]) }))]}
                />
              </Field>
              <Field label={t('task_context')}>
                <Select
                  value={form.context}
                  onChange={(e) => set('context', e.target.value)}
                  options={[
                    { value: '', label: t('ui_none') },
                    ...TASK_CONTEXTS.map((v) => ({ value: v, label: t(TASK_CONTEXT_LABEL[v]) })),
                    ...(form.context && !(TASK_CONTEXTS as readonly string[]).includes(form.context) ? [{ value: form.context, label: form.context }] : []),
                  ]}
                />
              </Field>
              <Field label={t('task_kind')}>
                <Select
                  value={form.work_category}
                  onChange={(e) => set('work_category', e.target.value)}
                  options={[
                    { value: '', label: t('ui_none') },
                    ...TASK_KINDS.map((v) => ({ value: v, label: t(TASK_KIND_LABEL[v]) })),
                    ...(form.work_category && !(TASK_KINDS as readonly string[]).includes(form.work_category) ? [{ value: form.work_category, label: form.work_category }] : []),
                  ]}
                />
              </Field>
            </div>
          </div>
        </details>
      </div>
    </Sheet>
  );
}
