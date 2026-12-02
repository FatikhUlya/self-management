'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { todayISO } from '@/lib/date';
import { useT } from '@/lib/i18n/context';
import { controlClass, useField } from './Field';

export interface DatePickerProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  /** "YYYY-MM-DD" or "" when empty. Forms should start it at todayISO(). */
  value: string;
  onValueChange: (value: string) => void;
  /** Shows the "Today" shortcut. */
  showToday?: boolean;
}

/** Native date field (system picker on phones) with a "Today" shortcut. */
export const DatePicker = React.forwardRef<HTMLInputElement, DatePickerProps>(function DatePicker(
  { value, onValueChange, showToday = true, className, ...props },
  ref,
) {
  const t = useT();
  const { invalid, ...field } = useField(props);
  const today = todayISO();
  return (
    <div className={cn('flex gap-2 min-w-0', className)}>
      <input
        ref={ref}
        type="date"
        value={value}
        onChange={(e) => onValueChange(e.target.value)}
        className={controlClass(invalid, 'appearance-none')}
        {...props}
        {...field}
      />
      {showToday && value !== today && (
        <button
          type="button"
          onClick={() => onValueChange(today)}
          className="shrink-0 h-11 px-3 rounded-md text-sm font-medium text-primary-text hover:bg-primary-soft"
        >
          {t('ui_today')}
        </button>
      )}
    </div>
  );
});

export interface TimeInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  /** "HH:MM" or "". */
  value: string;
  onValueChange: (value: string) => void;
}

export const TimeInput = React.forwardRef<HTMLInputElement, TimeInputProps>(function TimeInput(
  { value, onValueChange, className, ...props },
  ref,
) {
  const { invalid, ...field } = useField(props);
  return (
    <input
      ref={ref}
      type="time"
      value={value}
      onChange={(e) => onValueChange(e.target.value)}
      className={controlClass(invalid, cn('appearance-none tabular-nums', className))}
      {...props}
      {...field}
    />
  );
});
