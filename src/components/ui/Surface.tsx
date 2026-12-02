import React, { ReactNode } from 'react';
import { cardClass } from './Card';
import { cn } from '@/lib/utils';

interface SurfaceProps extends React.HTMLAttributes<HTMLDivElement> {
  children: ReactNode;
  className?: string;
  variant?: 'default' | 'hero' | 'soft' | 'ink';
  glow?: boolean;
}

/** @deprecated Old pages only. Use <Card>. Removed when the last old page is rebuilt. */
export function Surface({ children, className = '', variant = 'default', glow: _glow, ...props }: SurfaceProps) {
  const tone = variant === 'hero' || variant === 'ink' ? 'bg-primary text-primary-fg border-transparent' : variant === 'soft' ? 'bg-primary-soft' : '';
  return (
    <div className={cardClass('none', false, cn(tone, className))} {...props}>
      {children}
    </div>
  );
}
