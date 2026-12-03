'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { controlClass, useField } from './Field';
import { Icon } from './Icon';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

export interface SelectProps extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  options: SelectOption[] | { label: string; options: SelectOption[] }[];
  /** Shown as the first, empty choice. */
  placeholder?: string;
}

const isGrouped = (o: SelectProps['options']): o is { label: string; options: SelectOption[] }[] =>
  o.length > 0 && 'options' in o[0];

/** Native select (best on phones), styled like the other controls. Put it in a <Field> for its label. */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { options, placeholder, className, ...props },
  ref,
) {
  const { invalid, ...field } = useField(props);
  const renderOptions = (list: SelectOption[]) =>
    list.map((o) => (
      <option key={o.value} value={o.value} disabled={o.disabled}>
        {o.label}
      </option>
    ));
  return (
    <div className={cn('relative min-w-0', className)}>
      <select ref={ref} className={controlClass(invalid, 'appearance-none pr-10 cursor-pointer')} {...props} {...field}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {isGrouped(options)
          ? options.map((g) => (
              <optgroup key={g.label} label={g.label}>
                {renderOptions(g.options)}
              </optgroup>
            ))
          : renderOptions(options)}
      </select>
      <Icon
        name="chevronDown"
        size={18}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-fg-muted"
      />
    </div>
  );
});
