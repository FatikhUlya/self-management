'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

/** Shared look of every text-like control (Input, Textarea, Select, Money, Date). */
export function controlClass(invalid?: boolean, className?: string) {
  return cn(
    'block w-full min-w-0 rounded-md bg-surface text-base text-fg placeholder:text-fg-muted/80',
    'border px-3 h-11 transition-colors duration-fast ease-standard',
    'focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary',
    'disabled:opacity-60 disabled:cursor-not-allowed',
    invalid ? 'border-danger' : 'border-border-strong/70 hover:border-border-strong',
    className,
  );
}

interface FieldContextValue {
  id: string;
  describedBy?: string;
  invalid: boolean;
  required?: boolean;
}

const FieldContext = React.createContext<FieldContextValue | null>(null);

/** Inside a <Field>, gives a control its id, aria-describedby and invalid state. */
export function useField(props: Pick<React.AriaAttributes, 'aria-describedby' | 'aria-invalid'> & { id?: string; required?: boolean }) {
  const ctx = React.useContext(FieldContext);
  return {
    id: props.id ?? ctx?.id,
    'aria-describedby': props['aria-describedby'] ?? ctx?.describedBy,
    'aria-invalid': props['aria-invalid'] ?? (ctx?.invalid || undefined),
    required: props.required ?? ctx?.required,
    invalid: Boolean(props['aria-invalid'] === true || props['aria-invalid'] === 'true' || ctx?.invalid),
  };
}

export interface FieldProps {
  label: React.ReactNode;
  hint?: React.ReactNode;
  error?: string | null;
  required?: boolean;
  /** Hide the label visually (still read by screen readers). */
  hideLabel?: boolean;
  className?: string;
  children: React.ReactNode;
}

/** Label + control + hint or error. Every form control sits in one. */
export function Field({ label, hint, error, required, hideLabel, className, children }: FieldProps) {
  const id = React.useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;
  return (
    <FieldContext.Provider value={{ id, describedBy, invalid: Boolean(error), required }}>
      <div className={cn('space-y-1.5 min-w-0', className)}>
        <label htmlFor={id} className={cn('block text-sm font-medium text-fg', hideLabel && 'sr-only')}>
          {label}
          {required && (
            <span className="text-danger" aria-hidden="true">
              {' '}*
            </span>
          )}
        </label>
        {children}
        {error ? (
          <p id={errorId} className="text-sm text-danger">
            {error}
          </p>
        ) : (
          hint && (
            <p id={hintId} className="text-caption text-fg-muted">
              {hint}
            </p>
          )
        )}
      </div>
    </FieldContext.Provider>
  );
}
