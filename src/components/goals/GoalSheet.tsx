'use client';

// Add and edit a goal: what, which area, why, how success is measured.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  lifeGoalsStore, categoryOf, statusOf, GOAL_CATEGORIES, GOAL_CATEGORY_LABEL, GOAL_STATUSES, GOAL_STATUS_LABEL,
  type GoalCategory, type GoalStatus, type LifeGoal,
} from '@/lib/data/tables/lifeGoals';

interface GoalSheetProps {
  open: boolean;
  onClose: () => void;
  goal?: LifeGoal | null;
  /** Area for a new goal. */
  category?: GoalCategory;
  initialTitle?: string;
  onSaved?: (goal: LifeGoal) => void;
  onDelete?: (goal: LifeGoal) => void;
}

export function GoalSheet({ open, onClose, goal, category, initialTitle, onSaved, onDelete }: GoalSheetProps) {
  const t = useT();
  const actions = useTableActions(lifeGoalsStore);
  const [title, setTitle] = useState('');
  const [cat, setCat] = useState<GoalCategory>('finance');
  const [status, setStatus] = useState<GoalStatus>('idea');
  const [why, setWhy] = useState('');
  const [success, setSuccess] = useState('');
  const [unit, setUnit] = useState('');
  const [start, setStart] = useState<number | null>(null);
  const [current, setCurrent] = useState<number | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [targetDate, setTargetDate] = useState('');
  const [notes, setNotes] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(goal?.title ?? initialTitle ?? '');
    setCat(goal ? categoryOf(goal) : category ?? 'finance');
    setStatus(goal ? statusOf(goal) : 'idea');
    setWhy(goal?.why ?? '');
    setSuccess(goal?.success_metric ?? '');
    setUnit(goal?.metric_unit ?? '');
    setStart(goal?.metric_start ?? null);
    setCurrent(goal?.metric_current ?? null);
    setTarget(goal?.metric_target ?? null);
    setTargetDate(goal?.target_date ?? '');
    setNotes(goal?.notes ?? '');
    setTitleError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, goal?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(t('ui_required'));
      return;
    }
    setSaving(true);
    const values = {
      title: title.trim(),
      category: cat,
      status,
      why: why.trim() || null,
      success_metric: success.trim() || null,
      metric_unit: unit.trim() || null,
      metric_start: start,
      metric_current: current,
      metric_target: target,
      target_date: targetDate || null,
      notes: notes.trim() || null,
    };
    // Moving a priority to another area would break "one per area": it goes back to the library.
    const movedArea = goal && goal.priority_year && categoryOf(goal) !== cat;
    if (goal) {
      const patch = movedArea ? { ...values, priority_year: null } : values;
      const ok = await actions.update(goal.id, patch);
      setSaving(false);
      if (ok) {
        onSaved?.({ ...goal, ...patch });
        onClose();
      }
    } else {
      const saved = await actions.add(values);
      setSaving(false);
      if (saved) {
        onSaved?.(saved);
        onClose();
      }
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={goal ? t('goal_edit') : t('goal_add')}
      onSubmit={submit}
      footer={
        <>
          {goal && onDelete && (
            <Button type="button" variant="ghost" icon="trash" className="mr-auto text-danger" onClick={() => { onClose(); onDelete(goal); }}>
              {t('ui_delete')}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('goal_title')} required error={titleError}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('goal_title_placeholder')} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('goal_category')} hint={goal?.priority_year && categoryOf(goal) !== cat ? t('goal_area_change_hint') : undefined}>
            <Select value={cat} onChange={(e) => setCat(e.target.value as GoalCategory)} options={GOAL_CATEGORIES.map((c) => ({ value: c, label: t(GOAL_CATEGORY_LABEL[c]) }))} />
          </Field>
          <Field label={t('goal_status')}>
            <Select value={status} onChange={(e) => setStatus(e.target.value as GoalStatus)} options={GOAL_STATUSES.map((s) => ({ value: s, label: t(GOAL_STATUS_LABEL[s]) }))} />
          </Field>
        </div>
        <Field label={t('goal_why')}>
          <Textarea value={why} onChange={(e) => setWhy(e.target.value)} rows={2} />
        </Field>
        <Field label={t('goal_success')}>
          <Input value={success} onChange={(e) => setSuccess(e.target.value)} placeholder={t('goal_success_placeholder')} />
        </Field>
        <details className="rounded-md border border-border" open={target !== null || undefined}>
          <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-fg">{t('goal_metric')}</summary>
          <div className="space-y-4 border-t border-border p-3">
            <p className="text-sm text-fg-muted">{t('goal_metric_hint')}</p>
            <Field label={t('goal_metric_unit')}>
              <Input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder={t('goal_metric_unit_placeholder')} />
            </Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label={t('goal_metric_start')}>
                <NumberInput value={start} onValueChange={setStart} decimal />
              </Field>
              <Field label={t('goal_metric_current')}>
                <NumberInput value={current} onValueChange={setCurrent} decimal />
              </Field>
              <Field label={t('goal_metric_target')}>
                <NumberInput value={target} onValueChange={setTarget} decimal />
              </Field>
            </div>
          </div>
        </details>
        <Field label={t('goal_target_date')} hint={t('ui_optional')}>
          <DatePicker value={targetDate} onValueChange={setTargetDate} showToday={false} />
        </Field>
        <Field label={t('goal_notes')} hint={t('ui_optional')}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </Field>
      </div>
    </Sheet>
  );
}
