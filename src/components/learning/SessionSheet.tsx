'use client';

// One study session: what, how long, from where, and optional Cornell notes.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { usePersistentState } from '@/lib/hooks/usePersistentState';
import { useTableActions } from '@/lib/data/useTableActions';
import { learningSessionsStore, statusOf, hasCornell, SESSION_STATUSES, SESSION_STATUS_LABEL, type LearningSession, type SessionStatus } from '@/lib/data/tables/learning';

interface SessionSheetProps {
  open: boolean;
  onClose: () => void;
  session?: LearningSession | null;
  /** Prefilled topic for a new session (today's scheduled topic). */
  topic?: string;
}

export function SessionSheet({ open, onClose, session, topic: initialTopic }: SessionSheetProps) {
  const t = useT();
  const toast = useToast();
  const actions = useTableActions(learningSessionsStore);
  const [lastStatus, setLastStatus] = usePersistentState<SessionStatus>('learning:status', 'completed', SESSION_STATUSES);
  const [topic, setTopic] = useState('');
  const [status, setStatus] = useState<SessionStatus>('completed');
  const [date, setDate] = useState(todayISO());
  const [minutes, setMinutes] = useState<number | null>(null);
  const [resource, setResource] = useState('');
  const [link, setLink] = useState('');
  const [notes, setNotes] = useState('');
  const [cornell, setCornell] = useState(false);
  const [cues, setCues] = useState('');
  const [main, setMain] = useState('');
  const [summary, setSummary] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const s = session;
    setTopic(s?.topic ?? initialTopic ?? '');
    setStatus(s ? statusOf(s) : lastStatus);
    setDate(s?.date ?? todayISO());
    setMinutes(s ? s.minutes ?? null : 30);
    setResource(s?.resource ?? '');
    setLink(s?.link ?? '');
    setNotes(s?.notes ?? '');
    setCornell(s ? hasCornell(s) : false);
    setCues(s?.notes_cues ?? '');
    setMain(s?.notes_notes ?? '');
    setSummary(s?.notes_summary ?? '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, session?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!topic.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    const values = {
      topic: topic.trim(), status, date, minutes: minutes ?? 0, resource: resource.trim() || null, link: link.trim() || null, notes: notes.trim() || null,
      notes_cues: cues.trim() || null, notes_notes: main.trim() || null, notes_summary: summary.trim() || null,
    };
    const ok = session ? await actions.update(session.id, values) : Boolean(await actions.add(values));
    setSaving(false);
    if (!ok) return;
    setLastStatus(status);
    if (!session) toast.success(t('ln_session_saved'));
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={session ? t('ln_edit_session') : t('ln_add_session')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('ln_topic')} required error={error}>
          <Input value={topic} onChange={(e) => { setTopic(e.target.value); setError(''); }} placeholder={t('ln_topic_placeholder')} autoFocus={!session} />
        </Field>
        <SegmentedControl label={t('ln_status')} value={status} onChange={setStatus} options={SESSION_STATUSES.map((s) => ({ value: s, label: t(SESSION_STATUS_LABEL[s]) }))} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('ln_minutes')}>
            <NumberInput value={minutes} onValueChange={setMinutes} min={0} max={1440} unit={t('hl_min')} />
          </Field>
          <Field label={t('ui_date')}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
        </div>
        <Field label={t('ln_resource')}>
          <Input value={resource} onChange={(e) => setResource(e.target.value)} placeholder={t('ln_resource_placeholder')} />
        </Field>
        <Field label={t('ln_link')}>
          <Input inputMode="url" autoCapitalize="none" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
        </Field>
        <Field label={t('ui_notes')}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </Field>

        {cornell ? (
          <fieldset className="space-y-3 rounded-lg border border-border p-3">
            <legend className="px-1 text-sm font-medium text-fg">{t('ln_cornell')}</legend>
            <p className="text-caption text-fg-muted">{t('ln_cornell_hint')}</p>
            <Field label={t('ln_cues')}>
              <Textarea value={cues} onChange={(e) => setCues(e.target.value)} rows={3} />
            </Field>
            <Field label={t('ln_main_notes')}>
              <Textarea value={main} onChange={(e) => setMain(e.target.value)} rows={5} />
            </Field>
            <Field label={t('ln_summary')}>
              <Textarea value={summary} onChange={(e) => setSummary(e.target.value)} rows={3} />
            </Field>
          </fieldset>
        ) : (
          <Button type="button" variant="ghost" icon="fileText" onClick={() => setCornell(true)}>{t('ln_add_cornell')}</Button>
        )}
      </div>
    </Sheet>
  );
}
