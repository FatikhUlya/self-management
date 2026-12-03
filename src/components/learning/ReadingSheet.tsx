'use client';

// A reading note: one book, article, video, podcast or course. The minutes
// are also written once as a study session.
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { NumberInput } from '@/components/ui/NumberInput';
import { DatePicker } from '@/components/ui/DatePicker';
import { Select } from '@/components/ui/Select';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import type { Json } from '@/lib/supabase/types';
import {
  readingStore, learningSessionsStore, readingData, isSourceType, SOURCE_TYPES, SOURCE_LABEL, type LifeRecord,
} from '@/lib/data/tables/learning';

export function ReadingSheet({ open, onClose, record }: { open: boolean; onClose: () => void; record?: LifeRecord | null }) {
  const t = useT();
  const toast = useToast();
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(todayISO());
  const [source, setSource] = useState('book');
  const [author, setAuthor] = useState('');
  const [minutes, setMinutes] = useState<number | null>(null);
  const [ideas, setIdeas] = useState('');
  const [quotes, setQuotes] = useState('');
  const [apply, setApply] = useState('');
  const [link, setLink] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const d = record ? readingData(record) : {};
    setTitle(record?.title ?? '');
    setDate(record?.date ?? todayISO());
    setSource(typeof d.sourceType === 'string' && d.sourceType ? d.sourceType : 'book');
    setAuthor(String(d.author ?? ''));
    setMinutes(d.minutes == null || d.minutes === '' ? null : Number(d.minutes) || null);
    setIdeas(String(d.keyIdeas ?? ''));
    setQuotes(String(d.quotes ?? ''));
    setApply(String(d.apply ?? ''));
    setLink(String(d.link ?? ''));
    setError('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, record?.id]);

  const sourceOptions = SOURCE_TYPES.map((s) => ({ value: s as string, label: t(SOURCE_LABEL[s]) }));
  if (!isSourceType(source)) sourceOptions.push({ value: source, label: source });

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError(t('ui_required'));
      return;
    }
    setSaving(true);
    try {
      const old = record ? readingData(record) : {};
      const data: Record<string, unknown> = {
        ...old, sourceType: source, author: author.trim(), minutes: minutes ?? '', keyIdeas: ideas.trim(), quotes: quotes.trim(), apply: apply.trim(), link: link.trim(),
      };
      if (minutes && minutes > 0 && !old.sessionLogged) {
        await learningSessionsStore.add({
          date, topic: title.trim(), status: 'completed', minutes,
          resource: [isSourceType(source) ? t(SOURCE_LABEL[source]) : source, author.trim()].filter(Boolean).join(' · ') || null,
          link: link.trim() || null, notes: ideas.trim() || null,
        });
        data.sessionLogged = true;
      }
      const values = { title: title.trim(), date, data: data as Json };
      if (record) await readingStore.update(record.id, values);
      else await readingStore.add({ kind: 'reading', ...values });
      toast.success(t('ln_reading_saved'));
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
      title={record ? t('ln_edit_reading') : t('ln_add_reading')}
      description={t('ln_reading_hint')}
      onSubmit={submit}
      size="lg"
      footer={
        <>
          <Button type="button" variant="ghost" onClick={onClose}>{t('ui_cancel')}</Button>
          <Button type="submit" variant="primary" loading={saving}>{t('ui_save')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label={t('ln_reading_title')} required error={error}>
          <Input value={title} onChange={(e) => { setTitle(e.target.value); setError(''); }} autoFocus={!record} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={t('ln_source_type')}>
            <Select value={source} onChange={(e) => setSource(e.target.value)} options={sourceOptions} />
          </Field>
          <Field label={t('ui_date')}>
            <DatePicker value={date} onValueChange={setDate} />
          </Field>
          <Field label={t('ln_author')}>
            <Input value={author} onChange={(e) => setAuthor(e.target.value)} />
          </Field>
          <Field label={t('ln_time_spent')} hint={record && readingData(record).sessionLogged ? t('ln_session_already') : undefined}>
            <NumberInput value={minutes} onValueChange={setMinutes} min={0} max={1440} unit={t('hl_min')} />
          </Field>
        </div>
        <Field label={t('ln_key_ideas')}>
          <Textarea value={ideas} onChange={(e) => setIdeas(e.target.value)} rows={4} />
        </Field>
        <Field label={t('ln_quotes')}>
          <Textarea value={quotes} onChange={(e) => setQuotes(e.target.value)} rows={3} />
        </Field>
        <Field label={t('ln_apply')} hint={t('ln_apply_hint')}>
          <Textarea value={apply} onChange={(e) => setApply(e.target.value)} rows={3} />
        </Field>
        <Field label={t('ln_link')}>
          <Input inputMode="url" autoCapitalize="none" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
        </Field>
      </div>
    </Sheet>
  );
}
