'use client';

// One summary card on Beranda: its title opens the module.
import { useId } from 'react';
import Link from 'next/link';
import { Card } from '@/components/ui/Card';
import { Icon } from '@/components/ui/Icon';
import { cn } from '@/lib/utils';

export function HomeCard({ title, href, meta, children, className }: {
  title: string;
  href: string;
  meta?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  const id = useId();
  return (
    <Card as="section" aria-labelledby={id} className={cn('space-y-3', className)}>
      <div className="flex items-baseline justify-between gap-3">
        <h2 id={id} className="min-w-0 text-base font-semibold text-fg">
          <Link href={href} className="inline-flex items-center gap-1 rounded-sm hover:text-primary-text">
            {title}
            <Icon name="chevronRight" size={16} className="text-fg-muted" />
          </Link>
        </h2>
        {meta != null && <span className="shrink-0 text-sm tabular-nums text-fg-muted">{meta}</span>}
      </div>
      {children}
    </Card>
  );
}
