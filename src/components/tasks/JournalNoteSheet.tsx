'use client';

// An Inbox note goes into the journal: pick the day, check the text, save.
// The text is added below what that day already says.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Textarea } from '@/components/ui/Input';
import { DatePicker } from '@/components/ui/DatePicker';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO, toISODate } from '@/lib/date';
import { useTable } from '@/lib/data/store';
import { addToReflection, journalOn, journalsStore, type Journal } from '@/lib/data/tables/journals';
import type { Note } from '@/lib/data/tables/inbox';

interface JournalNoteSheetProps {
  open: boolean;
  onClose: () => void;
  note: Note | null;
  /** `before` is that day's entry as it was, null when there was none. */
  onSaved: (entry: Journal, before: Journal | null) => void;
}

export function JournalNoteSheet({ open, onClose, note, onSaved }: JournalNoteSheetProps) {
  const t = useT();
  const toast = useToast();
  const journals = useTable(journalsStore);
  const today = todayISO();
  const [date, setDate] = useState(today);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !note) return;
    setDate(note.created_at ? toISODate(new Date(note.created_at)) : todayISO());
    setText([note.title, note.notes].filter(Boolean).join('\n'));
    setError(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, note?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    try {
      const before = journalOn(journalsStore.getSnapshot().items, date);
      onSaved(await addToReflection(date, text), before);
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
      title={t('inbox_journal_title')}
      onSubmit={submit}
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving} disabled={journals.status !== 'ready'}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('ui_date')} hint={t('inbox_journal_hint')}>
          <DatePicker value={date} max={today} onValueChange={(d) => d && setDate(d > today ? today : d)} />
        </Field>
        <Field label={t('jr_main')} required error={error}>
          <Textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} />
        </Field>
      </div>
    </Sheet>
  );
}
