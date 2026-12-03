'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { controlClass, useField } from './Field';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

/** Text, email, password, search and URL fields. Numbers: NumberInput. Money: MoneyInput. Dates: DatePicker. */
export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input({ className, ...props }, ref) {
  const { invalid, ...field } = useField(props);
  return <input ref={ref} className={controlClass(invalid, className)} {...props} {...field} />;
});

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  /** Grows with its content up to maxRows. */
  autoGrow?: boolean;
  maxRows?: number;
}

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, autoGrow = true, maxRows = 16, rows = 3, onInput, ...props },
  forwardedRef,
) {
  const { invalid, ...field } = useField(props);
  const inner = React.useRef<HTMLTextAreaElement>(null);
  React.useImperativeHandle(forwardedRef, () => inner.current as HTMLTextAreaElement);

  const resize = React.useCallback(() => {
    const el = inner.current;
    if (!el || !autoGrow) return;
    el.style.height = 'auto';
    const lineHeight = 24;
    el.style.height = `${Math.min(el.scrollHeight, maxRows * lineHeight + 20)}px`;
  }, [autoGrow, maxRows]);

  React.useLayoutEffect(resize, [resize, props.value]);

  return (
    <textarea
      ref={inner}
      rows={rows}
      onInput={(e) => {
        resize();
        onInput?.(e);
      }}
      className={controlClass(invalid, cn('h-auto py-2.5 leading-6 resize-y', className))}
      {...props}
      {...field}
    />
  );
});
