'use client';

import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  milestonesStore, milestoneData, type Milestone, type MilestoneStatus, MILESTONE_STATUSES, MILESTONE_STATUS_LABEL,
} from '@/lib/data/tables/projects';

interface MilestoneSheetProps {
  open: boolean;
  onClose: () => void;
  milestone?: Milestone | null;
  projectId: string;
}

export function MilestoneSheet({ open, onClose, milestone, projectId }: MilestoneSheetProps) {
  const t = useT();
  const actions = useTableActions(milestonesStore);
  const [title, setTitle] = useState('');
  const [date, setDate] = useState('');
  const [status, setStatus] = useState<MilestoneStatus>('plan');
  const [deliverable, setDeliverable] = useState('');
  const [steps, setSteps] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const data = milestone ? milestoneData(milestone) : {};
    setTitle(milestone?.title ?? '');
    setDate(milestone?.date ?? '');
    setStatus((MILESTONE_STATUSES as readonly string[]).includes(data.status ?? '') ? (data.status as MilestoneStatus) : 'plan');
    setDeliverable(data.deliverable ?? '');
    setSteps(data.steps ?? '');
    setTitleError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, milestone?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(t('ui_required'));
      return;
    }
    setSaving(true);
    // Keep any other fields the old app stored in data.
    const data = { ...(milestone ? milestoneData(milestone) : {}), project: projectId, status, deliverable: deliverable.trim(), steps: steps.trim() };
    const values = { title: title.trim(), date: date || null, data };
    const ok = milestone ? await actions.update(milestone.id, values) : Boolean(await actions.add({ ...values, kind: 'milestone' }));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={milestone ? t('ms_edit') : t('ms_add')}
      onSubmit={submit}
      footer={
        <>
          {milestone && (
            <Button
              type="button"
              variant="ghost"
              icon="trash"
              className="mr-auto text-danger"
              onClick={() => {
                actions.remove(milestone.id, t('ms_deleted', { title: milestone.title ?? '' }));
                onClose();
              }}
            >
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
        <Field label={t('ms_name')} required error={titleError}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('ms_name_placeholder')} />
        </Field>
        <Field label={t('ms_due')}>
          <DatePicker value={date} onValueChange={setDate} />
        </Field>
        <Field label={t('proj_status')}>
          <SegmentedControl
            label={t('proj_status')}
            value={status}
            onChange={setStatus}
            options={MILESTONE_STATUSES.map((s) => ({ value: s, label: t(MILESTONE_STATUS_LABEL[s]) }))}
            fullWidth
          />
        </Field>
        <Field label={t('ms_deliverable')}>
          <Textarea value={deliverable} onChange={(e) => setDeliverable(e.target.value)} rows={2} />
        </Field>
        <Field label={t('ms_steps')} hint={t('ms_steps_hint')}>
          <Textarea value={steps} onChange={(e) => setSteps(e.target.value)} rows={4} />
        </Field>
      </div>
    </Sheet>
  );
}
