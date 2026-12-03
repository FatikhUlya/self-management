import { cn } from '@/lib/utils';

/** App mark + name. When compact the name is kept for screen readers only. */
export function Logo({ compact, className }: { compact?: boolean; className?: string }) {
  return (
    <span className={cn('flex items-center gap-2', className)}>
      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent font-display text-base font-medium text-accent-fg" aria-hidden="true">
        L
      </span>
      <span className={compact ? 'sr-only' : 'font-display text-title-sm text-fg'}>Life OS</span>
    </span>
  );
}
