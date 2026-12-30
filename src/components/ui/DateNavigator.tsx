'use client';

import { cn } from '@/lib/utils';
import { addDays, formatDate, todayISO, type ISODate } from '@/lib/date';
import { useI18n } from '@/lib/i18n/context';
import { IconButton } from './IconButton';

export interface DateNavigatorProps {
  value: ISODate;
  onChange: (date: ISODate) => void;
  className?: string;
}

/** ‹ date › for day-based pages. Marks clearly when the date is not today. */
export function DateNavigator({ value, onChange, className }: DateNavigatorProps) {
  const { t, locale } = useI18n();
  const today = todayISO();
  const isToday = value === today;
  return (
    <div className={cn('flex items-center gap-1', className)}>
      <IconButton icon="chevronLeft" label={t('ui_prev')} onClick={() => onChange(addDays(value, -1))} />
      <label className="relative">
        <span className="sr-only">{t('date')}</span>
        <input
          type="date"
          value={value}
          onChange={(e) => e.target.value && onChange(e.target.value)}
          className="absolute inset-0 opacity-0 cursor-pointer"
        />
        <span
          aria-hidden="true"
          className={cn(
            'inline-flex h-10 items-center rounded-md px-3 text-sm font-medium tabular-nums coarse:min-h-11',
            isToday ? 'text-fg' : 'bg-warning-soft text-warning',
          )}
        >
          {isToday ? `${t('ui_today')}, ${formatDate(value, locale, 'dayMonth')}` : formatDate(value, locale, 'short')}
        </span>
      </label>
      <IconButton icon="chevronRight" label={t('ui_next')} onClick={() => onChange(addDays(value, 1))} />
      {!isToday && (
        <button
          type="button"
          onClick={() => onChange(today)}
          className="h-10 rounded-md px-3 text-sm font-medium text-primary-text hover:bg-primary-soft coarse:min-h-11"
        >
          {t('ui_today')}
        </button>
      )}
    </div>
  );
}
