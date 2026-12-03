'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type' | 'onChange' | 'size'> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Visible label. Without one, pass aria-label. */
  label?: React.ReactNode;
  description?: React.ReactNode;
  size?: 'md' | 'lg';
}

/** Check off an item (task, habit, target). Settings use Switch. */
export function Checkbox({ checked, onCheckedChange, label, description, size = 'md', className, disabled, ...props }: CheckboxProps) {
  const box = size === 'lg' ? 'h-6 w-6' : 'h-5 w-5';
  const control = (
    <span className={cn('relative inline-flex shrink-0 items-center justify-center', label ? '' : 'coarse:min-h-11 coarse:min-w-11')}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onCheckedChange(e.target.checked)}
        className={cn(
          'peer appearance-none rounded-sm border-[1.5px] cursor-pointer transition-colors duration-fast',
          'border-border-strong bg-surface checked:border-accent-edge checked:bg-accent',
          'disabled:cursor-not-allowed disabled:opacity-50',
          box,
        )}
        {...props}
      />
      <Icon
        name="check"
        size={size === 'lg' ? 16 : 14}
        strokeWidth={3}
        className="pointer-events-none absolute text-accent-fg opacity-0 peer-checked:opacity-100"
      />
    </span>
  );
  if (!label) return <span className={className}>{control}</span>;
  return (
    <label className={cn('flex items-start gap-3 cursor-pointer min-h-11 py-2', disabled && 'cursor-not-allowed', className)}>
      <span className="pt-0.5">{control}</span>
      <span className="min-w-0">
        <span className={cn('block text-base text-fg', checked && 'text-fg-muted line-through')}>{label}</span>
        {description && <span className="block text-sm text-fg-muted">{description}</span>}
      </span>
    </label>
  );
}

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  label: React.ReactNode;
  description?: React.ReactNode;
  disabled?: boolean;
  className?: string;
}

/** On/off setting. The whole row is the target. */
export function Switch({ checked, onCheckedChange, label, description, disabled, className }: SwitchProps) {
  const id = React.useId();
  return (
    <div className={cn('flex items-center justify-between gap-4 min-h-11 py-2', className)}>
      <label htmlFor={id} className="min-w-0 cursor-pointer">
        <span className="block text-base text-fg">{label}</span>
        {description && <span className="block text-sm text-fg-muted">{description}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        disabled={disabled}
        onClick={() => onCheckedChange(!checked)}
        className={cn(
          'relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-base',
          'disabled:opacity-50 disabled:cursor-not-allowed',
          checked ? 'bg-primary' : 'bg-border-strong',
        )}
      >
        <span
          className={cn(
            'inline-block h-5 w-5 rounded-full bg-surface shadow-sm transition-transform duration-base ease-standard',
            checked ? 'translate-x-6' : 'translate-x-1',
          )}
        />
      </button>
    </div>
  );
}
