// Calendar events (table next_day_plans, kind "event").
import { z } from 'zod';
import { createTableStore, type Item } from '../store';

export type CalendarEvent = Item<'next_day_plans'>;

export const eventSchema = z
  .object({
    title: z.string().trim().min(1, 'ui_required'),
    date: z.string().min(1, 'ui_required'),
    end_date: z.string().nullish(),
    all_day: z.boolean().nullish(),
    start_time: z.string().nullish(),
    end_time: z.string().nullish(),
  })
  .refine((e) => e.all_day || Boolean(e.start_time), { message: 'event_time_required', path: ['start_time'] })
  .refine((e) => !e.end_date || e.end_date >= e.date, { message: 'event_end_before_start', path: ['end_date'] })
  .refine((e) => e.all_day || !e.start_time || !e.end_time || (e.end_date && e.end_date > e.date) || e.end_time > e.start_time, {
    message: 'event_end_before_start',
    path: ['end_time'],
  });

export const eventsStore = createTableStore('next_day_plans', {
  filter: { kind: 'event' },
  orderBy: { column: 'date' },
  validate: (e) => {
    eventSchema.parse(e);
  },
});

/** Does the event fall on this day (multi-day events included)? */
export function eventOn(e: CalendarEvent, day: string): boolean {
  return e.date <= day && (e.end_date ?? e.date) >= day;
}
