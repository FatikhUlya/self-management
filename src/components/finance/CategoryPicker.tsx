'use client';

// Category as one tap: chips (native radios, so arrow keys and screen readers
// work as usual). The most used come first; the rest wait behind "Show all".
import { useId, useState } from 'react';
import { useT } from '@/lib/i18n/context';
import { cn } from '@/lib/utils';

export interface CategoryPickerProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
  /** How many chips show before "Show all". */
  visible?: number;
}

export function CategoryPicker({ label, value, onChange, options, visible = 8 }: CategoryPickerProps) {
  const t = useT();
  const name = useId();
  const [all, setAll] = useState(false);
  const hidden = options.length - visible;
  const shown = all || hidden <= 1 ? options : options.filter((o, i) => i < visible || o.value === value);

  return (
    <fieldset className="min-w-0 space-y-1.5">
      <legend className="mb-1.5 text-sm font-medium text-fg">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {shown.map((o) => (
          <label
            key={o.value}
            className={cn(
              'inline-flex h-9 cursor-pointer items-center rounded-full border px-3.5 text-sm transition-colors duration-fast coarse:min-h-11',
              'has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary has-[:focus-visible]:ring-offset-2 has-[:focus-visible]:ring-offset-surface',
              o.value === value ? 'border-primary bg-primary text-primary-fg' : 'border-border bg-surface text-fg hover:bg-surface-2',
            )}
          >
            <input type="radio" name={name} value={o.value} checked={o.value === value} onChange={() => onChange(o.value)} className="sr-only" />
            {o.label}
          </label>
        ))}
        {!all && hidden > 1 && (
          <button
            type="button"
            onClick={() => setAll(true)}
            className="inline-flex h-9 items-center rounded-full px-3.5 text-sm font-medium text-primary-text hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary coarse:min-h-11"
          >
            {t('fin_show_all_categories', { count: options.length })}
          </button>
        )}
      </div>
    </fieldset>
  );
}
