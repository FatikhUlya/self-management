import * as React from 'react';
import Link from 'next/link';
import { cn } from '@/lib/utils';
import { Icon } from './Icon';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  /** Makes the whole card a link. */
  href?: string;
  padding?: 'none' | 'sm' | 'md';
  as?: 'div' | 'section' | 'article' | 'li';
}

const PAD = { none: '', sm: 'p-3', md: 'p-4 md:p-5' };

function cardClass(padding: CardProps['padding'] = 'md', interactive = false, className?: string) {
  return cn(
    'block rounded-xl bg-surface border border-border/70 shadow-sm text-fg',
    PAD[padding],
    interactive && 'transition-[border-color,box-shadow] duration-fast hover:border-border hover:shadow-md',
    className,
  );
}

export function Card({ href, padding = 'md', as: Tag = 'div', className, children, ...props }: CardProps) {
  if (href) {
    return (
      <Link href={href} className={cardClass(padding, true, className)}>
        {children}
      </Link>
    );
  }
  return (
    <Tag className={cardClass(padding, false, className)} {...props}>
      {children}
    </Tag>
  );
}

export interface CardHeaderProps {
  title: React.ReactNode;
  /** Right side: count, link text or a small action. */
  meta?: React.ReactNode;
  /** Shows a chevron: use when the whole card links somewhere. */
  linked?: boolean;
  className?: string;
}

/** Title row of a card. */
export function CardHeader({ title, meta, linked, className }: CardHeaderProps) {
  return (
    <div className={cn('flex items-center justify-between gap-3 mb-3', className)}>
      <h2 className="text-title-sm text-fg min-w-0">{title}</h2>
      <div className="flex items-center gap-1 text-sm text-fg-muted shrink-0">
        {meta}
        {linked && <Icon name="chevronRight" size={16} />}
      </div>
    </div>
  );
}
