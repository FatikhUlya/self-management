'use client';

// One job application: where, which role, which stage, what next.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { useTableActions } from '@/lib/data/useTableActions';
import {
  applicationsStore, stageOf, priorityOf, STAGES, STAGE_LABEL, PRIORITIES, PRIORITY_LABEL, type Application, type Stage, type Priority,
} from '@/lib/data/tables/career';

interface ApplicationSheetProps {
  open: boolean;
  onClose: () => void;
  application?: Application | null;
  /** Stage for a new application. */
  stage?: Stage;
}

export function ApplicationSheet({ open, onClose, application, stage: initialStage }: ApplicationSheetProps) {
  const t = useT();
  const toast = useToast();
  const actions = useTableActions(applicationsStore);
  const [company, setCompany] = useState('');
  const [role, setRole] = useState('');
  const [stage, setStage] = useState<Stage>('wishlist');
  const [priority, setPriority] = useState<Priority>('Medium');
  const [deadline, setDeadline] = useState('');
  const [applied, setApplied] = useState('');
  const [source, setSource] = useState('');
  const [link, setLink] = useState('');
  const [next, setNext] = useState('');
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const a = application;
    setCompany(a?.company ?? '');
    setRole(a?.role ?? '');
    setStage(a ? stageOf(a) : initialStage ?? 'wishlist');
    setPriority(a ? priorityOf(a) : 'Medium');
    setDeadline(a?.deadline ?? '');
    setApplied(a?.applied_date ?? '');
    setSource(a?.source ?? '');
    setLink(a?.link ?? '');
    setNext(a?.next_action ?? '');
    setNotes(a?.notes ?? '');
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, application?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err: Record<string, string> = {};
    if (!company.trim()) err.company = t('ui_required');
    if (!role.trim()) err.role = t('ui_required');
    setErrors(err);
    if (Object.keys(err).length) return;
    setSaving(true);
    const values = {
      company: company.trim(), role: role.trim(), status: stage, priority,
      deadline: deadline || null,
      // Past the wishlist an application has a sent date: today unless given.
      applied_date: stage === 'wishlist' ? applied || null : applied || todayISO(),
      source: source.trim() || null, link: link.trim() || null, next_action: next.trim() || null, notes: notes.trim() || null,
    };
    const ok = application ? await actions.update(application.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (!ok) return;
    if (!application) toast.success(t('cr_app_saved'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={application ? t('cr_edit_app') : t('cr_add_app')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('cr_company')} required error={errors.company}>
            <Input value={company} onChange={(e) => setCompany(e.target.value)} autoFocus={!application} />
          </Field>
          <Field label={t('cr_role')} required error={errors.role}>
            <Input value={role} onChange={(e) => setRole(e.target.value)} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('cr_stage')}>
            <Select value={stage} onChange={(e) => setStage(e.target.value as Stage)} options={STAGES.map((s) => ({ value: s, label: t(STAGE_LABEL[s]) }))} />
          </Field>
          <Field label={t('cr_priority')}>
            <Select value={priority} onChange={(e) => setPriority(e.target.value as Priority)} options={PRIORITIES.map((p) => ({ value: p, label: t(PRIORITY_LABEL[p]) }))} />
          </Field>
          <Field label={t('cr_deadline')}>
            <DatePicker value={deadline} onValueChange={setDeadline} />
          </Field>
          <Field label={t('cr_applied_date')} hint={stage !== 'wishlist' && !applied ? t('cr_applied_today_hint') : undefined}>
            <DatePicker value={applied} onValueChange={setApplied} />
          </Field>
        </div>
        <Field label={t('cr_next_action')}>
          <Input value={next} onChange={(e) => setNext(e.target.value)} placeholder={t('cr_next_action_placeholder')} />
        </Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('cr_source')}>
            <Input value={source} onChange={(e) => setSource(e.target.value)} placeholder={t('cr_source_placeholder')} />
          </Field>
          <Field label={t('cr_link')}>
            <Input inputMode="url" autoCapitalize="none" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
          </Field>
        </div>
        <Field label={t('ui_notes')}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </Field>
      </div>
    </Sheet>
  );
}
