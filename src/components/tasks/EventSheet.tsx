'use client';

// Add and edit a calendar event (timed or all-day, one or more days).
import { useEffect, useState } from 'react';
import { Sheet } from '@/components/ui/Sheet';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Input, Textarea } from '@/components/ui/Input';
import { DatePicker, TimeInput } from '@/components/ui/DatePicker';
import { Switch } from '@/components/ui/Checkbox';
import { useT } from '@/lib/i18n/context';
import { todayISO } from '@/lib/date';
import { useTableActions } from '@/lib/data/useTableActions';
import { eventsStore, eventSchema, type CalendarEvent } from '@/lib/data/tables/events';
import type { TranslationKey } from '@/lib/i18n/id';
import { isGoogleCalendarConfigured } from '@/lib/google/calendar';
import { useGoogleStatus } from '@/lib/google/useGoogle';

interface EventSheetProps {
  open: boolean;
  onClose: () => void;
  event?: CalendarEvent | null;
  /** Day for a new event. */
  date?: string;
}

/** The next full hour, "HH:00". */
function nextHour(): string {
  const h = Math.min(new Date().getHours() + 1, 23);
  return `${String(h).padStart(2, '0')}:00`;
}
/** One hour later, or empty when that would pass midnight (end time is optional). */
function plusHour(time: string): string {
  const [h, m] = time.split(':').map(Number);
  return h >= 23 ? '' : `${String(h + 1).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function EventSheet({ open, onClose, event, date }: EventSheetProps) {
  const t = useT();
  const actions = useTableActions(eventsStore);
  const [title, setTitle] = useState('');
  const [allDay, setAllDay] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [notes, setNotes] = useState('');
  const [googleSync, setGoogleSync] = useState(false);
  const googleStatus = useGoogleStatus();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    const s = event?.start_time?.slice(0, 5) ?? nextHour();
    setTitle(event?.title ?? '');
    setAllDay(Boolean(event?.all_day));
    setStart(event?.date ?? date ?? todayISO());
    setEnd(event?.end_date ?? '');
    setStartTime(s);
    setEndTime(event ? event.end_time?.slice(0, 5) ?? '' : plusHour(s));
    setNotes(event?.notes ?? '');
    setGoogleSync(Boolean(event?.google_sync));
    setErrors({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, event?.id]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const values = {
      title: title.trim(),
      date: start,
      end_date: end && end !== start ? end : null,
      all_day: allDay,
      start_time: allDay ? null : startTime || null,
      end_time: allDay ? null : endTime || null,
      notes: notes.trim() || null,
      google_sync: googleSync,
    };
    const check = eventSchema.safeParse(values);
    if (!check.success) {
      const next: Record<string, string> = {};
      for (const issue of check.error.issues) next[String(issue.path[0])] ??= t(issue.message as TranslationKey);
      setErrors(next);
      return;
    }
    setErrors({});
    setSaving(true);
    const ok = event
      ? await actions.update(event.id, values)
      : Boolean(await actions.add({ ...values, kind: 'event', status: 'scheduled', priority: 'Medium' }));
    setSaving(false);
    if (ok) onClose();
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={event ? t('event_edit') : t('event_add')}
      onSubmit={submit}
      footer={
        <>
          {event && (
            <Button
              type="button"
              variant="ghost"
              icon="trash"
              className="mr-auto text-danger"
              onClick={() => {
                actions.remove(event.id, t('event_deleted', { title: event.title }));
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
        <Field label={t('event_title')} required error={errors.title}>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t('event_title_placeholder')} />
        </Field>
        <Switch checked={allDay} onCheckedChange={setAllDay} label={t('event_all_day')} />
        <div className="grid grid-cols-2 gap-4">
          <Field label={t('event_date')} required error={errors.date}>
            <DatePicker value={start} onValueChange={setStart} />
          </Field>
          <Field label={t('event_end_date')} hint={t('event_end_date_hint')} error={errors.end_date}>
            <DatePicker value={end} onValueChange={setEnd} showToday={false} />
          </Field>
        </div>
        {!allDay && (
          <div className="grid grid-cols-2 gap-4">
            <Field label={t('event_start_time')} required error={errors.start_time}>
              <TimeInput value={startTime} onValueChange={setStartTime} />
            </Field>
            <Field label={t('event_end_time')} error={errors.end_time}>
              <TimeInput value={endTime} onValueChange={setEndTime} />
            </Field>
          </div>
        )}
        <Field label={t('event_notes')} hint={t('ui_optional')}>
          <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
        </Field>
        {isGoogleCalendarConfigured() && (
          <Switch
            checked={googleSync}
            onCheckedChange={setGoogleSync}
            label={t('gcal_sync_switch')}
            description={googleStatus === 'connected' ? undefined : t('gcal_sync_off_hint')}
          />
        )}
      </div>
    </Sheet>
  );
}
