'use client';

// Inbox note: a title and, if needed, a few lines. Quick add opens this too.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { useT } from '@/lib/i18n/context';
import { useTableActions } from '@/lib/data/useTableActions';
import { notesStore, type Note } from '@/lib/data/tables/inbox';

interface NoteSheetProps {
  open: boolean;
  onClose: () => void;
  note?: Note | null;
  /** Prefilled for a new one. */
  initialTitle?: string;
  /** Processing: the note is checked before it is kept, so there is no delete here. */
  keep?: boolean;
  onSaved?: () => void;
}

export function NoteSheet({ open, onClose, note, initialTitle, keep, onSaved }: NoteSheetProps) {
  const t = useT();
  const actions = useTableActions(notesStore);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [titleError, setTitleError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTitle(note?.title ?? initialTitle ?? '');
    setBody(note?.notes ?? '');
    setTitleError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, note?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError(t('ui_required'));
      return;
    }
    setSaving(true);
    const values = { title: title.trim(), notes: body.trim() || null };
    const ok = note ? await actions.update(note.id, values) : Boolean(await actions.add({ ...values, status: 'active' }));
    setSaving(false);
    if (!ok) return;
    onSaved?.();
    onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={keep ? t('inbox_as_note') : note ? t('inbox_edit') : t('inbox_add')}
      onSubmit={submit}
      footer={
        <>
          {note && !keep && (
            <Button
              type="button"
              variant="ghost"
              icon="trash"
              className="mr-auto text-danger"
              onClick={() => {
                actions.remove(note.id, t('inbox_deleted'));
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
        <Field label={t('inbox_note_title')} required error={titleError}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('inbox_placeholder')} />
        </Field>
        <Field label={t('inbox_note_body')} hint={t('ui_optional')}>
          <Textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4} />
        </Field>
      </div>
    </Sheet>
  );
}
