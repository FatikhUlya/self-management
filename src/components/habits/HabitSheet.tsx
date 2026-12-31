'use client';

// Add and edit a habit: name, how often, area, linked goal.
import { useEffect, useMemo, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { NumberInput } from '@/components/ui/NumberInput';
import { areaLabel } from '@/lib/areas';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { useTableActions } from '@/lib/data/useTableActions';
import { habitsStore, frequencyOf, targetOf, type Habit, type HabitFrequency } from '@/lib/data/tables/habits';
import { PROJECT_AREAS } from '@/lib/data/tables/projects';
import { lifeGoalsStore, linkableGoals } from '@/lib/data/tables/lifeGoals';

interface HabitSheetProps {
  open: boolean;
  onClose: () => void;
  habit?: Habit | null;
  onArchive?: (habit: Habit, archived: boolean) => void;
  onDelete?: (habit: Habit) => void;
}

export function HabitSheet({ open, onClose, habit, onArchive, onDelete }: HabitSheetProps) {
  const t = useT();
  const actions = useTableActions(habitsStore);
  const goals = useTable(lifeGoalsStore).items;
  const [name, setName] = useState('');
  const [frequency, setFrequency] = useState<HabitFrequency>('daily');
  const [target, setTarget] = useState<number | null>(3);
  const [area, setArea] = useState('');
  const [goalId, setGoalId] = useState('');
  const [errors, setErrors] = useState<{ name?: string; target?: string }>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setName(habit?.name ?? '');
    setFrequency(habit ? frequencyOf(habit) : 'daily');
    setTarget(habit && frequencyOf(habit) === 'weekly' ? targetOf(habit) : 3);
    setArea(habit?.area ?? '');
    setGoalId(habit?.life_goal_id ?? '');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, habit?.id]);

  const areaOptions = useMemo(() => {
    const known = PROJECT_AREAS.map((a) => ({ value: a, label: areaLabel(a, t) }));
    const custom = area && !(PROJECT_AREAS as readonly string[]).includes(area) ? [{ value: area, label: area }] : [];
    return [{ value: '', label: t('ui_none') }, ...known, ...custom];
  }, [area, t]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const next: typeof errors = {};
    if (!name.trim()) next.name = t('ui_required');
    if (frequency === 'weekly' && (!target || target < 1 || target > 7)) next.target = t('hab_target_range');
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    const values = {
      name: name.trim(),
      frequency,
      target_per_week: frequency === 'daily' ? 7 : target!,
      area: area || null,
      life_goal_id: goalId || null,
    };
    const ok = habit ? await actions.update(habit.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={habit ? t('hab_edit') : t('hab_add')}
      onSubmit={submit}
      footer={
        <>
          {habit && onDelete && (
            <Button type="button" variant="ghost" icon="trash" className="mr-auto text-danger" onClick={() => { onClose(); onDelete(habit); }}>
              {t('ui_delete')}
            </Button>
          )}
          {habit && onArchive && (
            <Button type="button" variant="ghost" onClick={() => { onClose(); onArchive(habit, !habit.archived_at); }}>
              {habit.archived_at ? t('hab_restore') : t('hab_archive')}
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
        <Field label={t('hab_name')} required error={errors.name}>
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t('hab_name_placeholder')} />
        </Field>
        <Field label={t('hab_frequency')}>
          <SegmentedControl
            fullWidth
            label={t('hab_frequency')}
            value={frequency}
            onChange={setFrequency}
            options={[
              { value: 'daily', label: t('hab_freq_daily') },
              { value: 'weekly', label: t('hab_freq_weekly') },
            ]}
          />
        </Field>
        {frequency === 'weekly' && (
          <Field label={t('hab_target')} hint={t('hab_target_hint')} error={errors.target}>
            <NumberInput value={target} onValueChange={setTarget} min={1} max={7} unit={t('hab_times_per_week')} />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('hab_area')}>
            <Select value={area} onChange={(e) => setArea(e.target.value)} options={areaOptions} />
          </Field>
          <Field label={t('task_goal')}>
            <Select
              value={goalId}
              onChange={(e) => setGoalId(e.target.value)}
              options={[
                { value: '', label: t('task_no_goal') },
                ...linkableGoals(goals).concat(goals.filter((g) => g.id === goalId && g.status === 'dropped')).map((g) => ({ value: g.id, label: g.title })),
              ]}
            />
          </Field>
        </div>
      </div>
    </Sheet>
  );
}
