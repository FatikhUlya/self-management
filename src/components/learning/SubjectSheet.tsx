'use client';

// A learning path: a name and what it is for.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import { subjectsStore, type Subject } from '@/lib/data/tables/learning';

export function SubjectSheet({ open, onClose, subject, onCreated }: { open: boolean; onClose: () => void; subject?: Subject | null; onCreated?: (s: Subject) => void }) {
  const t = useT();
  const actions = useTableActions(subjectsStore);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(subject?.title ?? '');
    setDescription(subject?.description ?? '');
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, subject?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    const values = { title: title.trim(), description: description.trim() || null };
    if (subject) {
      const ok = await actions.update(subject.id, values);
      setSaving(false);
      if (ok) onClose();
      return;
    }
    const created = await actions.add(values);
    setSaving(false);
    if (!created) return;
    onClose();
    onCreated?.(created);
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={subject ? t('ln_edit_path') : t('ln_add_path')}
      onSubmit={submit}
      size="sm"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('ln_path_title')} required error={error}>
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} placeholder={t('ln_path_title_placeholder')} autoFocus />
        </Field>
        <Field label={t('ln_path_description')}>
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} />
        </Field>
      </div>
    </Sheet>
  );
}
