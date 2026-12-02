import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

export interface IconButtonProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'children'> {
  icon: string;
  /** Accessible name, also shown as the tooltip. Required: no unnamed icon buttons. */
  label: string;
  variant?: 'ghost' | 'secondary' | 'danger';
  size?: 'sm' | 'md';
  href?: string;
}

const VARIANT = {
  ghost: 'text-fg-muted hover:text-fg hover:bg-surface-2',
  secondary: 'bg-surface text-fg border border-border-strong/60 hover:bg-surface-2',
  danger: 'text-danger hover:bg-danger-soft',
};

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { icon, label, variant = 'ghost', size = 'md', href, className, type, ...props },
  ref,
) {
  const classes = cn(
    'inline-flex items-center justify-center shrink-0 rounded-md transition-colors duration-fast ease-standard',
    'disabled:pointer-events-none disabled:opacity-50 coarse:min-h-11 coarse:min-w-11',
    size === 'sm' ? 'h-8 w-8' : 'h-10 w-10',
    VARIANT[variant],
    className,
  );
  const glyph = <Icon name={icon} size={size === 'sm' ? 16 : 20} />;
  if (href) {
    return (
      <Link href={href} className={classes} aria-label={label} title={label}>
        {glyph}
      </Link>
    );
  }
  return (
    <button ref={ref} type={type ?? 'button'} className={classes} aria-label={label} title={label} {...props}>
      {glyph}
    </button>
  );
});
