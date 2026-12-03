'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { controlClass, useField } from './Field';

type LegacyChange = (e: { target: { value: string }; currentTarget: { value: string } }) => void;

export interface MoneyInputProps
  extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'value' | 'onChange'> {
  /** Whole rupiah. */
  value: number | string | null | undefined;
  onValueChange?: (value: number | null) => void;
  /** @deprecated old pages: receives digits only in e.target.value. Use onValueChange. */
  onChange?: LegacyChange;
}

/**
 * The only money field. Shows "Rp" and thousand separators while typing
 * (1.250.000), opens the numeric keypad, accepts pasted "Rp150.000".
 */
export const MoneyInput = React.forwardRef<HTMLInputElement, MoneyInputProps>(function MoneyInput(
  { value, onValueChange, onChange, className, ...props },
  ref,
) {
  const { invalid, ...field } = useField(props);
  const digits = String(value ?? '').replace(/\D/g, '');
  const shown = digits ? Number(digits).toLocaleString('id-ID') : '';
  return (
    <div className={cn('relative min-w-0', className)}>
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-base text-fg-muted">Rp</span>
      <input
        ref={ref}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="0"
        value={shown}
        onChange={(e) => {
          const d = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
          onValueChange?.(d ? Number(d) : null);
          onChange?.({ target: { value: d }, currentTarget: { value: d } });
        }}
        className={controlClass(invalid, 'pl-10 tabular-nums')}
        {...props}
        {...field}
      />
    </div>
  );
});
