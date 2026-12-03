'use client';

// A career milestone: a role or result 1, 3 or 5 years ahead, with the
// skills, people and next steps it needs.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { useTable } from '@/lib/data/store';
import { lifeGoalsStore } from '@/lib/data/tables/lifeGoals';
import type { Json } from '@/lib/supabase/types';
import {
  roadmapStore, obj, text, horizonOf, milestoneStatusOf, HORIZONS, HORIZON_LABEL, MILESTONE_STATUSES, MILESTONE_STATUS_LABEL,
  type Horizon, type MilestoneStatus, type LifeRecord,
} from '@/lib/data/tables/career';

export function MilestoneSheet({ open, onClose, record, horizon: initialHorizon }: { open: boolean; onClose: () => void; record?: LifeRecord | null; horizon?: Horizon }) {
  const t = useT();
  const toast = useToast();
  const goals = useTable(lifeGoalsStore);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [horizon, setHorizon] = useState<Horizon>('1y');
  const [status, setStatus] = useState<MilestoneStatus>('plan');
  const [goal, setGoal] = useState('');
  const [skills, setSkills] = useState('');
  const [network, setNetwork] = useState('');
  const [steps, setSteps] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = record ? obj(record.data) : {};
    setTitle(record?.title ?? '');
    setDate(record?.date ?? '');
    setHorizon(record ? horizonOf(record) : initialHorizon ?? '1y');
    setStatus(record ? milestoneStatusOf(record) : 'plan');
    setGoal(text(d.goal));
    setSkills(text(d.skills));
    setNetwork(text(d.network));
    setSteps(text(d.steps));
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id]);

  // Career goals first, this year's priority marked.
  const goalOptions = goals.items
    .filter((g) => g.category === 'career' || g.id === goal)
    .sort((a, b) => Number(Boolean(b.priority_year)) - Number(Boolean(a.priority_year)) || a.title.localeCompare(b.title))
    .map((g) => ({ value: g.id, label: g.priority_year ? `★ ${g.title} (${g.priority_year})` : g.title }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    try {
      const data = { ...(record ? obj(record.data) : {}), horizon, status, goal, skills: skills.trim(), network: network.trim(), steps: steps.trim() } as Json;
      const values = { title: title.trim(), date: date || null, data };
      if (record) await roadmapStore.update(record.id, values);
      else await roadmapStore.add({ kind: 'career', ...values });
      toast.success(t('cr_milestone_saved'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={record ? t('cr_edit_milestone') : t('cr_add_milestone')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('cr_milestone')} required error={error}>
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} placeholder={t('cr_milestone_placeholder')} autoFocus={!record} />
        </Field>
        <SegmentedControl label={t('cr_horizon')} value={horizon} onChange={setHorizon} options={HORIZONS.map((h) => ({ value: h, label: t(HORIZON_LABEL[h]) }))} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('cr_status')}>
            <Select value={status} onChange={(e) => setStatus(e.target.value as MilestoneStatus)} options={MILESTONE_STATUSES.map((s) => ({ value: s, label: t(MILESTONE_STATUS_LABEL[s]) }))} />
          </Field>
          <Field label={t('cr_target_date')}>
            <DatePicker value={date} onValueChange={setDate} showToday={false} />
          </Field>
        </div>
        <Field label={t('cr_linked_goal')}>
          <Select value={goal} onChange={(e) => setGoal(e.target.value)} options={[{ value: '', label: t('ui_none') }, ...goalOptions]} />
        </Field>
        <Field label={t('cr_skills')}>
          <Textarea value={skills} onChange={(e) => setSkills(e.target.value)} rows={3} />
        </Field>
        <Field label={t('cr_network')}>
          <Input value={network} onChange={(e) => setNetwork(e.target.value)} />
        </Field>
        <Field label={t('cr_steps')} hint={t('cr_lines_hint')}>
          <Textarea value={steps} onChange={(e) => setSteps(e.target.value)} rows={3} />
        </Field>
      </div>
    </Sheet>
  );
}
