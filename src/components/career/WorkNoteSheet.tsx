'use client';

// One work note: a site visit, a case study or a meeting. The fields follow the kind.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { PhotoField } from '@/components/ui/PhotoField';
import { useToast } from '@/components/ui/Toast';
import { cn } from '@/lib/utils';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { projectsStore } from '@/lib/data/tables/projects';
import type { Json } from '@/lib/supabase/types';
import {
  NOTE_STORE, NOTE_KINDS, NOTE_KIND_LABEL, NOTE_FIELDS, NOTE_TITLE_LABEL, NOTE_DATE_LABEL, obj, text, isNoteKind, type NoteKind, type LifeRecord,
} from '@/lib/data/tables/career';

interface WorkNoteSheetProps {
  open: boolean;
  onClose: () => void;
  record?: LifeRecord | null;
  /** Kind of a new note. */
  kind?: NoteKind;
}

export function WorkNoteSheet({ open, onClose, record, kind: initialKind }: WorkNoteSheetProps) {
  const t = useT();
  const toast = useToast();
  const projects = useTable(projectsStore);
  const [kind, setKind] = useState<NoteKind>('meeting');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayISO());
  const [values, setValues] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const k = record && isNoteKind(record.kind) ? record.kind : initialKind ?? 'meeting';
    const d = record ? obj(record.data) : {};
    setKind(k);
    setTitle(record?.title ?? '');
    setDate(record?.date ?? todayISO());
    setValues(Object.fromEntries(NOTE_FIELDS[k].map((f) => [f.key, text(d[f.key])])));
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id]);

  const set = (key: string, v: string) => setValues((s) => ({ ...s, [key]: v }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    try {
      const fields = Object.fromEntries(NOTE_FIELDS[kind].map((f) => [f.key, (values[f.key] ?? '').trim()]));
      // Fields this form does not show are kept as they were.
      const data = { ...(record ? obj(record.data) : {}), ...fields } as Json;
      const row = { title: title.trim(), date: date || null, data };
      if (record) await NOTE_STORE[kind].update(record.id, row);
      else await NOTE_STORE[kind].add({ kind, ...row });
      toast.success(t('cr_note_saved'));
      onClose();
    } catch {
      toast.error(t('ui_save_failed'));
    } finally {
      setSaving(false);
    }
  };

  const projectOptions = (current: string) => {
    const list = projects.items.map((p) => ({ value: p.id, label: p.name }));
    if (current && !list.some((o) => o.value === current)) list.push({ value: current, label: t('cr_unknown_project') });
    return [{ value: '', label: t('ui_none') }, ...list];
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={record ? t('cr_edit_note') : t('cr_add_note')}
      onSubmit={submit}
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={busy}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        {!record && (
          <SegmentedControl
            label={t('cr_note_kind')}
            value={kind}
            onChange={(k) => {
              setKind(k);
              setValues((v) => ({ ...Object.fromEntries(NOTE_FIELDS[k].map((f) => [f.key, ''])), ...v }));
            }}
            options={NOTE_KINDS.map((k) => ({ value: k, label: t(NOTE_KIND_LABEL[k]) }))}
          />
        )}
        <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <Field label={t(NOTE_TITLE_LABEL[kind])} required error={error}>
            <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} autoFocus={!record} />
          </Field>
          <Field label={t(NOTE_DATE_LABEL[kind])}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          {NOTE_FIELDS[kind].map((f) => {
            const v = values[f.key] ?? '';
            const span = cn(!f.half && 'col-span-2');
            if (f.type === 'photo') return <div key={f.key} className="col-span-2"><PhotoField label={t(f.label)} value={v} onChange={(x) => set(f.key, x)} onBusy={setBusy} /></div>;
            return (
              <Field key={f.key} label={t(f.label)} className={span} hint={f.type === 'lines' ? t('cr_lines_hint') : undefined}>
                {f.type === 'project' ? (
                  <Select value={v} onChange={(e) => set(f.key, e.target.value)} options={projectOptions(v)} />
                ) : f.type === 'select' ? (
                  <Select
                    value={v}
                    onChange={(e) => set(f.key, e.target.value)}
                    options={[{ value: '', label: t('ui_select_placeholder') }, ...(f.options ?? []).map((o) => ({ value: o.id, label: t(o.label) })), ...(v && !f.options?.some((o) => o.id === v) ? [{ value: v, label: v }] : [])]}
                  />
                ) : f.type === 'textarea' || f.type === 'lines' ? (
                  <Textarea value={v} onChange={(e) => set(f.key, e.target.value)} rows={3} />
                ) : (
                  <Input value={v} onChange={(e) => set(f.key, e.target.value)} {...(f.type === 'url' ? { inputMode: 'url' as const, autoCapitalize: 'none', placeholder: 'https://' } : {})} />
                )}
              </Field>
            );
          })}
        </div>
      </div>
    </Sheet>
  );
}
