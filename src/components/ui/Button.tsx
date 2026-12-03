import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

/** primary: ink pill, the one main action. accent: lime pill, the one "create" action of a screen. */
export type ButtonVariant = 'primary' | 'accent' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

/** @deprecated old variant names, mapped until the last old page is rebuilt. */
type LegacyVariant = 'default' | 'destructive' | 'outline' | 'link' | 'success';
/** @deprecated old size names. */
type LegacySize = 'default' | 'icon';

const VARIANT: Record<ButtonVariant, string> = {
  primary: 'bg-primary text-primary-fg hover:bg-primary/85',
  accent: 'bg-accent text-accent-fg hover:brightness-95',
  secondary: 'bg-surface text-fg border border-border shadow-sm hover:bg-surface-2',
  ghost: 'text-fg hover:bg-surface-2',
  danger: 'bg-danger text-danger-fg hover:bg-danger/90',
};

const SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-3.5 text-sm gap-1.5 coarse:min-h-11',
  md: 'h-10 px-5 text-sm gap-2 coarse:min-h-11',
  lg: 'h-12 px-6 text-base gap-2',
};

const LEGACY_VARIANT: Record<LegacyVariant, ButtonVariant> = {
  default: 'primary',
  destructive: 'danger',
  outline: 'secondary',
  link: 'ghost',
  success: 'primary',
};

function buttonClass(variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', className?: string) {
  return cn(
    'inline-flex items-center justify-center whitespace-nowrap rounded-full font-medium select-none',
    'transition-colors duration-fast ease-standard active:translate-y-px',
    'disabled:pointer-events-none disabled:opacity-50',
    VARIANT[variant],
    SIZE[size],
    className,
  );
}

/** `type` follows HTML: submit inside a form. Pass type="button" for other buttons in a form. */
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant | LegacyVariant;
  size?: ButtonSize | LegacySize;
  /** Icon name from <Icon>, shown before the label. */
  icon?: string;
  iconRight?: string;
  /** Shows a spinner and blocks clicks. */
  loading?: boolean;
  fullWidth?: boolean;
  /** Renders a link styled as a button. */
  href?: string;
  /** The link leaves the app: opens in a new tab. */
  external?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'secondary', size = 'md', icon, iconRight, loading, fullWidth, href, external, className, children, disabled, type, ...props },
  ref,
) {
  const v: ButtonVariant = variant in LEGACY_VARIANT ? LEGACY_VARIANT[variant as LegacyVariant] : (variant as ButtonVariant);
  const isIconOnly = size === 'icon';
  const s: ButtonSize = size === 'default' || size === 'icon' ? 'md' : size;
  const iconSize = s === 'lg' ? 20 : 18;
  const classes = buttonClass(v, s, cn(fullWidth && 'w-full', isIconOnly && 'w-10 px-0 coarse:min-w-11', className));
  const content = (
    <>
      {loading ? (
        <Icon name="loader" size={iconSize} className="animate-spin" />
      ) : (
        icon && <Icon name={icon} size={iconSize} />
      )}
      {children}
      {iconRight && !loading && <Icon name={iconRight} size={iconSize} />}
    </>
  );

  if (href && external) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={classes}>
        {content}
      </a>
    );
  }
  if (href) {
    return (
      <Link href={href} className={classes} aria-disabled={disabled || undefined}>
        {content}
      </Link>
    );
  }

  return (
    <button
      ref={ref}
      type={type}
      className={classes}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {content}
    </button>
  );
});
