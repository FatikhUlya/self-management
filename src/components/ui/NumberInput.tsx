'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { controlClass, useField } from './Field';

export interface NumberInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange' | 'min' | 'max'> {
  value: number | null | undefined;
  onValueChange: (value: number | null) => void;
  min?: number;
  max?: number;
  /** Allow decimals ("72,5"). Whole numbers only when false. */
  decimal?: boolean;
  /** Shown after the number: kg, menit, kkal … */
  unit?: string;
}

/** Numeric keypad on phones; accepts comma or dot as the decimal mark. Empty = null. */
export const NumberInput = React.forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput(
  { value, onValueChange, min, max, decimal = false, unit, className, onBlur, ...props },
  ref,
) {
  const { invalid, ...field } = useField(props);
  const [text, setText] = React.useState(value == null ? '' : String(value).replace('.', ','));

  // Follow outside changes (e.g. form reset) without fighting the user's typing.
  React.useEffect(() => {
    setText((current) => {
      const parsed = current.trim() === '' ? null : Number(current.replace(',', '.'));
      return parsed === (value ?? null) ? current : value == null ? '' : String(value).replace('.', ',');
    });
  }, [value]);

  return (
    <div className={cn('relative min-w-0', className)}>
      <input
        ref={ref}
        type="text"
        inputMode={decimal ? 'decimal' : 'numeric'}
        autoComplete="off"
        value={text}
        onChange={(e) => {
          const pattern = decimal ? /[^\d.,-]/g : /[^\d-]/g;
          const next = e.target.value.replace(pattern, '');
          setText(next);
          const n = next.trim() === '' ? null : Number(next.replace(',', '.'));
          if (n === null || Number.isFinite(n)) onValueChange(n);
        }}
        onBlur={(e) => {
          if (value != null) {
            const clamped = Math.min(max ?? Infinity, Math.max(min ?? -Infinity, value));
            if (clamped !== value) onValueChange(clamped);
          }
          onBlur?.(e);
        }}
        className={controlClass(invalid, cn('tabular-nums', unit && 'pr-14'))}
        {...props}
        {...field}
      />
      {unit && (
        <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-sm text-fg-muted">{unit}</span>
      )}
    </div>
  );
});
